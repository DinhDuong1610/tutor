package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods=false)
class PlanningLogEvents {
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    PlanningLogEvents(JdbcClient jdbc,ObjectMapper json) { this.jdbc=jdbc; this.json=json; }
    @Bean OutboxHandler planningLogConfirmed() { return handler(false); }
    @Bean OutboxHandler planningLogWithdrawn() { return handler(true); }
    private OutboxHandler handler(boolean withdrawn) {
        return new OutboxHandler() {
            @Override public String eventType() { return "lesson-log."+(withdrawn?"withdrawn":"confirmed")+".materials"; }
            @Override public void handle(ClaimedEvent event) {
                var p=json.readTree(event.payload());
                UUID log=UUID.fromString(p.required("logVersionId").asString());
                UUID session=UUID.fromString(p.required("sessionId").asString());
                if(withdrawn) {
                    var at=OffsetDateTime.ofInstant(Instant.parse(p.required("occurredAt").asString()),ZoneOffset.UTC);
                    jdbc.sql("""
                            insert into planning_log_projections(log_version_id,session_id,withdrawn_at) values (?,?,?)
                            on conflict(log_version_id) do update set withdrawn_at=greatest(planning_log_projections.withdrawn_at,excluded.withdrawn_at)
                            """).params(log,session,at).update();
                } else {
                    var at=OffsetDateTime.ofInstant(Instant.parse(p.required("confirmedAt").asString()),ZoneOffset.UTC);
                    String summary=p.required("summary").asString();
                    if(summary.codePointCount(0,summary.length())>5000) throw new IllegalArgumentException("Summary too long");
                    jdbc.sql("""
                            insert into planning_log_projections(log_version_id,session_id,class_id,summary,confirmed_at)
                            values (?,?,?,?,?) on conflict(log_version_id) do update
                            set class_id=excluded.class_id,summary=excluded.summary,confirmed_at=excluded.confirmed_at
                            where planning_log_projections.confirmed_at is null or planning_log_projections.confirmed_at<excluded.confirmed_at
                            """).params(log,session,UUID.fromString(p.required("classId").asString()),summary,at).update();
                }
            }
        };
    }
}
