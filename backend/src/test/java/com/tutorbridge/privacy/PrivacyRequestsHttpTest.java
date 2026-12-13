package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import java.time.Instant;
import java.time.Duration;
import java.util.List;
import java.sql.DriverManager;
import java.util.concurrent.TimeUnit;
import com.tutorbridge.Concurrently;
import com.tutorbridge.PostgresTestSupport;
import static org.awaitility.Awaitility.await;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class PrivacyRequestsHttpTest extends HttpTest {
    @org.springframework.beans.factory.annotation.Autowired org.springframework.transaction.support.TransactionTemplate tx;
    @org.springframework.beans.factory.annotation.Autowired com.tutorbridge.privacy.internal.PrivacyHoldsService holds;
    Actor owner, other, privacy, support;
    UUID id;
    @BeforeEach void setup() {
        owner=newActor(Actor.Role.PARENT); other=newActor(Actor.Role.PARENT);
        privacy=staff("PRIVACY"); support=staff("SUPPORT");
        id=seed(owner,"STUDENT");
        var fixture=new com.tutorbridge.classes.OfferFixture(jdbc,tx);
        var student=fixture.student(); var tutor=fixture.tutor(); var need=fixture.need(student);
        UUID offer=fixture.offer(need,tutor), classroom=UUID.randomUUID();
        jdbc.sql("insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session) "
                +"values (?,?,?,?,?,'WAITING',90,150000)").params(classroom,need.id(),offer,student.id(),tutor.id()).update();
        jdbc.sql("insert into privacy_request_classes values (?,?)").params(id,classroom).update();
    }
    @AfterEach void cleanup() {
        for (var actor : new Actor[]{privacy,support})
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                    .param(actor.accountId()).update();
    }
    UUID seed(Actor requester, String scope) {
        UUID request=UUID.randomUUID(), ledger=UUID.randomUUID();
        jdbc.sql("insert into deletion_ledger(id,subject_type,subject_digest,requested_at,active_due_at) "
                +"values (?,? ,repeat('0',64),now(),now()+interval '7 days')").params(ledger,scope).update();
        jdbc.sql("""
                insert into privacy_requests(id,requester_id,scope,subject_id,state,blocked_at,active_due_at,deletion_ledger_id)
                values (?,?,?,?,'BLOCKED_PENDING_PURGE',now(),now()+interval '7 days',?)
                """).params(request,requester.accountId(),scope,UUID.randomUUID(),ledger).update();
        jdbc.sql("""
                insert into privacy_store_tasks(request_id,store,state)
                select ?,store,'PENDING' from unnest(array['DB_CONTENT','OBJECTS_AND_VERSIONS','SEGMENTS',
                'RETRIEVAL_INDEX','CACHE','DERIVATIVES']) store
                """).param(request).update();
        return request;
    }
    @Test void AC_UC16_01_reports_are_owned_or_privacy_only_and_reads_are_audited() throws Exception {
        for (var actor : new Actor[]{owner,privacy})
            request(actor,get(path())).andExpect(status().isOk()).andExpect(header().string("ETag","\"1\""))
                    .andExpect(jsonPath("$.stores.length()").value(6)).andExpect(jsonPath("$.scope").value("STUDENT"))
                    .andExpect(jsonPath("$.evidenceRef").doesNotExist()).andExpect(jsonPath("$.deletionLedgerId").doesNotExist());
        for (var actor : new Actor[]{other,support,newActor(Actor.Role.TUTOR)})
            request(actor,get(path())).andExpect(status().isNotFound());
        request(null,get(path())).andExpect(status().isUnauthorized());
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=?").param(id).query(Integer.class).single()).isEqualTo(2);
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'")
                .param(privacy.accountId()).update();
        request(privacy,get(path())).andExpect(status().isNotFound());
    }
    @Test void AC_UC16_04_failed_store_and_minimal_hold_never_claim_completion_or_expose_internal_evidence() throws Exception {
        jdbc.sql("update privacy_requests set state='PARTIAL_FAILURE' where id=?").param(id).update();
        jdbc.sql("update privacy_store_tasks set state='FAILED',last_error_code='STORE_UNAVAILABLE',evidence_ref='private-object-key' "
                +"where request_id=? and store='OBJECTS_AND_VERSIONS'").param(id).update();
        jdbc.sql("""
                insert into privacy_minimal_holds(id,request_id,approved_by,minimal_scope,reason,review_at,notified_at)
                values (?,?,?,'Minimum dispute metadata','Dispute review',now()+interval '1 day',now())
                """).params(UUID.randomUUID(),id,privacy.accountId()).update();
        request(owner,get(path())).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("PARTIAL_FAILURE"))
                .andExpect(jsonPath("$.stores[?(@.store == 'OBJECTS_AND_VERSIONS')].state").value("FAILED"))
                .andExpect(jsonPath("$.stores[?(@.store == 'OBJECTS_AND_VERSIONS')].lastErrorCode").value(org.hamcrest.Matchers.contains((Object)null)))
                .andExpect(jsonPath("$.holds[0].reason").value("Dispute review"))
                .andExpect(jsonPath("$.backupExpiryAt").isEmpty());
        request(privacy,get(path())).andExpect(status().isOk())
                .andExpect(jsonPath("$.stores[?(@.store == 'OBJECTS_AND_VERSIONS')].lastErrorCode").value("STORE_UNAVAILABLE"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("private-object-key"))));
    }
    @Test void AC_UC16_01_list_filters_within_authority_and_paginates_without_duplicates() throws Exception {
        UUID second=seed(owner,"MATERIAL_VERSION"); seed(other,"ACCOUNT");
        String list="/api/v1/privacy/requests";
        var first=request(owner,get(list).param("limit","1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(second.toString())).andReturn();
        String cursor=com.jayway.jsonpath.JsonPath.read(first.getResponse().getContentAsString(),"$.nextCursor");
        request(owner,get(list).param("limit","1").param("cursor",cursor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(id.toString())).andExpect(jsonPath("$.nextCursor").isEmpty());
        request(owner,get(list).param("scope","ACCOUNT")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(owner,get(list).param("scope","STUDENT")).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        request(owner,get(list).param("state","CLOSED")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(support,get(list)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(privacy,get(list).param("scope","ACCOUNT")).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        request(owner,get(list).param("limit","51")).andExpect(status().isUnprocessableContent());
        request(owner,get(list).param("cursor","bad")).andExpect(status().isUnprocessableContent());
        request(owner,get(list).param("state","bad")).andExpect(status().isUnprocessableContent());
    }

    @Test void AC_UC16_04_hold_is_versioned_receipted_audited_and_notified_without_restoring_access() throws Exception {
        String k=UUID.randomUUID().toString(); Instant review=Instant.now().plusSeconds(3600);
        for (var actor : new Actor[]{owner,other,support}) hold(actor,k,1,review).andExpect(status().isNotFound());
        var result=hold(privacy,k,1,review).andExpect(status().isCreated()).andExpect(header().string("ETag","\"2\""))
                .andExpect(jsonPath("$.reason").value("Dispute review")).andReturn();
        String holdId=com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(),"$.id");
        hold(privacy,k,1,review).andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(holdId));
        hold(privacy,k,1,review.plusSeconds(1)).andExpect(status().isConflict());
        hold(privacy,UUID.randomUUID().toString(),1,review).andExpect(status().isPreconditionFailed());
        hold(privacy,UUID.randomUUID().toString(),2,Instant.now().plusSeconds(31L*86400)).andExpect(status().isUnprocessableContent());
        request(owner,get(path())).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("BLOCKED_PENDING_PURGE"))
                .andExpect(jsonPath("$.stores[?(@.state == 'PENDING')]").value(org.hamcrest.Matchers.hasSize(6)))
                .andExpect(jsonPath("$.holds.length()").value(1));
        assertThat(jdbc.sql("select count(*) from notifications where event_id=? and recipient_id=?")
                .params(UUID.fromString(holdId),owner.accountId()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_MINIMAL_HOLD_CREATED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'")
                .param(privacy.accountId()).update();
        hold(privacy,k,1,review).andExpect(status().isNotFound());
        request(privacy,get("/api/v1/operations/"+result.getResponse().getHeader("X-Operation-Id"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultId").isEmpty());
    }

    @Test void AC_UC16_04_hold_without_classes_is_rejected_without_side_effects() throws Exception {
        jdbc.sql("delete from privacy_request_classes where request_id=?").param(id).update();
        hold(privacy,UUID.randomUUID().toString(),1,Instant.now().plusSeconds(3600))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRIVACY_HOLD_EMPTY"));
        assertThat(jdbc.sql("select count(*) from privacy_minimal_holds where request_id=?").param(id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single()).isEqualTo(1);
    }

    @Test void AC_UC16_04_renewal_keeps_history_and_enforces_ten_decisions_total() throws Exception {
        for (int n=0;n<10;n++)
            hold(privacy,UUID.randomUUID().toString(),n+1,Instant.now().plusSeconds(3600))
                    .andExpect(status().isCreated());
        hold(privacy,UUID.randomUUID().toString(),11,Instant.now().plusSeconds(3600))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PRIVACY_HOLD_STATE_CONFLICT"));
        assertThat(jdbc.sql("select count(*) from privacy_minimal_holds where request_id=?").param(id).query(Integer.class).single()).isEqualTo(10);
        assertThat(jdbc.sql("select count(*) from privacy_minimal_holds where request_id=? and released_at is null")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.held'")
                .param(id).query(Integer.class).single()).isEqualTo(10);
    }

    @Test void AC_UC16_04_hold_cannot_change_running_work_or_resurrect_scrubbed_content() throws Exception {
        jdbc.sql("update privacy_store_tasks set state='RUNNING',attempts=1,lease_until=now()+interval '2 minutes' "
                +"where request_id=? and store='DB_CONTENT'").param(id).update();
        hold(privacy,UUID.randomUUID().toString(),1,Instant.now().plusSeconds(3600)).andExpect(status().isConflict());
        jdbc.sql("update privacy_store_tasks set state='SUCCEEDED',completed_at=now(),evidence_ref='Synthetic actual scrub',lease_until=null "
                +"where request_id=? and store='DB_CONTENT'").param(id).update();
        hold(privacy,UUID.randomUUID().toString(),1,Instant.now().plusSeconds(3600)).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from privacy_minimal_holds where request_id=?").param(id).query(Integer.class).single()).isZero();
    }

    @Test void AC_UC16_04_concurrent_holds_wait_for_the_same_request_and_commit_one_decision() throws Exception {
        java.util.List<java.util.concurrent.CompletableFuture<Integer>> commands;
        Instant review=Instant.now().plusSeconds(3600);
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var statement=connection.prepareStatement("select id from privacy_requests where id=? for update")) {
                statement.setObject(1,id); statement.executeQuery();
            }
            commands=List.of(holdAsync(review),holdAsync(review));
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select * from privacy_requests where id=%for update%'
                    """).query(Integer.class).single()>=2);
            connection.commit();
        }
        assertThat(List.of(commands.getFirst().get(15,TimeUnit.SECONDS),commands.getLast().get(15,TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(201,412);
        assertThat(jdbc.sql("select count(*) from privacy_minimal_holds where request_id=?")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    private java.util.concurrent.CompletableFuture<Integer> holdAsync(Instant review) {
        return Concurrently.supply(() -> {
            try { return hold(privacy,UUID.randomUUID().toString(),1,review).andReturn().getResponse().getStatus(); }
            catch (Exception ex) { throw new IllegalStateException(ex); }
        });
    }
    @Test void AC_UC16_04_hold_rollback_leaves_no_hold_receipt_audit_or_notification() {
        String k=UUID.randomUUID().toString();
        org.slf4j.MDC.put("traceId",k);
        try {
            tx.executeWithoutResult(transaction -> {
                holds.hold(privacy,id,new com.tutorbridge.platform.api.IdempotencyKey(k),
                        new com.tutorbridge.platform.api.WritePrecondition.Expected(1),
                        new com.tutorbridge.privacy.internal.PrivacyHoldsService.Input("Metadata","Review",Instant.now().plusSeconds(3600)));
                transaction.setRollbackOnly();
            });
        } finally { org.slf4j.MDC.remove("traceId"); }
        assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single()).isEqualTo(1);
        for (String table : new String[]{"privacy_minimal_holds","privacy_store_tasks"}) {
            int count=jdbc.sql("select count(*) from "+table+" where request_id=?").param(id).query(Integer.class).single();
            assertThat(count).isEqualTo(table.equals("privacy_store_tasks") ? 6 : 0);
        }
        assertThat(jdbc.sql("select count(*) from command_receipts where idempotency_key=?").param(k).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=?").param(id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from notifications where target_id=?").param(id).query(Integer.class).single()).isZero();
    }
    private ResultActions hold(Actor actor, String key, long revision, Instant review) throws Exception {
        return request(actor,post("/api/v1/admin/privacy/"+id+"/hold").header("Idempotency-Key",key)
                .header("If-Match","\""+revision+"\"").contentType("application/json")
                .content("{\"minimalScope\":\"Minimum metadata\",\"reason\":\"Dispute review\",\"reviewAt\":\""+review+"\"}"));
    }
    private String path() { return "/api/v1/privacy/requests/"+id; }
    private ResultActions request(Actor actor, MockHttpServletRequestBuilder builder) throws Exception {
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
