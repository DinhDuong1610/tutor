package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import com.tutorbridge.classes.OfferFixture;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class SupportGrantOwnerMigrationTest {
    @Test void AC_UC14_01_V44_backfills_owners_and_accepts_previous_writers() {
        String migrator = UUID.randomUUID().toString(), app = UUID.randomUUID().toString();
        try (var db = new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD", migrator).withEnv("TB_APP_PASSWORD", app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh", 0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            Flyway.configure().dataSource(db.getJdbcUrl(), "tutorbridge_migrator", migrator)
                    .defaultSchema("public").target("43").load().migrate();
            var dataSource = new DriverManagerDataSource(db.getJdbcUrl() + "&currentSchema=tutorbridge,public", "tutorbridge_app", app);
            var jdbc = JdbcClient.create(dataSource);
            var f = new OfferFixture(jdbc, new TransactionTemplate(new DataSourceTransactionManager(dataSource)));
            var n = f.need(f.student()); var t = f.tutor(); UUID offer = f.offer(n, t);
            UUID classId = UUID.randomUUID(), material = UUID.randomUUID(), version = UUID.randomUUID();
            UUID support = UUID.randomUUID(), caseId = UUID.randomUUID(), request = UUID.randomUUID(), grant = UUID.randomUUID();
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session)
                    values (?,?,?,?,?,'ACTIVE',90,150000)
                    """).params(classId, n.id(), offer, n.student().id(), t.id()).update();
            jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Legacy test')")
                    .params(material, classId, t.id()).update();
            jdbc.sql("""
                    insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                      state,created_at,expires_at,filename,permission_basis)
                    values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'UPLOADING',now(),now()+interval '60 seconds','test.pdf','Test')
                    """).params(version, material, classId, UUID.randomUUID().toString()).update();
            jdbc.sql("insert into accounts(id,role,status) values (?,'ADMIN','ACTIVE')").param(support).update();
            jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'SUPPORT',?)")
                    .params(support, support).update();
            jdbc.sql("""
                    insert into support_cases(id,reporter_id,assignee_id,state,category,description)
                    values (?,?,?,'IN_PROGRESS','CLASS','Legacy test')
                    """).params(caseId, n.student().parentId(), support).update();
            insertRequest(jdbc, request, caseId, support, version);
            jdbc.sql("update support_grant_requests set state='APPROVED' where id=?").param(request).update();
            jdbc.sql("""
                    insert into support_access_grants(id,request_id,grantee_id,approved_by,capability,expires_at)
                    values (?,?,?,?,'VIEW_ORIGINAL',now()+interval '1 hour')
                    """).params(grant, request, support, t.id()).update();
            Flyway.configure().dataSource(db.getJdbcUrl(), "tutorbridge_migrator", migrator)
                    .defaultSchema("public").load().migrate();
            assertThat(jdbc.sql("select count(*) from support_grant_requests where id=? and state='APPROVED' and decision_reason is null")
                    .param(request).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select count(*) from support_access_grants where id=? and revision=1 and revocation_reason is null")
                    .param(grant).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select owner_account_id from support_grant_requests where id=?")
                    .param(request).query(UUID.class).single()).isEqualTo(t.id());
            assertThat(jdbc.sql("select count(*) from pg_indexes where schemaname='tutorbridge' and indexname in "
                    + "('support_requests_owner_pending_page_idx','support_requests_case_owner_page_idx')")
                    .query(Integer.class).single()).isEqualTo(2);
            UUID legacy = UUID.randomUUID();
            insertRequest(jdbc, legacy, caseId, support, version);
            assertThat(jdbc.sql("select count(*) from support_grant_requests where id=? and owner_account_id is null")
                    .param(legacy).query(Integer.class).single()).isEqualTo(1);
            // A pre-V41 writer may still revoke a grant without supplying the new nullable column.
            jdbc.sql("update support_access_grants set revoked_at=now(),revision=revision+1 where id=?").param(grant).update();
            assertThat(jdbc.sql("select revision from support_access_grants where id=?").param(grant).query(Long.class).single()).isEqualTo(2);
        }
    }

    private static void insertRequest(JdbcClient jdbc, UUID request, UUID caseId, UUID support, UUID version) {
        jdbc.sql("""
                insert into support_grant_requests(id,case_id,requester_id,material_version_id,purpose,requested_until,state)
                values (?,?,?,?,'Legacy purpose',now()+interval '20 hours','PENDING')
                """).params(request, caseId, support, version).update();
    }
}
