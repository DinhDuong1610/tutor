package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** K13: learning owns results; delivery order must not overwrite a newer projection. */
@Component
class SessionResultProjection implements OutboxHandler {
    private final JdbcClient jdbc;
    private final ObjectMapper json;

    SessionResultProjection(JdbcClient jdbc, ObjectMapper json) { this.jdbc = jdbc; this.json = json; }

    @Override public String eventType() { return "session.result.classes"; }

    @Override public void handle(ClaimedEvent event) {
        var p = json.readTree(event.payload());
        UUID session = UUID.fromString(p.path("sessionId").asString());
        UUID classroom = UUID.fromString(p.path("classId").asString());
        String state = p.path("resultState").asString();
        Instant at = Instant.parse(p.path("occurredAt").asString());
        if (!Set.of("UPCOMING", "AWAITING_TUTOR", "AWAITING_PARENT", "DISPUTED", "COMPLETED", "ABSENT", "CANCELLED").contains(state)) {
            throw new IllegalArgumentException("Invalid session result state");
        }
        jdbc.sql("""
                update lesson_sessions set result_state=?, result_occurred_at=?
                where id=? and class_id=? and state<>'CANCELLED'
                  and (result_occurred_at is null or result_occurred_at<?)
                """).params(state, Timestamp.from(at), session, classroom, Timestamp.from(at)).update();
    }
}
