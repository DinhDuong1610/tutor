package com.tutorbridge.materials.access;

import static org.assertj.core.api.Assertions.*;
import java.sql.DriverManager;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class MaterialRevocationMigrationTest {
    @Test void V26_preserves_populated_V25_ledger_and_runtime_can_write_replay_metadata() throws Exception {
        String migrator=UUID.randomUUID().toString(); String app=UUID.randomUUID().toString();
        try(var pg=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withPassword(UUID.randomUUID().toString())
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),"/docker-entrypoint-initdb.d/01-roles.sh")
                .withCommand("postgres","-c","shared_buffers=16MB","-c","max_connections=20")) {
            pg.start();
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("25").load().migrate();
            UUID id=UUID.randomUUID(); UUID version=UUID.randomUUID(); UUID owner=UUID.randomUUID();
            try(var c=DriverManager.getConnection(pg.getJdbcUrl(),pg.getUsername(),pg.getPassword()); var s=c.createStatement()) {
                s.execute("set search_path=tutorbridge,public");
                s.execute("set session_replication_role=replica");
                s.execute("insert into revocation_ledger(id,material_version_id,new_epoch,reason_code,revoked_by) values ('"+id+"','"+version+"',2,'SOURCE_REVOKED','"+owner+"')");
                s.execute("set session_replication_role=origin");
            }
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("26").load().migrate();
            try(var c=DriverManager.getConnection(pg.getJdbcUrl(),"tutorbridge_app",app); var s=c.createStatement()) {
                s.execute("set search_path=tutorbridge,public");
                try(var rs=s.executeQuery("select new_epoch,command_id,cardinality(affected_plan_version_ids) from revocation_ledger where id='"+id+"'")) {
                    assertThat(rs.next()).isTrue(); assertThat(rs.getLong(1)).isEqualTo(2);
                    assertThat(rs.getObject(2)).isNull(); assertThat(rs.getInt(3)).isZero();
                }
                UUID command=UUID.randomUUID(); UUID plan=UUID.randomUUID();
                s.execute("update revocation_ledger set command_id='"+command+"',affected_plan_version_ids=ARRAY['"+plan+"']::uuid[] where id='"+id+"'");
                try(var rs=s.executeQuery("select cardinality(affected_plan_version_ids) from revocation_ledger where command_id='"+command+"'")) {
                    assertThat(rs.next()).isTrue(); assertThat(rs.getInt(1)).isEqualTo(1);
                }
            }
        }
    }
}
