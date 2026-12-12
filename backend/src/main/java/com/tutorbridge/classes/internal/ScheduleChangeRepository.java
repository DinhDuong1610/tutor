package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.Cursor;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class ScheduleChangeRepository {
    record Agreement(UUID id, UUID studentId, UUID tutorId, String status, int durationMinutes) {}
    record Session(UUID id, long revision, String state, Instant start, Instant end) {}
    record Request(UUID id, UUID classId, UUID originalSessionId, String kind, long revision,
            UUID proposerId, long expectedSessionRevision, Instant start, Instant end, String reason,
            String state, Instant createdAt, Instant expiresAt, UUID resultSessionId, String failureCode) {
        ScheduleChangeService.ChangeRequest view() {
            return new ScheduleChangeService.ChangeRequest(id, classId, originalSessionId, kind, revision,
                    proposerId, new MatchingRunService.Window(start, end), reason, state, expiresAt,
                    resultSessionId, failureCode);
        }
        ScheduleChangeService.ChangeRequest viewAt(Instant now) {
            if (!"PENDING".equals(state) || expiresAt.isAfter(now)) return view();
            return new ScheduleChangeService.ChangeRequest(id, classId, originalSessionId, kind, revision,
                    proposerId, new MatchingRunService.Window(start, end), reason, "EXPIRED", expiresAt,
                    resultSessionId, "REQUEST_EXPIRED");
        }
    }

    private static final String SELECT = """
            select id, class_id, original_session_id, kind, revision, proposer_id, expected_session_revision,
                   lower(proposed_during) as start, upper(proposed_during) as end, reason, state,
                   created_at, expires_at, result_session_id, failure_code from schedule_change_requests
            """;
    private final JdbcClient jdbc;

    ScheduleChangeRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    Optional<Agreement> agreement(UUID id, boolean lock) {
        return jdbc.sql("select id, student_id, tutor_id, status, duration_minutes from classes where id = ?"
                + (lock ? " for update" : "")).param(id).query(Agreement.class).optional();
    }

    Optional<Session> session(UUID classId, UUID id, boolean lock) {
        return jdbc.sql("""
                select id, revision, state, lower(during) as start, upper(during) as end
                from lesson_sessions where class_id = ? and id = ?
                """ + (lock ? " for update" : "")).params(classId, id).query(Session.class).optional();
    }

    Optional<Request> find(UUID id, boolean lock) {
        return jdbc.sql(SELECT + " where id = ?" + (lock ? " for update" : ""))
                .param(id).query(Request.class).optional();
    }

    List<Request> list(UUID classId, Cursor after, int limit) {
        return jdbc.sql(SELECT + """
                 where class_id = :classId and (cast(:at as timestamptz) is null
                     or (created_at, id) < (cast(:at as timestamptz), cast(:id as uuid)))
                 order by created_at desc, id desc limit :limit
                """).param("classId", classId).param("at", after == null ? null : Timestamp.from(after.at()))
                .param("id", after == null ? null : after.id()).param("limit", limit).query(Request.class).list();
    }

    Instant now() { return jdbc.sql("select clock_timestamp()").query(Instant.class).single(); }
}
