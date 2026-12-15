package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class MatchingM1MigrationTest {
    @Test void CR017_upgrade_populated_V55_preserves_legacy_terms_and_enforces_new_confirmations() {
        String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public")
                    .target("55").load().migrate();
            var ds=new DriverManagerDataSource(url,"tutorbridge_app",app);
            var jdbc=JdbcClient.create(ds);
            var fixture=new OfferFixture(jdbc,new TransactionTemplate(new DataSourceTransactionManager(ds)));
            var need=fixture.need(fixture.student());
            var tutor=fixture.tutor();
            UUID offer=fixture.offer(need,tutor), classId=UUID.randomUUID();
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,
                        duration_minutes,price_vnd_session) values (?,?,?,?,?,'WAITING',90,150000)
                    """).params(classId,need.id(),offer,need.student().id(),tutor.id()).update();
            long calendars=jdbc.sql("select count(*) from calendars").query(Long.class).single();
            long needs=jdbc.sql("select count(*) from need_versions").query(Long.class).single();
            var upgrade=Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").target("58").load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(3);
            assertThat(upgrade.migrate().migrationsExecuted).isZero();
            assertThat(jdbc.sql("select count(*) from calendars").query(Long.class).single()).isEqualTo(calendars);
            assertThat(jdbc.sql("select count(*) from need_versions where teaching_mode='ONLINE' and confirmed_at is not null")
                    .query(Long.class).single()).isEqualTo(needs);
            assertThat(jdbc.sql("select teaching_mode from classes where id=?").param(classId).query(String.class).single()).isEqualTo("ONLINE");
            assertThat(jdbc.sql("select teaching_mode from class_offers where id=?").param(offer).query(String.class).single()).isEqualTo("ONLINE");
            // There is no historical created_at on calendars: do not fabricate confirmation evidence.
            assertThat(jdbc.sql("select count(*) from calendars where confirmed_at is null").query(Long.class).single()).isEqualTo(calendars);
            // Existing confirmed data can still be read/maintained. No retroactive validation.
            jdbc.sql("update need_versions set teaching_mode='IN_PERSON' where need_id=?").param(need.id()).update();
            assertThatThrownBy(() -> jdbc.sql("""
                    insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,
                        start_date,confirmed_at,student_calendar_id,teaching_mode)
                    select ?,need_id,2,goal,budget_vnd_session,duration_minutes,frequency,start_date,now(),
                        student_calendar_id,'IN_PERSON' from need_versions where need_id=?
                    """).params(UUID.randomUUID(),need.id()).update()).isInstanceOf(DataIntegrityViolationException.class);
            // App role can load the catalog and write newly added arrays, without DDL privileges.
            jdbc.sql("insert into admin_divisions(code,name,level,catalog_version) values ('01','Synthetic province','PROVINCE','test')")
                    .update();
            jdbc.sql("insert into admin_divisions(code,name,level,province_code,catalog_version) values ('00001','Synthetic ward','WARD','01','test')")
                    .update();
            assertThatThrownBy(() -> jdbc.sql("update classes set ward_code='00001' where id=?")
                    .param(classId).update()).isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.sql("update class_offers set ward_code='00001' where id=?")
                    .param(offer).update()).isInstanceOf(DataIntegrityViolationException.class);
            jdbc.sql("""
                    insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,
                        start_date,confirmed_at,student_calendar_id,teaching_mode,ward_code)
                    select ?,need_id,2,goal,budget_vnd_session,duration_minutes,frequency,start_date,now(),
                        student_calendar_id,'IN_PERSON','00001' from need_versions where need_id=?
                    """).params(UUID.randomUUID(),need.id()).update();
            assertThat(jdbc.sql("select count(*) from need_versions where need_id=?").param(need.id()).query(Integer.class).single()).isEqualTo(2);
        }
    }
}
