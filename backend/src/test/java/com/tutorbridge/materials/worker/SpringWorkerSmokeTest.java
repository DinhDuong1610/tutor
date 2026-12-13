package com.tutorbridge.materials.worker;

import static org.assertj.core.api.Assertions.*;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.worker.internal.ExtractionTasks;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

/** Actual Python process -> actual HTTP/security/Spring -> PostgreSQL; opt in after uv sync --locked. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT)
@EnabledIfEnvironmentVariable(named="TB_WORKER_SMOKE",matches="1")
class SpringWorkerSmokeTest extends IntegrationTest {
    static final String TOKEN=UUID.randomUUID().toString();
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.internal.token-hashes",()->{
            try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(TOKEN.getBytes(StandardCharsets.UTF_8))); }
            catch(Exception ex) { throw new IllegalStateException(ex); }
        });
        registry.add("tutorbridge.materials.storage.dir",()->"build/test-worker-smoke");
    }
    @LocalServerPort int port;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired ExtractionTasks tasks;
    @Autowired com.tutorbridge.materials.planning.internal.PreparationContexts contexts;
    @Autowired com.tutorbridge.materials.planning.internal.AiJobs jobs;
    @Autowired @com.tutorbridge.materials.source.internal.MaterialStore ObjectStore store;

    @Test void TX11_python_claim_context_submit_and_missing_provider_failure_round_trip() throws Exception {
        var root=Path.of("..").toAbsolutePath().normalize();
        var python=root.resolve("ai-worker/.venv/"+(System.getProperty("os.name").startsWith("Windows")?"Scripts/python.exe":"bin/python"));
        var helper=root.resolve("ai-worker/tests/spring_plan_smoke.py");
        var logs=Files.createTempDirectory(Path.of("build").toAbsolutePath(),"synthetic-ai-");
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        var actor=new com.tutorbridge.platform.api.Actor(t.id(),com.tutorbridge.platform.api.Actor.Role.TUTOR,UUID.randomUUID());
        UUID classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        UUID session=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classId).query(UUID.class).single();
        UUID goal=jdbc.sql("select id from class_goal_versions where class_id=? and status='EFFECTIVE'").param(classId).query(UUID.class).single();
        String policy=UUID.randomUUID().toString();
        jdbc.sql("insert into ai_policies(version,enabled,provider,model,money_cap_vnd) values (?,true,'synthetic-test','test-model',10000)").param(policy).update();
        jdbc.sql("insert into budget_ledgers(policy_version) values (?)").param(policy).update();
        jdbc.sql("update ai_policy_head set policy_version=? where singleton").param(policy).update();
        UUID material=UUID.randomUUID(),source=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic AI smoke')").params(material,classId,n.student().parentId()).update();
        jdbc.sql("""
            insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                state,created_at,expires_at,filename,permission_basis,teacher_reviewed_at,extracted_characters,pdf_pages)
            values (?,?,?,1,?,'application/pdf',10,?,'READY',now(),now()+interval '60 seconds','test.pdf','Synthetic fixture',now(),30,1)
            """).params(source,material,classId,source.toString(),"a".repeat(64)).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,1,'Page 1','Synthetic algebra evidence',true)")
                .params(UUID.randomUUID(),source,classId).update();
        for(String cap:List.of("USE_AI","READ_DERIVATIVE")) jdbc.sql("""
            insert into material_grants(id,material_version_id,class_id,audience,capability,basis,granted_by)
            values (?,?,?,'CLASS_MEMBERS',?,'Synthetic fixture',?)
            """).params(UUID.randomUUID(),source,classId,cap,n.student().parentId()).update();
        try {
            var context=contexts.create(actor,classId,new com.tutorbridge.platform.api.IdempotencyKey(UUID.randomUUID().toString()),
                    new com.tutorbridge.materials.planning.internal.PreparationContexts.Input(session,goal,"Synthetic topic",
                    List.of(new com.tutorbridge.materials.planning.internal.PreparationContexts.Source(source,1)),List.of(),policy)).value();
            for(String mode:List.of("synthetic","missing-provider")) {
                var job=jobs.create(actor,classId,new com.tutorbridge.platform.api.IdempotencyKey(UUID.randomUUID().toString()),
                        new com.tutorbridge.materials.planning.internal.AiJobs.Input(context.id(),null,null)).value();
                var process=new ProcessBuilder(python.toString(),helper.toString(),mode);
                process.environment().put("TB_INTERNAL_URL","http://127.0.0.1:"+port+"/internal/v1");
                process.environment().put("TB_INTERNAL_TOKEN",TOKEN);
                run(process,logs.resolve(mode+".log"));
                assertThat(jobs.get(actor,job.id()).state()).isEqualTo(mode.equals("synthetic")?"COMPLETED":"FAILED");
                if(!mode.equals("synthetic")) assertThat(jobs.get(actor,job.id()).failureCode()).isEqualTo("PROVIDER_ERROR");
            }
            assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isZero();
            assertThat(jdbc.sql("select spent_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(750);
        } finally {
            jdbc.sql("update ai_policy_head set policy_version='UNCONFIGURED' where singleton").update();
            jdbc.sql("update ai_jobs set state='CANCELLED',lease_until=null where class_id=? and state in ('QUEUED','RUNNING')").param(classId).update();
        }
    }

    @Test void TX08_real_pdf_docx_and_failTask_round_trip() throws Exception {
        var root=Path.of("..").toAbsolutePath().normalize();
        var python=root.resolve("ai-worker/.venv/"+(System.getProperty("os.name").startsWith("Windows")?"Scripts/python.exe":"bin/python"));
        assertThat(python).exists();
        var helper=root.resolve("ai-worker/tests/spring_smoke.py");
        var samples=Files.createTempDirectory(Path.of("build").toAbsolutePath(),"synthetic-worker-");
        run(new ProcessBuilder(python.toString(),helper.toString(),"generate",samples.toString()),samples.resolve("generate.log"));
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var tutor=f.tutor();
        var classId=accept.accept(tutor.id(),f.offer(n,tutor),1,UUID.randomUUID().toString()).id();
        var versions=new LinkedHashMap<String,UUID>();
        for(String filename:List.of("synthetic.pdf","synthetic.docx","encrypted.pdf")) {
            byte[] bytes=Files.readAllBytes(samples.resolve(filename));
            String key=UUID.randomUUID().toString(); String sha;
            try(var staged=store.stage(new ByteArrayInputStream(bytes),bytes.length)) { sha=staged.sha256(); staged.commit(key); }
            UUID material=UUID.randomUUID(); UUID version=UUID.randomUUID(); versions.put(filename,version);
            jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic worker smoke')")
                    .params(material,classId,tutor.id()).update();
            jdbc.sql("""
                    insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                      state,created_at,expires_at,filename,permission_basis)
                    values (?,?,?,1,?,?,?,?,'PROCESSING',now(),now()+interval '60 seconds',?,'Synthetic fixture')
                    """).params(version,material,classId,key,filename.endsWith("docx")?
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/pdf",bytes.length,sha,filename).update();
            tasks.enqueue(version);
        }
        var process=new ProcessBuilder(python.toString(),helper.toString(),"run");
        process.environment().put("TB_INTERNAL_URL","http://127.0.0.1:"+port+"/internal/v1");
        process.environment().put("TB_INTERNAL_TOKEN",TOKEN);
        try {
            run(process,samples.resolve("worker.log"));
            for(var entry:versions.entrySet()) {
                UUID id=entry.getValue();
                var state=jdbc.sql("select state from material_versions where id=?").param(id).query(String.class).single();
                if(entry.getKey().equals("encrypted.pdf")) {
                    assertThat(state).isEqualTo("FAILED");
                    assertThat(jdbc.sql("select failure_code from material_versions where id=?").param(id).query(String.class).single()).isEqualTo("ENCRYPTED");
                } else {
                    assertThat(state).isEqualTo("REVIEW");
                    assertThat(jdbc.sql("select text_content from source_segments where material_version_id=?").param(id).query(String.class).single())
                            .contains("Synthetic algebra exercise");
                    assertThat(jdbc.sql("select extraction_version from material_versions where id=?").param(id).query(String.class).single()).startsWith("tx08-1/pypdf-");
                }
            }
            assertThat(Files.readString(samples.resolve("worker.log"))).contains("delivered=3");
        } finally {
            for(UUID id:versions.values()) jdbc.sql("update worker_tasks set state='CANCELLED',lease_until=null where material_version_id=? and state in ('QUEUED','RUNNING')").param(id).update();
        }
    }
    private static void run(ProcessBuilder builder,Path output) throws Exception {
        var process=builder.redirectErrorStream(true).redirectOutput(output.toFile()).start();
        boolean done=process.waitFor(90,TimeUnit.SECONDS);
        if(!done) { process.destroyForcibly(); process.waitFor(5,TimeUnit.SECONDS); }
        assertThat(done).as("Python process timed out").isTrue();
        assertThat(process.exitValue()).as("Python result: %s",Files.readString(output)).isZero();
    }
}
