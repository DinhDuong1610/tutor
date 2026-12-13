package com.tutorbridge.learning.internal;

import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.sql.Timestamp;
import java.time.Instant;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.util.IdGenerator;
import tools.jackson.databind.ObjectMapper;

/** Explicit subscriptions for the published matching-v1 and planning-v1 envelopes. */
@Configuration(proxyBeanMethods=false)
class EvaluationEvents {
    private final JdbcClient jdbc;
    private final ObjectMapper json;
    private final IdGenerator ids;
    EvaluationEvents(JdbcClient jdbc,ObjectMapper json,IdGenerator ids) { this.jdbc=jdbc; this.json=json; this.ids=ids; }
    @Bean OutboxHandler needConfirmedEvaluation() { return handler("evaluation.need.confirmed","matching-v1"); }
    @Bean OutboxHandler matchingCompletedEvaluation() { return handler("evaluation.matching.completed","matching-v1"); }
    @Bean OutboxHandler offerSentEvaluation() { return handler("evaluation.offer.sent","matching-v1"); }
    @Bean OutboxHandler classCreatedEvaluation() { return handler("evaluation.class.created","matching-v1"); }
    @Bean OutboxHandler planDraftEvaluation() { return handler("evaluation.plan.draft.created","planning-v1"); }
    @Bean OutboxHandler planApprovedEvaluation() { return handler("evaluation.plan.approved","planning-v1"); }
    private OutboxHandler handler(String type,String flow) {
        return new OutboxHandler() {
            @Override public String eventType() { return type; }
            @Override public void handle(ClaimedEvent event) {
                var p=json.readTree(event.payload());
                if (!flow.equals(p.required("flowVersion").asString())) throw new IllegalArgumentException("Unsupported evaluation flow version");
                jdbc.sql("""
                        insert into evaluation_events(id,outbox_event_id,event_type,actor_pseudonym,subject_pseudonym,
                            flow_version,object_version,outcome_code,occurred_at) values (?,?,?,?,?,?,?,?,?)
                        on conflict(outbox_event_id,event_type) do nothing
                        """).params(ids.generateId(),event.id(),type,p.required("actorPseudonym").asString(),
                                p.required("subjectPseudonym").asString(),flow,p.required("objectVersion").asString(),
                                p.required("outcomeCode").asString(),Timestamp.from(Instant.parse(p.required("occurredAt").asString()))).update();
            }
        };
    }
}
