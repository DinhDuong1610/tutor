package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

abstract class LessonLogTestSupport extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    Actor parent;
    Actor tutor;
    UUID classId;
    UUID session;
    static final String INPUT = """
            {"reportedAttendance":"PRESENT","actualDuring":{"start":"2026-01-01T01:00:00Z",
            "end":"2026-01-01T02:00:00Z"},"taughtContent":"Nội dung thử",
            "professionalFeedback":"Nhận xét thử","nextPlan":"Kế hoạch thử"}
            """;

    @BeforeEach void setUp() {
        var f = new OfferFixture(jdbc, tx);
        var n = f.need(f.student());
        var t = f.tutor();
        classId = accept.accept(t.id(), f.offer(n, t), 1, key()).id();
        parent = new Actor(n.student().parentId(), Actor.Role.PARENT, UUID.randomUUID());
        tutor = new Actor(t.id(), Actor.Role.TUTOR, UUID.randomUUID());
        session = jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        jdbc.sql("update classes set status='ACTIVE' where id=?").param(classId).update();
        jdbc.sql("update lesson_sessions set during=tstzrange(now()-interval '2 hours',now()-interval '30 minutes','[)') where id=?")
                .param(session).update();
    }

    static String key() { return UUID.randomUUID().toString(); }
    ResultActions request(Actor actor, MockHttpServletRequestBuilder request) throws Exception {
        if (actor != null) request.with(sessions().as(actor));
        return mvc.perform(request).andExpect(Contract.matches());
    }
    ResultActions create(Actor actor, String k, String body) throws Exception {
        return request(actor, post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("Idempotency-Key",k).header("If-None-Match","*")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
    String draft() throws Exception {
        return JsonPath.read(create(tutor,key(),INPUT).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(),"$.id");
    }
    ResultActions publish(String id, long revision, String k) throws Exception {
        return request(tutor, post("/api/v1/sessions/"+session+"/lesson-log/publication")
                .header("Idempotency-Key",k).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content("{\"logVersionId\":\""+id+"\",\"professionalReviewConfirmed\":true}"));
    }
    ResultActions respond(Actor actor, String id, long revision, String k, String decision) throws Exception {
        return request(actor, post("/api/v1/sessions/"+session+"/attendance-decisions")
                .header("Idempotency-Key",k).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content("{\"logVersionId\":\""+id+"\",\"decision\":\""+decision+"\",\"note\":\"Ghi chú thử\"}"));
    }

}
