package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.internal.ScheduleChangeRepository.Agreement;
import com.tutorbridge.classes.internal.ScheduleChangeRepository.Request;
import com.tutorbridge.classes.internal.ScheduleChangeRepository.Session;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Outbox;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** TX17/TX18. The session trigger owns both bookings; its exclusion failure rolls back this whole command. */
@Service
public class ScheduleChangeService {
    static final String RESULT_TYPE = "SCHEDULE_CHANGE";
    public record Input(String kind, UUID originalSessionId, MatchingRunService.Window proposedDuring,
            String reason, long originalSessionRevision) {}
    public record ChangeRequest(UUID id, UUID classId, UUID originalSessionId, String kind, long revision,
            UUID proposerId, MatchingRunService.Window proposedDuring, String reason, String state,
            Instant expiresAt, UUID resultSessionId, String failureCode) {}
    public enum Response { ACCEPT, REJECT, CANCEL }

    private final ScheduleChangeRepository requests;
    private final JdbcClient jdbc;
    private final TransactionOperations tx;
    private final Parties parties;
    private final ResourceLocks locks;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final IdGenerator ids;
    private final TravelSchedules travel;

    ScheduleChangeService(ScheduleChangeRepository requests, JdbcClient jdbc, TransactionOperations tx,
            Parties parties, ResourceLocks locks, CommandReceipts receipts, Outbox outbox, IdGenerator ids, TravelSchedules travel) {
        this.requests = requests;
        this.jdbc = jdbc;
        this.tx = tx;
        this.parties = parties;
        this.locks = locks;
        this.receipts = receipts;
        this.outbox = outbox;
        this.ids = ids;
        this.travel = travel;
    }

    public ChangeRequest get(Actor actor, UUID id) {
        return tx.execute(st -> {
            Request r = find(id);
            authorized(actor, r.classId(), false);
            return r.viewAt(requests.now());
        });
    }

    public boolean mayRead(Actor actor, UUID id) {
        return requests.find(id, false).map(r -> {
            try { authorized(actor, r.classId(), false); return true; }
            catch (ApiException e) { return false; }
        }).orElse(false);
    }

    public Page<ChangeRequest> list(Actor actor, UUID classId, String cursor, Integer limit) {
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        return tx.execute(st -> {
            authorized(actor, classId, false);
            Page<Request> page = Page.of(requests.list(classId, after, size + 1), size,
                    r -> new Cursor(r.createdAt(), r.id()));
            Instant now = requests.now();
            return new Page<>(page.items().stream().map(r -> r.viewAt(now)).toList(), page.nextCursor());
        });
    }

    public Receipted<ChangeRequest> propose(Actor actor, UUID classId, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input) {
        return write(() -> {
            authorized(actor, classId, false);
            var receipt = receipts.begin(actor.accountId(), "PROPOSE_SCHEDULE_CHANGE", key.value(),
                    Map.of("classId", classId, "revision", expected.version(), "input", input));
            Agreement c = authorized(actor, classId, true);
            if (receipt.replay()) {
                lockActor(actor, c);
                return new Receipted<>(get(actor, receipt.resultId()), receipt.id());
            }
            Session s = requests.session(classId, input.originalSessionId(), true).orElseThrow(ScheduleChangeService::notFound);
            locks.lock(ResourceLocks.student(c.studentId()), ResourceLocks.tutor(c.tutorId()));
            lockActor(actor, c);
            active(c);
            if (s.revision() != expected.version() || s.revision() != input.originalSessionRevision()) throw version();
            validOrigin(s, input.kind(), requests.now());
            validateWindow(input.proposedDuring(), c.durationMinutes(), requests.now());
            Instant now = requests.now();
            // An expired request must not monopolize the partial unique index after its TTL.
            List<UUID> expired = jdbc.sql("""
                    update schedule_change_requests set state='EXPIRED', failure_code='REQUEST_EXPIRED',
                        revision=revision+1, responded_at=clock_timestamp()
                    where original_session_id=? and kind=? and proposer_id=? and state='PENDING' and expires_at<=?
                    returning id
                    """).params(s.id(), input.kind(), actor.accountId(), Timestamp.from(now)).query(UUID.class).list();
            for (UUID previous : expired) publish(previous, "EXPIRED", find(previous).revision(), actor.accountId());
            Instant deadline = "MAKEUP".equals(input.kind()) ? input.proposedDuring().start() : s.start();
            Instant expiry = now.plus(Duration.ofHours(48)).isBefore(deadline) ? now.plus(Duration.ofHours(48)) : deadline;
            UUID id = ids.generateId();
            jdbc.sql("""
                    insert into schedule_change_requests(id,class_id,original_session_id,kind,proposer_id,
                        expected_session_revision,proposed_during,reason,state,created_at,expires_at)
                    values (?,?,?,?,?,?,tstzrange(?,?,'[)'),?,'PENDING',?,?)
                    """).params(id, classId, s.id(), input.kind(), actor.accountId(), s.revision(),
                            Timestamp.from(input.proposedDuring().start()), Timestamp.from(input.proposedDuring().end()),
                            input.reason(), Timestamp.from(now), Timestamp.from(expiry)).update();
            publish(id, "PENDING", 1, actor.accountId());
            receipts.succeed(receipt.id(), RESULT_TYPE, id);
            return new Receipted<>(find(id).view(), receipt.id());
        });
    }

    public Receipted<ChangeRequest> respond(Actor actor, UUID id, Response response, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        return write(() -> {
            Request ref = find(id);
            authorized(actor, ref.classId(), false);
            responder(actor, ref, response);
            var receipt = receipts.begin(actor.accountId(), response + "_SCHEDULE_CHANGE", key.value(),
                    Map.of("id", id, "revision", expected.version(), "reason", reason));
            Agreement c = authorized(actor, ref.classId(), true);
            if (receipt.replay()) {
                lockActor(actor, c);
                return new Receipted<>(find(receipt.resultId()).view(), receipt.id());
            }
            Session s = requests.session(c.id(), ref.originalSessionId(), true).orElseThrow(ScheduleChangeService::notFound);
            Request r = requests.find(id, true).orElseThrow(ScheduleChangeService::notFound);
            locks.lock(ResourceLocks.student(c.studentId()), ResourceLocks.tutor(c.tutorId()));
            lockActor(actor, c);
            responder(actor, r, response);
            if (r.revision() != expected.version()) throw version();
            if (!"PENDING".equals(r.state())) throw conflict("REQUEST_NOT_PENDING");
            active(c);
            Instant now = requests.now();
            if (!r.expiresAt().isAfter(now)) throw conflict("REQUEST_EXPIRED");
            UUID result = null;
            String state;
            if (response == Response.ACCEPT) {
                if (s.revision() != r.expectedSessionRevision()) throw version();
                validOrigin(s, r.kind(), now);
                validateWindow(new MatchingRunService.Window(r.start(), r.end()), c.durationMinutes(), now);
                available("STUDENT", c.studentId(), r);
                available("TUTOR", c.tutorId(), r);
                travel.requireClassAvailable(c.id(), c.tutorId(), new MatchingSchedule.Interval(r.start(), r.end()),
                        "RESCHEDULE".equals(r.kind()) ? s.id() : null);
                result = apply(actor, c, s, r, receipt.id());
                state = "APPLIED";
                List<UUID> competing = jdbc.sql("""
                        update schedule_change_requests set state='NOT_APPLICABLE', failure_code='SESSION_CHANGED',
                            revision=revision+1, responded_at=clock_timestamp(), responded_by=?
                        where original_session_id=? and id<>? and state='PENDING' returning id
                        """).params(actor.accountId(), s.id(), id).query(UUID.class).list();
                for (UUID other : competing) {
                    Request ended = find(other);
                    publish(other, "NOT_APPLICABLE", ended.revision(), actor.accountId());
                }
            } else {
                state = response == Response.REJECT ? "REJECTED" : "CANCELLED";
            }
            jdbc.sql("""
                    update schedule_change_requests set state=?, revision=revision+1, responded_by=?,
                        responded_at=clock_timestamp(), result_session_id=? where id=?
                    """).params(state, actor.accountId(), result, id).update();
            // Check after the final statements that may wait: expiry cannot be extended by contention.
            if (!r.expiresAt().isAfter(requests.now())) throw conflict("REQUEST_EXPIRED");
            if (response == Response.ACCEPT) {
                validOrigin(s, r.kind(), requests.now());
                validateWindow(new MatchingRunService.Window(r.start(), r.end()), c.durationMinutes(), requests.now());
            }
            Request saved = find(id);
            publish(id, state, saved.revision(), actor.accountId());
            receipts.succeed(receipt.id(), RESULT_TYPE, id);
            return new Receipted<>(saved.view(), receipt.id());
        });
    }

    private UUID apply(Actor actor, Agreement c, Session s, Request r, UUID commandId) {
        UUID result = s.id();
        if ("MAKEUP".equals(r.kind())) {
            result = ids.generateId();
            jdbc.sql("""
                    insert into lesson_sessions(id,class_id,ordinal,during,state,makeup_for_id)
                    select ?,?,coalesce(max(ordinal),0)+1,tstzrange(?,?,'[)'),'SCHEDULED',?
                    from lesson_sessions where class_id=?
                    """).params(result, c.id(), Timestamp.from(r.start()), Timestamp.from(r.end()), s.id(), c.id()).update();
        } else {
            jdbc.sql("update lesson_sessions set during=tstzrange(?,?,'[)'),revision=revision+1 where id=?")
                    .params(Timestamp.from(r.start()), Timestamp.from(r.end()), s.id()).update();
            jdbc.sql("""
                    insert into session_schedule_history(id,session_id,class_id,request_id,from_revision,to_revision,
                        before_during,after_during,actor_id,reason,occurred_at,command_id)
                    values (?,?,?,?,?,?,tstzrange(?,?,'[)'),tstzrange(?,?,'[)'),?,?,clock_timestamp(),?)
                    """).params(ids.generateId(), s.id(), c.id(), r.id(), s.revision(), s.revision()+1,
                            Timestamp.from(s.start()), Timestamp.from(s.end()), Timestamp.from(r.start()),
                            Timestamp.from(r.end()), actor.accountId(), r.reason(), commandId).update();
        }
        return result;
    }

    private void available(String kind, UUID owner, Request r) {
        boolean available = jdbc.sql("""
                select exists(select 1 from calendars c where owner_kind=? and owner_id=? and effective
                    and coalesce((select range_agg(w.during) from availability_windows w
                        where w.calendar_id=c.id and w.kind<>'BLOCKED') @> tstzrange(?,?,'[)'),false)
                    and not exists(select 1 from availability_windows w where w.calendar_id=c.id
                        and w.kind='BLOCKED' and w.during && tstzrange(?,?,'[)')))
                """).params(kind, owner, Timestamp.from(r.start()), Timestamp.from(r.end()),
                        Timestamp.from(r.start()), Timestamp.from(r.end())).query(Boolean.class).single();
        if (!available) throw conflict("SCHEDULE_CONFLICT");
    }

    private Agreement authorized(Actor actor, UUID classId, boolean lock) {
        if (actor.role() != Actor.Role.PARENT && actor.role() != Actor.Role.TUTOR) throw forbidden();
        Agreement c = requests.agreement(classId, false).orElseThrow(ScheduleChangeService::notFound);
        if (actor.role() == Actor.Role.TUTOR ? !c.tutorId().equals(actor.accountId())
                || !parties.isActiveTutor(actor.accountId()) : !parties.isOwnStudent(actor.accountId(), c.studentId())) throw notFound();
        return lock ? requests.agreement(classId, true).orElseThrow(ScheduleChangeService::notFound) : c;
    }

    private void lockActor(Actor actor, Agreement c) {
        boolean allowed = actor.role() == Actor.Role.PARENT
                ? parties.lockOwnStudent(actor.accountId(), c.studentId()) : parties.lockActiveTutor(actor.accountId());
        if (!allowed) throw forbidden();
    }

    private static void responder(Actor actor, Request r, Response response) {
        if ((response == Response.CANCEL) != r.proposerId().equals(actor.accountId())) throw forbidden();
    }

    private static void active(Agreement c) {
        if (!List.of("WAITING", "ACTIVE").contains(c.status())) throw conflict("CLASS_ENDED");
    }

    private static void validOrigin(Session s, String kind, Instant now) {
        if ("RESCHEDULE".equals(kind)) {
            if (!"SCHEDULED".equals(s.state()) || !s.start().isAfter(now)) throw conflict("SESSION_NOT_FUTURE");
        } else if (!List.of("CANCELLED", "ABSENT").contains(s.state())) throw conflict("MAKEUP_NOT_ALLOWED");
    }

    static void validateWindow(MatchingRunService.Window window, int minutes, Instant now) {
        if (window == null || window.start() == null || window.end() == null || !window.start().isAfter(now)
                || !window.end().equals(window.start().plus(Duration.ofMinutes(minutes)))) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED",
                    "Lịch mới phải ở tương lai và giữ đúng thời lượng đã thỏa thuận.");
        }
    }

    private Request find(UUID id) {
        return requests.find(id, false).orElseThrow(ScheduleChangeService::notFound);
    }

    private void publish(UUID id, String state, long revision, UUID actorId) {
        outbox.publish(RESULT_TYPE, id, "SCHEDULE_CHANGE_" + state,
                Map.of("requestId", id, "revision", revision, "actorId", actorId),
                "SCHEDULE_CHANGE:" + id + ":" + revision);
    }

    private <T> T write(Supplier<T> body) {
        for (int attempt = 1; ; attempt++) {
            try {
                return tx.execute(st -> {
                    locks.limitWait();
                    return body.get();
                });
            } catch (DataAccessException e) {
                String state = sqlState(e);
                if ("23P01".equals(state)) throw conflict("SCHEDULE_CONFLICT");
                if ("23505".equals(state)) throw conflict("REQUEST_CONFLICT");
                if (ResourceLocks.timedOut(e)) throw ResourceLocks.busy();
                if (!"40P01".equals(state) && !"40001".equals(state)) throw e;
                if (attempt == 3) throw ResourceLocks.busy();
            }
        }
    }

    private static String sqlState(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof SQLException sql) return sql.getSQLState();
        }
        return null;
    }
    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "SCHEDULE_CHANGE_NOT_FOUND", "Không tìm thấy đề nghị hoặc buổi học.");
    }

    private static ApiException forbidden() {
        return new ApiException(HttpStatus.FORBIDDEN, "ACCESS_UNAVAILABLE", "Bạn không thể thực hiện thao tác này.");
    }

    private static ApiException version() {
        return new ApiException(HttpStatus.PRECONDITION_FAILED, "VERSION_CONFLICT", "Phiên bản đã thay đổi. Vui lòng tải lại.");
    }

    private static ApiException conflict(String code) {
        return new ApiException(HttpStatus.CONFLICT, code, "Không thể áp dụng đề nghị. Lịch cũ được giữ nguyên.");
    }
}
