package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.*;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class EmbeddingMigrationTest {
    @Test void V62_upgrades_populated_V55_without_replacing_active_config_and_enforces_queue_guards() throws Exception {
        String migrator = UUID.randomUUID().toString(); String app = UUID.randomUUID().toString();
        try (var pg = new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withPassword(UUID.randomUUID().toString()).withEnv("TB_MIGRATOR_PASSWORD", migrator).withEnv("TB_APP_PASSWORD", app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh", 0755), "/docker-entrypoint-initdb.d/01-roles.sh")
                .withCommand("postgres", "-c", "shared_buffers=16MB", "-c", "max_connections=20")) {
            pg.start();
            Flyway.configure().dataSource(pg.getJdbcUrl(), "tutorbridge_migrator", migrator).target("55").load().migrate();
            try (var connection = DriverManager.getConnection(pg.getJdbcUrl(), "tutorbridge_app", app);
                    var statement = connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                statement.execute("insert into embedding_configs(version,model,dimensions,active) values ('old-config','existing-model',128,true)");
            }
            Flyway.configure().dataSource(pg.getJdbcUrl(), "tutorbridge_migrator", migrator).target("62").load().migrate();
            try (var connection = DriverManager.getConnection(pg.getJdbcUrl(), "tutorbridge_app", app);
                    var statement = connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                try (var rows = statement.executeQuery("select version from embedding_configs where active")) {
                    assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("old-config");
                    assertThat(rows.next()).isFalse();
                }
                try (var rows = statement.executeQuery("select model,dimensions from embedding_configs where version='e5s-v1'")) {
                    assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("multilingual-e5-small");
                    assertThat(rows.getInt(2)).isEqualTo(384);
                }
                String subject = UUID.randomUUID().toString();
                String insert = "insert into embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,created_at,updated_at,attempts)"
                        + " values ('%s','NEED_VERSION','" + subject + "','e5s-v1',repeat('a',64),now(),now(),%d)";
                String task = UUID.randomUUID().toString();
                statement.execute(insert.formatted(task, 0));
                assertThatThrownBy(() -> statement.execute(insert.formatted(UUID.randomUUID(), 0)))
                        .isInstanceOf(SQLException.class).extracting(ex -> ((SQLException) ex).getSQLState()).isEqualTo("23505");
                assertThatThrownBy(() -> statement.execute("update embedding_tasks set attempts=4 where id='" + task + "'"))
                        .isInstanceOf(SQLException.class).extracting(ex -> ((SQLException) ex).getSQLState()).isEqualTo("23514");
                assertThatThrownBy(() -> statement.execute("update embedding_tasks set state='LEASED' where id='" + task + "'"))
                        .isInstanceOf(SQLException.class).extracting(ex -> ((SQLException) ex).getSQLState()).isEqualTo("23514");
                statement.execute("update embedding_tasks set state='FAILED' where id='" + task + "'");
                statement.execute("delete from embedding_tasks where id='" + task + "'");
            }
        }
    }
}
