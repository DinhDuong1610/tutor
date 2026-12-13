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
    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    @EnableTransactionManagement
    @ComponentScan(basePackages={"com.tutorbridge.identity.internal","com.tutorbridge.materials.source.internal"},
            useDefaultFilters=false,includeFilters=@ComponentScan.Filter(type=FilterType.REGEX,
            pattern={".*JdbcIdentityErasure",".*JdbcSourceErasure",".*JdbcSourceOwners"}))
    static class Adapters {}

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
            var ledger=new ErasureLedger(directory,key);
            ledger.append("ACCOUNT",tutor.id(),Instant.now());
            ledger.append("MATERIAL_VERSION",version,Instant.now());
            try (var context=new AnnotationConfigApplicationContext()) {
                context.register(Adapters.class);
                context.registerBean(JdbcClient.class,() -> jdbc);
                context.registerBean(org.springframework.transaction.PlatformTransactionManager.class,() -> tx.getTransactionManager());
                context.refresh();
                var identity=context.getBean(IdentityErasure.class); var sources=context.getBean(SourceErasure.class);
                tx.executeWithoutResult(s -> { identity.reapplyAccountBlock(tutor.id()); sources.reapplySourceBlock(version,1); });
                var restored=db.execInContainer("pg_restore","-U",db.getUsername(),"-d",db.getDatabaseName(),
                        "--clean","--if-exists","--no-owner","/tmp/pre-deletion.dump");
                assertThat(restored.getExitCode()).as("pg_restore exit code").isZero();
                assertThat(jdbc.sql("select status from accounts where id=?").param(tutor.id()).query(String.class).single()).isEqualTo("ACTIVE");
                assertThat(jdbc.sql("select state from material_versions where id=?").param(version).query(String.class).single()).isEqualTo("READY");
                assertThat(jdbc.sql("select count(*) from privacy_requests").query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select count(*) from deletion_ledger").query(Integer.class).single()).isZero();
                var gate=new ErasureRestoreGate(identity,sources,tx,new MockEnvironment()
                        .withProperty("TB_ERASURE_LEDGER_KEY",key)
                        .withProperty("tutorbridge.privacy.erasure-ledger-dir",directory.toString()));
                assertThat(gate.ready()).isFalse(); gate.afterSingletonsInstantiated(); assertThat(gate.ready()).isTrue();
                assertThat(jdbc.sql("select status from accounts where id=?").param(tutor.id()).query(String.class).single()).isEqualTo("DELETED");
                assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null").param(session).query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select state from material_versions where id=?").param(version).query(String.class).single()).isEqualTo("REVOKED");
                assertThat(new ErasureLedger(directory,key).read()).hasSize(2);
            }
        }
    }
}
