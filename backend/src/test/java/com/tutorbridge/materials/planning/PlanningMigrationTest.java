package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;

import java.sql.DriverManager;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class PlanningMigrationTest {
    @Test void V27_V28_upgrade_populated_V26_preserving_policies_and_budgets_with_runtime_grants() throws Exception {
        String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
        try(var pg=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withPassword(UUID.randomUUID().toString()).withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),"/docker-entrypoint-initdb.d/01-roles.sh")
                .withCommand("postgres","-c","shared_buffers=16MB","-c","max_connections=20")) {
            pg.start();
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("26").load().migrate();
            try(var connection=DriverManager.getConnection(pg.getJdbcUrl(),"tutorbridge_app",app);
                    var statement=connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                statement.execute("insert into ai_policies(version,enabled) values ('synthetic-old-policy',false)");
                statement.execute("insert into budget_ledgers(policy_version,reserved_vnd,spent_vnd) values ('synthetic-old-policy',123,456)");
            }
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("28").load().migrate();
            try(var connection=DriverManager.getConnection(pg.getJdbcUrl(),"tutorbridge_app",app);
                    var statement=connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                try(var row=statement.executeQuery("select reserved_vnd,spent_vnd from budget_ledgers where policy_version='synthetic-old-policy'")) {
                    assertThat(row.next()).isTrue();
                    assertThat(row.getLong(1)).isEqualTo(123); assertThat(row.getLong(2)).isEqualTo(456);
                }
                try(var row=statement.executeQuery("select policy_version,revision from ai_policy_head")) {
                    assertThat(row.next()).isTrue();
                    assertThat(row.getString(1)).isEqualTo("UNCONFIGURED"); assertThat(row.getLong(2)).isEqualTo(1);
                }
                statement.execute("insert into planning_log_projections(log_version_id,session_id,withdrawn_at) values ('"
                        +UUID.randomUUID()+"','"+UUID.randomUUID()+"',now())");
                try(var row=statement.executeQuery("select summary,confirmed_at from context_logs limit 1")) {
                    assertThat(row.next()).isFalse();
                }
            }
        }
    }
}
