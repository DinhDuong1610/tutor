package com.tutorbridge.materials.source;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tutorbridge.Contract;
import com.tutorbridge.TestSessions;
import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.classes.internal.ClassesDemoSeed;
import com.tutorbridge.identity.internal.*;
import com.tutorbridge.materials.access.internal.MaterialGrants;
import com.tutorbridge.materials.access.api.SupportOriginals;
import com.tutorbridge.materials.access.internal.MaterialGrantsDemoSeed;
import com.tutorbridge.materials.source.api.ExtractionSources;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.materials.source.internal.*;
import com.tutorbridge.platform.api.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/** Own PostgreSQL: committed fixture must not affect shared reminder/evaluation tests. */
@Import(MaterialsDemoSeedTest.DemoConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class MaterialsDemoSeedTest {
    @TestConfiguration(proxyBeanMethods=false)
    static class DemoConfiguration {
        @Bean @Primary TestSessions demoSessions() { return new TestSessions(); }
    }
    static final String MIGRATOR_PASSWORD=UUID.randomUUID().toString();
    static final String APP_PASSWORD=UUID.randomUUID().toString();
    static final String RUN_ID=UUID.randomUUID().toString();
    static final PostgreSQLContainer DB=new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
            .withEnv("TB_MIGRATOR_PASSWORD",MIGRATOR_PASSWORD).withEnv("TB_APP_PASSWORD",APP_PASSWORD)
            .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                    "/docker-entrypoint-initdb.d/01-roles.sh");
    static { DB.start(); }
    @DynamicPropertySource static void isolatedDatabase(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",()->DB.getJdbcUrl()+"&currentSchema=tutorbridge,public");
        registry.add("spring.datasource.password",()->APP_PASSWORD);
        registry.add("spring.flyway.password",()->MIGRATOR_PASSWORD);
        registry.add("spring.flyway.enabled",()->true);
        registry.add("tutorbridge.materials.storage.dir",()->"build/test-demo-materials-"+RUN_ID);
        registry.add("tutorbridge.identity.evidence.dir",()->"build/test-demo-evidence-"+RUN_ID);
        registry.add("tutorbridge.identity.terms-versions",()->"demo-test-terms");
        for (String name:List.of("email-digest","email-encryption","link-token","admin-mfa")) {
            byte[] key=new byte[32]; new SecureRandom().nextBytes(key);
            String value=Base64.getEncoder().encodeToString(key);
            registry.add("tutorbridge.identity.keys."+name,()->value);
        }
    }
    @Autowired JdbcClient jdbc;
    @Autowired MockMvc mvc;
    @Autowired TestSessions sessions;
    @Autowired TransactionTemplate tx;
    @Autowired Clock clock;
    @Autowired com.tutorbridge.identity.internal.VerificationDecisions decisions;
    @Autowired com.tutorbridge.classes.internal.CalendarService calendars;
    @Autowired com.tutorbridge.classes.internal.EmbeddingService embeddings;
    @Autowired com.tutorbridge.classes.internal.AdminDivisions divisions;
    @Autowired ClassAccess classes;
    @Autowired AccountSecrets secrets;
    @Autowired PasswordHasher hasher;
    @Autowired CommandReceipts receipts;
    @Autowired @MaterialStore ObjectStore store;
    @Autowired MaterialReads reads;
    @Autowired Outbox outbox;
    @Autowired ExtractionSources extraction;
    @Autowired SourceSegments segments;
    @Autowired SourceVersions sources;
    @Autowired MaterialGrants grants;
    @Autowired SupportOriginals originals;

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8));
    }

    @Test void S8_2_real_source_seed_repeats_without_changes_and_never_restores_revoked_rights() throws Exception {
        byte[] mfa=new byte[20]; new SecureRandom().nextBytes(mfa);
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),Totp.base32(mfa));
        tx.executeWithoutResult(s->identity.seed());
        tx.executeWithoutResult(s->new ClassesDemoSeed(jdbc,clock,calendars,embeddings,divisions).seed());
        ObjectStore guarded=new ObjectStore() {
            private void outsideTransaction() { assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse(); }
            public Staged stage(java.io.InputStream body,long limit) throws java.io.IOException {
                outsideTransaction(); return store.stage(body,limit);
            }
            public boolean exists(String key) throws java.io.IOException { outsideTransaction(); return store.exists(key); }
            public java.io.InputStream open(String key) throws java.io.IOException { outsideTransaction(); return store.open(key); }
            public void delete(String key) throws java.io.IOException { outsideTransaction(); store.delete(key); }
            public java.util.stream.Stream<String> keysWrittenBefore(java.time.Instant cutoff) throws java.io.IOException {
                outsideTransaction(); return store.keysWrittenBefore(cutoff);
            }
            public int deleteStagedBefore(java.time.Instant cutoff) throws java.io.IOException {
                outsideTransaction(); return store.deleteStagedBefore(cutoff);
            }
        };
        var seed=new MaterialsDemoSeed(jdbc,classes,receipts,tx,guarded,reads,outbox,clock,extraction,segments);
        var grantSeed=new MaterialGrantsDemoSeed(grants,sources,jdbc);
        seed.seed();
        for (int index=1; index<=2; index++) {
            var owner=new Actor(id("GS-"+index),Actor.Role.TUTOR,UUID.randomUUID());
            assertThat(reads.get(owner,id("L"+index+"-material-gs"+index+":2")).capabilities().useAi()).isFalse();
        }
        var pdfOwner=new Actor(id("GS-1"),Actor.Role.TUTOR,UUID.randomUUID());
        assertThat(reads.get(pdfOwner,id("L1-material-gs1-pdf:2")).capabilities().useAi()).isFalse();
        tx.executeWithoutResult(s->grantSeed.seed());
        for (String sourceKey:List.of("gs1","gs2","gs1-pdf","gs1-identities")) {
            boolean pdf=sourceKey.endsWith("-pdf");
            int index=sourceKey.equals("gs2")?2:1;
            String classKey="L"+index;
            String tutorKey="GS-"+index;
            String parentKey=index==1?"PH-A":"PH-B";
            UUID version=id(classKey+"-material-"+sourceKey+":2");
            var tutor=new Actor(id(tutorKey),Actor.Role.TUTOR,UUID.randomUUID());
            var view=reads.get(tutor,version);
            assertThat(view.state()).isEqualTo("READY");
            assertThat(view.segmentCount()).isEqualTo(1);
            assertThat(segments.list(tutor,version,null,20).page().items().getFirst().text())
                    .startsWith("Toán 8 – ");
            if (pdf) {
                byte[] bytes=extraction.file(version);
                assertThat(segments.list(tutor,version,null,20).page().items().getFirst().text()).isEqualTo("""
                        Toán 8 – Nhân đa thức
                        Quy tắc: nhân mỗi hạng tử với từng hạng tử của đa thức còn lại.
                        Ví dụ: (x + 3)(x + 2) = x² + 2x + 3x + 6 = x² + 5x + 6.
                        Hệ số của x bằng 5 vì 2x + 3x = 5x.
                        Luyện tập 1: khai triển (x + 4)(x − 1).
                        Luyện tập 2: khai triển (2x − 3)(x + 2).
                        Gợi ý: viết đủ các tích, chú ý dấu âm rồi thu gọn.
                        Vận dụng: viết diện tích hình chữ nhật có cạnh x + 3 và x + 2.""");
                assertThat(new String(bytes,StandardCharsets.US_ASCII)).startsWith("%PDF-1.4").endsWith("%%EOF\n");
                assertThat(jdbc.sql("select pdf_pages from material_versions where id=?")
                        .param(version).query(Integer.class).single()).isEqualTo(1);
                var original=originals.open(version).orElseThrow();
                assertThat(original.mediaType()).isEqualTo("application/pdf");
                assertThat(original.sizeBytes()).isEqualTo(bytes.length);
                try (var in=original.bytes()) { assertThat(in.readAllBytes()).isEqualTo(bytes); }
                var response=mvc.perform(get("/api/v1/material-versions/"+version+"/original?disposition=inline")
                                .with(sessions.as(tutor)))
                        .andExpect(status().isOk()).andExpect(Contract.matches()).andReturn().getResponse();
                assertThat(response.getContentAsByteArray()).isEqualTo(bytes);
                // Public original endpoint uses octet-stream; the support port supplies PDF MIME above.
                assertThat(response.getContentType()).isEqualTo("application/octet-stream");
            } else {
                assertThat(extraction.file(version)).startsWith((byte)'P',(byte)'K');
                assertThat(originals.open(version)).isEmpty();
            }
            assertThat(jdbc.sql("select audience||':'||capability from material_grants where material_version_id=?")
                    .param(version).query(String.class).list()).containsExactlyInAnyOrder("OWNER:USE_AI","CLASS_MEMBERS:READ_DERIVATIVE");
            assertThat(view.capabilities().useAi()).isTrue();
            String before=snapshot();
            seed.seed(); tx.executeWithoutResult(s->grantSeed.seed());
            assertThat(snapshot()).isEqualTo(before);
            for (String role:List.of("PH-A","PH-B",index==1?"GS-2":"GS-1","QT-HT")) {
                var actor=new Actor(id(role),role.startsWith("PH")?Actor.Role.PARENT:role.startsWith("GS")?Actor.Role.TUTOR:Actor.Role.ADMIN,UUID.randomUUID());
                mvc.perform(get("/api/v1/material-versions/"+version).with(sessions.as(actor)))
                        .andExpect(status().is(role.equals(parentKey)?200:404)).andExpect(Contract.matches());
                mvc.perform(get("/api/v1/material-versions/"+version+"/original?disposition=inline").with(sessions.as(actor)))
                        .andExpect(status().isNotFound()).andExpect(Contract.matches());
            }
            var parent=new Actor(id(parentKey),Actor.Role.PARENT,UUID.randomUUID());
            assertThat(reads.get(parent,version).capabilities()).isEqualTo(new MaterialReads.Capabilities(false,false,false,true));
            var aiGrant=grants.list(tutor,version,null,20).body().items().stream()
                    .filter(g->g.capability()==MaterialGrants.Capability.USE_AI).findFirst().orElseThrow();
            org.slf4j.MDC.put(TraceContext.MDC_KEY,UUID.randomUUID().toString());
            try {
                grants.revokeGrant(tutor,version,aiGrant.id(),new IdempotencyKey(UUID.randomUUID().toString()),
                        view.revision(),"[DEMO] Test owner withdraws AI permission");
            } finally {
                org.slf4j.MDC.remove(TraceContext.MDC_KEY);
            }
            // Retention must not make this fixture regrant permissions.
            jdbc.sql("delete from command_receipts where actor_id=?").param(tutor.accountId()).update();
            String revoked=snapshot();
            seed.seed(); tx.executeWithoutResult(s->grantSeed.seed());
            assertThat(snapshot()).isEqualTo(revoked);
            assertThat(reads.get(tutor,version).capabilities().useAi()).isFalse();
            assertThat(reads.get(tutor,version).capabilities().readDerivative()).isTrue();
            assertThat(grants.list(tutor,version,null,20).body().items()).noneMatch(g->g.capability()==MaterialGrants.Capability.USE_AI);
        }
        assertThat(jdbc.sql("select count(*) from worker_tasks").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from plan_versions").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from materials where owner_id=?")
                .param(id("GS-1")).query(Integer.class).single()).isEqualTo(3);
        assertThat(jdbc.sql("select count(*) from material_versions where state='READY'").query(Integer.class).single()).isEqualTo(4);
        for(String query:List.of("select title from materials", "select filename from material_versions",
                "select locator||text_content from source_segments")) {
            assertThat(jdbc.sql(query).query(String.class).list()).isNotEmpty().allSatisfy(value->
                    assertThat(value).doesNotContainPattern("(?i)\\[demo\\]|demo|synthetic|test"));
        }
    }

    private String snapshot() {
        var result=new StringBuilder();
        for (String table:List.of("materials","material_versions","source_segments","material_grants","outbox_events","command_receipts","audit_events")) {
            result.append(jdbc.sql("select coalesce(string_agg(row_to_json(t)::text, '' order by row_to_json(t)::text),'') from "+table+" t")
                    .query(String.class).single());
        }
        return result.toString();
    }
}
