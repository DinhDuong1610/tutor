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

class SupportAccountMigrationTest {
    @Test void AC_UC14_03_V42_preserves_accounts_and_previous_writers() {
        String migrator = UUID.randomUUID().toString(), app = UUID.randomUUID().toString();
        try (var db = new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD", migrator).withEnv("TB_APP_PASSWORD", app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh", 0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            Flyway.configure().dataSource(db.getJdbcUrl(), "tutorbridge_migrator", migrator)
                    .defaultSchema("public").target("41").load().migrate();
            var jdbc = JdbcClient.create(new DriverManagerDataSource(db.getJdbcUrl() + "&currentSchema=tutorbridge,public",
                    "tutorbridge_app", app));
            UUID id = UUID.randomUUID();
            jdbc.sql("insert into accounts(id,role,status) values (?,'PARENT','ACTIVE')").param(id).update();
            Flyway.configure().dataSource(db.getJdbcUrl(), "tutorbridge_migrator", migrator)
                    .defaultSchema("public").load().migrate();
            assertThat(jdbc.sql("select count(*) from support_account_decisions").query(Long.class).single()).isZero();
            assertThat(jdbc.sql("select count(*) from pg_indexes where schemaname='tutorbridge' and indexname='support_requests_case_page_idx'")
                    .query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select status from accounts where id=?").param(id).query(String.class).single()).isEqualTo("ACTIVE");
            jdbc.sql("update accounts set status='LOCKED',revision=revision+1 where id=?").param(id).update();
            assertThat(jdbc.sql("select revision from accounts where id=?").param(id).query(Long.class).single()).isEqualTo(2);
        }
    }
}
