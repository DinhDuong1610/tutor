package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.Concurrently;
import com.tutorbridge.HttpTest;
import com.tutorbridge.PostgresTestSupport;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.sql.DriverManager;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

class SupportGrantsHttpTest extends HttpTest {
    @org.springframework.test.context.DynamicPropertySource
    static void storage(org.springframework.test.context.DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.materials.storage.dir", () -> "build/test-support-materials");
    }
    @Autowired @org.springframework.beans.factory.annotation.Qualifier("materialObjectStore") com.tutorbridge.platform.api.ObjectStore store;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired com.tutorbridge.materials.source.api.SourceErasure erasure;
    Actor owner, support, other, manager;
    UUID caseId, requestId, grantId, versionId;
    static final String REASON = "{\"reason\":\"Lý do thử nghiệm\"}";

    @BeforeEach void setup() {
        var f = new OfferFixture(jdbc, tx);
        var n = f.need(f.student()); var t = f.tutor();
        UUID classId = accept.accept(t.id(), f.offer(n, t), 1, key()).id();
        owner = new Actor(t.id(), Actor.Role.TUTOR, UUID.randomUUID());
        support = staff("SUPPORT"); other = staff("SUPPORT"); manager = staff("MANAGE_SUPPORT");
        UUID materialId = UUID.randomUUID(); versionId = UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Test source')")
                .params(materialId, classId, owner.accountId()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                  state,created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'UPLOADING',now(),now()+interval '60 seconds','test.pdf','Test basis')
                """).params(versionId, materialId, classId, key()).update();
        caseId = UUID.randomUUID(); requestId = UUID.randomUUID(); grantId = UUID.randomUUID();
        jdbc.sql("""
                insert into support_cases(id,reporter_id,class_id,assignee_id,state,category,description)
                values (?,?,?,?,'IN_PROGRESS','CLASS','Test support')
                """).params(caseId, n.student().parentId(), classId, support.accountId()).update();
        jdbc.sql("""
                insert into support_grant_requests(id,case_id,requester_id,material_version_id,purpose,requested_until,state)
                values (?,?,?,?,'Test purpose',now()+interval '20 hours','PENDING')
                """).params(requestId, caseId, support.accountId(), versionId).update();
    }

    @AfterEach void cleanup() throws Exception {
        store.delete(objectKey());
        for (var actor : new Actor[]{support, other, manager})
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                    .param(actor.accountId()).update();
    }

    void approve(boolean expired) {
        jdbc.sql("update support_grant_requests set state='APPROVED' where id=?").param(requestId).update();
        jdbc.sql("""
                insert into support_access_grants(id,request_id,grantee_id,approved_by,capability,granted_at,expires_at)
                values (?,?,?,?,'VIEW_ORIGINAL',now()-interval '2 hours',
                """ + (expired ? "now()-interval '1 hour')" : "now()+interval '1 hour')"))
                .params(grantId, requestId, support.accountId(), owner.accountId()).update();
    }

    @Test void AC_UC14_01_grant_metadata_is_scoped_and_each_read_is_audited() throws Exception {
        approve(false);
        for (var actor : new Actor[]{owner, support})
            request(actor, get(grantPath())).andExpect(status().isOk()).andExpect(header().string("ETag", "\"1\""))
                    .andExpect(jsonPath("$.capability").value("VIEW_ORIGINAL"))
                    .andExpect(jsonPath("$.objectKey").doesNotExist()).andExpect(jsonPath("$.purpose").doesNotExist());
        request(other, get(grantPath())).andExpect(status().isNotFound());
        request(manager, get(grantPath())).andExpect(status().isNotFound());
        request(newActor(Actor.Role.TUTOR), get(grantPath())).andExpect(status().isNotFound());
        request(null, get(grantPath())).andExpect(status().isUnauthorized());
        assertThat(audits(grantId)).isEqualTo(2);
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(), caseId).update();
        request(other, get(grantPath())).andExpect(status().isOk());
        revokeCapability(support);
        request(support, get(grantPath())).andExpect(status().isNotFound());
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(owner.accountId()).update();
        request(owner, get(grantPath())).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_01_request_metadata_checks_requester_and_current_source_owner() throws Exception {
        String path="/api/v1/support/grant-requests/"+requestId;
        for (var actor : new Actor[]{owner,support})
            request(actor,get(path)).andExpect(status().isOk()).andExpect(header().string("ETag","\"1\""))
                    .andExpect(jsonPath("$.purpose").value("Test purpose"))
                    .andExpect(jsonPath("$.objectKey").doesNotExist());
        for (var actor : new Actor[]{other,manager,newActor(Actor.Role.TUTOR),newActor(Actor.Role.PARENT)})
            request(actor,get(path)).andExpect(status().isNotFound());
        request(null,get(path)).andExpect(status().isUnauthorized());
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(),caseId).update();
        request(support,get(path)).andExpect(status().isNotFound());
        revokeCapability(other);
        request(other,get(path)).andExpect(status().isNotFound());
        assertThat(audits(requestId)).isEqualTo(2);
    }

    @Test void AC_UC14_01_case_requests_paginate_with_grants_and_never_leak_to_reporter() throws Exception {
        approve(false);
        UUID second=UUID.randomUUID();
        jdbc.sql("""
                insert into support_grant_requests(id,case_id,requester_id,material_version_id,purpose,requested_until,state)
                values (?,?,?,?,'Second purpose',now()+interval '20 hours','PENDING')
                """).params(second,caseId,support.accountId(),versionId).update();
        String path="/api/v1/support/cases/"+caseId+"/grant-requests";
        var first=request(support,get(path).param("limit","1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].request.id").value(second.toString()))
                .andExpect(jsonPath("$.items[0].grant").isEmpty()).andReturn();
        String cursor=com.jayway.jsonpath.JsonPath.read(first.getResponse().getContentAsString(),"$.nextCursor");
        request(support,get(path).param("limit","1").param("cursor",cursor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].request.id").value(requestId.toString()))
                .andExpect(jsonPath("$.items[0].grant.id").value(grantId.toString()))
                .andExpect(jsonPath("$.nextCursor").isEmpty());
        request(manager,get(path)).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2));
        for (var actor : new Actor[]{owner,other,newActor(Actor.Role.PARENT)})
            request(actor,get(path)).andExpect(status().isNotFound());
        UUID reporterId=jdbc.sql("select reporter_id from support_cases where id=?").param(caseId).query(UUID.class).single();
        request(new Actor(reporterId,Actor.Role.PARENT,UUID.randomUUID()),get(path)).andExpect(status().isNotFound());
        request(support,get(path).param("limit","51")).andExpect(status().isUnprocessableContent());
        request(support,get(path).param("cursor","bad")).andExpect(status().isUnprocessableContent());
        revokeCapability(support);
        request(support,get(path)).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_03_cancel_replays_once_saves_reason_and_checks_current_assignment() throws Exception {
        String k = key();
        String operation = cancel(support, k, 1, REASON).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("CANCELLED"))
                .andExpect(header().string("ETag", "\"2\"" )).andReturn().getResponse().getHeader("X-Operation-Id");
        cancel(support, k, 1, REASON).andExpect(status().isOk());
        cancel(support, k, 1, "{\"reason\":\"Other reason\"}").andExpect(status().isConflict());
        cancel(support, key(), 1, REASON).andExpect(status().isPreconditionFailed());
        cancel(support, key(), 2, REASON).andExpect(status().isConflict());
        assertThat(audits(requestId)).isEqualTo(1);
        assertThat(jdbc.sql("select decision_reason from support_grant_requests where id=?")
                .param(requestId).query(String.class).single()).isEqualTo("Lý do thử nghiệm");
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(), caseId).update();
        cancel(support, k, 1, REASON).andExpect(status().isNotFound());
        cancel(other, key(), 2, REASON).andExpect(status().isNotFound());
        request(support, get("/api/v1/operations/" + operation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultId").isEmpty()).andExpect(jsonPath("$.resultType").isEmpty());
    }

    @Test void AC_UC14_01_owner_approval_is_versioned_bounded_audited_and_replayed_once() throws Exception {
        Instant until=Instant.now().plusSeconds(3600); String k=key();
        String id=approveRequest(owner,k,1,until,"VIEW_ORIGINAL").andExpect(status().isCreated())
                .andExpect(header().string("ETag","\"1\""))
                .andExpect(jsonPath("$.capability").value("VIEW_ORIGINAL"))
                .andReturn().getResponse().getContentAsString();
        UUID created=UUID.fromString(com.jayway.jsonpath.JsonPath.read(id,"$.id"));
        approveRequest(owner,k,1,until,"VIEW_ORIGINAL").andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(created.toString()));
        approveRequest(owner,k,1,until.plusSeconds(1),"VIEW_ORIGINAL").andExpect(status().isConflict());
        approveRequest(owner,key(),1,until,"VIEW_ORIGINAL").andExpect(status().isPreconditionFailed());
        assertThat(audits(created)).isEqualTo(1);
        request(owner,get("/api/v1/support/grant-requests/"+requestId)).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("APPROVED")).andExpect(header().string("ETag","\"2\""));
        jdbc.sql("update material_versions set state='REVOKED' where id=?").param(versionId).update();
        approveRequest(owner,k,1,until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
    }

    @Test void AC_UC14_01_approval_refuses_wrong_actor_scope_capability_expiry_and_stale_case() throws Exception {
        Instant until=Instant.now().plusSeconds(3600);
        for(var actor : new Actor[]{support,manager,other,newActor(Actor.Role.TUTOR),newActor(Actor.Role.PARENT)})
            approveRequest(actor,key(),1,until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
        approveRequest(null,key(),1,until,"VIEW_ORIGINAL").andExpect(status().isUnauthorized());
        approveRequest(owner,key(),1,until,"USE_AI").andExpect(status().isUnprocessableContent());
        approveRequest(owner,key(),1,Instant.now().minusSeconds(1),"VIEW_ORIGINAL").andExpect(status().isConflict());
        approveRequest(owner,key(),1,Instant.now().plusSeconds(86401),"VIEW_ORIGINAL").andExpect(status().isConflict());
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(),caseId).update();
        approveRequest(owner,key(),1,until,"VIEW_ORIGINAL").andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from support_access_grants where request_id=?")
                .param(requestId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from support_grant_requests where id=?")
                .param(requestId).query(String.class).single()).isEqualTo("PENDING");
    }

    @Test void AC_UC14_03_owner_rejection_keeps_reason_and_result_metadata_requires_current_owner() throws Exception {
        String k=key();
        for(var actor : new Actor[]{support,manager,newActor(Actor.Role.TUTOR)})
            rejectRequest(actor,key(),1).andExpect(status().isNotFound());
        String operation=rejectRequest(owner,k,1).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("REJECTED")).andExpect(header().string("ETag","\"2\""))
                .andReturn().getResponse().getHeader("X-Operation-Id");
        rejectRequest(owner,k,1).andExpect(status().isOk());
        rejectRequest(owner,key(),1).andExpect(status().isPreconditionFailed());
        rejectRequest(owner,key(),2).andExpect(status().isConflict());
        assertThat(audits(requestId)).isEqualTo(1);
        assertThat(jdbc.sql("select decision_reason from support_grant_requests where id=?")
                .param(requestId).query(String.class).single()).isEqualTo("Lý do thử nghiệm");
        request(owner,get("/api/v1/operations/"+operation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultId").value(requestId.toString()));
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(owner.accountId()).update();
        request(owner,get("/api/v1/operations/"+operation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultId").isEmpty());
    }

    @Test void AC_UC14_03_approve_and_cancel_overlap_and_commit_one_decision() throws Exception {
        Instant until=Instant.now().plusSeconds(3600);
        var results=race(i -> (i==0 ? approveRequest(owner,key(),1,until,"VIEW_ORIGINAL") : cancel(support,key(),1,REASON))
                .andReturn().getResponse().getStatus());
        assertThat(results).isIn(List.of(201,412),List.of(412,200));
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? or object_id in "
                +"(select id from support_access_grants where request_id=?)").params(requestId,requestId)
                .query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_cancel_rejects_other_roles_headers_and_nonpending_requests() throws Exception {
        for (var actor : new Actor[]{owner, other, manager})
            cancel(actor, key(), 1, REASON).andExpect(status().isNotFound());
        request(support, post(cancelPath()).contentType(MediaType.APPLICATION_JSON).content(REASON))
                .andExpect(status().isBadRequest());
        request(support, post(cancelPath()).header("Idempotency-Key", key()).contentType(MediaType.APPLICATION_JSON).content(REASON))
                .andExpect(status().isPreconditionRequired());
        cancel(support, key(), 1, "{\"reason\":\" \"}").andExpect(status().isUnprocessableContent());
        approve(false);
        cancel(support, key(), 1, REASON).andExpect(status().isConflict());
        assertThat(audits(requestId)).isZero();
    }

    @Test void AC_UC14_01_grantor_revoke_is_receipted_audited_and_preserves_first_reason() throws Exception {
        approve(false); String k = key();
        for (var actor : new Actor[]{other, newActor(Actor.Role.TUTOR)})
            revoke(actor, key(), 1, REASON).andExpect(status().isNotFound());
        revoke(owner, k, 1, REASON).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("SUCCEEDED"))
                .andExpect(header().string("ETag", "\"2\""));
        revoke(owner, k, 1, REASON).andExpect(status().isOk());
        revoke(owner, k, 1, "{\"reason\":\"Other\"}").andExpect(status().isConflict());
        revoke(owner, key(), 1, REASON).andExpect(status().isPreconditionFailed());
        revoke(owner, key(), 2, REASON).andExpect(status().isConflict());
        assertThat(audits(grantId)).isEqualTo(1);
        assertThat(jdbc.sql("select revocation_reason from support_access_grants where id=?")
                .param(grantId).query(String.class).single()).isEqualTo("Lý do thử nghiệm");
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_01_original_missing_bytes_fail_closed_without_read_audit() throws Exception {
        approve(false);
        request(support, get(grantPath() + "/original")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SUPPORT_SOURCE_UNAVAILABLE"));
        for (var actor : new Actor[]{owner, other, manager})
            request(actor, get(grantPath() + "/original")).andExpect(status().isNotFound());
        assertThat(audits(grantId)).isZero();
    }

    @Test void AC_UC14_01_expired_grant_rejects_original_before_source_or_storage() throws Exception {
        approve(true);
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
        assertThat(audits(grantId)).isZero();
    }

    @Test void AC_UC14_01_reassignment_and_capability_revocation_block_original() throws Exception {
        approve(false);
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(), caseId).update();
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
        request(other, get(grantPath() + "/original")).andExpect(status().isNotFound());
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(support.accountId(), caseId).update();
        revokeCapability(support);
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_01_resolved_cases_block_original_without_erasing_grant_history() throws Exception {
        approve(false);
        jdbc.sql("update support_cases set state='RESOLVED',resolution='Test result' where id=?").param(caseId).update();
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
        request(support, get(grantPath())).andExpect(status().isOk()).andExpect(jsonPath("$.revokedAt").isEmpty());
    }

    @Test void AC_UC14_01_future_grants_do_not_authorize_original_reads() throws Exception {
        jdbc.sql("update support_grant_requests set state='APPROVED' where id=?").param(requestId).update();
        jdbc.sql("""
                insert into support_access_grants(id,request_id,grantee_id,approved_by,capability,granted_at,expires_at)
                values (?,?,?,?,'VIEW_ORIGINAL',now()+interval '1 hour',now()+interval '2 hours')
                """).params(grantId, requestId, support.accountId(), owner.accountId()).update();
        request(support, get(grantPath() + "/original")).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_03_revoke_requires_headers_and_current_grantor_account_on_replay() throws Exception {
        approve(false);
        request(owner, delete(grantPath()).contentType(MediaType.APPLICATION_JSON).content(REASON))
                .andExpect(status().isBadRequest());
        request(owner, delete(grantPath()).header("Idempotency-Key", key()).contentType(MediaType.APPLICATION_JSON).content(REASON))
                .andExpect(status().isPreconditionRequired());
        request(null, get(grantPath() + "/original")).andExpect(status().isUnauthorized());
        String k = key();
        revoke(owner, k, 1, REASON).andExpect(status().isOk());
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(owner.accountId()).update();
        revoke(owner, k, 1, REASON).andExpect(status().isNotFound());
        assertThat(audits(grantId)).isEqualTo(1);
    }

    @Test void AC_UC14_03_competing_cancel_commands_have_one_committed_decision() throws Exception {
        var results = race(i -> cancel(support, key(), 1, REASON).andReturn().getResponse().getStatus());
        assertThat(results).containsExactlyInAnyOrder(200, 412);
        assertThat(audits(requestId)).isEqualTo(1);
    }

    @Test void AC_UC14_03_competing_revoke_commands_have_one_committed_decision() throws Exception {
        approve(false);
        var results = race(i -> revoke(owner, key(), 1, REASON).andReturn().getResponse().getStatus());
        assertThat(results).containsExactlyInAnyOrder(200, 412);
        assertThat(audits(grantId)).isEqualTo(1);
    }

    private List<Integer> race(Concurrently.Indexed<Integer> command) throws Exception {
        List<CompletableFuture<Integer>> results;
        try (var connection = DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),
                "tutorbridge_app", PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var lock = connection.prepareStatement("select id from support_cases where id=? for update")) {
                lock.setObject(1, caseId); lock.executeQuery();
            }
            results = List.of(submit(command, 0), submit(command, 1));
            // Observe two real connections waiting on the held case row before releasing either.
            await().atMost(Duration.ofSeconds(10)).pollInterval(Duration.ofMillis(20)).until(() ->
                    jdbc.sql("""
                            select count(*) from pg_stat_activity where wait_event_type='Lock'
                            and query like 'select * from support_cases where id=%for update%'
                            """).query(Integer.class).single() >= 2);
            connection.commit();
        }
        return List.of(results.getFirst().get(10, TimeUnit.SECONDS), results.getLast().get(10, TimeUnit.SECONDS));
    }

    private CompletableFuture<Integer> submit(Concurrently.Indexed<Integer> command, int index) {
        return Concurrently.supply(() -> {
            try { return command.call(index); }
            catch (Exception e) { throw new IllegalStateException(e); }
        });
    }


    @Test void AC_UC14_01_request_persists_real_owner_and_rechecks_permissions_on_replay() throws Exception {
        String k=key(); Instant until=Instant.now().plusSeconds(3600);
        var result=createRequest(support,k,1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isCreated())
                .andExpect(header().string("ETag","\"1\""))
                .andExpect(jsonPath("$.state").value("PENDING"))
                .andExpect(jsonPath("$.ownerAccountId").doesNotExist()).andReturn();
        UUID created=UUID.fromString(com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(),"$.id"));
        assertThat(jdbc.sql("select owner_account_id from support_grant_requests where id=?")
                .param(created).query(UUID.class).single()).isEqualTo(owner.accountId());
        createRequest(support,k,1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(created.toString()));
        createRequest(support,k,1,versionId,until.plusSeconds(1),"VIEW_ORIGINAL").andExpect(status().isConflict());
        createRequest(support,key(),999,versionId,until,"VIEW_ORIGINAL").andExpect(status().isPreconditionFailed());
        assertThat(audits(created)).isEqualTo(1);
        jdbc.sql("update material_versions set state='REVOKED' where id=?").param(versionId).update();
        createRequest(support,k,1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
    }

    @Test void AC_UC14_01_request_rejects_outsiders_wrong_source_state_and_unbounded_expiry() throws Exception {
        Instant until=Instant.now().plusSeconds(3600);
        for (var actor : new Actor[]{owner,other,manager,newActor(Actor.Role.PARENT)})
            createRequest(actor,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
        createRequest(null,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isUnauthorized());
        createRequest(support,key(),1,UUID.randomUUID(),until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
        createRequest(support,key(),1,versionId,until,"USE_AI").andExpect(status().isUnprocessableContent());
        createRequest(support,key(),1,versionId,Instant.now().plusSeconds(86410),"VIEW_ORIGINAL").andExpect(status().isUnprocessableContent());
        createRequest(support,key(),1,versionId,Instant.now().minusSeconds(10),"VIEW_ORIGINAL").andExpect(status().isUnprocessableContent());
        jdbc.sql("update support_cases set class_id=null where id=?").param(caseId).update();
        createRequest(support,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isNotFound());
        assertThat(jdbc.sql("select count(*) from support_grant_requests where case_id=?").param(caseId).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_01_owner_queue_and_reporter_case_list_filter_before_pagination() throws Exception {
        // Legacy rows with no projection stay invisible, rather than leaking to another owner.
        String queue="/api/v1/support/grant-requests";
        request(owner,get(queue)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        Instant until=Instant.now().plusSeconds(3600);
        var first=createRequest(support,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isCreated()).andReturn();
        String firstId=com.jayway.jsonpath.JsonPath.read(first.getResponse().getContentAsString(),"$.id");
        var second=createRequest(support,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isCreated()).andReturn();
        String secondId=com.jayway.jsonpath.JsonPath.read(second.getResponse().getContentAsString(),"$.id");
        var page=request(owner,get(queue).param("limit","1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].request.id").value(secondId)).andReturn();
        String cursor=com.jayway.jsonpath.JsonPath.read(page.getResponse().getContentAsString(),"$.nextCursor");
        request(owner,get(queue).param("limit","1").param("cursor",cursor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].request.id").value(firstId)).andExpect(jsonPath("$.nextCursor").isEmpty());
        request(newActor(Actor.Role.TUTOR),get(queue)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        for (var actor : new Actor[]{support,manager,newActor(Actor.Role.PARENT)})
            request(actor,get(queue)).andExpect(status().isNotFound());
        request(owner,get(queue).param("limit","51")).andExpect(status().isUnprocessableContent());
        request(owner,get(queue).param("cursor","bad")).andExpect(status().isUnprocessableContent());
        jdbc.sql("update support_cases set reporter_id=? where id=?").params(owner.accountId(),caseId).update();
        String casePath="/api/v1/support/cases/"+caseId+"/grant-requests";
        request(owner,get(casePath)).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2));
        // Projection alone cannot grant access after the current source owner changes.
        var replacement=newActor(Actor.Role.TUTOR);
        jdbc.sql("update materials set owner_id=? where id=(select material_id from material_versions where id=?)")
                .params(replacement.accountId(),versionId).update();
        request(owner,get(queue)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(owner,get(casePath)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
    }

    @Test void AC_UC14_01_original_reads_real_pdf_then_blocks_revocation_and_locked_owner() throws Exception {
        approve(false);
        for (String mime : new String[]{"application/pdf"}) {
            byte[] bytes="Fixture bytes for support original".getBytes(java.nio.charset.StandardCharsets.UTF_8);
            try (var staged=store.stage(new java.io.ByteArrayInputStream(bytes),bytes.length)) { staged.commit(objectKey()); }
            jdbc.sql("update material_versions set media_type=?,size_bytes=? where id=?").params(mime,bytes.length,versionId).update();
            request(support,get(grantPath()+"/original")).andExpect(status().isOk())
                    .andExpect(content().contentType(mime)).andExpect(content().bytes(bytes))
                    .andExpect(header().string("Cache-Control","private, no-store"))
                    .andExpect(header().string("Content-Disposition","inline"))
                    .andExpect(header().string("X-Content-Type-Options","nosniff"));
        }
        assertThat(audits(grantId)).isEqualTo(1);
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(owner.accountId()).update();
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        jdbc.sql("update accounts set status='ACTIVE' where id=?").param(owner.accountId()).update();
        jdbc.sql("update material_versions set state='REVOKED' where id=?").param(versionId).update();
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        assertThat(audits(grantId)).isEqualTo(1);
    }

    @Test void AC_UC14_01_grantee_and_manager_revoke_without_granting_original_read_access() throws Exception {
        approve(false);
        String k=key();
        // Self-return remains allowed after case reassignment, but requires current SUPPORT.
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(other.accountId(),caseId).update();
        revoke(support,k,1,REASON).andExpect(status().isOk());
        revoke(support,k,1,REASON).andExpect(status().isOk());
        revokeCapability(support);
        revoke(support,k,1,REASON).andExpect(status().isNotFound());
        jdbc.sql("update support_access_grants set revision=revision+1 where id=?").param(grantId).update();
        // Manager acts even without assignment and never gets the original.
        request(manager,get(grantPath()+"/original")).andExpect(status().isNotFound());
        revoke(manager,key(),2,REASON).andExpect(status().isPreconditionFailed());
        revoke(manager,key(),3,REASON).andExpect(status().isConflict());
    }

    @Test void AC_UC14_01_manager_can_revoke_and_replay_checks_current_capability() throws Exception {
        approve(false); String k=key();
        revoke(manager,k,1,REASON).andExpect(status().isOk());
        revoke(manager,k,1,REASON).andExpect(status().isOk());
        assertThat(audits(grantId)).isEqualTo(1);
        revokeCapability(manager);
        revoke(manager,k,1,REASON).andExpect(status().isNotFound());
    }

    private String objectKey() {
        return jdbc.sql("select object_key from material_versions where id=?").param(versionId).query(String.class).single();
    }

    @Test void AC_UC14_01_request_approve_read_revoke_with_real_storage() throws Exception {
        Instant until=Instant.now().plusSeconds(3600);
        var created=createRequest(support,key(),1,versionId,until,"VIEW_ORIGINAL").andExpect(status().isCreated()).andReturn();
        requestId=UUID.fromString(com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(),"$.id"));
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        var approved=approveRequest(owner,key(),1,until.minusSeconds(1),"VIEW_ORIGINAL").andExpect(status().isCreated()).andReturn();
        grantId=UUID.fromString(com.jayway.jsonpath.JsonPath.read(approved.getResponse().getContentAsString(),"$.id"));
        byte[] bytes="%PDF-1.7\nSupport fixture".getBytes(java.nio.charset.StandardCharsets.UTF_8);
        try (var staged=store.stage(new java.io.ByteArrayInputStream(bytes),bytes.length)) { staged.commit(objectKey()); }
        jdbc.sql("update material_versions set size_bytes=? where id=?").params(bytes.length,versionId).update();
        request(support,get(grantPath()+"/original")).andExpect(status().isOk()).andExpect(content().bytes(bytes));
        revoke(owner,key(),1,REASON).andExpect(status().isOk());
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='SUPPORT_ORIGINAL_READ'")
                .param(grantId).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_concurrent_request_replays_commit_one_request() throws Exception {
        String k=key(); Instant until=Instant.now().plusSeconds(3600);
        assertThat(race(i -> createRequest(support,k,1,versionId,until,"VIEW_ORIGINAL").andReturn().getResponse().getStatus()))
                .containsExactly(201,201);
        assertThat(jdbc.sql("select count(*) from support_grant_requests where case_id=? and owner_account_id=?")
                .params(caseId,owner.accountId()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and idempotency_key=?")
                .params(support.accountId(),k).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void INV_22_43_original_rechecks_capability_after_waiting_for_source_lock() throws Exception {
        approve(false);
        try (var connection=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var statement=connection.prepareStatement("select id from material_versions where id=? for update")) {
                statement.setObject(1,versionId); statement.executeQuery();
            }
            var command=Concurrently.supply(() -> {
                try { return request(support,get(grantPath()+"/original")).andReturn().getResponse().getStatus(); }
                catch (Exception ex) { throw new IllegalStateException(ex); }
            });
            await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select material_id from material_versions where id=%for update%'
                    """).query(Integer.class).single()>=1);
            revokeCapability(support);
            connection.commit();
            assertThat(command.get(15,TimeUnit.SECONDS)).isEqualTo(404);
        }
        assertThat(audits(grantId)).isZero();
    }

    @Test void AC_UC16_04_source_tombstone_blocks_original_after_snapshot_restore_and_reapplication() throws Exception {
        approve(false);
        var first=tx.execute(s -> erasure.reapplySourceBlock(versionId,10)).orElseThrow();
        assertThat(first.epoch()).isEqualTo(10);
        assertThat(first.state()).isEqualTo("REVOKED");
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        var replay=tx.execute(s -> erasure.reapplySourceBlock(versionId,10)).orElseThrow();
        assertThat(replay).isEqualTo(first);
        jdbc.sql("update material_versions set state='UPLOADING' where id=?").param(versionId).update();
        var reapplied=tx.execute(s -> erasure.reapplySourceBlock(versionId,10)).orElseThrow();
        assertThat(reapplied.epoch()).isGreaterThan(first.epoch());
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
        var absent=tx.execute(s -> erasure.reapplySourceBlock(UUID.randomUUID(),10));
        assertThat(absent).isEmpty();
        jdbc.sql("update material_versions set state='DELETED' where id=?").param(versionId).update();
        assertThat(tx.execute(s -> erasure.reapplySourceBlock(versionId,20)).orElseThrow().state()).isEqualTo("DELETED");
        request(support,get(grantPath()+"/original")).andExpect(status().isNotFound());
    }
    private ResultActions createRequest(Actor actor, String k, long revision, UUID source, Instant until, String capability) throws Exception {
        return request(actor,post("/api/v1/admin/cases/"+caseId+"/grant-requests")
                .header("Idempotency-Key",k).header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON)
                .content("{\"materialVersionId\":\""+source+"\",\"purpose\":\"Test purpose\",\"requestedUntil\":\""+until+"\",\"capability\":\""+capability+"\"}"));
    }

    private String grantPath() { return "/api/v1/support/grants/" + grantId; }
    private ResultActions approveRequest(Actor actor, String k, long revision, Instant until, String capability) throws Exception {
        return request(actor,post("/api/v1/support/grant-requests/"+requestId+"/approve")
                .header("Idempotency-Key",k).header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON)
                .content("{\"expiresAt\":\""+until+"\",\"capability\":\""+capability+"\"}"));
    }
    private ResultActions rejectRequest(Actor actor, String k, long revision) throws Exception {
        return request(actor,post("/api/v1/support/grant-requests/"+requestId+"/reject")
                .header("Idempotency-Key",k).header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON).content(REASON));
    }
    private String cancelPath() { return "/api/v1/support/grant-requests/" + requestId + "/cancel"; }
    private ResultActions cancel(Actor actor, String k, long revision, String body) throws Exception {
        return request(actor, post(cancelPath()).header("Idempotency-Key", k).header("If-Match", "\"" + revision + "\"")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions revoke(Actor actor, String k, long revision, String body) throws Exception {
        return request(actor, delete(grantPath()).header("Idempotency-Key", k).header("If-Match", "\"" + revision + "\"")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions request(Actor actor, MockHttpServletRequestBuilder builder) throws Exception {
        if (actor != null) builder.with(sessions().as(actor));
        return mvc.perform(builder).andExpect(Contract.matches());
    }
    private Actor staff(String capability) {
        var actor = newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,?,?)")
                .params(actor.accountId(), capability, actor.accountId()).update();
        return actor;
    }
    private void revokeCapability(Actor actor) {
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                .param(actor.accountId()).update();
    }
    private int audits(UUID id) {
        return jdbc.sql("select count(*) from audit_events where object_id=?").param(id).query(Integer.class).single();
    }
    private static String key() { return UUID.randomUUID().toString(); }
}
