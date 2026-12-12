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

class ClassLifecycleHttpTest extends ClassCommandHttpSupport {
    @Test void AC_UC08_02_cancel_is_atomic_replayable_and_notifies_once() throws Exception {
        Made m=made(); UUID pending=proposed(m,m.tutor(),m.start().plusSeconds(7200));
        String path="/api/v1/sessions/"+m.sessionId()+"/cancel", key=UUID.randomUUID().toString();
        String body="{\"reason\":\"Synthetic family reason\"}";
        command(m.parent(),path,key,"\"1\"",body).andExpect(status().isOk())
                .andExpect(jsonPath("$.scheduleState").value("CANCELLED")).andExpect(jsonPath("$.resultState").value("CANCELLED"));
        command(m.parent(),path,key,"\"1\"",body).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        command(m.parent(),path,key,"\"1\"","{\"reason\":\"Different\"}").andExpect(status().isConflict());
        command(m.tutor(),path,UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isPreconditionFailed());
        command(m.tutor(),path,UUID.randomUUID().toString(),"\"2\"",body).andExpect(status().isConflict());
        assertThat(count("select count(*) from resource_bookings where session_id=? and active",m.sessionId())).isZero();
        assertThat(count("select count(*) from schedule_change_requests where id=? and state='NOT_APPLICABLE'",pending)).isEqualTo(1);
        assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type='SESSION_CANCELLED'",m.sessionId())).isEqualTo(1);
        deliver("SESSION_CANCELLED",m.sessionId());
        assertThat(count("select count(*) from notifications where target_id=? and recipient_id=?",m.sessionId(),m.tutor().accountId())).isEqualTo(1);
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(m.parent().accountId()).update();
        command(m.parent(),path,key,"\"1\"",body).andExpect(status().isNotFound());
    }

    @Test void AC_UC08_03_end_preserves_started_sessions_and_publishes_each_consumer_once() throws Exception {
        Made m=made(); UUID pending=proposed(m,m.parent(),m.start().plusSeconds(7200));
        jdbc.sql("update lesson_sessions set during=tstzrange(now()-interval '90 minutes',now(),'[)') where id=?").param(m.sessionId()).update();
        String path="/api/v1/classes/"+m.classId()+"/end",key=UUID.randomUUID().toString(),body="{\"reason\":\"Synthetic end reason\"}";
        int future=count("select count(*) from lesson_sessions where class_id=? and lower(during)>now()",m.classId());
        String result=command(m.tutor(),path,key,"\"1\"",body).andExpect(status().isOk())
                .andExpect(jsonPath("$.cancelledFutureSessions").value(future)).andExpect(jsonPath("$.aiAllowed").value(false))
                .andReturn().getResponse().getContentAsString();
        command(m.tutor(),path,key,"\"1\"",body).andExpect(status().isOk()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().json(result));
        assertThat(count("select count(*) from lesson_sessions where id=? and state='SCHEDULED' and revision=1",m.sessionId())).isEqualTo(1);
        assertThat(count("select count(*) from resource_bookings b join lesson_sessions s on s.id=b.session_id where s.class_id=? and b.active",m.classId())).isEqualTo(2);
        assertThat(count("select count(*) from schedule_change_requests where id=? and state='NOT_APPLICABLE'",pending)).isEqualTo(1);
        for(String type:List.of("CLASS_ENDED","class.ended.learning","class.ended.materials"))
            assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type=?",m.classId(),type)).isEqualTo(1);
        deliver("CLASS_ENDED",m.classId());
        assertThat(count("select count(*) from notifications where target_id=? and template_code='CLASS_ENDED'",m.classId())).isEqualTo(1);
        propose(m,m.parent(),UUID.randomUUID().toString(),input(m,"RESCHEDULE",m.start().plusSeconds(7200))).andExpect(status().isConflict());
        command(m.parent(),"/api/v1/classes/"+m.classId()+"/goal-versions",UUID.randomUUID().toString(),"\"2\"",
                "{\"goal\":\"Synthetic algebra goal for the following term\"}").andExpect(status().isConflict());
    }

    @Test void AC_UC08_02_03_authorization_preconditions_errors_create_no_events() throws Exception {
        Made m=made();
        for(String path:List.of("/api/v1/sessions/"+m.sessionId()+"/cancel","/api/v1/classes/"+m.classId()+"/end")) {
            String body="{\"reason\":\"Stop lessons\"}";
            int before=count("select count(*) from outbox_events");
            command(null,path,UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isUnauthorized());
            for(Actor.Role role:List.of(Actor.Role.PARENT,Actor.Role.TUTOR))
                command(newActor(role),path,UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isNotFound());
            for(Actor.Role role:List.of(Actor.Role.STUDENT,Actor.Role.ADMIN))
                command(newActor(role),path,UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isForbidden());
            command(m.parent(),path,UUID.randomUUID().toString(),"\"99\"",body).andExpect(status().isPreconditionFailed());
            command(m.parent(),path,null,"\"1\"",body).andExpect(status().isBadRequest());
            command(m.parent(),path,UUID.randomUUID().toString(),null,body).andExpect(status().isPreconditionRequired());
            command(m.parent(),path,UUID.randomUUID().toString(),"\"1\"","{\"reason\":\" \"}").andExpect(status().isUnprocessableContent());
            assertThat(count("select count(*) from outbox_events")).isEqualTo(before);
        }
    }

    @Test void AC_UC08_02_started_session_cannot_be_cancelled() throws Exception {
        Made m=made();
        jdbc.sql("update lesson_sessions set during=tstzrange(now()-interval '1 minute',now()+interval '89 minutes','[)') where id=?").param(m.sessionId()).update();
        command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Busy\"}")
                .andExpect(status().isConflict());
        assertThat(count("select count(*) from resource_bookings where session_id=? and active",m.sessionId())).isEqualTo(2);
    }

    @Test void AC_UC08_03_failure_on_last_future_session_rolls_back_entire_end_command() throws Exception {
        Made m=made();
        UUID last=jdbc.sql("select id from lesson_sessions where class_id=? order by id desc limit 1").param(m.classId()).query(UUID.class).single();
        jdbc.sql("update lesson_sessions set revision=9223372036854775807 where id=?").param(last).update();
        try {
            command(m.parent(),"/api/v1/classes/"+m.classId()+"/end",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Stop lessons\"}")
                    .andExpect(status().isInternalServerError());
            assertThat(count("select count(*) from lesson_sessions where class_id=? and state='CANCELLED'",m.classId())).isZero();
            assertThat(count("select count(*) from classes where id=? and status='WAITING' and revision=1",m.classId())).isEqualTo(1);
            assertThat(count("select count(*) from class_end_records where class_id=?",m.classId())).isZero();
            assertThat(count("select count(*) from command_receipts where actor_id=? and command_type='END_CLASS'",m.parent().accountId())).isZero();
            assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type like 'class.ended.%'",m.classId())).isZero();
        } finally { jdbc.sql("update lesson_sessions set revision=1 where id=?").param(last).update(); }
    }
}
