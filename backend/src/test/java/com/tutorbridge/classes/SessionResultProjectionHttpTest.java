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

class SessionResultProjectionHttpTest extends ClassCommandHttpSupport {

    private OutboxQueue.ClaimedEvent event(Made m, UUID classId, String state, Instant at) {
        UUID event=UUID.randomUUID();
        String payload="{\"sessionId\":\"%s\",\"classId\":\"%s\",\"resultState\":\"%s\",\"occurredAt\":\"%s\"}"
                .formatted(m.sessionId(),classId,state,at);
        tx.executeWithoutResult(st -> new com.tutorbridge.platform.api.Outbox(jdbc).publish("SESSION",m.sessionId(),"session.result.classes",
                java.util.Map.of("sessionId",m.sessionId(),"classId",classId,"resultState",state,"occurredAt",at),"test:"+event));
        return jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where dedupe_key=?")
                .param("test:"+event).query(OutboxQueue.ClaimedEvent.class).single();
    }
    private void project(OutboxQueue.ClaimedEvent e) throws Exception { handlers.stream().filter(h -> h.eventType().equals("session.result.classes")).findFirst().orElseThrow().handle(e); }
    @Test void K13_projection_is_idempotent_ordered_scoped_and_returned_in_both_reads() throws Exception {
        Made m=made(); Instant now=Instant.parse("2026-12-13T01:00:00Z");
        var latest=event(m,m.classId(),"COMPLETED",now.plusSeconds(2)); project(latest); project(latest);
        project(event(m,m.classId(),"AWAITING_PARENT",now));
        project(event(m,UUID.randomUUID(),"DISPUTED",now.plusSeconds(4)));
        read(m.parent(),"/api/v1/classes/"+m.classId()+"/sessions").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].resultState").value("COMPLETED"));
        read(m.tutor(),"/api/v1/me/classes").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].nextSession.resultState").value("COMPLETED"));
        read(newActor(Actor.Role.PARENT),"/api/v1/classes/"+m.classId()+"/sessions").andExpect(status().isNotFound());
        assertThat(count("select count(*) from lesson_sessions where id=? and revision=1 and state='SCHEDULED'",m.sessionId())).isEqualTo(1);
    }
    @Test void K13_cancellation_wins_over_late_learning_event_and_new_sessions_start_upcoming() throws Exception {
        Made m=made();
        read(m.parent(),"/api/v1/classes/"+m.classId()+"/sessions").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].resultState").value("UPCOMING"));
        command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"H?y\"}").andExpect(status().isOk());
        project(event(m,m.classId(),"COMPLETED",Instant.parse("2099-01-01T00:00:00Z")));
        read(m.tutor(),"/api/v1/classes/"+m.classId()+"/sessions").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].resultState").value("CANCELLED"));
    }
}
