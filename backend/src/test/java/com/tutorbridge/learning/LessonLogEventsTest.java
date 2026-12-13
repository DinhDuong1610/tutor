package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import com.tutorbridge.platform.internal.OutboxDispatcher;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class LessonLogEventsTest extends LessonLogTestSupport {
    @Autowired List<OutboxHandler> handlers;
    @Autowired OutboxQueue queue;

    @Test void AC_UC13_04_confirm_dispute_replay_and_dispatch_deduplicate_without_private_text() throws Exception {
        String id=draft();
        String publication=key();
        publish(id,1,publication).andExpect(status().isOk());
        publish(id,1,publication).andExpect(status().isOk());
        String response=key();
        respond(parent,id,2,response,"AGREE").andExpect(status().isOk());
        respond(parent,id,2,response,"AGREE").andExpect(status().isOk());
        respond(parent,id,2,key(),"DISPUTE").andExpect(status().isPreconditionFailed());
        assertThat(events("session.result.classes")).hasSize(2);
        assertThat(events("lesson-log.confirmed.materials")).hasSize(1);
        respond(parent,id,3,key(),"DISPUTE").andExpect(status().isOk());
        assertThat(events("session.result.classes")).hasSize(3);
        assertThat(events("evaluation.session.confirmed")).hasSize(1);
        assertThat(events("evaluation.session.disputed")).hasSize(1);
        new OutboxDispatcher(queue,handlers,1000,Duration.ofMinutes(1)).dispatchOnce();
        for (String type:List.of("evaluation.session.confirmed","evaluation.session.disputed")) {
            var event=events(type).getFirst();
            handlers.stream().filter(h->h.eventType().equals(type)).findFirst().orElseThrow().handle(event);
            assertThat(jdbc.sql("select count(*) from evaluation_events where outbox_event_id=?").param(event.id()).query(Integer.class).single()).isEqualTo(1);
            assertThat(event.payload()).doesNotContain("Nội dung thử","Nhận xét thử","Ghi chú thử",parent.accountId().toString());
        }
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and recipient_id=?").params(UUID.fromString(id),parent.accountId()).query(Integer.class).single()).isEqualTo(1);
        var result=events("session.result.classes").getLast();
        assertThat(JsonPath.<Integer>read(result.payload(),"$.headRevision")).isEqualTo(4);
        assertThat(JsonPath.<String>read(result.payload(),"$.resultState")).isEqualTo("DISPUTED");
        var confirmed=events("evaluation.session.confirmed").getFirst();
        jdbc.sql("delete from outbox_events where id=?").param(confirmed.id()).update();
        handlers.stream().filter(h->h.eventType().equals(confirmed.eventType())).findFirst().orElseThrow().handle(confirmed);
        assertThat(jdbc.sql("select count(*) from evaluation_events where outbox_event_id=?").param(confirmed.id()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void INV_63_K1_summary_redacts_student_name_and_truncates_unicode_at_500_characters() throws Exception {
        jdbc.sql("update students set display_name='Bé Kiểm Thử' where id=(select student_id from classes where id=?)").param(classId).update();
        String content="Bé Kiểm Thử: " + "x".repeat(470) + "😀".repeat(30);
        String input=INPUT.replace("Nội dung thử",content);
        String id=JsonPath.read(create(tutor,key(),input).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        publish(id,1,key()).andExpect(status().isOk());
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk());
        var event=events("lesson-log.confirmed.materials").getFirst();
        String summary=JsonPath.read(event.payload(),"$.summary");
        assertThat(summary).doesNotContain("Bé","Kiểm","Thử");
        assertThat(summary.codePointCount(0,summary.length())).isEqualTo(500);
        assertThat(JsonPath.<String>read(event.payload(),"$.sessionId")).isEqualTo(session.toString());
        assertThat(JsonPath.<String>read(event.payload(),"$.classId")).isEqualTo(classId.toString());
        assertThat(JsonPath.<String>read(event.payload(),"$.logVersionId")).isEqualTo(id);
        assertThat(JsonPath.<String>read(event.payload(),"$.confirmedAt")).isNotBlank();
    }

    @Test void INV_21_61_errors_and_ended_class_create_no_events() throws Exception {
        String id=draft();
        publish(id,99,key()).andExpect(status().isPreconditionFailed());
        assertThat(events("session.result.classes")).isEmpty();
        publish(id,1,key()).andExpect(status().isOk());
        respond(newActor(Actor.Role.PARENT),id,2,key(),"AGREE").andExpect(status().isNotFound());
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        respond(parent,id,2,key(),"AGREE").andExpect(status().isConflict());
        assertThat(events("session.result.classes")).hasSize(1);
        assertThat(events("lesson-log.confirmed.materials")).isEmpty();
        assertThat(events("evaluation.session.confirmed")).isEmpty();
        assertThat(events("lesson-log.withdrawn.materials")).isEmpty();
    }

    @Test void INV_53_absence_emits_result_and_evaluation_without_ai_summary() throws Exception {
        String input="""
                {"reportedAttendance":"ABSENT","taughtContent":"Vắng", "professionalFeedback":"Không học","nextPlan":"Học sau"}
                """;
        String id=JsonPath.read(create(tutor,key(),input).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        publish(id,1,key()).andExpect(status().isOk());
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk());
        assertThat(JsonPath.<String>read(events("session.result.classes").getLast().payload(),"$.resultState")).isEqualTo("ABSENT");
        assertThat(JsonPath.<String>read(events("evaluation.session.confirmed").getFirst().payload(),"$.outcomeCode")).isEqualTo("ABSENT");
        assertThat(events("lesson-log.confirmed.materials")).isEmpty();
    }

    @Test void AC_UC09_03_new_publication_withdraws_previous_version_once_and_errors_do_not() throws Exception {
        String old=draft();
        publish(old,1,key()).andExpect(status().isOk());
        respond(parent,old,2,key(),"AGREE").andExpect(status().isOk());
        String next=JsonPath.read(request(tutor,post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("Idempotency-Key",key()).header("If-Match","\"3\"")
                .contentType(MediaType.APPLICATION_JSON).content(INPUT)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(),"$.id");
        publish(next,2,key()).andExpect(status().isPreconditionFailed());
        assertThat(events("lesson-log.withdrawn.materials")).isEmpty();
        String k=key();
        publish(next,3,k).andExpect(status().isOk());
        publish(next,3,k).andExpect(status().isOk());
        var withdrawn=events("lesson-log.withdrawn.materials");
        assertThat(withdrawn).hasSize(1);
        assertThat(JsonPath.<String>read(withdrawn.getFirst().payload(),"$.logVersionId")).isEqualTo(old);
        assertThat(JsonPath.<java.util.Map<String,Object>>read(withdrawn.getFirst().payload(),"$")).containsOnlyKeys("sessionId","logVersionId","occurredAt");
        String dispute=key();
        respond(parent,next,4,dispute,"DISPUTE").andExpect(status().isOk());
        respond(parent,next,4,dispute,"DISPUTE").andExpect(status().isOk());
        assertThat(events("lesson-log.withdrawn.materials")).hasSize(2);
    }

    List<ClaimedEvent> events(String type) {
        return jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where event_type=? and payload->>'sessionId'=? order by (payload->>'headRevision')::bigint,id")
                .params(type,session.toString()).query(ClaimedEvent.class).list();
    }
}
