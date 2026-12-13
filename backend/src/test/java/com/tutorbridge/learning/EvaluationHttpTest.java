package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class EvaluationHttpTest extends LessonLogTestSupport {
    @Autowired Outbox outbox;
    @Autowired List<OutboxHandler> handlers;
    @Autowired Clock clock;
    static final String PATH="/api/v1/admin/evaluation-metrics";
    private Actor auditor() {
        Actor actor=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'AUDIT',?)")
                .params(actor.accountId(),actor.accountId()).update();
        return actor;
    }
    @Test void K5_only_live_AUDIT_capability_allows_aggregates() throws Exception {
        request(null,get(PATH)).andExpect(status().isUnauthorized());
        for (Actor.Role role:Actor.Role.values()) request(newActor(role),get(PATH)).andExpect(status().isForbidden());
        Actor actor=auditor();
        request(actor,get(PATH)).andExpect(status().isOk()).andExpect(header().string("Cache-Control","private, no-store"));
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=?").param(actor.accountId()).update();
        request(actor,get(PATH)).andExpect(status().isForbidden());
    }
    @Test void AC_UC13_01_session_denominator_includes_cancelled_and_missing_logs_and_counts_absence_as_confirmed() throws Exception {
        Actor actor=auditor();
        var sessions=jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal").param(classId).query(UUID.class).list();
        jdbc.sql("update lesson_sessions set during=tstzrange(timestamptz '2010-01-01'+ordinal*interval '1 week',timestamptz '2010-01-01'+ordinal*interval '1 week'+(upper(during)-lower(during)),'[)') where class_id=?")
                .param(classId).update();
        String log=draft(); publish(log,1,key()).andExpect(status().isOk());
        String responseKey=key();
        respond(parent,log,2,responseKey,"AGREE").andExpect(status().isOk());
        respond(parent,log,2,responseKey,"AGREE").andExpect(status().isOk());
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(sessions.get(1)).update();
        UUID original=session; session=sessions.get(2);
        String absent=com.jayway.jsonpath.JsonPath.read(create(tutor,key(),"""
                {"reportedAttendance":"ABSENT","taughtContent":"Vắng","professionalFeedback":"Chưa học","nextPlan":"Học sau"}
                """).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        publish(absent,1,key()).andExpect(status().isOk());
        respond(parent,absent,2,key(),"AGREE").andExpect(status().isOk());
        session=original;
        String body=request(actor,get(PATH).param("metric","SESSION_CONFIRMATION").param("from","2010-01-01T00:00:00Z")
                .param("to","2011-01-01T00:00:00Z")).andExpect(status().isOk())
                .andExpect(jsonPath("$.eligibleCohortCount").value(4))
                .andExpect(jsonPath("$.ratio.numerator").value(2)).andExpect(jsonPath("$.ratio.denominator").value(4))
                .andExpect(jsonPath("$.ratio.value").value(0.5)).andExpect(jsonPath("$.dataCompleteness").value("COMPLETE"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(classId.toString(),session.toString(),parent.accountId().toString(),"taughtContent","professionalFeedback");
        respond(parent,log,3,key(),"DISPUTE").andExpect(status().isOk());
        request(actor,get(PATH).param("metric","SESSION_CONFIRMATION").param("from","2010-01-01T00:00:00Z")
                .param("to","2011-01-01T00:00:00Z")).andExpect(status().isOk()).andExpect(jsonPath("$.ratio.numerator").value(1));
    }
    @Test void INV_70_empty_S_and_invalid_filters_are_explicit() throws Exception {
        Actor actor=auditor();
        request(actor,get(PATH).param("metric","SESSION_CONFIRMATION").param("from","2000-01-01T00:00:00Z")
                .param("to","2001-01-01T00:00:00Z")).andExpect(status().isOk())
                .andExpect(jsonPath("$.ratio.status").value("NOT_APPLICABLE")).andExpect(jsonPath("$.ratio.value").isEmpty());
        request(actor,get(PATH).param("funnelMode","S")).andExpect(status().isOk())
                .andExpect(jsonPath("$.steps").isEmpty()).andExpect(jsonPath("$.dataCompleteness").value("NO_DATA"));
        request(actor,get(PATH).param("metric","MATCH_FUNNEL").param("funnelMode","B")).andExpect(status().isOk())
                .andExpect(jsonPath("$.funnelMode").value("B"));
        request(actor,get(PATH).param("metric","UNKNOWN")).andExpect(status().isBadRequest());
        request(actor,get(PATH).param("funnelMode","UNKNOWN")).andExpect(status().isBadRequest());
        request(actor,get(PATH).param("from","2011-01-01T00:00:00Z").param("to","2010-01-01T00:00:00Z"))
                .andExpect(status().is(422));
    }
    @Test void AC_UC13_03_04_matching_keeps_failed_cohorts_and_deduplicates_redelivery() throws Exception {
        String first=UUID.randomUUID().toString(), failed=UUID.randomUUID().toString();
        event("need.confirmed","matching-v1",first,"actor", "1",Instant.parse("2012-01-01T00:00:00Z"));
        event("need.confirmed","matching-v1",failed,"actor", "1",Instant.parse("2012-01-01T00:00:00Z"));
        event("matching.completed","matching-v1",first,"actor","B-v1",Instant.parse("2012-01-02T00:00:00Z"));
        event("offer.sent","matching-v1",first,"actor","1",Instant.parse("2012-01-03T00:00:00Z"));
        event("class.created","matching-v1",first,"actor","1",Instant.parse("2012-01-04T00:00:00Z"));
        Actor auditor=auditor();
        String all=request(auditor,get(PATH).param("metric","MATCH_FUNNEL").param("funnelMode","ALL")
                .param("from","2012-01-01T00:00:00Z").param("to","2013-01-01T00:00:00Z"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.eligibleCohortCount").value(2))
                .andExpect(jsonPath("$.ratio.numerator").value(1)).andExpect(jsonPath("$.ratio.denominator").value(2))
                .andExpect(jsonPath("$.dataCompleteness").value("PARTIAL"))
                .andReturn().getResponse().getContentAsString();
        String b=request(auditor,get(PATH).param("metric","MATCH_FUNNEL").param("funnelMode","B")
                .param("from","2012-01-01T00:00:00Z").param("to","2013-01-01T00:00:00Z"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (String field:List.of("steps","ratio","eligibleCohortCount","notYetEligibleCount","definitionVersion","dataCompleteness")) {
            Object actual=com.jayway.jsonpath.JsonPath.read(b,"$."+field);
            Object expected=com.jayway.jsonpath.JsonPath.read(all,"$."+field);
            assertThat(actual).isEqualTo(expected);
        }
        request(auditor,get(PATH).param("metric","MATCH_FUNNEL").param("funnelMode","S"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ratio.status").value("NOT_APPLICABLE"))
                .andExpect(jsonPath("$.steps").isEmpty());
    }
    @Test void AC_UC13_03_matching_not_yet_seven_days_has_no_conversion_ratio() throws Exception {
        Instant first=clock.instant().minusSeconds(86400);
        event("need.confirmed","matching-v1",UUID.randomUUID().toString(),"actor","1",first);
        // A narrow time window isolates this immature cohort from other integration fixtures.
        request(auditor(),get(PATH).param("metric","MATCH_FUNNEL").param("from",first.minusSeconds(1).toString())
                .param("to",first.plusSeconds(1).toString())).andExpect(status().isOk())
                .andExpect(jsonPath("$.notYetEligibleCount").value(1)).andExpect(jsonPath("$.eligibleCohortCount").value(0))
                .andExpect(jsonPath("$.ratio.value").isEmpty());
    }
    @Test void AC_UC13_03_plan_return_uses_same_tutor_and_full_fourteen_day_cohort() throws Exception {
        String actor=UUID.randomUUID().toString(), failed=UUID.randomUUID().toString();
        event("plan.draft.created","planning-v1","plan-one",actor,"v1",Instant.parse("2014-01-01T00:00:00Z"));
        event("plan.approved","planning-v1","plan-one",actor,"v1",Instant.parse("2014-01-02T00:00:00Z"));
        event("plan.approved","planning-v1","plan-two",actor,"v1",Instant.parse("2014-01-06T00:00:00Z"));
        event("plan.approved","planning-v1","plan-other",failed,"v1",Instant.parse("2014-01-02T00:00:00Z"));
        request(auditor(),get(PATH).param("metric","PLAN_APPROVAL").param("from","2014-01-01T00:00:00Z")
                .param("to","2015-01-01T00:00:00Z")).andExpect(status().isOk())
                .andExpect(jsonPath("$.ratio.numerator").value(1)).andExpect(jsonPath("$.ratio.denominator").value(2))
                .andExpect(jsonPath("$.dataCompleteness").value("PARTIAL"));
    }
    @Test void AC_UC13_03_retention_uses_first_non_cancelled_session_and_current_completed_log() throws Exception {
        jdbc.sql("update lesson_sessions set during=tstzrange(timestamptz '2016-01-01T00:00:00Z'+(ordinal-1)*interval '7 days',timestamptz '2016-01-01T00:00:00Z'+(ordinal-1)*interval '7 days'+(upper(during)-lower(during)),'[)') where class_id=?")
                .param(classId).update();
        var ids=jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal").param(classId).query(UUID.class).list();
        session=ids.getLast();
        String log=draft(); publish(log,1,key()).andExpect(status().isOk());
        Actor actor=auditor();
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",1,0,0);
        respond(parent,log,2,key(),"AGREE").andExpect(status().isOk());
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",1,0,1);
        // Day 29 is outside the retention window, even if the log is completed.
        jdbc.sql("update lesson_sessions set during=tstzrange(timestamptz '2016-01-29T00:00:00Z',timestamptz '2016-01-29T00:00:00Z'+(upper(during)-lower(during)),'[)') where id=?")
                .param(session).update();
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",1,0,0);
        jdbc.sql("update lesson_sessions set during=tstzrange(timestamptz '2016-01-28T00:00:00Z',timestamptz '2016-01-28T00:00:00Z'+(upper(during)-lower(during)),'[)') where id=?")
                .param(session).update();
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",1,0,1);
        respond(parent,log,3,key(),"DISPUTE").andExpect(status().isOk());
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",1,0,0);
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(ids.getFirst()).update();
        retention(actor,"2016-01-01T00:00:00Z","2016-01-02T00:00:00Z",0,0,0);
        retention(actor,"2016-01-08T00:00:00Z","2016-01-09T00:00:00Z",1,0,0);
        jdbc.sql("update classes set status='ENDED',ended_at=timestamptz '2016-01-10T00:00:00Z' where id=?").param(classId).update();
        request(actor,get(PATH).param("metric","MATCH_FUNNEL").param("from","2016-01-08T00:00:00Z").param("to","2016-01-09T00:00:00Z"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[?(@.name == 'CLASS_ENDED_BEFORE_28_DAYS')].count").value(org.hamcrest.Matchers.contains(1)))
                .andExpect(jsonPath("$.dataCompleteness").value("PARTIAL"));
    }
    @Test void AC_UC13_03_retention_reports_immature_classes_separately() throws Exception {
        Instant started=clock.instant().minusSeconds(10*86400);
        jdbc.sql("update lesson_sessions set during=tstzrange(cast(? as timestamptz)+(ordinal-1)*interval '7 days',cast(? as timestamptz)+(ordinal-1)*interval '7 days'+(upper(during)-lower(during)),'[)') where class_id=?")
                .params(java.sql.Timestamp.from(started),java.sql.Timestamp.from(started),classId).update();
        retention(auditor(),started.toString(),started.plusSeconds(1).toString(),0,1,0);
    }
    private void retention(Actor actor,String from,String to,int eligible,int immature,int retained) throws Exception {
        String body=request(actor,get(PATH).param("metric","MATCH_FUNNEL").param("from",from).param("to",to))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.steps[?(@.name == 'CLASS_STARTED_ELIGIBLE_28_DAYS')].count").value(org.hamcrest.Matchers.contains(eligible)))
                .andExpect(jsonPath("$.steps[?(@.name == 'CLASS_STARTED_NOT_YET_28_DAYS')].count").value(org.hamcrest.Matchers.contains(immature)))
                .andExpect(jsonPath("$.steps[?(@.name == 'CLASS_COMPLETED_DAYS_22_TO_28')].count").value(org.hamcrest.Matchers.contains(retained)))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(classId.toString(),session.toString(),"taughtContent","professionalFeedback");
    }
    private void event(String step,String flow,String subject,String actor,String version,Instant at) throws Exception {
        String type="evaluation."+step;
        String dedupe=key();
        tx.executeWithoutResult(s->outbox.publish("EVALUATION",UUID.randomUUID(),type,Map.of("actorPseudonym",actor,"subjectPseudonym",subject,
                "flowVersion",flow,"objectVersion",version,"outcomeCode","TEST","occurredAt",at),dedupe));
        UUID id=jdbc.sql("select id from outbox_events where dedupe_key=?").param(dedupe).query(UUID.class).single();
        String payload=jdbc.sql("select payload::text from outbox_events where id=?").param(id).query(String.class).single();
        var handler=handlers.stream().filter(h->h.eventType().equals(type)).findFirst().orElseThrow();
        var event=new ClaimedEvent(id,"EVALUATION",UUID.randomUUID(),type,payload,key(),1);
        handler.handle(event); handler.handle(event);
        assertThat(jdbc.sql("select count(*) from evaluation_events where outbox_event_id=?").param(id).query(Long.class).single()).isEqualTo(1);
    }
}
