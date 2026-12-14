package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.*;
import com.tutorbridge.platform.api.*;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import static org.awaitility.Awaitility.await;

class PrivacyRetryHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired com.tutorbridge.privacy.internal.PrivacyRetryService retries;
    Actor owner, privacy, support;
    UUID id;
    @BeforeEach void setup() {
        owner=newActor(Actor.Role.PARENT); privacy=staff("PRIVACY"); support=staff("SUPPORT");
        id=UUID.randomUUID(); UUID ledger=UUID.randomUUID();
        jdbc.sql("insert into deletion_ledger(id,subject_type,subject_digest,requested_at,active_due_at) "
                +"values (?,'ACCOUNT',repeat('0',64),now(),now()+interval '7 days')").param(ledger).update();
        jdbc.sql("""
                insert into privacy_requests(id,requester_id,scope,subject_id,state,blocked_at,active_due_at,deletion_ledger_id)
                values (?,?,'ACCOUNT',?,'PARTIAL_FAILURE',now(),now()+interval '7 days',?)
                """).params(id,owner.accountId(),owner.accountId(),ledger).update();
        jdbc.sql("""
                insert into privacy_store_tasks(request_id,store,state,attempts,last_error_code,retry_at)
                values (?,'CACHE','FAILED',3,'STORE_PURGE_FAILED',now()+interval '1 hour')
                """).param(id).update();
        jdbc.sql("insert into privacy_store_tasks(request_id,store,state,attempts) values (?,'DERIVATIVES','PENDING',0)")
                .param(id).update();
        jdbc.sql("""
                insert into privacy_store_tasks(request_id,store,state,attempts,completed_at,evidence_ref)
                values (?,'OBJECTS_AND_VERSIONS','SUCCEEDED',1,now(),'Synthetic verified evidence')
                """).param(id).update();
    }
    @AfterEach void cleanup() {
        for (var actor:List.of(privacy,support)) jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                .param(actor.accountId()).update();
    }
    @Test void AC_UC16_04_retry_only_failed_stores_and_replay_has_no_second_effect() throws Exception {
        String key=UUID.randomUUID().toString();
        var first=retry(privacy,key,1,"Retry storage").andExpect(status().isOk())
                .andExpect(header().string("ETag","\"2\""))
                .andExpect(jsonPath("$.state").value("PURGING"))
                .andExpect(jsonPath("$.stores[?(@.store == 'CACHE')].state").value(org.hamcrest.Matchers.contains("PENDING")))
                .andReturn().getResponse();
        retry(privacy,key,1,"Retry storage").andExpect(status().isOk()).andExpect(content().json(first.getContentAsString()));
        retry(privacy,key,1,"Changed reason").andExpect(status().isConflict());
        assertThat(jdbc.sql("select attempts from privacy_store_tasks where request_id=? and store='CACHE'").param(id).query(Integer.class).single()).isEqualTo(3);
        assertThat(jdbc.sql("select retry_at is null and lease_until is null and last_error_code is null from privacy_store_tasks where request_id=? and store='CACHE'").param(id).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select evidence_ref from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'").param(id).query(String.class).single()).isEqualTo("Synthetic verified evidence");
        assertThat(jdbc.sql("select attempts from privacy_store_tasks where request_id=? and store='DERIVATIVES'").param(id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_STORES_RETRIED'").param(id).query(Integer.class).single()).isEqualTo(1);
        retry(privacy,UUID.randomUUID().toString(),2,"Retry storage").andExpect(status().isConflict());
        request(privacy,get("/api/v1/operations/"+first.getHeader("X-Operation-Id")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resultId").value(id.toString()));
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'").param(privacy.accountId()).update();
        retry(privacy,key,1,"Retry storage").andExpect(status().isNotFound());
        request(privacy,get("/api/v1/operations/"+first.getHeader("X-Operation-Id")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resultId").isEmpty());
    }
    @Test void AC_UC16_01_retry_checks_current_capability_ids_headers_and_reason() throws Exception {
        for (var actor:List.of(owner,support,newActor(Actor.Role.TUTOR),newActor(Actor.Role.ADMIN)))
            retry(actor,UUID.randomUUID().toString(),1,"Retry").andExpect(status().isNotFound());
        request(null,command(UUID.randomUUID().toString(),1,"Retry")).andExpect(status().isUnauthorized());
        request(privacy,post("/api/v1/admin/privacy/"+UUID.randomUUID()+"/retry")
                .header("Idempotency-Key",UUID.randomUUID().toString()).header("If-Match","\"1\"")
                .contentType("application/json").content("{\"reason\":\"Retry\"}")).andExpect(status().isNotFound());
        request(privacy,post(path()).header("If-Match","\"1\"").contentType("application/json").content("{\"reason\":\"Retry\"}"))
                .andExpect(status().isBadRequest());
        request(privacy,post(path()).header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json").content("{\"reason\":\"Retry\"}"))
                .andExpect(status().isPreconditionRequired());
        retry(privacy,UUID.randomUUID().toString(),9,"Retry").andExpect(status().isPreconditionFailed());
        for (String reason:List.of(""," ","x".repeat(2001)))
            retry(privacy,UUID.randomUUID().toString(),1,reason).andExpect(status().isUnprocessableContent());
        request(privacy,command(UUID.randomUUID().toString(),1,"Retry").content("{}"))
                .andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_04_concurrent_retry_waits_on_request_and_only_one_command_commits() throws Exception {
        List<java.util.concurrent.CompletableFuture<Integer>> commands;
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var statement=connection.prepareStatement("select id from privacy_requests where id=? for update")) {
                statement.setObject(1,id); statement.executeQuery();
            }
            commands=List.of(asyncRetry(),asyncRetry());
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select * from privacy_requests where id=%for update%'
                    """).query(Integer.class).single()>=2);
            connection.commit();
        }
        assertThat(List.of(commands.getFirst().get(15,TimeUnit.SECONDS),commands.getLast().get(15,TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(200,412);
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_STORES_RETRIED'").param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_04_retry_rechecks_capability_after_waiting_for_request_lock() throws Exception {
        java.util.concurrent.CompletableFuture<Integer> command;
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var statement=connection.prepareStatement("select id from privacy_requests where id=? for update")) {
                statement.setObject(1,id); statement.executeQuery();
            }
            command=asyncRetry();
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select * from privacy_requests where id=%for update%'
                    """).query(Integer.class).single()>=1);
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'")
                    .param(privacy.accountId()).update();
            connection.commit();
        }
        assertThat(command.get(15,TimeUnit.SECONDS)).isEqualTo(404);
        assertThat(jdbc.sql("select state from privacy_store_tasks where request_id=? and store='CACHE'").param(id).query(String.class).single()).isEqualTo("FAILED");
    }
    @Test void AC_UC16_04_retry_rolls_back_tasks_revision_receipt_and_audit_together() {
        String key=UUID.randomUUID().toString();
        org.slf4j.MDC.put(TraceContext.MDC_KEY,key);
        try {
            tx.executeWithoutResult(s -> {
                retries.retry(privacy,id,new IdempotencyKey(key),new WritePrecondition.Expected(1),
                        new com.tutorbridge.privacy.internal.PrivacyRetryService.Input("Retry"));
                s.setRollbackOnly();
            });
        } finally { org.slf4j.MDC.remove(TraceContext.MDC_KEY); }
        assertThat(jdbc.sql("select state from privacy_store_tasks where request_id=? and store='CACHE'").param(id).query(String.class).single()).isEqualTo("FAILED");
        assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from command_receipts where idempotency_key=?").param(key).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=?").param(id).query(Integer.class).single()).isZero();
    }
    private java.util.concurrent.CompletableFuture<Integer> asyncRetry() {
        return Concurrently.supply(() -> {
            try { return retry(privacy,UUID.randomUUID().toString(),1,"Retry").andReturn().getResponse().getStatus(); }
            catch (Exception e) { throw new IllegalStateException(e); }
        });
    }
    private String path() { return "/api/v1/admin/privacy/"+id+"/retry"; }
    private MockHttpServletRequestBuilder command(String key,long revision,String reason) {
        return post(path()).header("Idempotency-Key",key).header("If-Match","\""+revision+"\"")
                .contentType("application/json").content("{\"reason\":\""+reason+"\"}");
    }
    private ResultActions retry(Actor actor,String key,long revision,String reason) throws Exception {
        return request(actor,command(key,revision,reason));
    }
    private ResultActions request(Actor actor,MockHttpServletRequestBuilder builder) throws Exception {
        if (actor!=null) builder.with(sessions().as(actor));
        return mvc.perform(builder).andExpect(Contract.matches());
    }
    private Actor staff(String capability) {
        var actor=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,?,?)")
                .params(actor.accountId(),capability,actor.accountId()).update();
        return actor;
    }
}
