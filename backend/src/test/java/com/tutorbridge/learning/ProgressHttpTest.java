package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.classes.api.ClassSchedule;
import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;

class ProgressHttpTest extends LessonLogTestSupport {
    @Autowired ClassSchedule schedule;
    private String path() {
        UUID student=jdbc.sql("select student_id from classes where id=?").param(classId).query(UUID.class).single();
        return "/api/v1/students/"+student+"/classes/"+classId+"/progress";
    }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder query() {
        return get(path()).param("from","2020-01-01T00:00:00Z").param("to","2100-01-01T00:00:00Z");
    }
    @Test void AC_UC13_01_counts_current_confirmation_and_pending_separately() throws Exception {
        String log=draft(); publish(log,1,key()).andExpect(status().isOk());
        request(parent,query()).andExpect(status().isOk()).andExpect(jsonPath("$.arrivedSessionCounts.awaitingParent").value(1))
                .andExpect(jsonPath("$.updateRatio.numerator").value(0))
                .andExpect(header().string("Cache-Control","private, no-store"));
        respond(parent,log,2,key(),"AGREE").andExpect(status().isOk());
        request(tutor,query()).andExpect(status().isOk()).andExpect(jsonPath("$.arrivedSessionCounts.completed").value(1))
                .andExpect(jsonPath("$.updateRatio.numerator").value(1))
                .andExpect(jsonPath("$.sourceSessionIds").isArray());
        String revised=com.jayway.jsonpath.JsonPath.read(request(tutor,org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/sessions/"+session+"/lesson-log-versions").header("Idempotency-Key",key()).header("If-Match","\"3\"").contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(INPUT)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id"); publish(revised,3,key()).andExpect(status().isOk());
        request(parent,query()).andExpect(status().isOk()).andExpect(jsonPath("$.arrivedSessionCounts.completed").value(0));
    }
    @Test void AC_UC13_02_denies_other_family_tutor_admin_student_and_mismatched_student() throws Exception {
        request(null,query()).andExpect(status().isUnauthorized());
        for (Actor.Role role : Actor.Role.values()) {
            request(newActor(role),query()).andExpect(status().isNotFound());
        }
        request(parent,get(path().replaceFirst("students/[^/]+","students/"+UUID.randomUUID()))
                .param("from","2020-01-01T00:00:00Z").param("to","2100-01-01T00:00:00Z"))
                .andExpect(status().isNotFound());
        jdbc.sql("update students set parent_id=? where id=(select student_id from classes where id=?)")
                .params(newActor(Actor.Role.PARENT).accountId(),classId).update();
        request(parent,query()).andExpect(status().isNotFound());
    }
    @Test void INV_70_empty_period_and_invalid_period() throws Exception {
        request(parent,get(path()).param("from","2090-01-01T00:00:00Z").param("to","2091-01-01T00:00:00Z"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.updateRatio.value").isEmpty())
                .andExpect(jsonPath("$.updateRatio.status").value("NOT_APPLICABLE"))
                .andExpect(jsonPath("$.dataCompleteness").value("NO_DATA"));
        request(parent,get(path()).param("from","2026-01-02T00:00:00Z").param("to","2026-01-01T00:00:00Z"))
                .andExpect(status().is(422));
        request(parent,query().param("asOf","2100-01-01T00:00:00Z")).andExpect(status().is(422));
    }
    @Test void AC_UC13_01_cancelled_missing_log_and_future_are_retained_after_class_ends() throws Exception {
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(session).update();
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        request(parent,query()).andExpect(status().isOk())
                .andExpect(jsonPath("$.arrivedSessionCounts.cancelled").value(1))
                .andExpect(jsonPath("$.updateRatio.denominator").value(1))
                .andExpect(jsonPath("$.notYetDueSessions").value(3));
        jdbc.sql("update lesson_sessions set state='SCHEDULED' where id=?").param(session).update();
        request(parent,query()).andExpect(status().isOk())
                .andExpect(jsonPath("$.arrivedSessionCounts.awaitingTutor").value(1))
                .andExpect(jsonPath("$.updateRatio.denominator").value(1));
        jdbc.sql("update classes set ended_at=now()-interval '91 days' where id=?").param(classId).update();
        request(parent,query()).andExpect(status().isNotFound());
    }
    @Test void AC_UC13_01_schedule_port_paginates_all_states_in_ended_class_and_requires_transaction() {
        Instant from=Instant.parse("2020-01-01T00:00:00Z"), to=Instant.parse("2100-01-01T00:00:00Z");
        org.assertj.core.api.Assertions.assertThatThrownBy(()->schedule.page(classId,from,to,null,200))
                .isInstanceOf(IllegalTransactionStateException.class);
        org.assertj.core.api.Assertions.assertThatThrownBy(()->schedule.dueCounts(from,to,to))
                .isInstanceOf(IllegalTransactionStateException.class);
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(session).update();
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        tx.executeWithoutResult(s->{
            var all=schedule.page(classId,from,to,null,999);
            assertThat(all).hasSizeGreaterThan(1);
            assertThat(all).anyMatch(row->row.sessionId().equals(session) && row.scheduleState().equals("CANCELLED"));
            var first=schedule.page(classId,from,to,null,1);
            assertThat(schedule.page(classId,from,to,first.getFirst().sessionId(),200)).isEqualTo(all.subList(1,all.size()));
            assertThat(schedule.dueCounts(from,to,to)).anyMatch(row->row.scheduleState().equals("CANCELLED") && row.count()>0);
        });
    }
    @Test void AC_UC13_03_started_class_port_uses_full_schedule_before_period_filter_and_paginates() {
        Instant from=Instant.parse("2018-01-01T00:00:00Z"),to=Instant.parse("2018-02-01T00:00:00Z");
        org.assertj.core.api.Assertions.assertThatThrownBy(()->schedule.startedClasses(from,to,null,200))
                .isInstanceOf(IllegalTransactionStateException.class);
        var fixture=new com.tutorbridge.classes.OfferFixture(jdbc,tx);
        var need=fixture.need(fixture.student()); var teacher=fixture.tutor();
        UUID other=accept.accept(teacher.id(),fixture.offer(need,teacher),1,key()).id();
        for (UUID id:java.util.List.of(classId,other)) {
            jdbc.sql("update lesson_sessions set during=tstzrange(timestamptz '2018-01-01T00:00:00Z'+(ordinal-1)*interval '7 days',timestamptz '2018-01-01T00:00:00Z'+(ordinal-1)*interval '7 days'+(upper(during)-lower(during)),'[)') where class_id=?")
                    .param(id).update();
        }
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(session).update();
        jdbc.sql("update classes set status='ENDED',ended_at=timestamptz '2018-01-10T00:00:00Z' where id=?").param(classId).update();
        tx.executeWithoutResult(s->{
            var rows=schedule.startedClasses(from,to,null,999);
            assertThat(rows).hasSize(2);
            assertThat(rows).anyMatch(c->c.classId().equals(classId) && c.startedAt().equals(from.plusSeconds(7*86400)) && c.endedAt()!=null);
            var first=schedule.startedClasses(from,to,null,1);
            assertThat(schedule.startedClasses(from,to,first.getFirst().classId(),1)).isEqualTo(rows.subList(1,2));
            assertThat(schedule.startedClasses(from,to,rows.getLast().classId(),200)).isEmpty();
            assertThat(schedule.startedClasses(from.plusSeconds(1),from.plusSeconds(7*86400),null,200)).isEmpty();
        });
        jdbc.sql("update lesson_sessions set state='CANCELLED' where class_id=?").param(classId).update();
        tx.executeWithoutResult(s->assertThat(schedule.startedClasses(from,to,null,200))
                .extracting(com.tutorbridge.classes.api.ClassSchedule.StartedClass::classId).containsExactly(other));
    }
}
