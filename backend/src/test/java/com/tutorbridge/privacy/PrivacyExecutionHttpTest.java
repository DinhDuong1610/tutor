package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.tutorbridge.*;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.PrivacyPurgeService;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

@org.springframework.context.annotation.Import(PrivacyExecutionHttpTest.TimeConfiguration.class)
class PrivacyExecutionHttpTest extends HttpTest {
    static class TestClock extends java.time.Clock {
        volatile java.time.Duration lag=java.time.Duration.ZERO;
        @Override public java.time.Instant instant() { return java.time.Instant.now().minus(lag); }
        @Override public java.time.ZoneId getZone() { return java.time.ZoneOffset.UTC; }
        @Override public java.time.Clock withZone(java.time.ZoneId zone) { return java.time.Clock.offset(java.time.Clock.system(zone),lag.negated()); }
    }
    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    static class TimeConfiguration {
        @org.springframework.context.annotation.Bean @org.springframework.context.annotation.Primary
        TestClock erasureClock() { return new TestClock(); }
    }
    @Autowired TestClock testClock;
    private static final String STORAGE=java.nio.file.Path.of("build","test-privacy-execution",UUID.randomUUID().toString()).toAbsolutePath().toString();
    @org.springframework.test.context.DynamicPropertySource
    static void storage(org.springframework.test.context.DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.materials.storage.dir",() -> STORAGE);
    }
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired PrivacyPurgeService purge;
    @Autowired com.tutorbridge.privacy.internal.PrivacyCreationService creation;
    @Autowired @org.springframework.beans.factory.annotation.Qualifier("materialObjectStore") ObjectStore store;
    Actor owner,parent;
    UUID classroom,source,plan;
    String objectKey;
    @AfterEach void removeTestRequests() {
        if (privacy!=null) jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                .param(privacy.accountId()).update();
        if (owner==null) return;
        tx.executeWithoutResult(s -> {
            var ids=jdbc.sql("select id from privacy_requests where requester_id=?").param(owner.accountId()).query(UUID.class).list();
            for (var id:ids) {
                UUID ledger=jdbc.sql("select deletion_ledger_id from privacy_requests where id=?").param(id).query(UUID.class).single();
                for (String table:java.util.List.of("privacy_request_sources","privacy_request_classes","privacy_store_tasks","privacy_minimal_holds"))
                    jdbc.sql("delete from "+table+" where request_id=?").param(id).update();
                jdbc.sql("delete from privacy_ledger_exports where deletion_ledger_id=?").param(ledger).update();
                jdbc.sql("delete from privacy_requests where id=?").param(id).update();
                jdbc.sql("delete from deletion_ledger where id=?").param(ledger).update();
            }
            jdbc.sql("delete from privacy_creation_intents where requester_id=?").param(owner.accountId()).update();
        });
    }
    @BeforeEach void fixture() throws Exception {
        testClock.lag=java.time.Duration.ZERO;
        var f=new OfferFixture(jdbc,tx); var student=f.student(); var tutor=f.tutor();
        classroom=accept.accept(tutor.id(),f.offer(f.need(student),tutor),1,UUID.randomUUID().toString()).id();
        owner=new Actor(tutor.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(student.parentId(),Actor.Role.PARENT,UUID.randomUUID());
        source=UUID.randomUUID(); objectKey=UUID.randomUUID().toString(); UUID material=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic erasure source')")
                .params(material,classroom,owner.accountId()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                state,created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'UPLOADING',now(),now()+interval '60 seconds','test.pdf','Synthetic')
                """).params(source,material,classroom,objectKey).update();
        try(var staged=store.stage(new java.io.ByteArrayInputStream("%PDF-test".getBytes(StandardCharsets.UTF_8)),10)) { staged.commit(objectKey); }
    }
    private String token(Actor actor) throws Exception {
        String token=UUID.randomUUID().toString();
        String digest=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        jdbc.sql("insert into auth_challenges(id,account_id,purpose,token_digest,expires_at) values (?,?,'REAUTH',?,now()+interval '5 minutes')")
                .params(UUID.randomUUID(),actor.accountId(),digest).update();
        return token;
    }
    private ResultActions create(Actor actor,String scope,UUID subject,String token,String key) throws Exception {
        return mvc.perform(post("/api/v1/privacy/requests").with(sessions().as(actor)).header("Idempotency-Key",key)
                .contentType(MediaType.APPLICATION_JSON).content("{\"scope\":\""+scope+"\",\"subjectId\":\""+subject+"\",\"reauthToken\":\""+token+"\"}"))
                .andExpect(Contract.matches());
    }
    private UUID createSource() throws Exception {
        var result=create(owner,"MATERIAL_VERSION",source,token(owner),UUID.randomUUID().toString())
                .andExpect(status().isAccepted()).andReturn();
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(result.getResponse().getContentAsString(),"$.id"));
    }
    @Test void AC_UC16_01_reauth_is_owned_fresh_single_use_and_student_is_out_of_scope() throws Exception {
        create(parent,"MATERIAL_VERSION",source,token(parent),UUID.randomUUID().toString()).andExpect(status().isNotFound());
        create(owner,"ACCOUNT",parent.accountId(),token(owner),UUID.randomUUID().toString()).andExpect(status().isNotFound());
        create(owner,"STUDENT",UUID.randomUUID(),token(owner),UUID.randomUUID().toString()).andExpect(status().isUnprocessableContent());
        create(owner,"MATERIAL_VERSION",source,"invalid",UUID.randomUUID().toString()).andExpect(status().isUnprocessableContent());
        create(owner,"MATERIAL_VERSION",source,token(parent),UUID.randomUUID().toString()).andExpect(status().isUnprocessableContent());
        String expired=token(owner);
        jdbc.sql("update auth_challenges set created_at=now()-interval '10 minutes',expires_at=now()-interval '5 minutes' where account_id=?")
                .param(owner.accountId()).update();
        create(owner,"MATERIAL_VERSION",source,expired,UUID.randomUUID().toString()).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("UPLOADING");
    }
    @Test void AC_UC16_01_FK17_student_scope_guides_to_support_without_side_effects_or_consuming_reauth() throws Exception {
        UUID student=jdbc.sql("select student_id from classes where id=?").param(classroom).query(UUID.class).single();
        String reauth=token(parent), key=UUID.randomUUID().toString();
        for (UUID subject : java.util.List.of(student,UUID.randomUUID())) {
            create(parent,"STUDENT",subject,reauth,key).andExpect(status().isUnprocessableContent())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                    .andExpect(jsonPath("$.detail").value("Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ."));
        }
        for (String table : java.util.List.of("privacy_creation_intents","privacy_requests"))
            assertThat(jdbc.sql("select count(*) from "+table+" where requester_id=?")
                    .param(parent.accountId()).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from command_receipts where idempotency_key=?")
                .param(key).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("UPLOADING");
        assertThat(jdbc.sql("select count(*) from auth_challenges where account_id=? and consumed_at is null")
                .param(parent.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_01_create_blocks_source_and_replays_without_storing_reauth_secret() throws Exception {
        String token=token(owner), key=UUID.randomUUID().toString();
        var first=create(owner,"MATERIAL_VERSION",source,token,key).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.stores.length()").value(6)).andReturn().getResponse();
        create(owner,"MATERIAL_VERSION",source,token,key).andExpect(status().isAccepted())
                .andExpect(content().json(first.getContentAsString()));
        create(owner,"ACCOUNT",owner.accountId(),token,key).andExpect(status().isConflict());
        create(owner,"ACCOUNT",owner.accountId(),token,UUID.randomUUID().toString()).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("REVOKED");
        assertThat(jdbc.sql("select state from command_receipts where actor_id=? and command_type='CREATE_PRIVACY_REQUEST'")
                .param(owner.accountId()).query(String.class).single()).isEqualTo("SUCCEEDED");
        assertThat(jdbc.sql("select row_to_json(i)::text from privacy_creation_intents i where requester_id=?")
                .param(owner.accountId()).query(String.class).single()).doesNotContain(token);
    }
    @Test void AC_UC16_04_six_real_stores_purge_then_wait_for_backup_and_close_once() throws Exception {
        UUID id=createSource();
        assertThat(purge.sweep()).isGreaterThanOrEqualTo(6);
        assertThat(store.exists(objectKey)).isFalse();
        assertThat(jdbc.sql("select count(*) from privacy_store_tasks where request_id=? and state='SUCCEEDED' and evidence_ref is not null")
                .param(id).query(Integer.class).single()).isEqualTo(6);
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        purge.sweep(); assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        testClock.lag=java.time.Duration.ofDays(2);
        purge.sweep(); assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        testClock.lag=java.time.Duration.ZERO;
        purge.sweep(); purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.closed'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_account_ends_classes_releases_bookings_and_revokes_sessions_atomically() throws Exception {
        UUID session=UUID.randomUUID();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,owner.accountId(),UUID.randomUUID().toString()).update();
        jdbc.sql("update accounts set display_name='Synthetic tutor' where id=?").param(owner.accountId()).update();
        var response=create(owner,"ACCOUNT",owner.accountId(),token(owner),UUID.randomUUID().toString()).andExpect(status().isAccepted()).andReturn().getResponse();
        UUID id=UUID.fromString(com.jayway.jsonpath.JsonPath.read(response.getContentAsString(),"$.id"));
        assertThat(jdbc.sql("select status from accounts where id=?").param(owner.accountId()).query(String.class).single()).isEqualTo("DELETED");
        assertThat(jdbc.sql("select status from classes where id=?").param(classroom).query(String.class).single()).isEqualTo("ENDED");
        assertThat(jdbc.sql("select revoked_at is not null from auth_sessions where id=?").param(session).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select count(*) from resource_bookings b join lesson_sessions s on s.id=b.session_id where s.class_id=? and b.active")
                .param(classroom).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type in ('CLASS_ENDED','class.ended.learning','class.ended.materials')")
                .param(classroom).query(Integer.class).single()).isEqualTo(3);
        purge.sweep();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(jdbc.sql("select display_name is null from accounts where id=?").param(owner.accountId()).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select count(*) from class_end_records where class_id=? and cancelled_future_sessions>0")
                .param(classroom).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_K12_approved_content_is_scrubbed_only_through_a_leased_request() throws Exception {
        UUID lesson=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classroom).query(UUID.class).single();
        UUID head=UUID.randomUUID(),version=UUID.randomUUID(),segment=UUID.randomUUID(),activity=UUID.randomUUID();
        jdbc.sql("insert into lesson_plans(id,class_id,session_id) values (?,?,?)").params(head,classroom,lesson).update();
        jdbc.sql("""
                insert into plan_versions(id,plan_id,class_id,version,origin,status,title,goal,created_by)
                values (?,?,?,1,'MANUAL','DRAFT','Synthetic title','Synthetic private goal',?)
                """).params(version,head,classroom,owner.accountId()).update();
        int duration=jdbc.sql("select duration_minutes from classes where id=?").param(classroom).query(Integer.class).single();
        jdbc.sql("insert into plan_activities(id,plan_version_id,class_id,ordinal,kind,content,minutes) values (?,?,?,1,'PRACTICE','Synthetic activity',?)")
                .params(activity,version,classroom,duration).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content) values (?,?,?,1,'p1','Synthetic extracted content')")
                .params(segment,source,classroom).update();
        jdbc.sql("insert into plan_dependencies values (?,?,?,1)").params(version,source,classroom).update();
        jdbc.sql("insert into plan_citations(id,plan_version_id,material_version_id,class_id,segment_id,activity_id,cited_excerpt) values (?,?,?,?,?,?,'Synthetic citation')")
                .params(UUID.randomUUID(),version,source,classroom,segment,activity).update();
        jdbc.sql("insert into private_plan_answers values (?,?,'Synthetic secret answer')").params(version,classroom).update();
        jdbc.sql("update plan_versions set status='APPROVED',approved_by=?,approved_at=now(),warnings_resolved=true where id=?")
                .params(owner.accountId(),version).update();
        assertThatThrownBy(() -> jdbc.sql("update plan_versions set goal='Changed' where id=?").param(version).update())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        UUID id=createSource();
        assertThatThrownBy(() -> jdbc.sql("select privacy_scrub_plans(?)").param(id).query(Integer.class).single())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        hold(id,java.time.Instant.now().plusSeconds(86400));
        jdbc.sql("update privacy_requests set state='PURGING' where id=?").param(id).update();
        jdbc.sql("update privacy_store_tasks set state='RUNNING',attempts=1,lease_until=now()+interval '2 minutes' where request_id=? and store='DERIVATIVES'")
                .param(id).update();
        assertThat(jdbc.sql("select privacy_scrub_plans(?)").param(id).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update privacy_store_tasks set state='PENDING',lease_until=null where request_id=? and store='DERIVATIVES'").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("HELD_MINIMAL");
        assertThat(jdbc.sql("select goal from plan_versions where id=?").param(version).query(String.class).single()).isEqualTo("[erased]");
        assertThat(jdbc.sql("select count(*) from private_plan_answers where plan_version_id=?").param(version).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from plan_citations where plan_version_id=?").param(version).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from source_segments where material_version_id=?").param(source).query(Integer.class).single()).isZero();
        assertThatThrownBy(() -> jdbc.sql("update plan_versions set title='Changed' where id=?").param(version).update())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
    @Test void AC_UC16_04_failed_object_store_retries_without_unblocking_or_fabricating_evidence() throws Exception {
        UUID id=createSource();
        jdbc.sql("update material_versions set object_key=? where id=?").params("../invalid-"+source,source).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
        assertThat(jdbc.sql("select state from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'")
                .param(id).query(String.class).single()).isEqualTo("FAILED");
        assertThat(jdbc.sql("select evidence_ref is null from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'")
                .param(id).query(Boolean.class).single()).isTrue();
        jdbc.sql("update material_versions set object_key=? where id=?").params(objectKey,source).update();
        jdbc.sql("update privacy_store_tasks set retry_at=now()-interval '1 second' where request_id=? and state='FAILED'").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(store.exists(objectKey)).isFalse();
    }
    @Test void AC_UC16_04_manual_retry_after_exhaustion_purges_real_bytes_without_resetting_the_fence() throws Exception {
        UUID id=createSource();
        jdbc.sql("update material_versions set object_key=? where id=?").params("../invalid-"+source,source).update();
        for (int n=0;n<3;n++) {
            purge.sweep();
            jdbc.sql("update privacy_store_tasks set retry_at=now()-interval '1 second' where request_id=? and state='FAILED'").param(id).update();
        }
        assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
        assertThat(jdbc.sql("select attempts from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'").param(id).query(Integer.class).single()).isEqualTo(3);
        assertThat(store.exists(objectKey)).isTrue();
        jdbc.sql("update material_versions set object_key=? where id=?").params(objectKey,source).update();
        privacy=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'PRIVACY',?)")
                .params(privacy.accountId(),privacy.accountId()).update();
        long revision=jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single();
        mvc.perform(post("/api/v1/admin/privacy/"+id+"/retry").with(sessions().as(privacy))
                .header("Idempotency-Key",UUID.randomUUID().toString()).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Storage repaired\"}"))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("PURGING"));
        assertThat(store.exists(objectKey)).isTrue(); // Queued is not completed.
        purge.sweep();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(store.exists(objectKey)).isFalse();
        assertThat(jdbc.sql("select attempts from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'").param(id).query(Integer.class).single()).isEqualTo(4);
        assertThat(jdbc.sql("select count(*) from privacy_store_tasks where request_id=? and state='SUCCEEDED' and evidence_ref is not null").param(id).query(Integer.class).single()).isEqualTo(6);
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("DELETED");
    }
    @Test void AC_UC16_04_a_failed_final_commit_resumes_from_the_accepted_intent_without_reauth_secret() throws Exception {
        var input=new com.tutorbridge.privacy.internal.PrivacyCreationService.Input("MATERIAL_VERSION",source,token(owner));
        // The existing audit API refuses a missing trace. Failure occurs after all final transaction writes.
        assertThat(TraceContext.current()).isNull();
        assertThatThrownBy(() -> creation.create(owner,new IdempotencyKey(UUID.randomUUID().toString()),input))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("trace id");
        UUID id=jdbc.sql("select id from privacy_creation_intents where subject_id=?").param(source).query(UUID.class).single();
        assertThat(jdbc.sql("select count(*) from privacy_requests where id=?").param(id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("UPLOADING");
        jdbc.sql("delete from command_receipts where id=(select command_id from privacy_creation_intents where id=?)").param(id).update();
        purge.sweep();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_REQUEST_CREATED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC16_01_duplicate_commands_really_wait_on_postgres_and_commit_one_request() throws Exception {
        String secret=token(owner),key=UUID.randomUUID().toString();
        java.util.List<java.util.concurrent.CompletableFuture<Integer>> calls;
        try(var connection=java.sql.DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try(var statement=connection.prepareStatement("select id from classes where id=? for update")) {
                statement.setObject(1,classroom); statement.executeQuery();
            }
            calls=java.util.List.of(Concurrently.supply(() -> concurrentCreate(secret,key)),Concurrently.supply(() -> concurrentCreate(secret,key)));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(20)).until(() ->
                    jdbc.sql("select count(*) from pg_stat_activity where wait_event_type='Lock' "
                            +"and query like 'select student_id,tutor_id,status,revision from classes where id=%for update%'")
                            .query(Integer.class).single()>=2);
            connection.commit();
        }
        assertThat(java.util.List.of(calls.getFirst().get(30,java.util.concurrent.TimeUnit.SECONDS),calls.getLast().get(30,java.util.concurrent.TimeUnit.SECONDS)))
                .containsExactly(202,202);
        assertThat(jdbc.sql("select count(*) from privacy_requests where subject_id=?").param(source).query(Integer.class).single()).isEqualTo(1);
    }
    private int concurrentCreate(String token,String key) {
        try { return create(owner,"MATERIAL_VERSION",source,token,key).andReturn().getResponse().getStatus(); }
        catch(Exception e) { throw new RuntimeException(e); }
    }
    @Test void AC_UC16_04_retries_are_bounded_and_expired_final_lease_never_reports_success() throws Exception {
        UUID id=createSource();
        jdbc.sql("update material_versions set object_key=? where id=?").params("../invalid-"+source,source).update();
        for (int attempt=1;attempt<=3;attempt++) {
            purge.sweep();
            assertThat(jdbc.sql("select attempts from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'")
                    .param(id).query(Integer.class).single()).isEqualTo(attempt);
            jdbc.sql("update privacy_store_tasks set retry_at=now()-interval '1 second' where request_id=? and state='FAILED'").param(id).update();
        }
        purge.sweep();
        assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
        jdbc.sql("update privacy_store_tasks set state='RUNNING',attempts=3,lease_until=now()-interval '1 second' where request_id=? and store='OBJECTS_AND_VERSIONS'")
                .param(id).update();
        purge.sweep();
        assertThat(jdbc.sql("select state from privacy_store_tasks where request_id=? and store='OBJECTS_AND_VERSIONS'")
                .param(id).query(String.class).single()).isEqualTo("FAILED");
        assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
        assertThat(store.exists(objectKey)).isTrue();
    }
    @Autowired org.springframework.context.ApplicationContext context;
    @Autowired com.tutorbridge.privacy.internal.PrivacyHoldsService holds;
    Actor privacy;
    UUID log, retainedCase, erasedCase;
    private UUID createAccount() throws Exception {
        var response=create(owner,"ACCOUNT",owner.accountId(),token(owner),UUID.randomUUID().toString())
                .andExpect(status().isAccepted()).andReturn().getResponse();
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(response.getContentAsString(),"$.id"));
    }
    private UUID hold(UUID id, java.time.Instant review) throws Exception {
        if (privacy==null) {
            privacy=newActor(Actor.Role.ADMIN);
            jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'PRIVACY',?)")
                    .params(privacy.accountId(),privacy.accountId()).update();
        }
        long revision=jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single();
        var result=mvc.perform(post("/api/v1/admin/privacy/"+id+"/hold").with(sessions().as(privacy))
                .header("Idempotency-Key",UUID.randomUUID().toString()).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content("{\"minimalScope\":\"Free text is not a selector\",\"reason\":\"Synthetic dispute\",\"reviewAt\":\""+review+"\"}"))
                .andExpect(Contract.matches()).andExpect(status().isCreated()).andReturn().getResponse();
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(result.getContentAsString(),"$.id"));
    }
    private void retainedFixture() {
        log=UUID.randomUUID(); retainedCase=UUID.randomUUID(); erasedCase=UUID.randomUUID();
        UUID lesson=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classroom).query(UUID.class).single();
        jdbc.sql("insert into lesson_log_versions(id,session_id,class_id,version,professional_feedback,taught_content,next_plan) "
                +"values (?,?,?,1,'Synthetic feedback','Synthetic lesson','Synthetic next')").params(log,lesson,classroom).update();
        jdbc.sql("insert into support_cases(id,reporter_id,class_id,category,description) values (?,?,?,'OTHER','Synthetic retained case')")
                .params(retainedCase,owner.accountId(),classroom).update();
        jdbc.sql("insert into support_cases(id,reporter_id,category,description) values (?,?,'OTHER','Synthetic erased case')")
                .params(erasedCase,owner.accountId()).update();
        for (UUID c:java.util.List.of(retainedCase,erasedCase))
            jdbc.sql("insert into support_messages(id,case_id,author_id,audience,body) values (?,?,?,'REPORTER_AND_SUPPORT','Synthetic message')")
                    .params(UUID.randomUUID(),c,owner.accountId()).update();
        jdbc.sql("update accounts set display_name='Synthetic identity' where id=?").param(owner.accountId()).update();
    }
    private void expire(UUID hold) {
        jdbc.sql("update privacy_minimal_holds set created_at=now()-interval '2 days',review_at=now()-interval '1 second' where id=?")
                .param(hold).update();
    }
    private String storeState(UUID id,String storeName) {
        return jdbc.sql("select state from privacy_store_tasks where request_id=? and store=?").params(id,storeName).query(String.class).single();
    }
    private void assertRetained(boolean retained) {
        assertThat(jdbc.sql("select professional_feedback from lesson_log_versions where id=?").param(log).query(String.class).single())
                .isEqualTo(retained ? "Synthetic feedback" : "");
        assertThat(jdbc.sql("select description from support_cases where id=?").param(retainedCase).query(String.class).single())
                .isEqualTo(retained ? "Synthetic retained case" : "[erased]");
        assertThat(jdbc.sql("select body from support_messages where case_id=?").param(retainedCase).query(String.class).single())
                .isEqualTo(retained ? "Synthetic message" : "[erased]");
        assertThat(jdbc.sql("select goal from class_goal_versions where class_id=?").param(classroom).query(String.class).single())
                .isEqualTo(retained ? "Muc tieu ".repeat(5) : "[erased personal goal]");
    }
    @Test void AC_UC16_04_hold_retains_only_class_records_and_purges_other_stores() throws Exception {
        retainedFixture(); UUID id=createAccount(); hold(id,java.time.Instant.now().plusSeconds(20L*86400));
        purge.sweep();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("HELD_MINIMAL");
        assertThat(jdbc.sql("select count(*) from privacy_store_tasks where request_id=? and state='SUCCEEDED'")
                .param(id).query(Integer.class).single()).isEqualTo(5);
        assertThat(store.exists(objectKey)).isFalse();
        assertThat(jdbc.sql("select display_name is null from accounts where id=?").param(owner.accountId()).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select description from support_cases where id=?").param(erasedCase).query(String.class).single()).isEqualTo("[erased]");
        assertThat(jdbc.sql("select body from support_messages where case_id=?").param(erasedCase).query(String.class).single()).isEqualTo("[erased]");
        assertRetained(true);
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
        assertThat(jdbc.sql("select status from accounts where id=?").param(owner.accountId()).query(String.class).single()).isEqualTo("DELETED");
    }
    @Test void AC_UC16_04_explicit_release_after_close_purges_retained_data_and_closes() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(20L*86400));
        purge.sweep();
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
        expire(h); purge.sweep(); assertRetained(true);
        String key=UUID.randomUUID().toString(); long version=revision(id);
        release(privacy,id,h,key,version).andExpect(status().isOk()).andExpect(jsonPath("$.releasedAt").isNotEmpty());
        release(privacy,id,h,key,version).andExpect(status().isOk());
        release(privacy,id,h,UUID.randomUUID().toString(),revision(id)).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-released'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        purge.sweep(); purge.sweep();
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("SUCCEEDED"); assertRetained(false);
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_MINIMAL_HOLD_RELEASED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
    }
    @Test void AC_UC16_04_new_hold_supersedes_old_decision_and_reminders_are_per_hold() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID first=hold(id,java.time.Instant.now().plusSeconds(4L*86400));
        purge.sweep();
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-review-due'")
                .param(id).query(Integer.class).single()).isZero();
        jdbc.sql("update privacy_minimal_holds set review_at=now()+interval '2 days' where id=?").param(first).update();
        purge.sweep(); purge.sweep();
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and recipient_id=? and template_code='privacy.hold-review-due'")
                .params(id,privacy.accountId()).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
        expire(first); UUID second=hold(id,java.time.Instant.now().plusSeconds(2L*86400));
        purge.sweep(); purge.sweep(); assertRetained(true);
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("HELD_MINIMAL");
        assertThat(jdbc.sql("select released_at is not null from privacy_minimal_holds where id=?").param(first).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-review-due'")
                .param(id).query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.held'")
                .param(id).query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_MINIMAL_HOLD_LAPSED'")
                .param(id).query(Integer.class).single()).isZero();
    }
    @Test void AC_UC16_04_overdue_hold_keeps_content_and_other_stores_complete() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(86400)); expire(h);
        purge.sweep(); purge.sweep();
        assertRetained(true); assertThat(store.exists(objectKey)).isFalse();
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("HELD_MINIMAL");
        assertThat(jdbc.sql("select released_at from privacy_minimal_holds where id=?").param(h).query(java.sql.Timestamp.class).optional()).isEmpty();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-review-due'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update privacy_minimal_holds set review_reminded_at=now()-interval '1 day' where id=?").param(h).update();
        testClock.lag=java.time.Duration.ofDays(-1);
        purge.sweep(); purge.sweep();
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-review-due'")
                .param(id).query(Integer.class).single()).isEqualTo(2);
        assertRetained(true);
    }
    @Test void AC_UC16_04_hold_does_not_misreport_legacy_assignment_content_as_minimal() throws Exception {
        retainedFixture(); UUID assignment=UUID.randomUUID();
        UUID lesson=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classroom).query(UUID.class).single();
        jdbc.sql("insert into assignments(id,class_id,session_id,state) values (?,?,?,'DRAFT')")
                .params(assignment,classroom,lesson).update();
        UUID id=createAccount(); hold(id,java.time.Instant.now().plusSeconds(86400));
        purge.sweep();
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("FAILED");
        assertThat(state(id)).isEqualTo("PARTIAL_FAILURE"); assertRetained(true);
        assertThat(jdbc.sql("select evidence_ref from privacy_store_tasks where request_id=? and store='DB_CONTENT'")
                .param(id).query(String.class).optional()).isEmpty();
    }
    private UUID reminderRequest() {
        UUID id=UUID.randomUUID(),ledger=UUID.randomUUID();
        jdbc.sql("insert into deletion_ledger(id,subject_type,subject_digest,requested_at,active_due_at) "
                +"values (?,'ACCOUNT',repeat('0',64),now(),now()+interval '7 days')").param(ledger).update();
        jdbc.sql("""
                insert into privacy_requests(id,requester_id,scope,subject_id,state,requested_at,blocked_at,active_due_at,deletion_ledger_id)
                values (?,?,'ACCOUNT',?,'PURGING',now()-interval '1 day',now(),now()+interval '5 days',?)
                """).params(id,owner.accountId(),owner.accountId(),ledger).update();
        jdbc.sql("""
                insert into privacy_minimal_holds(id,request_id,approved_by,minimal_scope,reason,review_at,notified_at)
                values (?,?,?,'Synthetic scope','Synthetic dispute',now()+interval '2 days',now())
                """).params(UUID.randomUUID(),id,privacy.accountId()).update();
        return id;
    }
    @Test void AC_UC16_04_missing_reviewer_does_not_starve_expiry_and_is_audited_once() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(20L*86400));
        purge.sweep();
        var reminders=new java.util.ArrayList<UUID>();
        for (int n=0;n<20;n++) reminders.add(reminderRequest());
        UUID leased=reminderRequest();
        jdbc.sql("update privacy_requests set requested_at=blocked_at where id=?").param(leased).update();
        jdbc.sql("""
                insert into privacy_store_tasks(request_id,store,state,attempts,lease_until)
                values (?,'CACHE','RUNNING',3,now()-interval '1 second')
                """).param(leased).update();
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'")
                .param(privacy.accountId()).update();
        expire(h);
        purge.sweep();
        assertThat(storeState(leased,"CACHE")).isEqualTo("FAILED");
        assertThat(state(leased)).isEqualTo("PARTIAL_FAILURE");
        assertThat(jdbc.sql("select released_at is null from privacy_minimal_holds where id=?")
                .param(h).query(Boolean.class).single()).isTrue();
        purge.sweep(); purge.sweep();
        for (UUID reminder:reminders) {
            assertThat(jdbc.sql("select review_reminded_at is not null from privacy_minimal_holds where request_id=?")
                    .param(reminder).query(Boolean.class).single()).isTrue();
            assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_HOLD_REVIEW_UNDELIVERABLE' and outcome='NO_RECIPIENT'")
                    .param(reminder).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-review-due'")
                    .param(reminder).query(Integer.class).single()).isZero();
        }
    }
    @Test void AC_UC16_04_release_preserves_partial_failure_before_next_claim() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(86400));
        jdbc.sql("update material_versions set object_key=? where id=?").params("../invalid-"+source,source).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("HELD_MINIMAL");
        expire(h);
        release(privacy,id,h,UUID.randomUUID().toString(),revision(id)).andExpect(status().isOk());
        assertThat(storeState(id,"DB_CONTENT")).isEqualTo("PENDING");
        assertThat(storeState(id,"OBJECTS_AND_VERSIONS")).isEqualTo("FAILED");
        assertThat(state(id)).isEqualTo("PARTIAL_FAILURE");
    }
    @Test void AC_UC16_04_closed_overdue_hold_allows_completion_until_released() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(86400));
        purge.sweep();
        jdbc.sql("update privacy_requests set backup_expires_at=now()-interval '1 second' where id=?").param(id).update();
        purge.sweep(); assertThat(state(id)).isEqualTo("CLOSED");
        expire(h); purge.sweep();
        long revision=jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single();
        jdbc.sql("update privacy_requests set revision=revision+1 where id=?").param(id).update();
        assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single()).isEqualTo(revision+1);
        assertThat(state(id)).isEqualTo("CLOSED"); assertRetained(true);
        jdbc.sql("update privacy_requests set state='PURGING',closed_at=null where id=?").param(id).update();
        jdbc.sql("update privacy_requests set state='ACTIVE_STORES_PURGED' where id=?").param(id).update();
        assertThat(state(id)).isEqualTo("ACTIVE_STORES_PURGED");
        assertRetained(true);
    }
    private long revision(UUID id) {
        return jdbc.sql("select revision from privacy_requests where id=?").param(id).query(Long.class).single();
    }
    private ResultActions release(Actor actor,UUID id,UUID h,String key,long revision) throws Exception {
        return mvc.perform(post("/api/v1/admin/privacy/"+id+"/holds/"+h+"/release").with(sessions().as(actor))
                .header("Idempotency-Key",key).header("If-Match","\""+revision+"\"")
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Synthetic release decision\"}"))
                .andExpect(Contract.matches());
    }
    @Test void AC_UC16_04_release_requires_capability_matching_request_and_revision_even_on_replay() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(86400));
        long v=revision(id); String key=UUID.randomUUID().toString();
        release(parent,id,h,key,v).andExpect(status().isNotFound());
        release(newActor(Actor.Role.ADMIN),id,h,key,v).andExpect(status().isNotFound());
        release(privacy,id,UUID.randomUUID(),key,v).andExpect(status().isNotFound());
        release(privacy,UUID.randomUUID(),h,key,v).andExpect(status().isNotFound());
        release(privacy,id,h,key,v-1).andExpect(status().isPreconditionFailed());
        release(privacy,id,h,key,v).andExpect(status().isOk());
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='PRIVACY'")
                .param(privacy.accountId()).update();
        release(privacy,id,h,key,v).andExpect(status().isNotFound());
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_MINIMAL_HOLD_RELEASED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC16_04_concurrent_releases_commit_once_after_waiting_for_request_lock() throws Exception {
        retainedFixture(); UUID id=createAccount(); UUID h=hold(id,java.time.Instant.now().plusSeconds(86400));
        long version=revision(id);
        var commands=new java.util.ArrayList<java.util.concurrent.CompletableFuture<Integer>>();
        try (var connection=java.sql.DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            connection.setAutoCommit(false);
            try (var statement=connection.prepareStatement("select id from privacy_requests where id=? for update")) {
                statement.setObject(1,id); statement.executeQuery();
            }
            for (int i=0;i<2;i++) commands.add(Concurrently.supply(() -> {
                try { return release(privacy,id,h,UUID.randomUUID().toString(),version).andReturn().getResponse().getStatus(); }
                catch (Exception e) { throw new IllegalStateException(e); }
            }));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(15)).until(() -> jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock'
                    and query like 'select * from privacy_requests where id=%for update%'
                    """).query(Integer.class).single()>=2);
            connection.commit();
        }
        assertThat(java.util.List.of(commands.getFirst().get(15,java.util.concurrent.TimeUnit.SECONDS),
                commands.getLast().get(15,java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,412);
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='PRIVACY_MINIMAL_HOLD_RELEASED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and template_code='privacy.hold-released'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    private String state(UUID id) { return jdbc.sql("select state from privacy_requests where id=?").param(id).query(String.class).single(); }
}
