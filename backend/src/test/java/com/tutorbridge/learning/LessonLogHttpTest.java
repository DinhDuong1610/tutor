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

class LessonLogHttpTest extends LessonLogTestSupport {
    @Test void AC_UC09_01_02_03_main_flow_revision_history_and_reconfirmation() throws Exception {
        String id = draft();
        request(parent,get("/api/v1/lesson-log-versions/"+id)).andExpect(status().isNotFound());
        request(tutor,patch("/api/v1/lesson-log-versions/"+id).header("Idempotency-Key",key())
                .header("If-Match","\"1\"").contentType(MediaType.APPLICATION_JSON).content(INPUT))
                .andExpect(status().isOk()).andExpect(header().string("ETag","\"2\""));
        request(tutor,patch("/api/v1/lesson-log-versions/"+id).header("Idempotency-Key",key())
                .header("If-Match","\"1\"").contentType(MediaType.APPLICATION_JSON).content(INPUT))
                .andExpect(status().isPreconditionFailed());
        publish(id,1,key()).andExpect(status().isOk()).andExpect(jsonPath("$.attendanceState").value("PENDING"));
        respond(tutor,id,2,key(),"AGREE").andExpect(status().isForbidden());
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk()).andExpect(jsonPath("$.resultState").value("COMPLETED"));
        request(parent,get("/api/v1/sessions/"+session+"/lesson-log")).andExpect(status().isOk())
                .andExpect(jsonPath("$.eligibleForNewAiContext").value(true)).andExpect(header().string("ETag","\"3\""));
        String next = JsonPath.read(request(tutor,post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("Idempotency-Key",key()).header("If-Match","\"3\"")
                .contentType(MediaType.APPLICATION_JSON).content(INPUT)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(),"$.id");
        publish(next,3,key()).andExpect(status().isOk()).andExpect(jsonPath("$.eligibleForNewAiContext").value(false));
        respond(parent,id,3,key(),"AGREE").andExpect(status().isPreconditionFailed());
        request(parent,get("/api/v1/lesson-log-versions/"+id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.professionalFeedback").value("Nhận xét thử"));
        respond(parent,next,4,key(),"DISPUTE").andExpect(status().isOk()).andExpect(jsonPath("$.resultState").value("DISPUTED"));
    }

    @Test void AC_UC09_02_two_families_outsiders_and_replay_recheck_permission() throws Exception {
        String k=key();
        String id=JsonPath.read(create(tutor,k,INPUT).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        create(tutor,k,INPUT).andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(id));
        create(tutor,k,INPUT.replace("Nội dung thử","Khác")).andExpect(status().isConflict());
        for (Actor outsider : new Actor[]{newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR)}) {
            create(outsider,key(),INPUT).andExpect(outsider.role()==Actor.Role.PARENT ? status().isForbidden() : status().isNotFound());
            request(outsider,get("/api/v1/lesson-log-versions/"+id)).andExpect(status().isNotFound());
        }
        create(parent,key(),INPUT).andExpect(status().isForbidden());
        create(null,key(),INPUT).andExpect(status().isUnauthorized());
        String pub=key();
        publish(id,1,pub).andExpect(status().isOk());
        publish(id,1,pub).andExpect(status().isOk());
        var otherParent=newActor(Actor.Role.PARENT);
        new OfferFixture(jdbc,tx).student(otherParent.accountId());
        request(otherParent,get("/api/v1/sessions/"+session+"/lesson-log")).andExpect(status().isNotFound());
        request(otherParent,get("/api/v1/lesson-log-versions/"+id)).andExpect(status().isNotFound());
        respond(otherParent,id,2,key(),"AGREE").andExpect(status().isNotFound());
        publish(id,1,key()).andExpect(status().isPreconditionFailed());
        String response=key();
        respond(parent,id,2,response,"AGREE").andExpect(status().isOk());
        respond(parent,id,2,response,"AGREE").andExpect(status().isOk());
        assertThat(jdbc.sql("select count(*) from attendance_decisions where log_version_id=?").param(UUID.fromString(id)).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(tutor.accountId()).update();
        create(tutor,k,INPUT).andExpect(status().isNotFound());
    }

    @Test void INV_20_23_missing_headers_and_future_or_cancelled_sessions_do_not_write() throws Exception {
        request(tutor,post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("If-None-Match","*").contentType(MediaType.APPLICATION_JSON).content(INPUT))
                .andExpect(status().isBadRequest());
        request(tutor,post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("Idempotency-Key",key()).contentType(MediaType.APPLICATION_JSON).content(INPUT))
                .andExpect(status().isPreconditionRequired());
        jdbc.sql("update lesson_sessions set during=tstzrange(now()+interval '1 day',now()+interval '1 day 90 minutes','[)') where id=?")
                .param(session).update();
        create(tutor,key(),INPUT).andExpect(status().isConflict());
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(session).update();
        create(tutor,key(),INPUT).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from lesson_log_versions where session_id=?").param(session).query(Integer.class).single()).isZero();
    }
}
