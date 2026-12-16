package com.tutorbridge.classes.internal;

import org.springframework.beans.factory.ObjectProvider;
import com.tutorbridge.classes.api.TutorTeachingModes;
import com.tutorbridge.classes.api.TeachingLocation;
import com.tutorbridge.classes.internal.MatchingRepository.CandidateRow;
import com.tutorbridge.classes.internal.MatchingRepository.RunRow;
import com.tutorbridge.classes.internal.MatchingRepository.TutorFree;
import com.tutorbridge.classes.internal.MatchingSchedule.Interval;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.identity.api.Parties.PublicTutor;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ApiException.FieldProblem;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.CommandReceipts.Receipt;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Outbox;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/**
 * sendOffer (TX04), getOffer, listOffers, rejectOffer and cancelOffer (TX06) of UC06, TB-18, and the
 * expiry of pending offers (Q1). A pending offer reserves nothing (INV-13): acceptOffer checks everything
 * again at its commit (TX05).
 */
@Service
public class OfferService {

    /** The {@code Offer} schema of the contract. */
    public record Offer(UUID id, UUID needId, UUID needVersionId, long revision, String state, UUID tutorId,
            String goalSnapshot, int durationMinutes, int frequencyPer7Days, LocalDate cycleStartDate, int rateVnd60,
            int priceVndSession, List<MatchingRunService.Window> schedule, Instant sentAt, Instant expiresAt,
            String reasonCode, UUID classId, TeachingLocation location, Integer travelBufferMinutes) {}

    /** {@code OfferInput}; {@code acceptUnchangedTerms} is checked by the controller. */
    public record Input(UUID needVersionId, UUID matchingRunId, UUID tutorId, UUID profileVersionId,
            UUID tutorCalendarVersionId, UUID studentCalendarVersionId, List<MatchingRunService.Window> schedule, String teachingMode) {
        public Input(UUID needVersionId, UUID matchingRunId, UUID tutorId, UUID profileVersionId,
                UUID tutorCalendarVersionId, UUID studentCalendarVersionId, List<MatchingRunService.Window> schedule) {
            this(needVersionId, matchingRunId, tutorId, profileVersionId, tutorCalendarVersionId,
                    studentCalendarVersionId, schedule, null);
        }
    }

    /**
     * TX06: who ends a PENDING offer, as which state, and with which reason codes (Q5). The tutor rejects,
     * the parent cancels; an expiry is the system's (Q1).
     */
    public enum Response {
        REJECT(Actor.Role.TUTOR, "REJECT_OFFER", "REJECTED", "OFFER_REJECTED", Set.of("NOT_AVAILABLE", "DECLINED", "OTHER")),
        CANCEL(Actor.Role.PARENT, "CANCEL_OFFER", "CANCELLED", "OFFER_CANCELLED", Set.of("PARENT_CANCELLED", "OTHER"));

        private final Actor.Role role;
        private final String command;
        private final String state;
        private final String event;
        private final Set<String> reasons;

        Response(Actor.Role role, String command, String state, String event, Set<String> reasons) {
            this.role = role;
            this.command = command;
            this.state = state;
            this.event = event;
            this.reasons = reasons;
        }
    }

    static final String SEND = "SEND_OFFER";
    static final String RESULT_TYPE = "OFFER";
    static final String EXPIRED_REASON = "OFFER_EXPIRED";
    /** BR05: the tutor answers within 48 hours, or before the first session if that comes sooner. */
    static final Duration ANSWER_WINDOW = Duration.ofHours(48);
    private static final String UNIQUE_VIOLATION = "23505";

    private final ObjectProvider<TutorTeachingModes> modes;
    private final OfferRepository offers;
    private final NeedRepository needs;
    private final MatchingRepository runs;
    private final ResourceLocks locks;
    private final Parties parties;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final TransactionOperations transactions;
    private final Clock clock;
    private final IdGenerator ids;
    private final FunnelEvents evaluation;
    private final TravelSchedules travel;

    OfferService(OfferRepository offers, NeedRepository needs, MatchingRepository runs, ResourceLocks locks,
            Parties parties, CommandReceipts receipts, Outbox outbox, TransactionOperations transactions, Clock clock,
            IdGenerator ids, FunnelEvents evaluation,
            ObjectProvider<TutorTeachingModes> modes, TravelSchedules travel) {
        this.modes = modes;
        this.travel = travel;
        this.offers = offers;
        this.needs = needs;
        this.runs = runs;
        this.locks = locks;
        this.parties = parties;
        this.receipts = receipts;
        this.outbox = outbox;
        this.transactions = transactions;
        this.clock = clock;
        this.ids = ids;
        this.evaluation=evaluation;
    }

    public Receipted<Offer> send(Actor actor, UUID needId, IdempotencyKey key, WritePrecondition.Expected expected,
            Input input) {
        requireRole(actor, Actor.Role.PARENT);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("needId", needId.toString());
        payload.put("needVersionId", input.needVersionId().toString());
        payload.put("matchingRunId", input.matchingRunId().toString());
        payload.put("tutorId", input.tutorId().toString());
        payload.put("profileVersionId", input.profileVersionId().toString());
        payload.put("tutorCalendarVersionId", input.tutorCalendarVersionId().toString());
        payload.put("studentCalendarVersionId", input.studentCalendarVersionId().toString());
        payload.put("schedule", input.schedule().stream()
                .map(w -> List.of(w.start().toString(), w.end().toString())).toList());
        payload.put("precondition", expected.version());
        if (input.teachingMode() != null) payload.put("teachingMode", input.teachingMode());
        try {
            return transactions.execute(status -> sendInTransaction(actor, needId, key, expected, input, payload));
        } catch (DataAccessException e) {
            // TX04 waits only on the receipt, the need row and the pending offer; past lock_timeout all of
            // it rolled back and the client resends with the same key (ADR-0007, #83).
            if (ResourceLocks.timedOut(e)) {
                throw ResourceLocks.busy();
            }
            // one_pending_offer_per_pair. The need lock makes two sends of one need take turns, so this is the
            // last guard only (AC-UC06-04).
            if (UNIQUE_VIOLATION.equals(sqlState(e))) {
                throw alreadyPending();
            }
            throw e;
        }
    }

    private Receipted<Offer> sendInTransaction(Actor actor, UUID needId, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input, Map<String, Object> payload) {
        locks.limitWait();
        Receipt receipt = receipts.begin(actor.accountId(), SEND, key.value(), payload);
        // TX04: the need first (INV-16), FOR UPDATE as TX05 takes it, so update, confirm and a second send wait.
        NeedRepository.Row need = needs.lock(needId).orElseThrow(OfferService::needNotFound);
        // The child and the parent's account under FOR SHARE: a lock of the account committed while this
        // send waited for the need is seen, and one after this point waits for the send (INV-01).
        if (!parties.lockOwnStudent(actor.accountId(), need.studentId())) {
            throw needNotFound();
        }
        if (receipt.replay()) {
            // INV-22: the owner is checked again above. BR06: the answer is the one the send gave, not the
            // offer as it is now, which a cancel, an answer or the deadline may have changed (Codex, #234).
            return new Receipted<>(asSent(view(offers.find(receipt.resultId()).orElseThrow())), receipt.id());
        }
        if (need.revision() != expected.version()) {
            throw WritePrecondition.stale();
        }
        if (!"CONFIRMED".equals(need.status()) || !need.versionId().equals(input.needVersionId())) {
            throw needVersionChanged();
        }

        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        RunRow run = runs.findRun(input.matchingRunId()).filter(r -> r.needId().equals(needId))
                .orElseThrow(OfferService::runNotFound);
        if (!run.needVersionId().equals(need.versionId())) {
            throw needVersionChanged();
        }
        if (!run.expiresAt().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, "MATCHING_RUN_EXPIRED",
                    "Kết quả gợi ý đã hết hạn. Hãy tìm lại gia sư.");
        }

        // Q2: the offer is a candidate of this run exactly as the parent saw it. A run never changes, so a
        // difference here is a request that was not made from the run.
        CandidateRow candidate = runs.candidates(run.id()).stream()
                .filter(c -> c.tutorId().equals(input.tutorId())).findFirst()
                .orElseThrow(() -> notFromRun("tutorId", "Gia sư không có trong kết quả gợi ý này."));
        if (!candidate.profileId().equals(input.profileVersionId())) {
            throw notFromRun("profileVersionId", "Hồ sơ không khớp với kết quả gợi ý.");
        }
        if (!candidate.tutorCalendarId().equals(input.tutorCalendarVersionId())) {
            throw notFromRun("tutorCalendarVersionId", "Lịch của gia sư không khớp với kết quả gợi ý.");
        }
        if (!run.studentCalendarId().equals(input.studentCalendarVersionId())) {
            throw notFromRun("studentCalendarVersionId", "Lịch của con không khớp với kết quả gợi ý.");
        }
        List<Interval> sessions = runs.sessions(run.id()).getOrDefault(candidate.tutorId(), List.of());
        List<Interval> requested = input.schedule().stream().map(w -> new Interval(w.start(), w.end())).toList();
        if (!sessions.equals(requested)) {
            throw notFromRun("schedule", "Lịch học không khớp với kết quả gợi ý.");
        }

        // Q2: what changed since the run. The tutor is still matchable with the same version, rate and
        // calendar, the price still fits the budget, and the child's calendar is still the effective one.
        int duration = need.draft().durationMinutes();
        PublicTutor tutor = parties.currentPublicTutor(candidate.tutorId())
                .filter(t -> t.profileVersionId().equals(candidate.profileId()))
                .orElseThrow(OfferService::termsChanged);
        int price = MatchingSchedule.sessionPrice(tutor.rateVnd60(), duration);
        if (price != candidate.quotedPrice() || price > need.draft().budgetVndSession()) {
            throw termsChanged();
        }
        if (!offers.effectiveCalendar("TUTOR", candidate.tutorId()).map(candidate.tutorCalendarId()::equals)
                .orElse(false)
                || !offers.effectiveCalendar("STUDENT", need.studentId()).map(run.studentCalendarId()::equals)
                        .orElse(false)) {
            throw termsChanged();
        }

        // Q3, AC-UC06-04: one waiting offer per need and tutor, whatever the key. One already past its
        // deadline is expired here, as the job would (Q1), so it does not block a new one.
        offers.lockPending(needId, candidate.tutorId()).ifPresent(pending -> {
            if (pending.expiresAt().isAfter(now)) {
                throw alreadyPending();
            }
            expire(pending.id(), now);
        });

        // BR04 at send time: every session is still ahead, inside both calendars and free of bookings. Not a
        // reservation: TX05 checks again under the resource locks.
        Interval cycle = MatchingSchedule.cycle(need.draft().cycleStartDate());
        TutorFree free = runs.commonFree(need.studentId(), run.studentCalendarId(), List.of(candidate.tutorId()),
                now, cycle.end()).get(candidate.tutorId());
        boolean allFree = free != null && sessions.stream().allMatch(s -> s.start().isAfter(now)
                && free.free().stream().anyMatch(part -> part.contains(s)));
        if (!allFree) {
            throw new ApiException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                    "Một buổi trong lịch không còn trống. Hãy tìm lại để có lịch mới.");
        }

        String teachingMode = input.teachingMode() == null
                ? ("BOTH".equals(need.draft().teachingMode()) ? "ONLINE" : need.draft().teachingMode())
                : input.teachingMode();
        var capabilities = modes.getIfAvailable();
        if (!Set.of("ONLINE","IN_PERSON").contains(teachingMode)
                || (!"BOTH".equals(need.draft().teachingMode()) && !need.draft().teachingMode().equals(teachingMode))
                || (capabilities == null || !capabilities.supports(candidate.profileId(), teachingMode))) {
            throw invalid("teachingMode", "Hình thức học không phù hợp với nhu cầu hoặc gia sư.");
        }
        UUID offerId = ids.generateId();
        Instant first = sessions.getFirst().start();
        Instant deadline = now.plus(ANSWER_WINDOW).isBefore(first) ? now.plus(ANSWER_WINDOW) : first;
        offers.insert(new OfferRepository.NewOffer(offerId, needId, need.versionId(), candidate.tutorId(),
                candidate.profileId(), candidate.tutorCalendarId(), run.studentCalendarId(), run.id(),
                need.draft().goal(), duration, need.draft().frequencyPer7Days(), need.draft().cycleStartDate(),
                tutor.rateVnd60(), price, now, deadline, sessions, teachingMode, "ONLINE".equals(teachingMode) ? null : need.draft().wardCode(),
                "IN_PERSON".equals(teachingMode) ? parties.travelBufferMinutes(List.of(candidate.profileId())).getOrDefault(candidate.profileId(),30) : null));
        // Read by the notifications of TB-21 after commit; ids only (INV-63).
        outbox.publish("OFFER", offerId, "OFFER_SENT", Map.of("offerId", offerId), "OFFER_SENT:" + offerId);
        evaluation.publish("offer.sent",actor.accountId(),needId,offerId,"1","PENDING");
        receipts.succeed(receipt.id(), RESULT_TYPE, offerId);
        return new Receipted<>(view(offers.find(offerId).orElseThrow()), receipt.id());
    }

    /**
     * rejectOffer by the recipient tutor, cancelOffer by the parent (TX06). Only a PENDING offer at the
     * revision of If-Match, before its deadline, ends; a final one stays as it is (no silent reversal).
     */
    public Receipted<Offer> respond(Actor actor, Response response, UUID offerId, IdempotencyKey key,
            WritePrecondition.Expected expected, String reasonCode) {
        requireRole(actor, response.role);
        // Before the receipt, so a refused body leaves nothing.
        if (!response.reasons.contains(reasonCode)) {
            throw invalid("reasonCode", "Lý do này không dùng được cho thao tác này.");
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("offerId", offerId.toString());
        payload.put("reasonCode", reasonCode);
        payload.put("precondition", expected.version());
        try {
            return transactions.execute(status ->
                    respondInTransaction(actor, response, offerId, key, expected, reasonCode, payload));
        } catch (DataAccessException e) {
            if (ResourceLocks.timedOut(e)) {
                throw ResourceLocks.busy();
            }
            throw e;
        }
    }

    private Receipted<Offer> respondInTransaction(Actor actor, Response response, UUID offerId, IdempotencyKey key,
            WritePrecondition.Expected expected, String reasonCode, Map<String, Object> payload) {
        locks.limitWait();
        Receipt receipt = receipts.begin(actor.accountId(), response.command, key.value(), payload);
        // AC-UC06-01: only the recipient tutor or the parent of the child; anyone else learns nothing (INV-06).
        // Checked before the lock too, so a stranger never waits on someone else's offer.
        // Who the parties are, not whether their accounts are ACTIVE: that is the check under lock below (#246).
        offers.find(offerId).filter(o -> isParty(actor, o)).orElseThrow(OfferService::offerNotFound);
        OfferRepository.Row offer = offers.lock(offerId).orElseThrow(OfferService::offerNotFound);
        // INV-01 (Codex, #235): checked again once the offer is held, under FOR SHARE, so an account locked
        // while this waited, on the receipt or on the offer, is refused, and one locked from now on waits for
        // this answer. Offer, then child, then account: the order TX05 takes them in. The caller is a party
        // (checked above), so a refusal here means their account is no longer ACTIVE: 403 as in TX05 (#246,
        // Q2 of #19); a non-party never gets this far and stays 404 (INV-06).
        if (!lockAccess(actor, offer)) {
            throw accessUnavailable();
        }
        if (receipt.replay()) {
            // INV-22: after the check under lock above (Codex, #235 round 2). The offer this command ended is
            // final, so as it is now it is what the command answered.
            return new Receipted<>(view(offers.find(receipt.resultId()).orElseThrow()), receipt.id());
        }
        if (offer.revision() != expected.version()) {
            throw WritePrecondition.stale();
        }
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if ("EXPIRED".equals(offer.state()) || ("PENDING".equals(offer.state()) && !offer.expiresAt().isAfter(now))) {
            throw new ApiException(HttpStatus.CONFLICT, "OFFER_EXPIRED", "Đề nghị đã hết hạn.");
        }
        if (!"PENDING".equals(offer.state())) {
            throw new ApiException(HttpStatus.CONFLICT, "OFFER_NOT_PENDING",
                    "Đề nghị đã kết thúc nên không đổi được nữa.");
        }
        offers.conclude(offerId, response.state, reasonCode, now);
        // Read by the notifications of TB-21 after commit; ids only (INV-63).
        outbox.publish("OFFER", offerId, response.event, Map.of("offerId", offerId), response.event + ":" + offerId);
        receipts.succeed(receipt.id(), RESULT_TYPE, offerId);
        return new Receipted<>(view(offers.find(offerId).orElseThrow()), receipt.id());
    }

    public Offer get(Actor actor, UUID offerId) {
        requireParticipant(actor);
        return transactions.execute(status -> {
            OfferRepository.Row row = offers.find(offerId).filter(o -> mayRead(actor, o))
                    .orElseThrow(OfferService::offerNotFound);
            return view(row);
        });
    }

    /** A parent's offers for all their children, or a tutor's received offers, newest first. */
    public Page<Offer> list(Actor actor, String cursor, Integer limit) {
        requireParticipant(actor);
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        return transactions.execute(status -> {
            List<OfferRepository.Row> rows = actor.role() == Actor.Role.TUTOR
                    ? offers.listByTutor(actor.accountId(), after, size + 1)
                    : offers.listByStudents(parties.ownStudentIds(actor.accountId()), after, size + 1);
            Page<OfferRepository.Row> page = Page.of(rows, size, row -> new Cursor(row.sentAt(), row.id()));
            return new Page<>(views(page.items()), page.nextCursor());
        });
    }

    /** Q1: one PENDING offer past its deadline becomes EXPIRED, with the event TB-21 tells the parent from. */
    void expire(UUID offerId, Instant now) {
        if (offers.expire(offerId, now)) {
            outbox.publish("OFFER", offerId, "OFFER_EXPIRED", Map.of("offerId", offerId), "OFFER_EXPIRED:" + offerId);
        }
    }

    /**
     * What sendOffer answered: the stored terms, which never change, as the new PENDING offer at revision 1
     * with no reason and no class. A send always answers that, since its deadline is still ahead.
     */
    private static Offer asSent(Offer offer) {
        return new Offer(offer.id(), offer.needId(), offer.needVersionId(), 1, "PENDING", offer.tutorId(),
                offer.goalSnapshot(), offer.durationMinutes(), offer.frequencyPer7Days(), offer.cycleStartDate(),
                offer.rateVnd60(), offer.priceVndSession(), offer.schedule(), offer.sentAt(), offer.expiresAt(), null,
                null, offer.location(), offer.travelBufferMinutes());
    }

    private boolean lockAccess(Actor actor, OfferRepository.Row offer) {
        return actor.role() == Actor.Role.TUTOR
                ? offer.tutorId().equals(actor.accountId()) && parties.lockActiveTutor(actor.accountId())
                : parties.lockOwnStudent(actor.accountId(), offer.studentId());
    }

    /** The recipient tutor or the parent of the child, whatever the state of their account. */
    private boolean isParty(Actor actor, OfferRepository.Row offer) {
        return actor.role() == Actor.Role.TUTOR
                ? offer.tutorId().equals(actor.accountId())
                : parties.parentOf(offer.studentId()).filter(actor.accountId()::equals).isPresent();
    }

    private boolean mayRead(Actor actor, OfferRepository.Row offer) {
        return actor.role() == Actor.Role.TUTOR
                ? offer.tutorId().equals(actor.accountId())
                : parties.isOwnStudent(actor.accountId(), offer.studentId());
    }

    private Offer view(OfferRepository.Row row) {
        return views(List.of(row)).getFirst();
    }

    private List<Offer> views(List<OfferRepository.Row> rows) {
        List<UUID> offerIds = rows.stream().map(OfferRepository.Row::id).toList();
        Map<UUID, List<Interval>> sessions = offers.sessions(offerIds);
        Map<UUID, UUID> classes = offers.classes(offerIds);
        var buffers = rows.stream().filter(r -> "IN_PERSON".equals(r.teachingMode()) && r.travelBufferMinutes() == null)
                .map(OfferRepository.Row::tutorId).distinct().collect(java.util.stream.Collectors.toMap(
                        id -> id, travel::currentBuffer));
        Instant now = clock.instant();
        return rows.stream().map(row -> {
            // Q1: past its deadline a PENDING offer is EXPIRED to everyone, before the job writes it.
            boolean overdue = "PENDING".equals(row.state()) && !row.expiresAt().isAfter(now);
            return new Offer(row.id(), row.needId(), row.needVersionId(), row.revision(),
                    overdue ? "EXPIRED" : row.state(), row.tutorId(), row.goalSnapshot(), row.durationMinutes(),
                    row.frequency(), row.cycleStartDate(), row.rateVnd60(), row.priceVndSession(),
                    sessions.getOrDefault(row.id(), List.of()).stream()
                            .map(s -> new MatchingRunService.Window(s.start(), s.end())).toList(),
                    row.sentAt(), row.expiresAt(), overdue ? EXPIRED_REASON : row.reasonCode(),
                    classes.get(row.id()), new TeachingLocation(
                            row.teachingMode(), row.wardCode(), row.wardName()),
                    "IN_PERSON".equals(row.teachingMode()) ? row.travelBufferMinutes() != null ? row.travelBufferMinutes() : buffers.getOrDefault(row.tutorId(),30) : null);
        }).toList();
    }

    private static void requireRole(Actor actor, Actor.Role role) {
        if (actor.role() != role) {
            throw accessUnavailable();
        }
    }

    private static void requireParticipant(Actor actor) {
        if (actor.role() != Actor.Role.PARENT && actor.role() != Actor.Role.TUTOR) {
            throw accessUnavailable();
        }
    }

    private static ApiException accessUnavailable() {
        return new ApiException(HttpStatus.FORBIDDEN, "ACCESS_UNAVAILABLE",
                "Tài khoản không thể thực hiện thao tác này.");
    }

    private static ApiException needNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NEED_NOT_FOUND", "Không tìm thấy nhu cầu học.");
    }

    private static ApiException runNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "MATCHING_RUN_NOT_FOUND", "Không tìm thấy kết quả gợi ý.");
    }

    static ApiException offerNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "OFFER_NOT_FOUND", "Không tìm thấy đề nghị.");
    }

    private static ApiException needVersionChanged() {
        return new ApiException(HttpStatus.CONFLICT, "NEED_VERSION_CHANGED",
                "Nhu cầu đã có bản mới từ lúc bạn tìm. Hãy tìm lại từ bản đang hiệu lực.");
    }

    private static ApiException termsChanged() {
        return new ApiException(HttpStatus.CONFLICT, "OFFER_TERMS_CHANGED",
                "Giá, hồ sơ hoặc lịch của gia sư đã đổi từ lúc bạn tìm. Hãy tìm lại trước khi gửi.");
    }

    private static ApiException alreadyPending() {
        return new ApiException(HttpStatus.CONFLICT, "OFFER_ALREADY_PENDING",
                "Bạn đã có một đề nghị đang chờ gia sư này trả lời.");
    }

    private static ApiException notFromRun(String field, String message) {
        return invalid(field, message);
    }

    private static ApiException invalid(String field, String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", "Dữ liệu chưa hợp lệ.",
                List.of(new FieldProblem(field, message)));
    }

    private static String sqlState(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                return sql.getSQLState();
            }
        }
        return null;
    }
}
