package com.tutorbridge.classes.internal;

import org.springframework.beans.factory.ObjectProvider;
import com.tutorbridge.classes.api.NeedEmbeddingTasks;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ApiException.FieldProblem;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.CommandReceipts.Receipt;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/**
 * UC04 learning needs for the owning parent (TB-16, FR-04): listNeeds, createNeedDraft, getNeed,
 * updateNeedDraft (part 1), confirmNeed (part 2, Q5). Decisions of Đính on #16 (17/11/2026): the schedule is the child's
 * calendar, not windows in the body (Q1); one unconfirmed version per need, edited in place (Q2); the
 * body replaces the whole draft (Q3); at most one need per child that is not CLOSED (Q4).
 *
 * <p>Locks in INV-16 order, matching TX05 ({@link AcceptOfferService} locks the need row, then the
 * resource locks):
 * <ul>
 *   <li>create: receipt, then the child's resource lock {@code STUDENT:<id>} (no need row exists yet
 *       to queue two creates on), then the owner and the open-need check, then the insert;</li>
 *   <li>update: receipt, then the need row FOR UPDATE, then the owner, the revision and the write. No
 *       resource lock: a draft does not touch the calendar.</li>
 *   <li>confirm: receipt, then the need row FOR UPDATE, then the owner, the revision and the draft,
 *       then the child's resource lock (after the row, as TX05 takes it), then the effective calendar
 *       and the slots of each block, then the write.</li>
 * </ul>
 * The write and the receipt result commit together (INV-21). No outside I/O inside (INV-18).
 *
 * <p>A child or a need that is not the caller's own, or does not exist, answers the same 404 (INV-06).
 */
@Service
public class NeedService {

    /**
     * The {@code NeedDraftInput} fields; null is empty (Q3) and left out of the answer, since the
     * contract types allow no null there. Windows are refused, never kept (Q1).
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Draft(String goal, Integer budgetVndSession, Integer durationMinutes, Integer frequencyPer7Days,
            LocalDate cycleStartDate, String teachingMode, String wardCode, List<String> learningGoals, String curriculum,
            List<String> teachingStyles, String tutorGenderRequired, boolean criminalRecordRequired) {
        public Draft(String goal, Integer budgetVndSession, Integer durationMinutes, Integer frequencyPer7Days,
                LocalDate cycleStartDate) {
            this(goal, budgetVndSession, durationMinutes, frequencyPer7Days, cycleStartDate,
                    "ONLINE", null, List.of(), null, List.of(), null, false);
        }
        public Draft {
            teachingMode = teachingMode == null ? "ONLINE" : teachingMode;
            learningGoals = learningGoals == null ? List.of() : List.copyOf(learningGoals);
            teachingStyles = teachingStyles == null ? List.of() : List.copyOf(teachingStyles);
        }
    }

    /** The {@code Need} schema of the contract. */
    public record Need(UUID id, UUID studentId, long revision, UUID versionId, String status, Draft draft,
            UUID studentCalendarId) {}

    static final int GOAL_MIN = 20;
    static final int GOAL_MAX = 2000;
    /** cycleStartDate from today to today + 28 in Vietnam (TX01–TX02). */
    static final int START_WITHIN_DAYS = 28;
    /** A cycle is 4 blocks of 7 days (offers hold 4 * frequency sessions, V2). */
    static final int BLOCKS = 4;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM");
    static final Set<Integer> DURATIONS = Set.of(60, 90, 120);
    static final String CREATE = "CREATE_NEED_DRAFT";
    static final String UPDATE = "UPDATE_NEED_DRAFT";
    static final String CONFIRM = "CONFIRM_NEED";
    static final String RESULT_TYPE = "NEED";

    private final AdminDivisions divisions;
    private final ObjectProvider<NeedEmbeddingTasks> embeddings;
    private final NeedRepository needs;
    private final ResourceLocks locks;
    private final Parties parties;
    private final CommandReceipts receipts;
    private final TransactionOperations transactions;
    private final Clock clock;
    private final IdGenerator ids;
    private final FunnelEvents evaluation;

    NeedService(NeedRepository needs, ResourceLocks locks, Parties parties, CommandReceipts receipts,
            TransactionOperations transactions, Clock clock, IdGenerator ids, FunnelEvents evaluation, AdminDivisions divisions,
            ObjectProvider<NeedEmbeddingTasks> embeddings) {
        this.divisions = divisions;
        this.embeddings = embeddings;
        this.needs = needs;
        this.locks = locks;
        this.parties = parties;
        this.receipts = receipts;
        this.transactions = transactions;
        this.clock = clock;
        this.ids = ids;
        this.evaluation=evaluation;
    }

    public Page<Need> list(Actor actor, UUID studentId, String cursor, Integer limit) {
        requireParentRole(actor);
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        if (!parties.isOwnStudent(actor.accountId(), studentId)) {
            throw studentNotFound();
        }
        Page<NeedRepository.Row> rows = Page.of(needs.listByStudent(studentId, after, size + 1), size,
                row -> new Cursor(row.createdAt(), row.id()));
        return new Page<>(rows.items().stream().map(NeedService::need).toList(), rows.nextCursor());
    }

    public Need get(Actor actor, UUID needId) {
        requireParentRole(actor);
        NeedRepository.Row row = needs.find(needId).orElseThrow(NeedService::notFound);
        if (!parties.isOwnStudent(actor.accountId(), row.studentId())) {
            throw notFound();
        }
        return need(row);
    }

    public Receipted<Need> create(Actor actor, UUID studentId, IdempotencyKey key, Draft draft,
            boolean hasWindows) {
        requireParentRole(actor);
        validate(draft, hasWindows);
        Map<String, Object> payload = payload(draft);
        payload.put("studentId", studentId.toString());
        return transactions.execute(status -> {
            Receipt receipt = receipts.begin(actor.accountId(), CREATE, key.value(), payload);
            locks.lock(ResourceLocks.student(studentId));
            if (!parties.isOwnStudent(actor.accountId(), studentId)) {
                throw studentNotFound();
            }
            if (receipt.replay()) {
                // INV-22: the owner is checked again above; the answer is that need as it is now.
                return new Receipted<>(needs.find(receipt.resultId()).map(NeedService::need)
                        .orElseThrow(NeedService::notFound), receipt.id());
            }
            if (needs.hasOpenNeed(studentId)) {
                throw alreadyOpen();
            }
            UUID needId = ids.generateId();
            UUID versionId = ids.generateId();
            needs.insert(needId, versionId, studentId, row(draft), clock.instant());
            receipts.succeed(receipt.id(), RESULT_TYPE, needId);
            return new Receipted<>(new Need(needId, studentId, 1, versionId, "DRAFT", draft, null), receipt.id());
        });
    }

    public Receipted<Need> update(Actor actor, UUID needId, IdempotencyKey key, WritePrecondition.Expected expected,
            Draft draft, boolean hasWindows) {
        requireParentRole(actor);
        validate(draft, hasWindows);
        Map<String, Object> payload = payload(draft);
        payload.put("needId", needId.toString());
        payload.put("precondition", expected.version());
        return transactions.execute(status -> {
            Receipt receipt = receipts.begin(actor.accountId(), UPDATE, key.value(), payload);
            NeedRepository.Row current = needs.lock(needId).orElseThrow(NeedService::notFound);
            if (!parties.isOwnStudent(actor.accountId(), current.studentId())) {
                throw notFound();
            }
            if (receipt.replay()) {
                // INV-22: the owner is checked again above; the answer is that need as it is now.
                return new Receipted<>(need(current), receipt.id());
            }
            if (current.revision() != expected.version()) {
                throw WritePrecondition.stale();
            }
            long revision = current.revision() + 1;
            UUID versionId = current.versionId();
            switch (current.status()) {
                case "CLOSED" -> throw closed();
                case "DRAFT" -> needs.updateDraftVersion(versionId, row(draft));
                default -> {
                    // CONFIRMED: the confirmed version stays as it was (UC04); a new one becomes current (Q2).
                    versionId = ids.generateId();
                    needs.insertVersion(versionId, needId, current.version() + 1, row(draft));
                }
            }
            needs.markDraft(needId, versionId, revision);
            receipts.succeed(receipt.id(), RESULT_TYPE, needId);
            return new Receipted<>(new Need(needId, current.studentId(), revision, versionId, "DRAFT", draft, null),
                    receipt.id());
        });
    }

    /**
     * confirmNeed (TX02, part 2). After the receipt, the need row and the owner, a new command is held to
     * today's date (a replay answers what was written, INV-20, as #152 learned across midnight). Then the
     * child's resource lock, taken after the need row as TX05 does (INV-16), so the calendar cannot be
     * replaced between this check and the commit; then the effective calendar and every 7-day block.
     */
    public Receipted<Need> confirm(Actor actor, UUID needId, IdempotencyKey key,
            WritePrecondition.Expected expected) {
        requireParentRole(actor);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("needId", needId.toString());
        payload.put("precondition", expected.version());
        return transactions.execute(status -> {
            Receipt receipt = receipts.begin(actor.accountId(), CONFIRM, key.value(), payload);
            NeedRepository.Row current = needs.lock(needId).orElseThrow(NeedService::notFound);
            if (!parties.isOwnStudent(actor.accountId(), current.studentId())) {
                throw notFound();
            }
            if (receipt.replay()) {
                // INV-22: the owner is checked again above; the answer is that need as it is now.
                return new Receipted<>(need(current), receipt.id());
            }
            if (current.revision() != expected.version()) {
                throw WritePrecondition.stale();
            }
            switch (current.status()) {
                case "CLOSED" -> throw closed();
                case "CONFIRMED" -> throw alreadyConfirmed();
                default -> { }
            }
            NeedRepository.Draft draft = current.draft();
            LocalDate today = LocalDate.now(clock.withZone(CalendarService.VIETNAM));
            requireComplete(draft, today);
            if (!"ONLINE".equals(draft.teachingMode()) && !divisions.isWard(draft.wardCode())) {
                throw invalid(List.of(new FieldProblem("wardCode", "Cần chọn xã, phường hợp lệ để học trực tiếp.")));
            }

            locks.lock(ResourceLocks.student(current.studentId()));
            UUID calendarId = needs.effectiveStudentCalendar(current.studentId())
                    .orElseThrow(() -> invalid(List.of(new FieldProblem("studentCalendar",
                            "Con chưa có lịch rảnh. Hãy thêm lịch rảnh trước khi xác nhận nhu cầu."))));
            requireEnoughSlots(calendarId, draft, clock.instant());

            long revision = current.revision() + 1;
            divisions.bindActiveCatalog();
            needs.confirm(needId, current.versionId(), calendarId, clock.instant(), revision);
            // M3 integration seam: enqueue is transactional, identifiers only, no external I/O.
            embeddings.ifAvailable(tasks -> tasks.enqueueNeed(current.versionId()));
            evaluation.publish("need.confirmed",actor.accountId(),needId,current.versionId(),Long.toString(revision),"CONFIRMED");
            receipts.succeed(receipt.id(), RESULT_TYPE, needId);
            return new Receipted<>(new Need(needId, current.studentId(), revision, current.versionId(), "CONFIRMED",
                    need(current).draft(), calendarId), receipt.id());
        });
    }

    /** Q5 of #16, the parts that need no calendar: every hard field, a 20–2000 goal, a start in today..+28. */
    static void requireComplete(NeedRepository.Draft draft, LocalDate today) {
        List<FieldProblem> problems = new ArrayList<>();
        String goal = draft.goal() == null ? "" : draft.goal().strip();
        int length = goal.codePointCount(0, goal.length());
        if (length < GOAL_MIN || length > GOAL_MAX) {
            problems.add(new FieldProblem("goal", "Mục tiêu cần từ 20 đến 2000 ký tự."));
        }
        if (draft.budgetVndSession() == null) {
            problems.add(new FieldProblem("budgetVndSession", "Cần nhập ngân sách mỗi buổi."));
        }
        if (draft.durationMinutes() == null) {
            problems.add(new FieldProblem("durationMinutes", "Cần chọn thời lượng mỗi buổi."));
        }
        if (draft.frequencyPer7Days() == null) {
            problems.add(new FieldProblem("frequencyPer7Days", "Cần chọn số buổi mỗi 7 ngày."));
        }
        LocalDate start = draft.cycleStartDate();
        if (start == null || start.isBefore(today) || start.isAfter(today.plusDays(START_WITHIN_DAYS))) {
            problems.add(new FieldProblem("cycleStartDate", "Ngày bắt đầu cần từ hôm nay đến 28 ngày tới."));
        }
        if (!problems.isEmpty()) {
            throw invalid(problems);
        }
    }

    /**
     * Q5 of #16: each of the 4 blocks of 7 days from cycleStartDate (Vietnam midnights) holds at least
     * frequencyPer7Days slots of durationMinutes that do not overlap, after {@code now}, in free time.
     * The free intervals are disjoint, so the most slots one block holds is the sum of
     * floor(length / duration) over its clipped intervals.
     */
    private void requireEnoughSlots(UUID calendarId, NeedRepository.Draft draft, Instant now) {
        LocalDate start = draft.cycleStartDate();
        Instant cycleStart = start.atStartOfDay(CalendarService.VIETNAM).toInstant();
        Instant cycleEnd = start.plusDays(7L * BLOCKS).atStartOfDay(CalendarService.VIETNAM).toInstant();
        List<NeedRepository.Interval> free = needs.freeTime(calendarId, cycleStart, cycleEnd);
        long slotSeconds = draft.durationMinutes() * 60L;
        List<FieldProblem> problems = new ArrayList<>();
        for (int block = 0; block < BLOCKS; block++) {
            LocalDate first = start.plusDays(7L * block);
            Instant from = max(first.atStartOfDay(CalendarService.VIETNAM).toInstant(), now);
            Instant to = first.plusDays(7).atStartOfDay(CalendarService.VIETNAM).toInstant();
            long slots = 0;
            for (NeedRepository.Interval interval : free) {
                Instant lo = max(interval.start(), from);
                Instant hi = interval.end().isBefore(to) ? interval.end() : to;
                if (hi.isAfter(lo)) {
                    slots += Duration.between(lo, hi).toSeconds() / slotSeconds;
                }
            }
            if (slots < draft.frequencyPer7Days()) {
                problems.add(new FieldProblem("schedule.blocks[" + block + "]",
                        "Từ %s đến %s chỉ có %d/%d khoảng rảnh %d phút.".formatted(DAY.format(first),
                                DAY.format(first.plusDays(6)), slots, draft.frequencyPer7Days(),
                                draft.durationMinutes())));
            }
        }
        if (!problems.isEmpty()) {
            throw invalid(problems);
        }
    }

    private static Instant max(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }

    private static ApiException invalid(List<FieldProblem> problems) {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", "Dữ liệu chưa hợp lệ.",
                problems);
    }

    /** INV-20: everything the command depends on, windows excluded since a non-empty array is refused. */
    private static Map<String, Object> payload(Draft draft) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("goal", draft.goal());
        payload.put("budgetVndSession", draft.budgetVndSession());
        payload.put("durationMinutes", draft.durationMinutes());
        payload.put("frequencyPer7Days", draft.frequencyPer7Days());
        payload.put("cycleStartDate", draft.cycleStartDate() == null ? null : draft.cycleStartDate().toString());
        if (!"ONLINE".equals(draft.teachingMode()) || draft.wardCode() != null
                || !draft.learningGoals().isEmpty() || draft.curriculum() != null
                || !draft.teachingStyles().isEmpty() || draft.tutorGenderRequired() != null
                || draft.criminalRecordRequired()) {
            payload.put("teachingMode", draft.teachingMode());
            payload.put("wardCode", draft.wardCode());
            payload.put("learningGoals", draft.learningGoals());
            payload.put("curriculum", draft.curriculum());
            payload.put("teachingStyles", draft.teachingStyles());
            payload.put("tutorGenderRequired", draft.tutorGenderRequired());
            payload.put("criminalRecordRequired", draft.criminalRecordRequired());
        }
        return payload;
    }

    /**
     * The draft's own limits (NeedDraftInput, V1 checks). Whether a draft is complete is checked by
     * confirmNeed, not here: an empty draft is a valid draft (Q3). Only the body is read, so a replay
     * meets the same result. Checked before the receipt, so a bad body leaves nothing.
     */
    void validate(Draft draft, boolean hasWindows) {
        List<FieldProblem> problems = new ArrayList<>();
        if (draft.goal() != null && draft.goal().codePointCount(0, draft.goal().length()) > GOAL_MAX) {
            problems.add(new FieldProblem("goal", "Mục tiêu tối đa 2000 ký tự."));
        }
        if (draft.budgetVndSession() != null && draft.budgetVndSession() < 1) {
            problems.add(new FieldProblem("budgetVndSession", "Ngân sách mỗi buổi phải là số nguyên dương."));
        }
        if (draft.durationMinutes() != null && !DURATIONS.contains(draft.durationMinutes())) {
            problems.add(new FieldProblem("durationMinutes", "Thời lượng chỉ nhận 60, 90 hoặc 120 phút."));
        }
        if (draft.frequencyPer7Days() != null && (draft.frequencyPer7Days() < 1 || draft.frequencyPer7Days() > 3)) {
            problems.add(new FieldProblem("frequencyPer7Days", "Số buổi mỗi 7 ngày từ 1 đến 3."));
        }
        if (!Set.of("ONLINE","IN_PERSON","BOTH").contains(draft.teachingMode())) {
            problems.add(new FieldProblem("teachingMode", "Hình thức học không hợp lệ."));
        }
        if (draft.wardCode() != null && !divisions.isWard(draft.wardCode())) {
            problems.add(new FieldProblem("wardCode", "Xã, phường không hợp lệ."));
        }
        if (draft.learningGoals().size()>3 || new java.util.HashSet<>(draft.learningGoals()).size()!=draft.learningGoals().size()
                || !Set.of("FOUNDATION","CONSOLIDATE","ADVANCED","GIFTED_EXAM","GRADE10_ENTRANCE").containsAll(draft.learningGoals())) {
            problems.add(new FieldProblem("learningGoals", "Chọn tối đa 3 mục tiêu khác nhau trong danh sách."));
        }
        if (draft.teachingStyles().size()>3 || new java.util.HashSet<>(draft.teachingStyles()).size()!=draft.teachingStyles().size()
                || !Set.of("PATIENT_EXPLAINING","PRACTICE_FOCUSED","ENCOURAGING","STRUCTURED_STRICT","INTERACTIVE").containsAll(draft.teachingStyles())) {
            problems.add(new FieldProblem("teachingStyles", "Chọn tối đa 3 phong cách khác nhau trong danh sách."));
        }
        if (draft.curriculum()!=null && !Set.of("KET_NOI_TRI_THUC","CHAN_TROI_SANG_TAO","CANH_DIEU","INTERNATIONAL").contains(draft.curriculum())) {
            problems.add(new FieldProblem("curriculum", "Bộ sách không hợp lệ."));
        }
        if (draft.tutorGenderRequired()!=null && !Set.of("FEMALE","MALE").contains(draft.tutorGenderRequired())) {
            problems.add(new FieldProblem("tutorGenderRequired", "Giới tính yêu cầu không hợp lệ."));
        }
        if (hasWindows) {
            problems.add(new FieldProblem("availableWindows",
                    "Lịch của nhu cầu lấy từ lịch rảnh của con, không gửi kèm khoảng thời gian."));
        }
        if (!problems.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", "Dữ liệu chưa hợp lệ.",
                    problems);
        }
    }

    private static NeedRepository.Draft row(Draft draft) {
        return new NeedRepository.Draft(draft.goal(), draft.budgetVndSession(), draft.durationMinutes(),
                draft.frequencyPer7Days(), draft.cycleStartDate(), draft.teachingMode(), draft.wardCode(),
                draft.learningGoals(), draft.curriculum(), draft.teachingStyles(), draft.tutorGenderRequired(),
                draft.criminalRecordRequired());
    }

    private static Need need(NeedRepository.Row row) {
        NeedRepository.Draft d = row.draft();
        return new Need(row.id(), row.studentId(), row.revision(), row.versionId(), row.status(),
                new Draft(d.goal(), d.budgetVndSession(), d.durationMinutes(), d.frequencyPer7Days(),
                        d.cycleStartDate(), d.teachingMode(), d.wardCode(), d.learningGoals(), d.curriculum(),
                        d.teachingStyles(), d.tutorGenderRequired(), d.criminalRecordRequired()),
                row.studentCalendarId());
    }

    private static void requireParentRole(Actor actor) {
        if (actor.role() != Actor.Role.PARENT) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ACCESS_UNAVAILABLE",
                    "Tài khoản không thể thực hiện thao tác này.");
        }
    }

    private static ApiException studentNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "STUDENT_NOT_FOUND", "Không tìm thấy hồ sơ học sinh.");
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NEED_NOT_FOUND", "Không tìm thấy nhu cầu học.");
    }

    private static ApiException alreadyOpen() {
        return new ApiException(HttpStatus.CONFLICT, "NEED_ALREADY_OPEN",
                "Con đã có một nhu cầu đang mở. Hãy sửa nhu cầu đó thay vì tạo mới.");
    }

    private static ApiException alreadyConfirmed() {
        return new ApiException(HttpStatus.CONFLICT, "NEED_ALREADY_CONFIRMED",
                "Nhu cầu đã được xác nhận. Sửa nhu cầu sẽ tạo bản nháp mới.");
    }

    private static ApiException closed() {
        return new ApiException(HttpStatus.CONFLICT, "NEED_CLOSED", "Nhu cầu đã đóng nên không sửa được.");
    }
}
