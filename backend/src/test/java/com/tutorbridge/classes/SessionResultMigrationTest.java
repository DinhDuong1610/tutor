package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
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

class SessionResultMigrationTest {
    @Test void K13_upgrade_from_populated_V35_backfills_results_and_initializes_new_sessions() throws Exception {
        Path copies=Files.createTempDirectory(Files.createDirectories(Path.of("build","migration-tests")),"before-s3-");
        try {
            try(var files=Files.list(Path.of("src/main/resources/db/migration"))) {
                for(Path file:files.toList()) {
                    String name=file.getFileName().toString();
                    // V45 reads result_state, so it belongs to the upgrade like V30 and V31.
                    if (!name.startsWith("V30__") && !name.startsWith("V31__") && !name.startsWith("V45__")) {
                        Files.copy(file,copies.resolve(file.getFileName()));
                    }
                }
            }
            String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
            try(var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                    .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                    .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),"/docker-entrypoint-initdb.d/01-roles.sh")) {
                db.start(); String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
                Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public")
                        .locations("filesystem:"+copies.toAbsolutePath()).load().migrate();
                var ds=new DriverManagerDataSource(url,"tutorbridge_app",app); var jdbc=JdbcClient.create(ds);
                var fixture=new OfferFixture(jdbc,new TransactionTemplate(new DataSourceTransactionManager(ds)));
                var need=fixture.need(fixture.student()); var tutor=fixture.tutor(); UUID offer=fixture.offer(need,tutor);
                UUID classId=UUID.randomUUID(),session=UUID.randomUUID();
                jdbc.sql("insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session) values (?,?,?,?,?,'WAITING',90,150000)")
                        .params(classId,need.id(),offer,need.student().id(),tutor.id()).update();
                jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,1,tstzrange(now()+interval '1 day',now()+interval '1 day 90 minutes','[)'),'SCHEDULED')")
                        .params(session,classId).update();
                UUID ended=UUID.randomUUID(), cancelled=UUID.randomUUID();
                jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,3,tstzrange(now()-interval '2 days',now()-interval '2 days'+interval '90 minutes','[)'),'SCHEDULED')")
                        .params(ended,classId).update();
                jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,4,tstzrange(now()+interval '3 days',now()+interval '3 days 90 minutes','[)'),'CANCELLED')")
                        .params(cancelled,classId).update();
                var upgrade=Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").outOfOrder(true).load();
                upgrade.migrate();
                // V45: a future session with no learning head becomes UPCOMING (DECISIONS, S0 13/12/2026).
                assertThat(jdbc.sql("select result_state from lesson_sessions where id=?").param(session).query(String.class).single()).isEqualTo("UPCOMING");
                assertThat(jdbc.sql("select result_state from lesson_sessions where id=?").param(ended).query(String.class).single()).isEqualTo("AWAITING_TUTOR");
                assertThat(jdbc.sql("select result_state from lesson_sessions where id=?").param(cancelled).query(String.class).single()).isEqualTo("CANCELLED");
                assertThat(jdbc.sql("select count(*) from lesson_sessions where result_state is null").query(Integer.class).single()).isZero();
                assertThat(jdbc.sql("select count(*) from resource_bookings where session_id=? and active").param(session).query(Integer.class).single()).isEqualTo(2);
                jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,2,tstzrange(now()+interval '2 days',now()+interval '2 days 90 minutes','[)'),'SCHEDULED')")
                        .params(UUID.randomUUID(),classId).update();
                assertThat(jdbc.sql("select result_state from lesson_sessions where class_id=? and ordinal=2").param(classId).query(String.class).single()).isEqualTo("UPCOMING");
                assertThat(java.util.Arrays.stream(upgrade.info().applied()).map(info -> info.getVersion().toString()))
                        .contains("30","31","45");
            }
        } finally {
            try(var files=Files.walk(copies)) { for(Path file:files.sorted(java.util.Comparator.reverseOrder()).toList()) Files.delete(file); }
        }
    }
}
