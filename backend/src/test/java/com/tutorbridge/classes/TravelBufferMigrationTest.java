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

class TravelBufferMigrationTest {
    @Test void INV39_upgrade_populated_V67_preserves_unknown_snapshots_and_guards_terms() {
        String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public")
                    .target("67").load().migrate();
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
            var upgrade=Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").target("68").load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
            assertThat(upgrade.migrate().migrationsExecuted).isZero();
            assertThat(jdbc.sql("select count(*) from class_offers where id=? and travel_buffer_minutes is null")
                    .param(offer).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select count(*) from classes where id=? and travel_buffer_minutes is null")
                    .param(classId).query(Integer.class).single()).isEqualTo(1);
            assertThatThrownBy(() -> jdbc.sql("update class_offers set travel_buffer_minutes=30 where id=?")
                    .param(offer).update()).isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.sql("update classes set travel_buffer_minutes=30 where id=?")
                    .param(classId).update()).isInstanceOf(DataIntegrityViolationException.class);
            jdbc.sql("update classes set revision=revision+1 where id=?").param(classId).update();
            assertThat(jdbc.sql("select revision from classes where id=?").param(classId).query(Integer.class).single()).isEqualTo(2);

        }
    }
}
