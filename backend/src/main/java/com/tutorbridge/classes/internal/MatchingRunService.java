package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.MatchingEvents;
import com.tutorbridge.classes.internal.MatchingRepository.CandidateRow;
import com.tutorbridge.classes.internal.MatchingRepository.NeedVersion;
import com.tutorbridge.classes.internal.MatchingRepository.RunRow;
import com.tutorbridge.classes.internal.MatchingRepository.TutorFree;
import com.tutorbridge.classes.internal.MatchingSchedule.Interval;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.identity.api.Parties.PublicTutor;
import com.tutorbridge.identity.api.Parties.MatchableTutor;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ApiException.FieldProblem;
import com.tutorbridge.platform.api.AuditEvents;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.CommandReceipts.Receipt;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/**
 * createMatchingRun and getMatchingRun (UC05, TX03, TB-17) with Đính's answers on #17 (23/11/2026). The
 * design, written before the code, is in {@code docs/handoff/TB-17.md} ("PR 3 thiết kế").
 *
 * <p>createMatchingRun runs in one transaction: receipt, then the need row FOR SHARE (after the receipt,
 * as {@link NeedService} takes the need row, INV-16), then the owner, the replay, the revision and the
 * confirmed version; then the run, its candidates and their sessions, and the receipt result commit
 * together (INV-21). No resource lock: a suggestion holds nothing (INV-13), and a calendar version never
 * changes once written. Every lock wait is bounded by the 5 second lock_timeout of ADR-0007; past it,
 * all rolls back and the answer is 503 SERVICE_BUSY. No outside I/O inside (INV-18). Mode S answers a FAILED run while OP-11 is open
 * (Q1); mode B needs the parent's explicit choice (Q2, INV-38).
 *
 * <p>A need or a run that is not the caller's own, or does not exist, answers the same 404 (INV-06).
 */
@Service
public class MatchingRunService {

    /** Q5: a run can be used for 24 hours; afterwards PH06 says it is old and no offer is sent from it. */
    private static final Logger LOG = LoggerFactory.getLogger(MatchingRunService.class);
    static final Duration RUN_LIFETIME = Duration.ofHours(24);
    static final String COMMAND = "CREATE_MATCHING_RUN";
    static final String ALGORITHM_B = "B-v2";
    static final String ALGORITHM_S = "S-v2";
    static final String AI_RANKING_UNAVAILABLE = "AI_RANKING_UNAVAILABLE";
    /** The separate event of a B run (BR03, INV-38). The name is the agent's choice, see #215. */
    static final String FALLBACK_USED = "MATCHING_FALLBACK_USED";
    static final int TOP = 5;
    /** Tutors read per page of {@link Parties#matchableTutors} (INV-81). */
    static final int PAGE = 50;
    static final String RESULT_TYPE = "MATCHING_RUN";
    /** Q6: the name of a verification scope, never its code. R0 has one subject (INV-30). */
    private static final Map<String, String> SCOPE_NAMES = Map.of("MATH8_ALGEBRA", "Toán 8 đại số");

    /** {@code MatchInput}. */
    public record Input(String mode, UUID needVersionId, Boolean fallbackExplicitlyChosen) {}

    public record Window(Instant start, Instant end) {}

    /** {@code TutorPublic}: no contact, no evidence (BR07, INV-60). */
    public record TutorView(UUID tutorId, UUID profileVersionId, String displayName, String description,
            int rateVnd60, int experienceMonths, String experienceLabel, List<String> verificationScopes,
            String teachingMode, List<String> verifiedKinds, String occupation, List<String> onlineTools) {}

    public record Scores(BigDecimal s, BigDecimal e, BigDecimal a, BigDecimal m, BigDecimal v, BigDecimal d,
            BigDecimal total) {}
    public record ReasonItem(String text, String source) {}

    /** {@code Candidate}. */
    public record Candidate(TutorView tutor, int rank, int priceVndSession, List<Window> commonSchedule,
            List<String> reasons, UUID tutorCalendarVersionId, List<ReasonItem> reasonItems,
            @JsonInclude(JsonInclude.Include.NON_NULL) Scores scores, Double distanceKm,
            boolean pinnedPrevious, String history, BigDecimal responseTimeHours) {}

    /** {@code MatchingRun}. */
    public record MatchingRun(UUID id, UUID needVersionId, String mode, String status, Instant expiresAt,
            List<Candidate> candidates, String failureCode, UUID studentCalendarVersionId, String algorithmVersion,
            int excludedMissingVector) {}

    /** Candidate public profile read from a matching run (PH07). */
    public record CandidateProfile(TutorView tutor, long revision) {}

    /** A tutor that passed every hard filter, with what is stored for it. */
    private record Passed(PublicTutor tutor, UUID calendarId, int price, List<Interval> sessions, BigDecimal e,
            BigDecimal a, BigDecimal score, Scores scores, Double distanceKm, String history,
            BigDecimal responseHours, List<ReasonItem> reasonItems) {}
    private record Ranked(List<Passed> candidates, int excluded) {}

    private final MatchingRepository runs;
    private final ResourceLocks locks;
    private final Parties parties;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final TransactionOperations transactions;
    private final Clock clock;
    private final IdGenerator ids;
    private final FunnelEvents evaluation;
    private final MatchingV2Repository v2;
    private final EmbeddingService embeddings;
    private final MatchingEvents matchingEvents;
    private final TravelSchedules travel;

    MatchingRunService(MatchingRepository runs, ResourceLocks locks, Parties parties, CommandReceipts receipts,
            AuditEvents audit, TransactionOperations transactions, Clock clock, IdGenerator ids, FunnelEvents evaluation,
            MatchingV2Repository v2, EmbeddingService embeddings, MatchingEvents matchingEvents, TravelSchedules travel) {
        this.runs = runs;
        this.locks = locks;
        this.parties = parties;
        this.receipts = receipts;
        this.audit = audit;
        this.transactions = transactions;
        this.clock = clock;
        this.ids = ids;
        this.evaluation=evaluation;
        this.v2=v2;
        this.embeddings=embeddings;
        this.matchingEvents=matchingEvents;
        this.travel=travel;
    }

    public Receipted<MatchingRun> create(Actor actor, UUID needId, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input) {
        requireParentRole(actor);
        validate(input);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("needId", needId.toString());
        payload.put("mode", input.mode());
        payload.put("needVersionId", input.needVersionId().toString());
        payload.put("fallbackExplicitlyChosen", input.fallbackExplicitlyChosen());
        payload.put("precondition", expected.version());
        try {
            return transactions.execute(status -> createInTransaction(actor, needId, key, expected, input, payload));
        } catch (DataAccessException e) {
            // TX03: the receipt or the need row waited past lock_timeout (ADR-0007). All of it rolled back;
            // the client resends with the same key (#83). Not retried here: waiting again would pass the bound.
            if (ResourceLocks.timedOut(e)) {
                throw ResourceLocks.busy();
            }
            throw e;
        }
    }

    private Receipted<MatchingRun> createInTransaction(Actor actor, UUID needId, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input, Map<String, Object> payload) {
        // Bounds the waits below, the receipt's and the need row's, as every TX of classes (ADR-0007).
        locks.limitWait();
        Receipt receipt = receipts.begin(actor.accountId(), COMMAND, key.value(), payload);
        NeedVersion need = runs.lockNeedShared(needId).orElseThrow(MatchingRunService::needNotFound);
        if (!parties.isOwnStudent(actor.accountId(), need.studentId())) {
            throw needNotFound();
        }
        if (receipt.replay()) {
            // INV-22: the owner is checked again above; the answer is the stored run.
            return new Receipted<>(read(runs.findRun(receipt.resultId()).orElseThrow()), receipt.id());
        }
        if (need.revision() != expected.version()) {
            throw WritePrecondition.stale();
        }
        if (!"CONFIRMED".equals(need.status()) || !need.versionId().equals(input.needVersionId())) {
            throw versionChanged();
        }
        Instant now = clock.instant();
        UUID runId = ids.generateId();
        boolean semantic = "S".equals(input.mode());
        String config = semantic ? v2.activeConfig() : null;
        String algorithm = semantic ? ALGORITHM_S : ALGORITHM_B;
        if (semantic && config == null) {
            runs.insertRun(runId, need.versionId(), "S", algorithm, "FAILED", AI_RANKING_UNAVAILABLE, now,
                    now.plus(RUN_LIFETIME));
            audit.record(actor.accountId(), receipt.id(), "MATCHING_AI_UNAVAILABLE", "MATCHING_RUN", runId, "FAILED");
        } else {
            var criteria = v2.criteria(need.versionId());
            if (semantic) {
                String sha = embeddings.contentSha("NEED_VERSION", need.versionId())
                        .orElseThrow(EmbeddingPending::new);
                if (!v2.needVector(need.versionId(), config, sha)) throw new EmbeddingPending();
            }
            Ranked ranked = rank(need, criteria, semantic, config, actor.accountId(), now);
            runs.insertRun(runId, need.versionId(), input.mode(), algorithm, "COMPLETED", null, now,
                    now.plus(RUN_LIFETIME));
            v2.metadata(runId, config, ranked.excluded());
            for (int i=0; i<ranked.candidates().size(); i++) {
                Passed p = ranked.candidates().get(i);
                boolean pinned = i>=TOP;
                runs.insertCandidate(runId, new CandidateRow(p.tutor().tutorId(), p.tutor().profileVersionId(),
                        p.calendarId(), pinned ? 6+i-TOP : i+1, p.e(), p.a(), p.score(), p.price()), p.sessions());
                v2.snapshot(runId, p.tutor().tutorId(), new MatchingV2Repository.Snapshot(p.scores(),p.distanceKm(),
                        pinned,p.history(),p.responseHours(),p.reasonItems()));
            }
            if (!semantic) audit.record(actor.accountId(), receipt.id(), FALLBACK_USED, "MATCHING_RUN", runId, "COMPLETED");
        }
        var saved=runs.findRun(runId).orElseThrow();
        evaluation.publish("matching.completed",actor.accountId(),needId,runId,algorithm,saved.status());
        receipts.succeed(receipt.id(), RESULT_TYPE, runId);
        // The answer is read back as getMatchingRun reads it, so both always say the same.
        return new Receipted<>(read(runs.findRun(runId).orElseThrow()), receipt.id());
    }

    public MatchingRun get(Actor actor, UUID runId) {
        requireParentRole(actor);
        return transactions.execute(status -> {
            RunRow run = runs.findRun(runId).orElseThrow(MatchingRunService::runNotFound);
            if (!parties.isOwnStudent(actor.accountId(), run.studentId())) {
                throw runNotFound();
            }
            return read(run);
        });
    }

    /** Reads a candidate's current approved profile in the context of a matching run and records PROFILE_VIEWED. */
    public CandidateProfile viewCandidateProfile(Actor actor, UUID runId, UUID tutorId) {
        requireParentRole(actor);
        return transactions.execute(status -> {
            RunRow run = runs.findRun(runId).orElseThrow(MatchingRunService::runNotFound);
            if (!parties.isOwnStudent(actor.accountId(), run.studentId())
                    || runs.candidates(runId).stream().noneMatch(c -> c.tutorId().equals(tutorId))) {
                throw runNotFound();
            }
            PublicTutor tutor = parties.currentPublicTutor(tutorId)
                    .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "TUTOR_NOT_FOUND",
                            "Không tìm thấy gia sư này."));
            // Deduplicate per (runId, tutorId) so HTTP GET retries and refetches cannot inflate view counts.
            matchingEvents.profileViewed(actor, runId, tutorId, runId);
            return new CandidateProfile(view(tutor), tutor.revision());
        });
    }

    /** The exception escapes TransactionOperations, rolling back the provisional receipt as well. */
    public static final class EmbeddingPending extends ApiException {
        EmbeddingPending() {
            super(HttpStatus.CONFLICT,"EMBEDDING_PENDING","Đang chuẩn bị dữ liệu gợi ý. Vui lòng thử lại sau.");
        }
    }

    public UUID hide(Actor actor, UUID needId, UUID tutorId, IdempotencyKey key) {
        requireParentRole(actor);
        try {
            return transactions.execute(status -> {
                locks.limitWait();
                var receipt=receipts.begin(actor.accountId(),"HIDE_TUTOR_FOR_NEED",key.value(),
                        Map.of("needId",needId,"tutorId",tutorId));
                var need=runs.lockNeedShared(needId).orElseThrow(MatchingRunService::needNotFound);
                if (!parties.isOwnStudent(actor.accountId(),need.studentId())) throw needNotFound();
                if (receipt.replay()) return receipt.id();
                if (parties.currentPublicTutor(tutorId).isEmpty() && !v2.wasSuggested(needId,tutorId)) {
                    throw new ApiException(HttpStatus.NOT_FOUND,"TUTOR_NOT_FOUND","Không tìm thấy gia sư.");
                }
                v2.hide(needId,tutorId,clock.instant());
                receipts.succeed(receipt.id(),"LEARNING_NEED",needId);
                return receipt.id();
            });
        } catch (DataAccessException e) {
            if (ResourceLocks.timedOut(e)) throw ResourceLocks.busy();
            throw e;
        }
    }

    /**
     * BR01–BR04 and the B score: every hard filter before any score, up to 5 real candidates, nothing
     * relaxed (TX03). Tutors are read a page at a time and only the best 5 so far are kept (INV-81).
     */
    private Ranked rank(NeedVersion need, MatchingV2Repository.Criteria criteria, boolean semantic,
            String config, UUID parent, Instant now) {
        int duration=need.durationMinutes();
        Interval cycle=MatchingSchedule.cycle(need.cycleStartDate());
        Instant from=cycle.start().isAfter(now)?cycle.start():now;
        List<Interval> preferred=runs.preferredWindows(need.studentCalendarId(),cycle);
        int maxRate=(int)Math.min(Integer.MAX_VALUE,(long)need.budgetVndSession()*60/duration);
        Comparator<Passed> order=Comparator.comparing(Passed::score).reversed();
        if (semantic) order=order.thenComparing(p->p.scores().s(),Comparator.reverseOrder());
        order=order.thenComparing(p->p.scores().m(),Comparator.reverseOrder())
                .thenComparing(Passed::e,Comparator.reverseOrder())
                .thenComparing(p->p.scores().d()==null?BigDecimal.ZERO:p.scores().d(),Comparator.reverseOrder())
                .thenComparing(p->p.tutor().tutorId().toString());
        List<Passed> best=new ArrayList<>(), previous=new ArrayList<>();
        List<UUID> siblings=parties.ownStudentIds(parent);
        int excluded=0;
        UUID after=null;
        while (true) {
            var page=parties.matchableTutors(new Parties.TutorFilter(criteria.mode(),criteria.gender(),
                    criteria.criminal(),maxRate),after,PAGE);
            var free=runs.commonFree(need.studentId(),need.studentCalendarId(),
                    page.stream().map(t->t.tutor().tutorId()).toList(),from,cycle.end());
            var booked = travel.bookings(page.stream().map(t -> t.tutor().tutorId()).toList(), from, cycle.end());
            for (var match:page) {
                var tutor=match.tutor();
                TutorFree common=free.get(tutor.tutorId());
                if (common==null || !v2.eligible(need.needId(),tutor.tutorId(),common.calendarId(),now,
                        match.maxActiveClasses(),match.availableUntil(),need.cycleStartDate().plusDays(27))) continue;
                var location=location(criteria,match);
                if (!location.allowed()) continue;
                String scheduleMode = "IN_PERSON".equals(criteria.mode())
                        || "BOTH".equals(criteria.mode()) && "IN_PERSON".equals(tutor.teachingMode()) ? "IN_PERSON" : "ONLINE";
                var available = travel.free(common.free(), booked, tutor.tutorId(), scheduleMode, criteria.ward(), match.travelBufferMinutes());
                var sessions=MatchingSchedule.sessions(need.cycleStartDate(),duration,need.frequency(),now,available,preferred);
                if (sessions.isEmpty()) continue;
                BigDecimal s=null;
                if (semantic) {
                    var cosine=embeddings.contentSha("TUTOR_PROFILE",tutor.profileVersionId())
                            .flatMap(sha->v2.cosine(need.versionId(),tutor.profileVersionId(),config,sha));
                    if (cosine.isEmpty()) { excluded++; continue; }
                    s=MatchingScore.semantic(cosine.get());
                }
                BigDecimal e=MatchingSchedule.e(tutor.experienceMonths());
                BigDecimal a=MatchingSchedule.a(MatchingSchedule.fittingWindows(preferred,available,duration),preferred.size());
                BigDecimal m=MatchingScore.preferences(criteria.goals(),criteria.curriculum(),criteria.styles(),
                        match.learningGoalsTaught(),match.curricula(),match.teachingStyles());
                BigDecimal v=MatchingScore.rounded(match.v());
                boolean inPerson="IN_PERSON".equals(criteria.mode());
                BigDecimal d=inPerson && location.km()!=null?MatchingScore.distance(location.km(),location.radius()):null;
                BigDecimal total=MatchingScore.total(semantic,inPerson,s,e,a,d,m,v);
                String history=v2.history(tutor.tutorId(),need.studentId(),siblings);
                int price=MatchingSchedule.sessionPrice(tutor.rateVnd60(),duration);
                Double km=location.km()==null?null:BigDecimal.valueOf(location.km()).setScale(1,java.math.RoundingMode.HALF_UP).doubleValue();
                BigDecimal hours=v2.responseHours(tutor.tutorId());
                var reasons=reasonItems(need,tutor,price,a,preferred.size(),km,history,hours);
                Passed passed=new Passed(tutor,common.calendarId(),price,sessions.get(),e,a,total,
                        new Scores(s,e,a,m,v,d,total),km,history,hours,reasons);
                best.add(passed);
                if ("THIS_STUDENT".equals(history)) previous.add(passed);
            }
            best.sort(order); previous.sort(order);
            if (best.size()>TOP) best=new ArrayList<>(best.subList(0,TOP));
            // Keep at most eight historic tutors: at most five can also be in the main top five.
            if (previous.size()>TOP+3) previous=new ArrayList<>(previous.subList(0,TOP+3));
            if (page.size()<PAGE) break;
            after=page.getLast().tutor().tutorId();
        }
        var selected=best.stream().map(p->p.tutor().tutorId()).collect(Collectors.toSet());
        best.addAll(previous.stream().filter(p->!selected.contains(p.tutor().tutorId())).limit(3).toList());
        return new Ranked(List.copyOf(best),excluded);
    }

    private record Location(boolean allowed, Double km, double radius) {}
    private Location location(MatchingV2Repository.Criteria need, MatchableTutor tutor) {
        if ("ONLINE".equals(need.mode()) || "ONLINE".equals(tutor.tutor().teachingMode())) {
            return new Location(true, null, 10);
        }
        boolean required = "IN_PERSON".equals(need.mode())
                || ("BOTH".equals(need.mode()) && "IN_PERSON".equals(tutor.tutor().teachingMode()));
        var child = v2.place(need.ward()).orElse(null);
        var base = v2.place(tutor.baseWardCode()).orElse(null);
        Double km = (child != null && base != null && child.latitude() != null && child.longitude() != null
                && base.latitude() != null && base.longitude() != null)
                ? MatchingScore.haversine(child.latitude(), child.longitude(), base.latitude(), base.longitude())
                : null;
        var area = tutor.teachingArea();
        if (child == null || tutor.baseWardCode() == null || area == null) {
            if (required) {
                LOG.info("Matching excluded tutor: MISSING_WARD_COORDINATES");
            }
            return new Location(!required, null, 10);
        }
        if ("LIST".equals(area.kind())) {
            boolean inList = area.divisionCodes().contains(need.ward())
                    || area.divisionCodes().contains(child.province());
            if (!inList && required) {
                LOG.info("Matching excluded tutor: OUTSIDE_TEACHING_AREA");
            }
            return new Location(!required || inList, km, 10);
        }
        if (!"RADIUS".equals(area.kind()) || area.radiusKm() == null || km == null) {
            if (required) {
                LOG.info("Matching excluded tutor: MISSING_WARD_COORDINATES");
            }
            return new Location(!required, null, 10);
        }
        boolean inRadius = km <= area.radiusKm();
        if (!inRadius && required) {
            LOG.info("Matching excluded tutor: OUTSIDE_TEACHING_AREA");
        }
        return new Location(!required || inRadius, km, area.radiusKm());
    }

    /** A stored run as the contract shows it; the profile is the version of the run (Q7). */
    private MatchingRun read(RunRow run) {
        List<CandidateRow> rows = runs.candidates(run.id());
        var metadata=v2.metadata(run.id());
        var snapshots=v2.snapshots(run.id());
        List<Candidate> candidates = List.of();
        if (!rows.isEmpty()) {
            // Parties v1 accepts at most five profile IDs per call; pinned candidates are a second page.
            Map<UUID, PublicTutor> tutors = new LinkedHashMap<>();
            for (int i=0;i<rows.size();i+=TOP) {
                parties.publicTutorsByProfile(rows.subList(i,Math.min(i+TOP,rows.size())).stream()
                        .map(CandidateRow::profileId).toList()).forEach(t->tutors.put(t.profileVersionId(),t));
            }
            Map<UUID, List<Interval>> sessions = runs.sessions(run.id());
            int windows = runs.preferredWindows(run.studentCalendarId(), MatchingSchedule.cycle(run.cycleStartDate()))
                    .size();
            candidates = rows.stream().map(row -> {
                PublicTutor tutor = tutors.get(row.profileId());
                var snapshot=snapshots.get(row.tutorId());
                List<ReasonItem> items=snapshot==null?reasons(run,row,tutor,windows).stream()
                        .map(t->new ReasonItem(t,t.startsWith("Kinh nghiệm")?"SELF_DECLARED":
                                t.startsWith("Đã xác minh")?"VERIFIED":"SYSTEM")).toList():snapshot.reasonItems();
                return new Candidate(view(tutor), row.rank(), row.quotedPrice(),
                        sessions.getOrDefault(row.tutorId(), List.of()).stream()
                                .map(s -> new Window(s.start(), s.end())).toList(),
                        items.stream().map(ReasonItem::text).toList(), row.tutorCalendarId(),items,
                        snapshot==null?null:snapshot.scores(),snapshot==null?null:snapshot.distanceKm(),
                        snapshot!=null && snapshot.pinnedPrevious(),snapshot==null?"NONE":snapshot.history(),
                        snapshot==null?null:snapshot.responseTimeHours());
            }).toList();
        }
        return new MatchingRun(run.id(), run.needVersionId(), run.mode(), run.status(), run.expiresAt(), candidates,
                run.failureCode(), run.studentCalendarId(),metadata.algorithmVersion(),metadata.excludedMissingVector());
    }

    private static List<ReasonItem> reasonItems(NeedVersion need, PublicTutor tutor, int price, BigDecimal a,
            int windows, Double km, String history, BigDecimal responseHours) {
        List<ReasonItem> items=new ArrayList<>();
        items.add(new ReasonItem("Giá %s một buổi %d phút (%s/60 phút), trong ngân sách %s/buổi.".formatted(
                vnd(price),need.durationMinutes(),vnd(tutor.rateVnd60()),vnd(need.budgetVndSession())),"SYSTEM"));
        items.add(new ReasonItem("Kinh nghiệm %d tháng (tự khai).".formatted(tutor.experienceMonths()),"SELF_DECLARED"));
        for (String scope:tutor.verificationScopes()) {
            if (SCOPE_NAMES.containsKey(scope)) items.add(new ReasonItem("Đã xác minh: %s.".formatted(SCOPE_NAMES.get(scope)),"VERIFIED"));
        }
        for (String kind:tutor.verifiedKinds()) {
            String name=switch(kind) { case "DEGREE" -> "bằng cấp"; case "EXPERIENCE" -> "kinh nghiệm";
                default -> null; };
            if (name!=null) items.add(new ReasonItem("Đã xác minh: "+name+".","VERIFIED"));
        }
        if (windows>0) items.add(new ReasonItem("Khớp %d/%d khung giờ ưu tiên.".formatted(
                MatchingSchedule.fittingFrom(a,windows),windows),"SYSTEM"));
        if (km!=null) items.add(new ReasonItem(String.format(Locale.ROOT,"khoảng %.1f km (ước lượng)",km),"SYSTEM"));
        if ("THIS_STUDENT".equals(history)) items.add(new ReasonItem("Đã dạy học viên này","SYSTEM"));
        if ("SIBLING".equals(history)) items.add(new ReasonItem("Đã dạy con khác của bạn","SYSTEM"));
        if (responseHours!=null) items.add(new ReasonItem("Thường trả lời trong %s giờ".formatted(responseHours),"SYSTEM"));
        return List.copyOf(items);
    }

    /**
     * Q6, from stored data only, so a run reads the same every time (INV-37): the price, the experience
     * (self-declared), each verified scope by name, and k/n preferred windows when the student has any.
     */
    static List<String> reasons(RunRow run, CandidateRow row, PublicTutor tutor, int windows) {
        List<String> reasons = new ArrayList<>();
        reasons.add("Giá %s một buổi %d phút (%s/60 phút), trong ngân sách %s/buổi.".formatted(vnd(row.quotedPrice()),
                run.durationMinutes(), vnd(tutor.rateVnd60()), vnd(run.budgetVndSession())));
        reasons.add("Kinh nghiệm %d tháng (tự khai).".formatted(tutor.experienceMonths()));
        for (String scope : tutor.verificationScopes()) {
            String name = SCOPE_NAMES.get(scope);
            if (name != null) {
                reasons.add("Đã xác minh: %s.".formatted(name));
            }
        }
        if (windows > 0) {
            reasons.add("Khớp %d/%d khung giờ ưu tiên.".formatted(MatchingSchedule.fittingFrom(row.a(), windows),
                    windows));
        }
        return List.copyOf(reasons);
    }

    /** "150.000 ₫", as the apps write money. */
    static String vnd(int amount) {
        return String.format(Locale.ROOT, "%,d", amount).replace(',', '.') + " ₫";
    }

    private static TutorView view(PublicTutor tutor) {
        if (tutor == null) {
            throw new IllegalStateException("A stored candidate's profile version is missing");
        }
        return new TutorView(tutor.tutorId(), tutor.profileVersionId(), tutor.displayName(), tutor.description(),
                tutor.rateVnd60(), tutor.experienceMonths(), "SELF_DECLARED", tutor.verificationScopes(),
                tutor.teachingMode(),tutor.verifiedKinds(),tutor.occupation(),tutor.onlineTools());
    }

    /** The body alone, before the receipt, so a bad body leaves nothing (Q2, INV-38). */
    static void validate(Input input) {
        if ("B".equals(input.mode()) && !Boolean.TRUE.equals(input.fallbackExplicitlyChosen())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", "Dữ liệu chưa hợp lệ.",
                    List.of(new FieldProblem("fallbackExplicitlyChosen",
                            "Cần chọn rõ xem danh sách lọc theo điều kiện (phương án B).")));
        }
    }

    private static void requireParentRole(Actor actor) {
        if (actor.role() != Actor.Role.PARENT) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCESS_UNAVAILABLE",
                    "Tài khoản không thể thực hiện thao tác này.");
        }
    }

    private static ApiException needNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NEED_NOT_FOUND", "Không tìm thấy nhu cầu học.");
    }

    private static ApiException runNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "MATCHING_RUN_NOT_FOUND", "Không tìm thấy kết quả gợi ý.");
    }

    private static ApiException versionChanged() {
        return new ApiException(HttpStatus.CONFLICT, "NEED_VERSION_CHANGED",
                "Nhu cầu chưa được xác nhận hoặc đã đổi phiên bản. Hãy tải lại nhu cầu rồi tìm lại.");
    }
}
