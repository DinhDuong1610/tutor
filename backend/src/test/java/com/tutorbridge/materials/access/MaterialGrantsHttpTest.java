package com.tutorbridge.materials.access;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.access.api.*;
import com.tutorbridge.platform.api.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

@Import(MaterialGrantsHttpTest.Impact.class)
class MaterialGrantsHttpTest extends HttpTest {
    @org.springframework.test.context.DynamicPropertySource
    static void storage(org.springframework.test.context.DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.materials.storage.dir",()->"build/test-material-grants");
    }
    @TestConfiguration(proxyBeanMethods=false)
    static class Impact {
        @Bean @org.springframework.context.annotation.Primary TestImpact impact() { return new TestImpact(); }
    }
    static class TestImpact implements RevocationImpact {
        boolean fail;
        List<UUID> affected=List.of();
        @Override public List<UUID> markAffected(UUID id) {
            if(fail) throw new ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"IMPACT_UNAVAILABLE","Synthetic failure");
            return affected;
        }
    }
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired MaterialAccess access;
    @Autowired TestImpact impact;
    @Autowired SupportOriginals originals;
    @Autowired org.springframework.context.ApplicationContext context;
    @Autowired @com.tutorbridge.materials.source.internal.MaterialStore ObjectStore store;
    Actor tutor;
    Actor parent;
    UUID classId;
    UUID version;
    @BeforeEach void setup() {
        impact.fail=false; impact.affected=List.of();
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(n.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        UUID material=UUID.randomUUID(); version=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic TX09')").params(material,classId,tutor.accountId()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                  state,created_at,expires_at,filename,permission_basis,extracted_characters,pdf_pages,teacher_reviewed_at)
                values (?,?,?,1,?,'application/pdf',1,repeat('0',64),'READY',now(),now()+interval '60 seconds','test.pdf','Synthetic',100,1,now())
                """).params(version,material,classId,UUID.randomUUID().toString()).update();
    }
    String path() { return "/api/v1/material-versions/"+version; }
    String input(String cap) { return "{\"audience\":\"CLASS_MEMBERS\",\"capability\":\""+cap+"\",\"basis\":\"Synthetic consent for class\"}"; }
    ResultActions write(Actor actor,String method,String suffix,String key,long revision,String body) throws Exception {
        var request=org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request(
                org.springframework.http.HttpMethod.valueOf(method),path()+suffix)
                .header("Idempotency-Key",key).header("If-Match","\""+revision+"\"").contentType("application/json").content(body);
        if(actor!=null) request.with(sessions().as(actor));
        return mvc.perform(request).andExpect(Contract.matches());
    }
    ResultActions grant(String key,long revision,String cap) throws Exception { return write(tutor,"POST","/grants",key,revision,input(cap)); }
    ResultActions revoke(String key,long revision) throws Exception { return write(tutor,"POST","/revoke",key,revision,"{\"reason\":\"Synthetic withdrawal\"}"); }
    ResultActions list(Actor actor,String query) throws Exception {
        return mvc.perform(get(path()+"/grants"+query).with(sessions().as(actor))).andExpect(Contract.matches());
    }
    long count(String table) { return jdbc.sql("select count(*) from "+table+" where material_version_id=?").param(version).query(Long.class).single(); }

    @Test void AC_UC10_01_grants_separate_capabilities_and_replay_rechecks_permissions() throws Exception {
        String key=UUID.randomUUID().toString();
        String body=grant(key,1,"READ_DERIVATIVE").andExpect(status().isCreated()).andExpect(header().string("ETag","\"2\""))
                .andExpect(jsonPath("$.accessEpoch").value(2)).andReturn().getResponse().getContentAsString();
        grant(key,1,"READ_DERIVATIVE").andExpect(status().isCreated()).andExpect(content().json(body));
        grant(key,1,"VIEW_ORIGINAL").andExpect(status().isConflict());
        mvc.perform(get(path()).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.capabilities.readDerivative").value(true)).andExpect(jsonPath("$.capabilities.viewOriginal").value(false));
        revoke(UUID.randomUUID().toString(),2).andExpect(status().isOk());
        grant(key,1,"READ_DERIVATIVE").andExpect(status().isNotFound());
        assertThat(count("material_grants")).isEqualTo(1);
    }
    @Test void AC_UC10_04_revoke_commits_ledger_epoch_outbox_audit_once_and_blocks_reads() throws Exception {
        grant(UUID.randomUUID().toString(),1,"VIEW_ORIGINAL").andExpect(status().isCreated());
        String key=UUID.randomUUID().toString();
        String body=revoke(key,2).andExpect(status().isOk()).andExpect(jsonPath("$.newAccessEpoch").value(3))
                .andExpect(jsonPath("$.derivativesBlocked").value(true)).andExpect(jsonPath("$.affectedPlanVersionIds").isEmpty())
                .andReturn().getResponse().getContentAsString();
        revoke(key,2).andExpect(status().isOk()).andExpect(content().json(body));
        list(tutor,"").andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get(path()).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        assertThat(count("revocation_ledger")).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='MATERIAL_REVOKED'").param(version).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from audit_events where object_id=? and event_type='MATERIAL_REVOKED'").param(version).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void TX09_revoke_one_grant_keeps_other_capability_and_checks_grant_scope() throws Exception {
        String json=grant(UUID.randomUUID().toString(),1,"VIEW_ORIGINAL").andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id=com.jayway.jsonpath.JsonPath.read(json,"$.id");
        grant(UUID.randomUUID().toString(),2,"READ_DERIVATIVE").andExpect(status().isCreated());
        String key=UUID.randomUUID().toString();
        write(tutor,"DELETE","/grants/"+id,key,3,"{\"reason\":\"Withdraw view\"}").andExpect(status().isOk());
        write(tutor,"DELETE","/grants/"+id,key,3,"{\"reason\":\"Withdraw view\"}").andExpect(status().isOk());
        list(tutor,"").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        mvc.perform(get(path()).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.capabilities.viewOriginal").value(false)).andExpect(jsonPath("$.capabilities.readDerivative").value(true));
        write(tutor,"DELETE","/grants/"+UUID.randomUUID(),UUID.randomUUID().toString(),4,"{\"reason\":\"Test\"}").andExpect(status().isNotFound());
        assertThat(count("revocation_ledger")).isEqualTo(1);
    }
    @Test void INV_01_06_23_wrong_family_role_stale_revision_and_ended_class() throws Exception {
        for(var actor:List.of(parent,newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR),newActor(Actor.Role.ADMIN))) {
            write(actor,"POST","/grants",UUID.randomUUID().toString(),1,input("VIEW_ORIGINAL")).andExpect(status().isNotFound());
            write(actor,"POST","/revoke",UUID.randomUUID().toString(),1,"{\"reason\":\"Test\"}").andExpect(status().isNotFound());
            list(actor,"").andExpect(status().isNotFound());
        }
        grant(UUID.randomUUID().toString(),2,"VIEW_ORIGINAL").andExpect(status().isPreconditionFailed());
        assertThat(count("material_grants")).isZero();
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        grant(UUID.randomUUID().toString(),1,"VIEW_ORIGINAL").andExpect(status().isConflict());
        revoke(UUID.randomUUID().toString(),1).andExpect(status().isOk());
    }
    @Test void INV_81_grant_list_pagination_expiry_and_account_scope() throws Exception {
        grant(UUID.randomUUID().toString(),1,"VIEW_ORIGINAL").andExpect(status().isCreated());
        grant(UUID.randomUUID().toString(),2,"DOWNLOAD_ORIGINAL").andExpect(status().isCreated());
        String body=list(tutor,"?limit=1").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andReturn().getResponse().getContentAsString();
        String cursor=com.jayway.jsonpath.JsonPath.read(body,"$.nextCursor");
        list(tutor,"?limit=1&cursor="+cursor).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.nextCursor").isEmpty());
        list(tutor,"?limit=51").andExpect(status().isUnprocessableContent());
        list(tutor,"?cursor=bad").andExpect(status().isUnprocessableContent());
        String invalid="{\"audience\":\"ACCOUNT\",\"accountId\":\""+newActor(Actor.Role.PARENT).accountId()+"\",\"capability\":\"VIEW_ORIGINAL\",\"basis\":\"Test\"}";
        write(tutor,"POST","/grants",UUID.randomUUID().toString(),3,invalid).andExpect(status().isNotFound());
        jdbc.sql("update material_grants set expires_at=now()-interval '1 second' where material_version_id=?").param(version).update();
        list(tutor,"").andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
    }
    @Test void TX14_lock_and_epoch_checks_reject_stale_and_current_revoked_source() throws Exception {
        // USE_AI is never implied for the owner: it needs an explicit OWNER grant (DECISIONS, S0 13/12/2026).
        assertThatThrownBy(()->tx.executeWithoutResult(s->access.lockAndCheck(tutor,version,1,MaterialAccess.Capability.USE_AI))).isInstanceOf(ApiException.class);
        write(tutor,"POST","/grants",UUID.randomUUID().toString(),1,
                "{\"audience\":\"OWNER\",\"capability\":\"USE_AI\",\"basis\":\"Synthetic owner consent\"}").andExpect(status().isCreated());
        tx.executeWithoutResult(s->access.lockAndCheck(tutor,version,2,MaterialAccess.Capability.USE_AI));
        assertThatThrownBy(()->tx.executeWithoutResult(s->access.lockAndCheck(parent,version,2,MaterialAccess.Capability.READ_DERIVATIVE))).isInstanceOf(ApiException.class);
        grant(UUID.randomUUID().toString(),2,"READ_DERIVATIVE").andExpect(status().isCreated());
        tx.executeWithoutResult(s->access.lockAndCheck(parent,version,3,MaterialAccess.Capability.READ_DERIVATIVE));
        revoke(UUID.randomUUID().toString(),3).andExpect(status().isOk());
        assertThatThrownBy(()->tx.executeWithoutResult(s->access.lockAndCheck(tutor,version,4,MaterialAccess.Capability.USE_AI))).isInstanceOf(ApiException.class);
    }
    @Test void INV_04_support_opens_pdf_refuses_docx_deleted_and_missing_bytes() throws Exception {
        assertThat(originals.open(UUID.randomUUID())).isEmpty();
        assertThat(originals.open(version)).isEmpty();
        String object=jdbc.sql("select object_key from material_versions where id=?").param(version).query(String.class).single();
        byte[] bytes="Synthetic support PDF bytes".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        jdbc.sql("update material_versions set size_bytes=?,sha256=? where id=?").params(bytes.length,
                HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes)),version).update();
        try(var staged=store.stage(new java.io.ByteArrayInputStream(bytes),bytes.length)) { staged.commit(object); }
        var original=originals.open(version).orElseThrow();
        try(var in=original.bytes()) { assertThat(in.readAllBytes()).isEqualTo(bytes); }
        assertThat(original.mediaType()).isEqualTo("application/pdf");
        assertThat(original.sizeBytes()).isEqualTo(bytes.length);
        jdbc.sql("update material_versions set media_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document' where id=?").param(version).update();
        assertThat(originals.open(version)).isEmpty();
        jdbc.sql("update material_versions set media_type='application/pdf',state='DELETED' where id=?").param(version).update();
        assertThat(originals.open(version)).isEmpty();
    }
    @Test void TX09_concurrent_revoke_commands_overlap_on_database_lock_and_only_one_wins() throws Exception {
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single();
                locked.countDown();
                try { if(!release.await(15,TimeUnit.SECONDS)) throw new IllegalStateException("lock wait timed out"); }
                catch(InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            var first=pool.submit(()->revoke(UUID.randomUUID().toString(),1).andReturn().getResponse().getStatus());
            var anotherInstance=context.getAutowireCapableBeanFactory()
                    .createBean(com.tutorbridge.materials.access.internal.MaterialGrants.class);
            assertThat(anotherInstance).isNotSameAs(context.getBean(com.tutorbridge.materials.access.internal.MaterialGrants.class));
            var second=pool.submit(()->{
                org.slf4j.MDC.put(TraceContext.MDC_KEY,UUID.randomUUID().toString());
                try {
                    anotherInstance.revoke(tutor,version,new IdempotencyKey(UUID.randomUUID().toString()),1,"Synthetic withdrawal");
                    return 200;
                } catch(ApiException ex) { return ex.status().value(); }
                finally { org.slf4j.MDC.remove(TraceContext.MDC_KEY); }
            });
            try {
                long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(10);
                int waiters=0;
                while(System.nanoTime()<deadline) {
                    waiters=jdbc.sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and usename=current_user")
                            .query(Integer.class).single();
                    if(waiters>=2) break;
                    Thread.sleep(20);
                }
                assertThat(waiters).as("both HTTP commands waited on actual PostgreSQL locks").isGreaterThanOrEqualTo(2);
            } finally { release.countDown(); }
            holder.get(10,TimeUnit.SECONDS);
            assertThat(List.of(first.get(10,TimeUnit.SECONDS),second.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,412);
        }
        assertThat(count("revocation_ledger")).isEqualTo(1);
    }
    @Test void TX09_impact_failure_rolls_back_receipt_source_grants_ledger_and_events() throws Exception {
        grant(UUID.randomUUID().toString(),1,"VIEW_ORIGINAL").andExpect(status().isCreated());
        String key=UUID.randomUUID().toString();
        impact.fail=true;
        revoke(key,2).andExpect(status().isServiceUnavailable());
        assertThat(count("revocation_ledger")).isZero();
        list(tutor,"").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        assertThat(jdbc.sql("select access_epoch from material_versions where id=?").param(version).query(Long.class).single()).isEqualTo(2);
        impact.fail=false;
        var first=UUID.randomUUID(); var second=UUID.randomUUID();
        impact.affected=List.of(first,second);
        String body=revoke(key,2).andExpect(status().isOk()).andExpect(jsonPath("$.affectedPlanVersionIds.length()").value(2))
                .andReturn().getResponse().getContentAsString();
        impact.affected=List.of();
        revoke(key,2).andExpect(status().isOk()).andExpect(content().json(body));
        assertThat(count("revocation_ledger")).isEqualTo(1);
    }
}
