package com.tutorbridge.materials.source;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

class MaterialUploadHttpTest extends HttpTest {
    @org.springframework.test.context.DynamicPropertySource
    static void storage(org.springframework.test.context.DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.materials.storage.dir",()->"build/test-materials");
    }
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    Actor tutor;
    Actor parent;
    UUID classId;
    final byte[] bytes="%PDF-1.7\nTest fixture, not a validated PDF".getBytes(StandardCharsets.UTF_8);
    String hash;
    @BeforeEach void setup() throws Exception {
        var f=new OfferFixture(jdbc,tx);
        var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(n.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
    String input() { return """
        {"filename":"test.pdf","mediaType":"application/pdf","sizeBytes":%d,"sha256":"%s",
         "title":"Há»c liá»‡u kiá»ƒm thá»­","permissionBasis":"Tá»‡p tá»± táº¡o Ä‘á»ƒ kiá»ƒm thá»­"}
        """.formatted(bytes.length,hash); }
    ResultActions create(Actor a, String key) throws Exception {
        var req=post("/api/v1/classes/"+classId+"/material-uploads")
                .header("Idempotency-Key",key).contentType("application/json").content(input());
        if(a!=null) req.with(sessions().as(a));
        return mvc.perform(req).andExpect(Contract.matches());
    }
    UUID reserve() throws Exception {
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(create(tutor,UUID.randomUUID().toString())
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.materialVersionId"));
    }
    ResultActions put(Actor a, UUID id, String key, byte[] body) throws Exception {
        var req=org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/material-versions/"+id+"/content").header("Idempotency-Key",key)
                .header("x-content-sha256",hash).contentType("application/pdf").content(body);
        if(a!=null) req.with(sessions().as(a));
        return mvc.perform(req).andExpect(Contract.matches());
    }
    ResultActions complete(UUID id, String key, int revision) throws Exception {
        return mvc.perform(post("/api/v1/material-versions/"+id+"/complete-upload").with(sessions().as(tutor))
                .header("Idempotency-Key",key).header("If-Match","\""+revision+"\"")
                .contentType("application/json").content("{\"sha256\":\""+hash+"\"}"))
                .andExpect(Contract.matches());
    }
    @Test void AC_UC10_02_upload_main_flow_replays_and_only_queues_once() throws Exception {
        String key=UUID.randomUUID().toString();
        String body=create(tutor,key).andExpect(status().isCreated()).andExpect(header().string("ETag","\"1\""))
                .andExpect(jsonPath("$.method").value("PUT")).andReturn().getResponse().getContentAsString();
        UUID id=UUID.fromString(com.jayway.jsonpath.JsonPath.read(body,"$.materialVersionId"));
        create(tutor,key).andExpect(status().isCreated()).andExpect(content().json(body));
        String putKey=UUID.randomUUID().toString();
        put(tutor,id,putKey,bytes).andExpect(status().isOk()).andExpect(header().string("ETag","\"1\""));
        complete(id,UUID.randomUUID().toString(),2).andExpect(status().isPreconditionFailed());
        String done=UUID.randomUUID().toString();
        complete(id,done,1).andExpect(status().isAccepted()).andExpect(jsonPath("$.state").value("PROCESSING"));
        complete(id,done,1).andExpect(status().isAccepted());
        put(tutor,id,putKey,bytes).andExpect(status().isOk());
        put(tutor,id,UUID.randomUUID().toString(),bytes).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='material.extraction.requested'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC10_01_upload_permissions_are_rechecked() throws Exception {
        UUID id=reserve();
        for(var a:new Actor[]{parent,newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR),newActor(Actor.Role.ADMIN)}) {
            create(a,UUID.randomUUID().toString()).andExpect(status().isNotFound());
            put(a,id,UUID.randomUUID().toString(),bytes).andExpect(status().isNotFound());
        }
        create(null,UUID.randomUUID().toString()).andExpect(status().isUnauthorized());
        put(null,id,UUID.randomUUID().toString(),bytes).andExpect(status().isUnauthorized());
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=?").param(id).query(Integer.class).single()).isZero();
    }
    @Test void TX07_missing_bytes_wrong_bytes_and_key_conflicts() throws Exception {
        UUID id=reserve();
        complete(id,UUID.randomUUID().toString(),1).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MATERIAL_CONTENT_MISSING"));
        put(tutor,id,UUID.randomUUID().toString(),new byte[]{1}).andExpect(status().isUnprocessableContent());
        String key=UUID.randomUUID().toString();
        put(tutor,id,key,bytes).andExpect(status().isOk());
        UUID other=reserve();
        put(tutor,other,key,bytes).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
    }
    @Test void TX07_twenty_versions_count_uploading_and_BR08_blocks_writes() throws Exception {
        for(int i=0;i<20;i++) reserve();
        create(tutor,UUID.randomUUID().toString()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("MATERIAL_LIMIT_REACHED"));
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        create(tutor,UUID.randomUUID().toString()).andExpect(status().isConflict());
    }
    @Test void TX07_expired_ticket_rejected_but_complete_accepts_stored_bytes() throws Exception {
        UUID id=reserve();
        put(tutor,id,UUID.randomUUID().toString(),bytes).andExpect(status().isOk());
        jdbc.sql("update material_versions set created_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' where id=?").param(id).update();
        put(tutor,id,UUID.randomUUID().toString(),bytes).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("MATERIAL_UPLOAD_EXPIRED"));
        complete(id,UUID.randomUUID().toString(),1).andExpect(status().isAccepted());
    }
    @Test void AC_UC10_01_original_proxy_checks_each_capability_range_and_revocation() throws Exception {
        UUID id=reserve();
        put(tutor,id,UUID.randomUUID().toString(),bytes).andExpect(status().isOk());
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=100,pdf_pages=1 where id=?").param(id).update();
        String path="/api/v1/material-versions/"+id+"/original?disposition=";
        mvc.perform(get(path+"inline").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andExpect(content().bytes(bytes));
        mvc.perform(get(path+"inline").with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        jdbc.sql("""
                insert into material_grants(id,material_version_id,class_id,audience,account_id,capability,basis,granted_by)
                values (?,?,?,'ACCOUNT',?,'VIEW_ORIGINAL','Kiểm thử',?)
                """).params(UUID.randomUUID(),id,classId,parent.accountId(),tutor.accountId()).update();
        mvc.perform(get(path+"inline").header("Range","bytes=0-4").with(sessions().as(parent)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(content().bytes(bytes));
        mvc.perform(get(path+"attachment").with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        jdbc.sql("update material_grants set revoked_at=now() where material_version_id=?").param(id).update();
        mvc.perform(get(path+"inline").header("Range","bytes=0-4").with(sessions().as(parent)))
                .andExpect(Contract.matches()).andExpect(status().isNotFound());
    }
    @Test void TX07_cleanup_uses_clock_and_rechecks_state() throws Exception {
        UUID expired=reserve(); UUID keep=reserve();
        var now=java.time.Instant.parse("2030-01-01T00:00:00Z");
        jdbc.sql("update material_versions set created_at=?,expires_at=? where id in (?,?)")
                .params(java.time.OffsetDateTime.ofInstant(now.minusSeconds(960),java.time.ZoneOffset.UTC),
                        java.time.OffsetDateTime.ofInstant(now.minusSeconds(900),java.time.ZoneOffset.UTC),expired,keep).update();
        jdbc.sql("update material_versions set state='PROCESSING' where id=?").param(keep).update();
        var store=com.tutorbridge.platform.api.ObjectStore.local(java.nio.file.Path.of("build/test-material-cleanup"),"test");
        var before=new com.tutorbridge.materials.source.internal.MaterialCleanup(jdbc,store,tx,
                java.time.Clock.fixed(now.minusSeconds(1),java.time.ZoneOffset.UTC));
        before.sweep();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(expired).query(String.class).single()).isEqualTo("UPLOADING");
        var due=new com.tutorbridge.materials.source.internal.MaterialCleanup(jdbc,store,tx,
                java.time.Clock.fixed(now,java.time.ZoneOffset.UTC));
        due.sweep(); due.sweep();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(expired).query(String.class).single()).isEqualTo("DELETED");
        assertThat(jdbc.sql("select state from material_versions where id=?").param(keep).query(String.class).single()).isEqualTo("PROCESSING");
    }
    @Test void TX07_concurrent_reservations_wait_for_class_and_cannot_exceed_twenty() throws Exception {
        for(int i=0;i<19;i++) reserve();
        var release=new java.util.concurrent.CountDownLatch(1);
        var locked=new java.util.concurrent.CountDownLatch(1);
        var holder=com.tutorbridge.Concurrently.run(()->tx.executeWithoutResult(s->{
            jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single();
            locked.countDown();
            try { if(!release.await(20,java.util.concurrent.TimeUnit.SECONDS)) throw new IllegalStateException("Lock test timed out"); }
            catch(InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
        }));
        assertThat(locked.await(10,java.util.concurrent.TimeUnit.SECONDS)).isTrue();
        var first=com.tutorbridge.Concurrently.supply(()-> { try { return create(tutor,UUID.randomUUID().toString()).andReturn().getResponse().getStatus(); }
            catch(Exception ex) { throw new IllegalStateException(ex); } });
        var second=com.tutorbridge.Concurrently.supply(()-> { try { return create(tutor,UUID.randomUUID().toString()).andReturn().getResponse().getStatus(); }
            catch(Exception ex) { throw new IllegalStateException(ex); } });
        try {
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(10)).until(()->jdbc.sql("""
                    select count(*) from pg_stat_activity where wait_event_type='Lock' and query like '%from classes%' and query not like '%pg_stat_activity%'
                    """).query(Integer.class).single()>=2);
        } finally { release.countDown(); }
        holder.join();
        assertThat(java.util.List.of(first.join(),second.join())).containsExactlyInAnyOrder(201,409);
        assertThat(jdbc.sql("select count(*) from material_versions where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(20);
    }
    UUID review(UUID id) {
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=10,pdf_pages=1,extraction_version='synthetic-test-v1' where id=?").param(id).update();
        UUID segment=UUID.randomUUID();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content) values (?,?,?,1,'Trang 1','Toán thử')")
                .params(segment,id,classId).update();
        return segment;
    }
    ResultActions usability(Actor actor,UUID id,String key,int revision,boolean usable) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1/source-segments/"+id+"/usability")
                .with(sessions().as(actor)).header("Idempotency-Key",key).header("If-Match","\""+revision+"\"")
                .contentType("application/json").content("{\"usable\":"+usable+"}"))
                .andExpect(Contract.matches());
    }
    ResultActions ready(Actor actor,UUID id,String key,int revision) throws Exception {
        return mvc.perform(post("/api/v1/material-versions/"+id+"/ready").with(sessions().as(actor))
                .header("Idempotency-Key",key).header("If-Match","\""+revision+"\"").contentType("application/json")
                .content("{\"reviewedTextAndMath\":true,\"rightsConfirmed\":true}"))
                .andExpect(Contract.matches());
    }
    @Test void AC_UC10_02_review_usability_replay_412_and_ready_requires_usable_segment() throws Exception {
        UUID id=reserve(); UUID segment=review(id); String key=UUID.randomUUID().toString();
        usability(tutor,segment,key,1,false).andExpect(status().isOk()).andExpect(header().string("ETag","\"2\""));
        usability(tutor,segment,key,1,false).andExpect(status().isOk());
        usability(tutor,segment,key,2,true).andExpect(status().isConflict());
        usability(tutor,segment,UUID.randomUUID().toString(),1,true).andExpect(status().isPreconditionFailed());
        usability(tutor,segment,UUID.randomUUID().toString(),2,false).andExpect(status().isOk()).andExpect(header().string("ETag","\"2\""));
        ready(tutor,id,UUID.randomUUID().toString(),2).andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("NO_USABLE_SEGMENT"));
        usability(tutor,segment,UUID.randomUUID().toString(),2,true).andExpect(status().isOk()).andExpect(header().string("ETag","\"3\""));
        ready(tutor,id,UUID.randomUUID().toString(),2).andExpect(status().isPreconditionFailed());
        String readyKey=UUID.randomUUID().toString();
        ready(tutor,id,readyKey,3).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("READY"))
                .andExpect(header().string("ETag","\"4\""));
        ready(tutor,id,readyKey,3).andExpect(status().isOk());
        usability(tutor,segment,UUID.randomUUID().toString(),4,false).andExpect(status().isConflict());
        assertThat(jdbc.sql("select teacher_reviewed_at is not null from material_versions where id=?").param(id).query(Boolean.class).single()).isTrue();
    }
    @Test void AC_UC10_01_segments_check_raw_permission_and_hide_unusable_with_pagination() throws Exception {
        UUID id=reserve(); UUID segment=review(id);
        String detail="/api/v1/source-segments/"+segment;
        String list="/api/v1/material-versions/"+id+"/segments";
        for(var a:new Actor[]{parent,newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR),newActor(Actor.Role.ADMIN)}) {
            mvc.perform(get(detail).with(sessions().as(a))).andExpect(Contract.matches()).andExpect(status().isNotFound());
            usability(a,segment,UUID.randomUUID().toString(),1,false).andExpect(status().isNotFound());
            ready(a,id,UUID.randomUUID().toString(),1).andExpect(status().isNotFound());
        }
        mvc.perform(get(detail)).andExpect(Contract.matches()).andExpect(status().isUnauthorized());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(detail+"/usability")
                .header("Idempotency-Key",UUID.randomUUID().toString()).header("If-Match","\"1\"")
                .contentType("application/json").content("{\"usable\":false}"))
                .andExpect(Contract.matches()).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/material-versions/"+id+"/ready").header("Idempotency-Key",UUID.randomUUID().toString())
                .header("If-Match","\"1\"").contentType("application/json")
                .content("{\"reviewedTextAndMath\":true,\"rightsConfirmed\":true}"))
                .andExpect(Contract.matches()).andExpect(status().isUnauthorized());
        jdbc.sql("""
                insert into material_grants(id,material_version_id,class_id,audience,account_id,capability,basis,granted_by)
                values (?,?,?,'ACCOUNT',?,'READ_DERIVATIVE','Kiểm thử',?)
                """).params(UUID.randomUUID(),id,classId,parent.accountId(),tutor.accountId()).update();
        mvc.perform(get(detail).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        jdbc.sql("update material_grants set capability='VIEW_ORIGINAL' where material_version_id=?").param(id).update();
        mvc.perform(get(detail).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isOk());
        usability(tutor,segment,UUID.randomUUID().toString(),1,false).andExpect(status().isOk());
        mvc.perform(get(detail).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        mvc.perform(get(list).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content) values (?,?,?,2,'Trang 1','Tiếp theo')")
                .params(UUID.randomUUID(),id,classId).update();
        String page=mvc.perform(get(list+"?limit=1").with(sessions().as(tutor))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].usable").value(false)).andReturn().getResponse().getContentAsString();
        String cursor=com.jayway.jsonpath.JsonPath.read(page,"$.nextCursor");
        mvc.perform(get(list+"?limit=1&cursor="+cursor).with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.nextCursor").isEmpty());
        mvc.perform(get(list+"?cursor=invalid").with(sessions().as(tutor))).andExpect(Contract.matches()).andExpect(status().isUnprocessableContent());
    }
    @Test void INV_61_ended_class_blocks_review_and_ready_without_receipt_or_event() throws Exception {
        UUID id=reserve(); UUID segment=review(id);
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        usability(tutor,segment,UUID.randomUUID().toString(),1,false).andExpect(status().isConflict());
        ready(tutor,id,UUID.randomUUID().toString(),1).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=?").param(id).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(id).query(String.class).single()).isEqualTo("REVIEW");
    }
}
