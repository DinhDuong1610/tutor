package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

class FunnelEventsHttpTest extends ClassCommandHttpSupport {

    @Test void UC13_funnel_matching_offer_class_events_are_atomic_pseudonymous_and_replay_safe() throws Exception {
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a -> sessions().as(a),this::newActor);
        var scenario=fx.scenario(); var parent=scenario.parent(); var need=scenario.need();
        String input=OfferHttpFixture.input(need,scenario.candidate()),key=UUID.randomUUID().toString();
        UUID offer=OfferHttpFixture.id(fx.send(parent,need.id(),key,"\"2\"",input).andExpect(status().isCreated()));
        fx.send(parent,need.id(),key,"\"2\"",input).andExpect(status().isCreated());
        String acceptKey=UUID.randomUUID().toString();
        UUID classId=accept.accept(scenario.candidate().tutor().id(),offer,1,acceptKey).id();
        accept.accept(scenario.candidate().tutor().id(),offer,1,acceptKey);
        for(var event:java.util.Map.of("evaluation.matching.completed",scenario.candidate().runId(),"evaluation.offer.sent",offer,"evaluation.class.created",classId).entrySet()) {
            var payloads=jdbc.sql("select payload::text from outbox_events where event_type=? and aggregate_id=?")
                    .params(event.getKey(),event.getValue()).query(String.class).list();
            assertThat(payloads).hasSize(1);
            assertThat(payloads.getFirst()).contains("actorPseudonym","subjectPseudonym","objectVersion","flowVersion","outcomeCode","occurredAt")
                    .doesNotContain(parent.accountId().toString(),need.studentId().toString(),OfferHttpFixture.GOAL,OfferHttpFixture.DESCRIPTION);
        }
        String matchingKey=jdbc.sql("select idempotency_key from command_receipts where result_id=?").param(scenario.candidate().runId()).query(String.class).single();
        command(parent,"/api/v1/needs/"+need.id()+"/matching-runs",matchingKey,"\"2\"",
                "{\"mode\":\"B\",\"needVersionId\":\""+need.versionId()+"\",\"fallbackExplicitlyChosen\":true}").andExpect(status().isAccepted());
        assertThat(count("select count(*) from outbox_events where event_type='evaluation.matching.completed' and aggregate_id=?",scenario.candidate().runId())).isEqualTo(1);
        int before=count("select count(*) from outbox_events where event_type like 'evaluation.%'");
        fx.send(newActor(Actor.Role.PARENT),need.id(),UUID.randomUUID().toString(),"\"2\"",input).andExpect(status().isNotFound());
        assertThat(count("select count(*) from outbox_events where event_type like 'evaluation.%'")).isEqualTo(before);
    }
}
