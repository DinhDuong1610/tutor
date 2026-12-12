package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.learning.internal.LessonLogNotifications;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

class LessonLogPolicyTest extends LessonLogTestSupport {
    @Autowired ClassAccess access;
    @Autowired LessonLogNotifications notifications;

    @Test void INV_82_class_access_exposes_scope_and_requires_callers_transaction_for_locks() {
        var scope=access.readSession(tutor,session);
        assertThat(scope.classroom().classId()).isEqualTo(classId);
        assertThat(scope.classroom().tutorId()).isEqualTo(tutor.accountId());
        assertThat(scope.plannedStart()).isBefore(scope.plannedEnd());
        assertThat(scope.scheduleState()).isEqualTo("SCHEDULED");
        assertThat(scope.revision()).isEqualTo(1);
        var locked=tx.execute(s->access.lockSession(parent,session));
        assertThat(locked).isEqualTo(scope);
        assertThatThrownBy(()->access.lockSession(parent,session)).isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
        assertThatThrownBy(()->access.readClass(newActor(com.tutorbridge.platform.api.Actor.Role.PARENT),classId))
                .isInstanceOf(ApiException.class);
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        assertThat(Duration.between(Instant.now(),access.readClass(parent,classId).readUntil()).toDays()).isBetween(89L,90L);
    }
    @Test void AC_UC09_01_absence_never_completes_and_silence_only_reminds_once() throws Exception {
        String id=draft();
        publish(id,1,key()).andExpect(status().isOk());
        assertThat(notifications.remindOnce()).isZero();
        jdbc.sql("update lesson_log_versions set published_at=now()-interval '73 hours' where id=?").param(UUID.fromString(id)).update();
        assertThat(notifications.remindOnce()).isEqualTo(1);
        assertThat(notifications.remindOnce()).isZero();
        request(parent,get("/api/v1/sessions/"+session+"/lesson-log")).andExpect(status().isOk())
                .andExpect(jsonPath("$.attendanceState").value("PENDING")).andExpect(jsonPath("$.eligibleForNewAiContext").value(false));
        assertThat(jdbc.sql("select count(*) from attendance_decisions where log_version_id=?").param(UUID.fromString(id)).query(Integer.class).single()).isZero();
        var event=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where aggregate_id=? and event_type='LESSON_LOG_PUBLISHED'")
                .param(UUID.fromString(id)).query(ClaimedEvent.class).single();
        notifications.deliver(event); notifications.deliver(event);
        assertThat(jdbc.sql("select count(*) from notifications where event_id=? and recipient_id=?").params(event.id(),parent.accountId()).query(Integer.class).single()).isEqualTo(1);
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk());
        jdbc.sql("update lesson_log_versions set reminded_at=null,reminder_recipient_id=null where id=?").param(UUID.fromString(id)).update();
        assertThat(notifications.remindOnce()).isZero();
        String absent=INPUT.substring(0,INPUT.indexOf(",\"actualDuring\""))+",\"taughtContent\":\"Vắng\",\"professionalFeedback\":\"Không học\",\"nextPlan\":\"Học sau\"}";
        absent=absent.replace("PRESENT","ABSENT");
        String next=com.jayway.jsonpath.JsonPath.read(request(tutor,post("/api/v1/sessions/"+session+"/lesson-log-versions")
                .header("Idempotency-Key",key()).header("If-Match","\"3\"").contentType(MediaType.APPLICATION_JSON).content(absent))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        publish(next,3,key()).andExpect(status().isOk());
        respond(parent,next,4,key(),"AGREE").andExpect(status().isOk()).andExpect(jsonPath("$.resultState").value("ABSENT"));
        request(parent,get("/api/v1/sessions/"+session+"/lesson-log")).andExpect(status().isOk()).andExpect(jsonPath("$.eligibleForNewAiContext").value(false));
    }
    @Test void INV_21_invalid_commands_roll_back_receipts_and_published_content_is_immutable() throws Exception {
        String id=draft();
        String k=key();
        request(tutor,post("/api/v1/sessions/"+session+"/lesson-log/publication").header("Idempotency-Key",k)
                .header("If-Match","\"1\"").contentType(MediaType.APPLICATION_JSON)
                .content("{\"logVersionId\":\""+id+"\",\"professionalReviewConfirmed\":false}"))
                .andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and idempotency_key=?").params(tutor.accountId(),k).query(Integer.class).single()).isZero();
        publish(id,1,key()).andExpect(status().isOk());
        request(tutor,patch("/api/v1/lesson-log-versions/"+id).header("Idempotency-Key",key())
                .header("If-Match","\"1\"").contentType(MediaType.APPLICATION_JSON).content(INPUT)).andExpect(status().isConflict());
        jdbc.sql("update classes set status='ENDED',ended_at=now()-interval '91 days' where id=?").param(classId).update();
        request(parent,get("/api/v1/lesson-log-versions/"+id)).andExpect(status().isNotFound());
    }

    @Test void INV_22_command_status_hides_results_after_read_permission_expires() throws Exception {
        var response=create(tutor,key(),INPUT).andExpect(status().isCreated()).andReturn().getResponse();
        String id=com.jayway.jsonpath.JsonPath.read(response.getContentAsString(),"$.id");
        String operation=response.getHeader("X-Operation-Id");
        request(tutor,get("/api/v1/operations/"+operation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultType").value("LESSON_LOG_VERSION")).andExpect(jsonPath("$.resultId").value(id));
        publish(id,1,key()).andExpect(status().isOk());
        var decision=respond(parent,id,2,key(),"AGREE").andExpect(status().isOk()).andReturn().getResponse();
        String parentOperation=decision.getHeader("X-Operation-Id");
        request(parent,get("/api/v1/operations/"+parentOperation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultType").value("ATTENDANCE_DECISION"));
        jdbc.sql("update classes set status='ENDED',ended_at=now()-interval '91 days' where id=?").param(classId).update();
        request(tutor,get("/api/v1/operations/"+operation)).andExpect(status().isOk()).andExpect(jsonPath("$.resultId").isEmpty());
        request(parent,get("/api/v1/operations/"+parentOperation)).andExpect(status().isOk()).andExpect(jsonPath("$.resultId").isEmpty());
    }
}
