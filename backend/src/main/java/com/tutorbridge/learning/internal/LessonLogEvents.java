package com.tutorbridge.learning.internal;

import com.tutorbridge.classes.api.ClassAccess.SessionInfo;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.learning.api.LessonLogData.*;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.util.IdGenerator;
import tools.jackson.databind.ObjectMapper;

/** K1/K13 and UC13 events are committed with the attendance command, never on replay. */
@Configuration(proxyBeanMethods=false)
class LessonLogEvents {
    private final Outbox outbox;
    private final Parties parties;
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final IdGenerator ids;

    LessonLogEvents(Outbox outbox, Parties parties, JdbcClient jdbc, ObjectMapper json, IdGenerator ids) {
        this.outbox=outbox; this.parties=parties; this.jdbc=jdbc; this.json=json; this.ids=ids;
    }

    void result(SessionInfo scope, UUID log, long revision, ResultState result, Instant at) {
        result(scope,log,revision,result.name(),at,"session-result:"+scope.sessionId()+":"+revision);
    }
    void result(SessionInfo scope, UUID log, long revision, String result, Instant at, String dedupe) {
        // S3 orders by occurredAt. Keep it strictly monotonic even with a fixed/coarse clock.
        Instant emittedAt=jdbc.sql("""
                update lesson_log_heads set result_replayed=true,result_event_at=greatest(cast(? as timestamptz),
                    result_event_at + interval '1 microsecond') where session_id=? returning result_event_at
                """).params(java.sql.Timestamp.from(at),scope.sessionId()).query(java.sql.Timestamp.class).single().toInstant();
        var payload=new java.util.LinkedHashMap<String,Object>();
        payload.put("sessionId",scope.sessionId()); payload.put("classId",scope.classroom().classId());
        payload.put("logVersionId",log); payload.put("headRevision",revision);
        payload.put("resultState",result); payload.put("occurredAt",emittedAt);
        outbox.publish("SESSION",scope.sessionId(),"session.result.classes",payload, dedupe);
    }

    void withdrawn(UUID session, UUID log, long revision, Instant at) {
        outbox.publish("SESSION",session,"lesson-log.withdrawn.materials",Map.of(
                "sessionId",session,"logVersionId",log,"occurredAt",at),
                "lesson-log-withdrawn:"+session+":"+revision);
    }

    void attendance(SessionInfo scope, Version log, Actor actor, AttendanceDecision decision, long revision) {
        String type=decision.decision()==Decision.DISPUTE ? "evaluation.session.disputed" : "evaluation.session.confirmed";
        outbox.publish("SESSION",scope.sessionId(),type,Map.of(
                "sessionId",scope.sessionId(),"headRevision",revision,
                "actorPseudonym",pseudonym("actor",actor.accountId()),
                "subjectPseudonym",pseudonym("session",scope.sessionId()),
                "flowVersion","session-attendance-v1","objectVersion",log.id()+":"+decision.decisionRevision(),
                "outcomeCode",decision.resultState().name(),"occurredAt",decision.decidedAt()),
                type+":"+decision.id());
        if (decision.resultState()==ResultState.COMPLETED) {
            String name=parties.studentDisplayNames(List.of(scope.classroom().studentId()))
                    .get(scope.classroom().studentId());
            // Without the profile we cannot safely remove the child's name. Fail the command closed.
            if (name==null || name.isBlank()) throw new IllegalStateException("student display name unavailable");
            outbox.publish("SESSION",scope.sessionId(),"lesson-log.confirmed.materials",Map.of(
                    "sessionId",scope.sessionId(),"classId",scope.classroom().classId(),"logVersionId",log.id(),
                    "headRevision",revision,"confirmedAt",decision.decidedAt(),"summary",summary(log.taughtContent(),name)),
                    "lesson-log-confirmed:"+decision.id());
        }
    }

    private static String summary(String content, String name) {
        String safe=content;
        for (String word:name.strip().split("\\s+")) {
            safe=Pattern.compile("(?<![\\p{L}\\p{N}])"+Pattern.quote(word)+"(?![\\p{L}\\p{N}])",
                    Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE).matcher(safe).replaceAll("[ẩn]");
        }
        return safe.substring(0,safe.offsetByCodePoints(0,Math.min(500,safe.codePointCount(0,safe.length()))));
    }

    private static String pseudonym(String kind, UUID id) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest((kind+":"+id).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    @Bean OutboxHandler attendanceConfirmedEvaluation() { return handler("evaluation.session.confirmed"); }
    @Bean OutboxHandler attendanceDisputedEvaluation() { return handler("evaluation.session.disputed"); }

    private OutboxHandler handler(String type) {
        return new OutboxHandler() {
            @Override public String eventType() { return type; }
            @Override public void handle(ClaimedEvent event) {
                var payload=json.readTree(event.payload());
                jdbc.sql("""
                        insert into evaluation_events(id,outbox_event_id,event_type,actor_pseudonym,subject_pseudonym,
                            flow_version,object_version,outcome_code,occurred_at)
                        values (?,?,?,?,?,?,?,?,?) on conflict(outbox_event_id,event_type) do nothing
                        """).params(ids.generateId(),event.id(),type,
                                payload.required("actorPseudonym").asString(),payload.required("subjectPseudonym").asString(),
                                payload.required("flowVersion").asString(),payload.required("objectVersion").asString(),
                                payload.required("outcomeCode").asString(),
                                OffsetDateTime.ofInstant(Instant.parse(payload.required("occurredAt").asString()),ZoneOffset.UTC)).update();
            }
        };
    }
}
