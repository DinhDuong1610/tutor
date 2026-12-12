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

abstract class ClassCommandHttpSupport extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired List<OutboxHandler> handlers;
    record Made(UUID classId, UUID sessionId, Actor parent, Actor tutor, Instant start) {}

    protected Made made() {
        OfferFixture f = new OfferFixture(jdbc, tx);
        var need = f.need(f.student());
        var tutor = f.tutor();
        UUID offer = f.offer(need, tutor);
        UUID classId = accept.accept(tutor.id(), offer, 1, UUID.randomUUID().toString()).id();
        UUID session = jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        Instant start = jdbc.sql("select lower(during) from lesson_sessions where id=?").param(session).query(Instant.class).single();
        return new Made(classId, session, new Actor(need.student().parentId(), Actor.Role.PARENT, UUID.randomUUID()),
                new Actor(tutor.id(), Actor.Role.TUTOR, UUID.randomUUID()), start);
    }

    protected String input(Made m, String kind, Instant start) {
        return """
                {"kind":"%s","originalSessionId":"%s","originalSessionRevision":1,
                 "proposedDuring":{"start":"%s","end":"%s"},"reason":"Đổi giờ học"}
                """.formatted(kind, m.sessionId(), start, start.plusSeconds(5400));
    }

    protected ResultActions command(Actor actor, String path, String key, String version, String body) throws Exception {
        MockHttpServletRequestBuilder r = post(path).contentType(MediaType.APPLICATION_JSON).content(body);
        if (actor != null) r.with(sessions().as(actor));
        if (key != null) r.header("Idempotency-Key", key);
        if (version != null) r.header("If-Match", version);
        return mvc.perform(r).andExpect(Contract.matches());
    }
    protected ResultActions propose(Made m, Actor actor, String key, String body) throws Exception {
        return command(actor, "/api/v1/classes/"+m.classId()+"/schedule-change-requests", key, "\"1\"", body);
    }
    protected UUID proposed(Made m, Actor actor, Instant start) throws Exception {
        return UUID.fromString(JsonPath.read(propose(m, actor, UUID.randomUUID().toString(), input(m,"RESCHEDULE",start))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
    }
    protected ResultActions respond(Actor actor, UUID id, String action, String key, String version) throws Exception {
        return command(actor,"/api/v1/schedule-change-requests/"+id+"/"+action,key,version,
                action.equals("accept") ? "{\"acceptUnchanged\":true}" : "{\"reason\":\"Bận việc\"}");
    }
    protected ResultActions read(Actor actor, String path) throws Exception {
        var r=get(path);
        if (actor != null) r.with(sessions().as(actor));
        return mvc.perform(r).andExpect(Contract.matches());
    }
    protected int count(String sql, Object... params) { return jdbc.sql(sql).params(params).query(Integer.class).single(); }


    protected void deliver(String type, UUID id) throws Exception {
        var events=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where event_type=? and aggregate_id=?")
                .params(type,id).query(OutboxQueue.ClaimedEvent.class).list();
        var h=handlers.stream().filter(x -> x.eventType().equals(type)).findFirst().orElseThrow();
        for(var e:events) { h.handle(e); h.handle(e); }
    }
}
