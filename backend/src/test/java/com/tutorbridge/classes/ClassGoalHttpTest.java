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

class ClassGoalHttpTest extends ClassCommandHttpSupport {

    private String root(Made m) { return "/api/v1/classes/"+m.classId()+"/goal-versions"; }
    private static final String GOAL="{\"goal\":\"Synthetic algebra goal for the next school term\"}";
    private UUID proposeGoal(Made m, Actor actor, String key, String revision) throws Exception {
        return UUID.fromString(JsonPath.read(command(actor,root(m),key,revision,GOAL).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(),"$.id"));
    }
    @Test void AC_UC04_04_goal_only_becomes_effective_after_other_side_approves_exact_version() throws Exception {
        Made m=made(); String key=UUID.randomUUID().toString();
        UUID old=jdbc.sql("select id from class_goal_versions where class_id=? and status='EFFECTIVE'").param(m.classId()).query(UUID.class).single();
        UUID goal=proposeGoal(m,m.parent(),key,"\"1\"");
        assertThat(proposeGoal(m,m.parent(),key,"\"1\"")).isEqualTo(goal);
        assertThat(count("select count(*) from class_goal_versions where id=? and status='EFFECTIVE'",old)).isEqualTo(1);
        String path=root(m)+"/"+goal+"/decision",body="{\"decision\":\"APPROVE\"}";
        command(m.tutor(),path,UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isPreconditionFailed());
        command(m.parent(),path,UUID.randomUUID().toString(),"\"2\"",body).andExpect(status().isConflict());
        String decisionKey=UUID.randomUUID().toString();
        command(m.tutor(),path,decisionKey,"\"2\"",body).andExpect(status().isOk())
                .andExpect(header().string("ETag","\"3\""))
                .andExpect(jsonPath("$.status").value("EFFECTIVE"));
        command(m.tutor(),path,decisionKey,"\"2\"",body).andExpect(status().isOk());
        assertThat(count("select count(*) from class_goal_versions where id=? and status='SUPERSEDED'",old)).isEqualTo(1);
        read(m.parent(),"/api/v1/classes/"+m.classId()).andExpect(status().isOk()).andExpect(jsonPath("$.effectiveGoalVersionId").value(goal.toString()));
        read(m.tutor(),root(m)+"?limit=1").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(goal.toString()));
        String cursor=JsonPath.read(read(m.parent(),root(m)+"?limit=1").andReturn().getResponse().getContentAsString(),"$.nextCursor");
        read(m.parent(),root(m)+"?limit=1&cursor="+cursor).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(old.toString()));
        deliver("CLASS_GOAL_PROPOSED",goal); deliver("CLASS_GOAL_EFFECTIVE",goal);
        assertThat(count("select count(*) from notifications where target_id=?",goal)).isEqualTo(2);
    }
    @Test void AC_UC04_04_tutor_proposes_parent_rejects_and_prior_effective_goal_survives() throws Exception {
        Made m=made(); UUID goal=proposeGoal(m,m.tutor(),UUID.randomUUID().toString(),"\"1\"");
        command(m.parent(),root(m)+"/"+goal+"/decision",UUID.randomUUID().toString(),"\"2\"","{\"decision\":\"REJECT\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
        assertThat(count("select count(*) from class_goal_versions where class_id=? and version=1 and status='EFFECTIVE'",m.classId())).isEqualTo(1);
        deliver("CLASS_GOAL_REJECTED",goal);
        assertThat(count("select count(*) from notifications where target_id=? and recipient_id=?",goal,m.tutor().accountId())).isEqualTo(1);
    }
    @Test void AC_UC04_04_two_families_roles_wrong_class_and_replay_current_access() throws Exception {
        Made m=made(),other=made(); String key=UUID.randomUUID().toString(); UUID goal=proposeGoal(m,m.parent(),key,"\"1\"");
        String decision=root(m)+"/"+goal+"/decision",body="{\"decision\":\"APPROVE\"}";
        for(Actor actor:List.of(other.parent(),other.tutor())) {
            read(actor,root(m)).andExpect(status().isNotFound());
            command(actor,root(m),UUID.randomUUID().toString(),"\"2\"",GOAL).andExpect(status().isNotFound());
            command(actor,decision,UUID.randomUUID().toString(),"\"2\"",body).andExpect(status().isNotFound());
        }
        for(Actor.Role role:List.of(Actor.Role.STUDENT,Actor.Role.ADMIN)) {
            Actor actor=newActor(role);
            read(actor,root(m)).andExpect(status().isForbidden());
            command(actor,root(m),UUID.randomUUID().toString(),"\"2\"",GOAL).andExpect(status().isForbidden());
            command(actor,decision,UUID.randomUUID().toString(),"\"2\"",body).andExpect(status().isForbidden());
        }
        read(null,root(m)).andExpect(status().isUnauthorized());
        command(null,root(m),UUID.randomUUID().toString(),"\"2\"",GOAL).andExpect(status().isUnauthorized());
        command(null,decision,UUID.randomUUID().toString(),"\"2\"",body).andExpect(status().isUnauthorized());
        command(other.parent(),root(other)+"/"+goal+"/decision",UUID.randomUUID().toString(),"\"1\"",body).andExpect(status().isNotFound());
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(m.parent().accountId()).update();
        command(m.parent(),root(m),key,"\"1\"",GOAL).andExpect(status().isNotFound());
        assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type='CLASS_GOAL_EFFECTIVE'",goal)).isZero();
    }
    @Test void AC_UC04_04_validation_key_reuse_and_ended_class_do_not_publish_events() throws Exception {
        Made m=made(); String key=UUID.randomUUID().toString(); proposeGoal(m,m.parent(),key,"\"1\"");
        int before=count("select count(*) from outbox_events");
        command(m.parent(),root(m),key,"\"1\"",GOAL.replace("algebra","geometry")).andExpect(status().isConflict());
        command(m.parent(),root(m),UUID.randomUUID().toString(),"\"1\"",GOAL).andExpect(status().isPreconditionFailed());
        command(m.parent(),root(m),UUID.randomUUID().toString(),"\"2\"","{\"goal\":\"Short\"}").andExpect(status().isUnprocessableContent());
        command(m.parent(),root(m),null,"\"2\"",GOAL).andExpect(status().isBadRequest());
        command(m.parent(),root(m),UUID.randomUUID().toString(),null,GOAL).andExpect(status().isPreconditionRequired());
        command(m.parent(),root(m),UUID.randomUUID().toString(),"\"2\"","{\"goal\":\"x                         \"}").andExpect(status().isUnprocessableContent());
        assertThat(count("select count(*) from outbox_events")).isEqualTo(before);
        command(m.parent(),"/api/v1/classes/"+m.classId()+"/end",UUID.randomUUID().toString(),"\"2\"","{\"reason\":\"Stop\"}").andExpect(status().isOk());
        UUID goal=jdbc.sql("select id from class_goal_versions where class_id=? and version=2").param(m.classId()).query(UUID.class).single();
        command(m.tutor(),root(m)+"/"+goal+"/decision",UUID.randomUUID().toString(),"\"3\"","{\"decision\":\"APPROVE\"}")
                .andExpect(status().isConflict());
    }
    @Test void TX16_new_command_result_types_are_visible_only_with_current_class_access() throws Exception {
        Made m=made();
        command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Synthetic reason\"}")
                .andExpect(status().isOk());
        proposeGoal(m,m.parent(),UUID.randomUUID().toString(),"\"1\"");
        for(String type:List.of("CANCEL_FUTURE_SESSION","PROPOSE_CLASS_GOAL")) {
            UUID operation=jdbc.sql("select id from command_receipts where actor_id=? and command_type=?")
                    .params(m.parent().accountId(),type).query(UUID.class).single();
            read(m.parent(),"/api/v1/operations/"+operation).andExpect(status().isOk())
                    .andExpect(jsonPath("$.resultType").value(type.equals("CANCEL_FUTURE_SESSION") ? "SESSION" : "CLASS_GOAL"));
            read(newActor(Actor.Role.PARENT),"/api/v1/operations/"+operation).andExpect(status().isNotFound());
        }
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(m.parent().accountId()).update();
        for(String type:List.of("CANCEL_FUTURE_SESSION","PROPOSE_CLASS_GOAL")) {
            UUID operation=jdbc.sql("select id from command_receipts where actor_id=? and command_type=?")
                    .params(m.parent().accountId(),type).query(UUID.class).single();
            read(m.parent(),"/api/v1/operations/"+operation).andExpect(status().isOk()).andExpect(jsonPath("$.resultType").doesNotExist());
        }
    }
}
