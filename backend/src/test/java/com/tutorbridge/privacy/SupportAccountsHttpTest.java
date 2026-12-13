package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.Concurrently;
import com.tutorbridge.HttpTest;
import com.tutorbridge.PostgresTestSupport;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.WritePrecondition;
import com.tutorbridge.privacy.internal.SupportAccountsService;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class SupportAccountsHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired SupportAccountsService accounts;
    Actor manager, support, other, target;
    UUID caseId;
    @Autowired com.tutorbridge.classes.api.AcceptOffer accept;
    @Autowired java.util.List<com.tutorbridge.platform.api.OutboxHandler> handlers;

    @BeforeEach void setup() {
        manager=staff("MANAGE_SUPPORT"); support=staff("SUPPORT"); other=staff("SUPPORT");
        target=newActor(Actor.Role.PARENT); caseId=UUID.randomUUID();
        jdbc.sql("""
                insert into support_cases(id,reporter_id,assignee_id,state,category,description)
                values (?,?,?,'IN_PROGRESS','ACCOUNT','Test support')
                """).params(caseId,target.accountId(),support.accountId()).update();
    }

    @Test void AC_UC14_02_lock_revokes_sessions_unlock_does_not_restore_and_replay_is_audited_once() throws Exception {
        UUID session=UUID.randomUUID();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,target.accountId(),UUID.randomUUID().toString()).update();
        String key=key();
        change(manager,true,key,1,null,"Test reason").andExpect(status().isOk())
                .andExpect(header().string("ETag","\"2\""));
        change(manager,true,key,1,null,"Test reason").andExpect(status().isOk());
        assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is not null")
                .param(session).query(Integer.class).single()).isEqualTo(1);
        assertThat(statusOf()).isEqualTo("LOCKED");
        change(manager,false,key(),2,null,"Test unlock").andExpect(status().isOk())
                .andExpect(header().string("ETag","\"3\""));
        assertThat(statusOf()).isEqualTo("ACTIVE");
        assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null")
                .param(session).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=?").param(target.accountId())
                .query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select reason from support_account_decisions where account_id=? and action='LOCK'")
                .param(target.accountId()).query(String.class).single()).isEqualTo("Test reason");
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='SUPPORT_ACCOUNT_LOCKED'")
                .param(target.accountId()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_lock_checks_versions_headers_idempotency_and_rolls_back_failed_commands() throws Exception {
        change(manager,true,key(),9,null,"Test").andExpect(status().isPreconditionFailed());
        assertThat(statusOf()).isEqualTo("ACTIVE");
        assertThat(jdbc.sql("select count(*) from support_account_decisions where account_id=?")
                .param(target.accountId()).query(Integer.class).single()).isZero();
        String k=key();
        change(manager,true,k,1,null,"Test").andExpect(status().isOk());
        change(manager,true,k,1,null,"Changed").andExpect(status().isConflict());
        change(manager,true,key(),2,null,"Test").andExpect(status().isConflict());
        request(manager,post(path(true)).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Test\"}"))
                .andExpect(status().isBadRequest());
        request(manager,post(path(true)).header("Idempotency-Key",key()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Test\"}")).andExpect(status().isPreconditionRequired());
        change(manager,false,key(),2,null," ").andExpect(status().isUnprocessableContent());
    }

    @Test void AC_UC14_02_support_requires_current_open_assigned_case_and_rechecks_replay() throws Exception {
        change(support,true,key(),1,null,"Test").andExpect(status().isNotFound());
        change(other,true,key(),1,caseId,"Test").andExpect(status().isNotFound());
        change(target,true,key(),1,caseId,"Test").andExpect(status().isNotFound());
        change(null,true,key(),1,caseId,"Test").andExpect(status().isUnauthorized());
        String k=key();
        change(support,true,k,1,caseId,"Test").andExpect(status().isOk());
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(),caseId).update();
        change(support,true,k,1,caseId,"Test").andExpect(status().isNotFound());
        change(other,false,key(),2,caseId,"Test").andExpect(status().isOk());
        jdbc.sql("update support_cases set state='RESOLVED',resolution='Test' where id=?").param(caseId).update();
        change(other,true,key(),3,caseId,"Test").andExpect(status().isNotFound());
        assertThat(statusOf()).isEqualTo("ACTIVE");
    }

    @Test void AC_UC14_03_revoked_manager_cannot_replay_and_view_reports_current_class_count() throws Exception {
        request(manager,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.activeClassCount").value(0))
                .andExpect(header().string("ETag","\"1\""));
        String k=key();
        change(manager,true,k,1,null,"Test").andExpect(status().isOk());
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                .param(manager.accountId()).update();
        change(manager,true,k,1,null,"Test").andExpect(status().isNotFound());
        request(other,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_02_view_counts_real_classes_and_lock_warns_counterpart_once_without_changing_schedule() throws Exception {
        var fixture=new com.tutorbridge.classes.OfferFixture(jdbc,tx);
        var student=fixture.student(target.accountId());
        var tutor=fixture.tutor();
        UUID offer=fixture.offer(fixture.need(student),tutor,fixture.sessionStart(18,0));
        UUID classroom=accept.accept(tutor.id(),offer,1,key()).id();
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.activeClassCount").value(1));
        change(support,true,key(),1,caseId,"Test warning").andExpect(status().isOk());
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.activeClassCount").value(1)).andExpect(jsonPath("$.status").value("LOCKED"));
        var event=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts "
                +"from outbox_events where aggregate_id=? and event_type='SUPPORT_ACCOUNT_LOCKED'")
                .param(target.accountId()).query(com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent.class).single();
        var handler=handlers.stream().filter(h -> h.eventType().equals(event.eventType())).findFirst().orElseThrow();
        handler.handle(event); handler.handle(event);
        assertThat(jdbc.sql("select count(*) from notifications where event_id=? and recipient_id=?")
                .params(event.id(),tutor.id()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select status from classes where id=?").param(classroom).query(String.class).single()).isEqualTo("WAITING");
        assertThat(jdbc.sql("select count(*) from lesson_sessions where class_id=? and state='SCHEDULED'")
                .param(classroom).query(Integer.class).single()).isPositive();
        jdbc.sql("update support_cases set state='RESOLVED',resolution='Test' where id=?").param(caseId).update();
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_03_support_can_lock_and_unlock_locked_class_member_but_not_member_of_another_class() throws Exception {
        var fixture=new com.tutorbridge.classes.OfferFixture(jdbc,tx);
        var studentA=fixture.student(target.accountId()); var studentB=fixture.student(target.accountId());
        var tutorA=fixture.tutor(); var tutorB=fixture.tutor();
        UUID classroomA=accept.accept(tutorA.id(),fixture.offer(fixture.need(studentA),tutorA,fixture.sessionStart(16,0)),1,key()).id();
        accept.accept(tutorB.id(),fixture.offer(fixture.need(studentB),tutorB,fixture.sessionStart(18,0)),1,key());
        jdbc.sql("update support_cases set class_id=? where id=?").params(classroomA,caseId).update();
        // Both tutors share a class with the reporter; only A belongs to this case's class.
        target=new Actor(tutorB.id(),Actor.Role.TUTOR,UUID.randomUUID());
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isNotFound());
        change(support,true,key(),1,caseId,"Wrong class").andExpect(status().isNotFound());
        target=new Actor(tutorA.id(),Actor.Role.TUTOR,UUID.randomUUID());
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isOk());
        change(support,true,key(),1,caseId,"Related class").andExpect(status().isOk());
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LOCKED"));
        change(support,false,key(),2,caseId,"Related class unlock").andExpect(status().isOk());
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(),caseId).update();
        request(support,get("/api/v1/admin/accounts/"+target.accountId())).andExpect(status().isNotFound());
        change(support,true,key(),3,caseId,"Reassigned").andExpect(status().isNotFound());
    }

    @Test void AC_UC14_03_competing_account_locks_overlap_and_commit_one_decision() throws Exception {
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try(var statement=connection.prepareStatement("select id from accounts where id=? for update")) {
                statement.setObject(1,target.accountId()); statement.executeQuery();
            }
            var first=Concurrently.supply(() -> runLock());
            var second=Concurrently.supply(() -> runLock());
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select id, role, status, revision from accounts%for update%'
                    """).query(Integer.class).single()>=2);
            connection.commit();
            assertThat(java.util.List.of(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200,412);
        }
        assertThat(jdbc.sql("select count(*) from support_account_decisions where account_id=?")
                .param(target.accountId()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_outer_failure_rolls_back_account_sessions_decision_audit_receipt_and_warning() {
        UUID session=UUID.randomUUID();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,target.accountId(),UUID.randomUUID().toString()).update();
        String k=key();
        org.slf4j.MDC.put("traceId",key());
        try {
            tx.executeWithoutResult(status -> {
                accounts.change(manager,target.accountId(),true,new SupportAccountsService.Input(null,"Test rollback"),
                        new IdempotencyKey(k),new WritePrecondition.Expected(1));
                status.setRollbackOnly();
            });
        } finally { org.slf4j.MDC.remove("traceId"); }
        assertThat(statusOf()).isEqualTo("ACTIVE");
        assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null")
                .param(session).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from support_account_decisions where account_id=?")
                .param(target.accountId()).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from command_receipts where idempotency_key=?")
                .param(k).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=?")
                .param(target.accountId()).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=?")
                .param(target.accountId()).query(Integer.class).single()).isZero();
    }

    @Test void AC_UC14_02_capability_revoked_while_waiting_for_case_prevents_lock() throws Exception {
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try(var statement=connection.prepareStatement("select id from support_cases where id=? for update")) {
                statement.setObject(1,caseId); statement.executeQuery();
            }
            var command=Concurrently.supply(() -> {
                try { return change(support,true,key(),1,caseId,"Test").andReturn().getResponse().getStatus(); }
                catch(Exception e) { throw new IllegalStateException(e); }
            });
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select * from support_cases where id=%for update%'
                    """).query(Integer.class).single()>=1);
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                    .param(support.accountId()).update();
            connection.commit();
            assertThat(command.get(15,TimeUnit.SECONDS)).isEqualTo(404);
        }
        assertThat(statusOf()).isEqualTo("ACTIVE");
    }

    @Test void AC_UC14_02_capability_revoked_while_waiting_for_account_rolls_back_lock_and_session_revocation() throws Exception {
        UUID session=UUID.randomUUID();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,target.accountId(),key()).update();
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try(var statement=connection.prepareStatement("select id from accounts where id=? for update")) {
                statement.setObject(1,target.accountId()); statement.executeQuery();
            }
            var command=Concurrently.supply(() -> {
                try { return change(manager,true,key(),1,null,"Revoked during wait").andReturn().getResponse().getStatus(); }
                catch (Exception e) { throw new IllegalStateException(e); }
            });
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select id, role, status, revision from accounts%for update%'
                    """).query(Integer.class).single()>=1);
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                    .param(manager.accountId()).update();
            connection.commit();
            assertThat(command.get(15,TimeUnit.SECONDS)).isEqualTo(404);
        }
        assertThat(statusOf()).isEqualTo("ACTIVE");
        assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null").param(session).query(Integer.class).single()).isEqualTo(1);
    }

    private int runLock() {
        try { return change(manager,true,key(),1,null,"Test").andReturn().getResponse().getStatus(); }
        catch(Exception e) { throw new IllegalStateException(e); }
    }
    private String statusOf() { return jdbc.sql("select status from accounts where id=?").param(target.accountId()).query(String.class).single(); }
    private String path(boolean lock) { return "/api/v1/admin/accounts/"+target.accountId()+(lock ? "/lock" : "/unlock"); }
    private ResultActions change(Actor actor, boolean lock, String k, long revision, UUID c, String reason) throws Exception {
        String body="{\"reason\":\""+reason+"\""+(c==null ? "" : ",\"caseId\":\""+c+"\"")+"}";
        return request(actor,post(path(lock)).header("Idempotency-Key",k).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions request(Actor actor, MockHttpServletRequestBuilder builder) throws Exception {
        if(actor!=null) builder.with(sessions().as(actor));
        return mvc.perform(builder).andExpect(Contract.matches());
    }
    private Actor staff(String capability) {
        var actor=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,?,?)")
                .params(actor.accountId(),capability,actor.accountId()).update();
        return actor;
    }
    private static String key() { return UUID.randomUUID().toString(); }
}
