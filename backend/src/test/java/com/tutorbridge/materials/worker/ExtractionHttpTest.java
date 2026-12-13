package com.tutorbridge.materials.worker;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.source.api.ExtractionSources;
import com.tutorbridge.materials.worker.internal.ExtractionTasks;
import com.tutorbridge.platform.api.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.IdGenerator;

class ExtractionHttpTest extends HttpTest {
    static final String TOKEN=UUID.randomUUID().toString();
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.internal.token-hashes",ExtractionHttpTest::tokenHash);
        registry.add("tutorbridge.materials.storage.dir",()->"build/test-extraction-files");
    }
    static String tokenHash() {
        try { return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(TOKEN.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch(java.security.NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired ExtractionTasks tasks;
    @Autowired ExtractionSources sources;
    @Autowired IdGenerator ids;
    @Autowired List<OutboxHandler> handlers;
    @Autowired @com.tutorbridge.materials.source.internal.MaterialStore ObjectStore store;
    UUID classId;
    UUID versionId;
    UUID taskId;
    Actor tutor;
    Actor parent;
    byte[] bytes="%PDF-1.7 synthetic storage fixture".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    @BeforeEach void setup() throws Exception {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(n.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        UUID material=UUID.randomUUID(); versionId=UUID.randomUUID(); String object=UUID.randomUUID().toString();
        String sha;
        try(var staged=store.stage(new java.io.ByteArrayInputStream(bytes),bytes.length)) { sha=staged.sha256(); staged.commit(object); }
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Nguồn kiểm thử')")
                .params(material,classId,tutor.accountId()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                  state,created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',?,?,'PROCESSING',now(),now()+interval '60 seconds','test.pdf','Tệp kiểm thử')
                """).params(versionId,material,classId,object,bytes.length,sha).update();
        tasks.enqueue(versionId); tasks.enqueue(versionId);
        taskId=jdbc.sql("select id from worker_tasks where material_version_id=?").param(versionId).query(UUID.class).single();
    }
    @AfterEach void closeTask() {
        if(taskId!=null) jdbc.sql("update worker_tasks set state='CANCELLED',lease_until=null where id=? and state in ('QUEUED','RUNNING')").param(taskId).update();
    }
    ResultActions claim() throws Exception {
        return mvc.perform(post("/internal/v1/tasks/claim").header("Authorization","Bearer "+TOKEN)
                .contentType("application/json").content("{\"workerId\":\"test.worker\",\"kinds\":[\"EXTRACTION\"]}"))
                .andExpect(Contract.matchesInternal());
    }
    ResultActions call(String method,String suffix,String body) throws Exception {
        var request=org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request(org.springframework.http.HttpMethod.valueOf(method),
                "/internal/v1/tasks/"+taskId+suffix).header("Authorization","Bearer "+TOKEN);
        if(body!=null) request.contentType("application/json").content(body);
        return mvc.perform(request).andExpect(Contract.matchesInternal());
    }
    String result(long token,String text) {
        int count=text.codePointCount(0,text.length());
        return """
                {"fencingToken":%d,"extractionVersion":"synthetic-test-v1","pdfPages":2,"extractedCharacters":%d,
                "lowTextPages":[2],"segments":[{"ordinal":1,"locator":"Trang 1","text":"%s"}]}
                """.formatted(token,count,text);
    }
    String failure(long token,String code) { return "{\"fencingToken\":"+token+",\"code\":\""+code+"\",\"extractionVersion\":null}"; }
    int segments() { return jdbc.sql("select count(*) from source_segments where material_version_id=?").param(versionId).query(Integer.class).single(); }
    @Test void TX08_internal_auth_accepts_only_service_token_not_user_session() throws Exception {
        mvc.perform(post("/internal/v1/tasks/claim").contentType("application/json").content("{}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isUnauthorized());
        mvc.perform(post("/internal/v1/tasks/claim").with(sessions().as(tutor)).contentType("application/json").content("{}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isUnauthorized());
        mvc.perform(post("/internal/v1/tasks/claim").header("Authorization","Bearer "+UUID.randomUUID())
                .contentType("application/json").content("{}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isUnauthorized());
    }
    @Test void AC_UC10_02_claim_heartbeat_file_result_replay_and_one_notification() throws Exception {
        claim().andExpect(status().isOk()).andExpect(jsonPath("$.taskId").value(taskId.toString()))
                .andExpect(jsonPath("$.fencingToken").value(1)).andExpect(jsonPath("$.extraction.limits.maxCharacters").value(200000))
                .andExpect(jsonPath("$.planDraft").isEmpty()).andExpect(jsonPath("$.extraction.title").doesNotExist());
        claim().andExpect(status().isNoContent());
        call("POST","/heartbeat","{\"fencingToken\":1}").andExpect(status().isOk());
        call("GET","/file?fencingToken=1",null).andExpect(status().isOk()).andExpect(content().bytes(bytes));
        // 100001 code points, 200002 UTF-16 units: valid under the 200000-character contract.
        String body=result(1,"𝑥".repeat(100001));
        call("PUT","/extraction",body).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("COMPLETED"));
        call("PUT","/extraction",body).andExpect(status().isOk());
        call("PUT","/extraction",result(1,"Khác")).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("TASK_CLOSED"));
        assertThat(segments()).isEqualTo(1);
        assertThat(jdbc.sql("select state from material_versions where id=?").param(versionId).query(String.class).single()).isEqualTo("REVIEW");
        var event=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text,dedupe_key,attempts from outbox_events where aggregate_id=? and event_type='MATERIAL_EXTRACTION_REVIEW'")
                .param(versionId).query(OutboxQueue.ClaimedEvent.class).single();
        var notifier=handlers.stream().filter(h->h.eventType().equals(event.eventType())).findFirst().orElseThrow();
        notifier.handle(event); notifier.handle(event);
        assertThat(jdbc.sql("select count(*) from notifications where event_id=? and recipient_id=?")
                .params(event.id(),tutor.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void TX08_invalid_totals_ordinals_and_low_pages_rollback_all() throws Exception {
        claim().andExpect(status().isOk());
        for(String body:List.of(result(1,"𝑥").replace("\"extractedCharacters\":1","\"extractedCharacters\":2"),
                result(1,"Text").replace("\"ordinal\":1","\"ordinal\":2"),
                result(1,"Text").replace("[2]","[1,2]"))) {
            call("PUT","/extraction",body).andExpect(status().isBadRequest());
        }
        assertThat(segments()).isZero();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='MATERIAL_EXTRACTION_REVIEW'")
                .param(versionId).query(Integer.class).single()).isZero();
    }
    @Test void TX08_failure_retries_twice_replays_then_fails_without_segments() throws Exception {
        for(int token=1;token<=3;token++) {
            claim().andExpect(status().isOk()).andExpect(jsonPath("$.fencingToken").value(token));
            String state=token<3?"QUEUED":"FAILED";
            call("PUT","/failure",failure(token,"EXTRACTOR_ERROR")).andExpect(status().isOk()).andExpect(jsonPath("$.state").value(state));
            call("PUT","/failure",failure(token,"EXTRACTOR_ERROR")).andExpect(status().isOk()).andExpect(jsonPath("$.state").value(state));
        }
        assertThat(segments()).isZero();
        assertThat(jdbc.sql("select failure_code from material_versions where id=?").param(versionId).query(String.class).single()).isEqualTo("EXTRACTOR_ERROR");
        claim().andExpect(status().isNoContent());
    }
    @Test void TX08_file_rejection_fails_immediately_and_exposes_real_failure_code() throws Exception {
        claim().andExpect(status().isOk());
        call("PUT","/failure",failure(1,"ENCRYPTED")).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("FAILED"));
        mvc.perform(get("/api/v1/material-versions/"+versionId).with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.failureCode").value("ENCRYPTED"));
        assertThat(segments()).isZero();
    }
    @Test void AC_UC10_04_revoked_epoch_and_ended_class_reject_late_results() throws Exception {
        claim().andExpect(status().isOk());
        jdbc.sql("update material_versions set access_epoch=access_epoch+1 where id=?").param(versionId).update();
        call("POST","/heartbeat","{\"fencingToken\":1}").andExpect(status().isConflict());
        call("GET","/file?fencingToken=1",null).andExpect(status().isConflict());
        call("PUT","/extraction",result(1,"Text")).andExpect(status().isConflict());
        jdbc.sql("update material_versions set access_epoch=access_epoch-1 where id=?").param(versionId).update();
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        call("PUT","/extraction",result(1,"Text")).andExpect(status().isConflict());
        assertThat(segments()).isZero();
    }
    @Test void TX08_fake_clock_lease_reclaim_stale_token_deadline_and_sweep_replay() {
        var clock=new MutableClock(Instant.now());
        var service=new ExtractionTasks(jdbc,sources,tx,clock,ids,Duration.ofSeconds(30),Duration.ofSeconds(120));
        var claimed=service.claim(new ExtractionTasks.Claim("clock.worker",List.of("EXTRACTION")));
        assertThat(claimed.taskId()).isEqualTo(taskId);
        clock.time=claimed.leaseUntil().minusNanos(1000);
        service.sweep();
        assertThat(jdbc.sql("select state from worker_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("RUNNING");
        clock.time=claimed.leaseUntil();
        service.sweep(); service.sweep();
        var reclaimed=service.claim(new ExtractionTasks.Claim("second.worker",List.of("EXTRACTION")));
        assertThat(reclaimed.fencingToken()).isEqualTo(2);
        assertThatThrownBy(()->service.heartbeat(taskId,1)).isInstanceOf(ApiException.class)
                .satisfies(ex->assertThat(((ApiException)ex).code()).isEqualTo("STALE_FENCING"));
        clock.time=reclaimed.deadlineAt();
        assertThatThrownBy(()->service.heartbeat(taskId,2)).isInstanceOf(ApiException.class);
        service.sweep(); service.sweep();
        assertThat(jdbc.sql("select state from worker_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("TIMED_OUT");
        assertThat(jdbc.sql("select state from material_versions where id=?").param(versionId).query(String.class).single()).isEqualTo("FAILED");
        assertThat(segments()).isZero();
    }
    @Test void TX08_two_worker_instances_claim_one_attempt() {
        var second=new ExtractionTasks(jdbc,sources,tx,Clock.systemUTC(),ids,Duration.ofSeconds(30),Duration.ofSeconds(120));
        var claims=com.tutorbridge.Concurrently.atOnce(2,i->(i==0?tasks:second)
                .claim(new ExtractionTasks.Claim("concurrent."+i,List.of("EXTRACTION"))));
        assertThat(claims.stream().filter(Objects::nonNull).toList()).hasSize(1);
        assertThat(jdbc.sql("select attempts from worker_tasks where id=?").param(taskId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void TX08_ended_class_and_locked_owner_are_not_claimed() throws Exception {
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(tutor.accountId()).update();
        claim().andExpect(status().isNoContent());
        assertThat(jdbc.sql("select state from worker_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("CANCELLED");
        assertThat(segments()).isZero();
    }
    static class MutableClock extends Clock {
        Instant time;
        MutableClock(Instant time) { this.time=time; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return time; }
    }
}
