package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class PrivacyCompletionMigrationTest {
    @Test void AC_UC16_04_V46_fresh_install_preserves_evidence_constraints_and_explicit_release() throws Exception {
        verifyMigration(false);
    }
    @Test void AC_UC16_04_V46_out_of_order_upgrade_from_V54_preserves_data_and_old_writers() throws Exception {
        verifyMigration(true);
    }
    private void verifyMigration(boolean upgradeFrom54) throws Exception {
        String migrator=UUID.randomUUID().toString(),app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            if (upgradeFrom54) {
                var previous=java.nio.file.Files.createTempDirectory("s5-before-v46-");
                try {
                    try (var migrations=java.nio.file.Files.list(java.nio.file.Path.of("src/main/resources/db/migration"))) {
                        for (var migration:migrations.filter(f -> java.nio.file.Files.isRegularFile(f) && !f.getFileName().toString().startsWith("V46__")).toList())
                            java.nio.file.Files.copy(migration,previous.resolve(migration.getFileName()));
                    }
                    Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator)
                            .defaultSchema("public").locations("filesystem:"+previous).load().migrate();
                } finally {
                    try (var files=java.nio.file.Files.list(previous)) {
                        for (var file:files.toList()) java.nio.file.Files.delete(file);
                    }
                    java.nio.file.Files.delete(previous);
                }
            } else {
                Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator)
                        .defaultSchema("public").target("45").load().migrate();
            }
            var dataSource=new DriverManagerDataSource(db.getJdbcUrl()+"&currentSchema=tutorbridge,public","tutorbridge_app",app);
            var jdbc=JdbcClient.create(dataSource);
            UUID account=UUID.randomUUID(),request=UUID.randomUUID(),ledger=UUID.randomUUID();
            jdbc.sql("insert into accounts(id,role,status) values (?,'PARENT','ACTIVE')").param(account).update();
            jdbc.sql("insert into deletion_ledger(id,subject_type,subject_digest,requested_at,active_due_at) "
                    +"values (?,'ACCOUNT',repeat('0',64),now(),now()+interval '7 days')").param(ledger).update();
            jdbc.sql("""
                    insert into privacy_requests(id,requester_id,scope,subject_id,state,blocked_at,active_due_at,deletion_ledger_id)
                    values (?,?,'ACCOUNT',?,'BLOCKED_PENDING_PURGE',now(),now()+interval '7 days',?)
                    """).params(request,account,account,ledger).update();
            jdbc.sql("""
                    insert into privacy_store_tasks(request_id,store,state)
                    select ?,store,'PENDING' from unnest(array['DB_CONTENT','OBJECTS_AND_VERSIONS','SEGMENTS',
                    'RETRIEVAL_INDEX','CACHE','DERIVATIVES']) store
                    """).param(request).update();
            UUID hold=UUID.randomUUID();
            jdbc.sql("""
                    insert into privacy_minimal_holds(id,request_id,approved_by,minimal_scope,reason,review_at,notified_at)
                    values (?,?,?,'Synthetic dispute metadata','Synthetic hold',now()+interval '1 day',now())
                    """).params(hold,request,account).update();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public").outOfOrder(true).load().migrate();
            jdbc.sql("update privacy_requests set revision=revision+1 where id=?").param(request).update();
            assertThat(jdbc.sql("select count(*) from information_schema.tables where table_schema='tutorbridge' "
                    +"and table_name in ('privacy_creation_intents','privacy_request_sources','privacy_request_classes')")
                    .query(Integer.class).single()).isEqualTo(3);
            assertThat(jdbc.sql("select count(*) from information_schema.columns where table_schema='tutorbridge' "
                    +"and table_name='privacy_store_tasks' and column_name in ('lease_until','retry_at')")
                    .query(Integer.class).single()).isEqualTo(2);
            assertThat(jdbc.sql("select revision from privacy_requests where id=?").param(request).query(Long.class).single()).isEqualTo(2);
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            jdbc.sql("update privacy_store_tasks set state='SUCCEEDED',completed_at=now(),evidence_ref='Synthetic proof' where request_id=?")
                    .param(request).update();
            jdbc.sql("update privacy_store_tasks set state='HELD_MINIMAL' where request_id=? and store='DB_CONTENT'").param(request).update();
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            // A live hold alone cannot justify retention without an actual class scope.
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            var fixture=new com.tutorbridge.classes.OfferFixture(jdbc,new org.springframework.transaction.support.TransactionTemplate(
                    new org.springframework.jdbc.datasource.DataSourceTransactionManager(dataSource)));
            var student=fixture.student(); var tutor=fixture.tutor(); var need=fixture.need(student);
            UUID offer=fixture.offer(need,tutor), classroom=UUID.randomUUID();
            jdbc.sql("insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session) "
                    +"values (?,?,?,?,?,'WAITING',90,150000)").params(classroom,need.id(),offer,student.id(),tutor.id()).update();
            jdbc.sql("insert into privacy_request_classes values (?,?)").params(request,classroom).update();
            jdbc.sql("update privacy_store_tasks set state='HELD_MINIMAL' where request_id=? and store='CACHE'").param(request).update();
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            jdbc.sql("update privacy_store_tasks set state='SUCCEEDED' where request_id=? and store='CACHE'").param(request).update();
            jdbc.sql("update privacy_store_tasks set evidence_ref=null where request_id=? and store='DB_CONTENT'").param(request).update();
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            jdbc.sql("update privacy_store_tasks set evidence_ref='Synthetic hold evidence' where request_id=? and store='DB_CONTENT'")
                    .param(request).update();
            complete(jdbc,request);
            assertThatThrownBy(() -> jdbc.sql("update privacy_requests set state='CLOSED',closed_at=now() where id=?")
                    .param(request).update()).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            jdbc.sql("insert into privacy_ledger_exports(id,deletion_ledger_id,state,exported_at,external_receipt) "
                    +"values (?,?,'CONFIRMED',now(),'Synthetic receipt')").params(UUID.randomUUID(),ledger).update();
            jdbc.sql("update privacy_requests set state='CLOSED',closed_at=now(),backup_expires_at=now()-interval '1 second' where id=?")
                    .param(request).update();
            assertThat(jdbc.sql("select state from privacy_requests where id=?").param(request).query(String.class).single()).isEqualTo("CLOSED");
            jdbc.sql("update privacy_minimal_holds set created_at=now()-interval '2 days',review_at=now()-interval '1 second' where id=?")
                    .param(hold).update();
            // FK-15: overdue holds remain valid evidence until explicitly released.
            jdbc.sql("update privacy_requests set revision=revision+1 where id=?").param(request).update();
            assertThat(jdbc.sql("select state from privacy_requests where id=?").param(request).query(String.class).single()).isEqualTo("CLOSED");
            complete(jdbc,request);
            jdbc.sql("update privacy_requests set state='PURGING' where id=?").param(request).update();
            jdbc.sql("update privacy_minimal_holds set released_at=now() where id=?").param(hold).update();
            assertThatThrownBy(() -> complete(jdbc,request)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        }
    }
    private void complete(JdbcClient jdbc,UUID id) {
        jdbc.sql("update privacy_requests set state='ACTIVE_STORES_PURGED' where id=?").param(id).update();
    }
}
