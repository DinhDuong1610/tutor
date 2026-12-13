package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class SupportHistoryMigrationTest {
    @Test void AC_UC14_04_V40_preserves_populated_history_and_accepts_old_writes() {
        String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public")
                    .target("36").load().migrate();
            var jdbc=JdbcClient.create(new DriverManagerDataSource(url,"tutorbridge_app",app));
            UUID actor=UUID.randomUUID(), id=UUID.randomUUID(), event=UUID.randomUUID();
            jdbc.sql("insert into accounts(id,role,status) values (?,'PARENT','ACTIVE')").param(actor).update();
            jdbc.sql("insert into support_cases(id,reporter_id,category,description) values (?,?,'ACCOUNT','Thử nghiệm nâng cấp')")
                    .params(id,actor).update();
            jdbc.sql("insert into support_case_events(id,case_id,actor_id,from_state,to_state,reason,revision) values (?,?,?,'NEW','NEW','Lịch sử thử',1)")
                    .params(event,id,actor).update();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public").load().migrate();
            assertThat(jdbc.sql("select reason from support_case_events where id=?").param(event).query(String.class).single())
                    .isEqualTo("Lịch sử thử");
            assertThat(jdbc.sql("select count(*) from support_case_events where id=? and result is null and previous_assignee_id is null and assignee_id is null")
                    .param(event).query(Integer.class).single()).isEqualTo(1);
            jdbc.sql("insert into support_case_events(id,case_id,actor_id,from_state,to_state,reason,revision) values (?,?,?,'NEW','NEW','Old writer',2)")
                    .params(UUID.randomUUID(),id,actor).update();
            assertThat(jdbc.sql("select count(*) from support_case_events where case_id=?").param(id).query(Integer.class).single())
                    .isEqualTo(2);
        }
    }
}
