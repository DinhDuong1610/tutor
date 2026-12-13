package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.identity.api.IdentityErasure;
import com.tutorbridge.materials.source.api.SourceErasure;
import com.tutorbridge.privacy.internal.ErasureLedger;
import com.tutorbridge.privacy.internal.ErasureRestoreGate;
import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/** Exercises pg_dump/pg_restore, not a copy of a deletion row in the same restored database. */
class DatabaseBackupErasureTest {
    @TempDir Path directory;
    @Test void AC_UC16_04_real_pre_deletion_database_backup_cannot_resurrect_account_sessions_or_ready_source() throws Exception {
        String migrator=UUID.randomUUID().toString(),app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public").load().migrate();
            var ds=new DriverManagerDataSource(db.getJdbcUrl()+"&currentSchema=tutorbridge,public","tutorbridge_app",app);
            var jdbc=JdbcClient.create(ds);
            var tx=new TransactionTemplate(new DataSourceTransactionManager(ds));
            var f=new OfferFixture(jdbc,tx); var student=f.student(); var tutor=f.tutor(); var need=f.need(student);
            UUID offer=f.offer(need,tutor),classroom=UUID.randomUUID(),material=UUID.randomUUID(),version=UUID.randomUUID(),session=UUID.randomUUID();
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session)
                    values (?,?,?,?,?,'WAITING',90,150000)
                    """).params(classroom,need.id(),offer,student.id(),tutor.id()).update();
            jdbc.sql("""
                    insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,1,
                      tstzrange(now()+interval '14 days',now()+interval '14 days 90 minutes','[)'),'SCHEDULED')
                    """).params(UUID.randomUUID(),classroom).update();
            jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic backup source')")
                    .params(material,classroom,tutor.id()).update();
            jdbc.sql("""
                    insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                    state,created_at,expires_at,filename,permission_basis,teacher_reviewed_at,extracted_characters,pdf_pages)
                    values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'READY',now(),now()+interval '60 seconds',
                      'test.pdf','Synthetic',now(),10,1)
                    """).params(version,material,classroom,UUID.randomUUID().toString()).update();
            jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                    .params(session,tutor.id(),UUID.randomUUID().toString()).update();
            var dump=db.execInContainer("pg_dump","-U",db.getUsername(),"-d",db.getDatabaseName(),
                    "--schema=tutorbridge","--format=custom","--file=/tmp/pre-deletion.dump");
            assertThat(dump.getExitCode()).as("pg_dump exit code").isZero();
            String key=ErasureLedgerTest.key();
            try (var context=new org.springframework.boot.builder.SpringApplicationBuilder(com.tutorbridge.TutorBridgeApplication.class)
                    .web(org.springframework.boot.WebApplicationType.NONE).run(
                            "--spring.datasource.url="+ds.getUrl(),"--spring.datasource.password="+app,"--spring.flyway.enabled=false",
                            "--TB_ERASURE_LEDGER_KEY="+key,"--tutorbridge.privacy.erasure-ledger-dir="+directory,
                            "--tutorbridge.identity.keys.email-digest="+ErasureLedgerTest.key(),
                            "--tutorbridge.identity.keys.email-encryption="+ErasureLedgerTest.key(),
                            "--tutorbridge.identity.keys.link-token="+ErasureLedgerTest.key(),
                            "--tutorbridge.identity.keys.admin-mfa="+ErasureLedgerTest.key(),
                            "--tutorbridge.identity.evidence.dir="+directory.resolve("evidence"),
                            "--tutorbridge.materials.storage.dir="+directory.resolve("materials"))) {
                var identity=context.getBean(IdentityErasure.class); var sources=context.getBean(SourceErasure.class);
                String token=UUID.randomUUID().toString();
                String digest=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                        .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
                jdbc.sql("insert into auth_challenges(id,account_id,purpose,token_digest,expires_at) values (?,?,'REAUTH',?,now()+interval '5 minutes')")
                        .params(UUID.randomUUID(),tutor.id(),digest).update();
                com.tutorbridge.privacy.internal.PrivacyRequestsRepository.Request report;
                org.slf4j.MDC.put(com.tutorbridge.platform.api.TraceContext.MDC_KEY,UUID.randomUUID().toString());
                try {
                    report=context.getBean(com.tutorbridge.privacy.internal.PrivacyCreationService.class).create(
                            new com.tutorbridge.platform.api.Actor(tutor.id(),com.tutorbridge.platform.api.Actor.Role.TUTOR,session),
                            new com.tutorbridge.platform.api.IdempotencyKey(UUID.randomUUID().toString()),
                            new com.tutorbridge.privacy.internal.PrivacyCreationService.Input("ACCOUNT",tutor.id(),token)).value();
                } finally { org.slf4j.MDC.remove(com.tutorbridge.platform.api.TraceContext.MDC_KEY); }
                context.getBean(com.tutorbridge.privacy.internal.PrivacyPurgeService.class).sweep();
                assertThat(jdbc.sql("select count(*) from privacy_store_tasks where request_id=? and state='SUCCEEDED' and evidence_ref is not null")
                        .param(report.id()).query(Integer.class).single()).isEqualTo(6);
                assertThat(jdbc.sql("select state from privacy_requests where id=?").param(report.id()).query(String.class).single())
                        .isEqualTo("ACTIVE_STORES_PURGED");
                var restored=db.execInContainer("pg_restore","-U",db.getUsername(),"-d",db.getDatabaseName(),
                        "--clean","--if-exists","--no-owner","/tmp/pre-deletion.dump");
                assertThat(restored.getExitCode()).as("pg_restore exit code").isZero();
                assertThat(jdbc.sql("select status from accounts where id=?").param(tutor.id()).query(String.class).single()).isEqualTo("ACTIVE");
                assertThat(jdbc.sql("select state from material_versions where id=?").param(version).query(String.class).single()).isEqualTo("READY");
                assertThat(jdbc.sql("select count(*) from privacy_requests").query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select count(*) from deletion_ledger").query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select count(*) from resource_bookings where active").query(Integer.class).single()).isEqualTo(2);
                var gate=new ErasureRestoreGate(identity,sources,context.getBean(com.tutorbridge.classes.api.ClassesErasure.class),
                        context.getBean(TransactionTemplate.class),new MockEnvironment()
                        .withProperty("TB_ERASURE_LEDGER_KEY",key)
                        .withProperty("tutorbridge.privacy.erasure-ledger-dir",directory.toString()));
                assertThat(gate.ready()).isFalse(); gate.afterSingletonsInstantiated(); assertThat(gate.ready()).isTrue();
                assertThat(jdbc.sql("select status from accounts where id=?").param(tutor.id()).query(String.class).single()).isEqualTo("DELETED");
                assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null").param(session).query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select state from material_versions where id=?").param(version).query(String.class).single()).isEqualTo("REVOKED");
                assertThat(jdbc.sql("select status from classes where id=?").param(classroom).query(String.class).single()).isEqualTo("ENDED");
                assertThat(jdbc.sql("select count(*) from resource_bookings where active").query(Integer.class).single()).isZero();
                assertThat(new ErasureLedger(directory,key).read()).hasSize(2);
            }
        }
    }
}
