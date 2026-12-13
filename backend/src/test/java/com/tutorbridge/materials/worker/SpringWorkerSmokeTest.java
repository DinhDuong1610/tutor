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
    @Autowired @com.tutorbridge.materials.source.internal.MaterialStore ObjectStore store;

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
