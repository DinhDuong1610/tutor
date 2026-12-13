package com.tutorbridge.materials.worker;

import static org.assertj.core.api.Assertions.*;

import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class WorkerTaskMigrationTest {
    @Test void V25_upgrades_populated_V24_and_preserves_uploads_and_runtime_grants() throws Exception {
        String migrator=UUID.randomUUID().toString(); String app=UUID.randomUUID().toString();
        try(var pg=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withPassword(UUID.randomUUID().toString()).withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),"/docker-entrypoint-initdb.d/01-roles.sh")
                .withCommand("postgres","-c","shared_buffers=16MB","-c","max_connections=20")) {
            pg.start();
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("24").load().migrate();
            UUID id=UUID.randomUUID(); UUID material=UUID.randomUUID(); UUID classId=UUID.randomUUID();
            try(var connection=DriverManager.getConnection(pg.getJdbcUrl(),pg.getUsername(),pg.getPassword());
                    var statement=connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                // Synthetic old-version fixture; only the additive migration is under test here.
                statement.execute("set session_replication_role=replica");
                statement.execute("insert into materials(id,class_id,owner_id,title) values ('"+material+"','"+classId+"','"+UUID.randomUUID()+"','Synthetic migration fixture')");
                statement.execute("""
                        insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                         state,created_at,expires_at,filename,permission_basis)
                        values ('%s','%s','%s',1,'%s','application/pdf',10,repeat('0',64),'UPLOADING',
                         now(),now()+interval '60 seconds','synthetic.pdf','Synthetic migration fixture')
                        """.formatted(id,material,classId,UUID.randomUUID()));
                statement.execute("set session_replication_role=origin");
            }
            Flyway.configure().dataSource(pg.getJdbcUrl(),"tutorbridge_migrator",migrator).target("25").load().migrate();
            try(var connection=DriverManager.getConnection(pg.getJdbcUrl(),"tutorbridge_app",app);
                    var statement=connection.createStatement()) {
                statement.execute("set search_path=tutorbridge,public");
                try(var row=statement.executeQuery("select state,failure_code from material_versions where id='"+id+"'")) {
                    assertThat(row.next()).isTrue(); assertThat(row.getString(1)).isEqualTo("UPLOADING"); assertThat(row.getString(2)).isNull();
                }
                String insert="insert into worker_tasks(id,material_version_id,source_epoch,created_at,deadline_at,attempts) values ('"
                        +UUID.randomUUID()+"','"+id+"',1,now(),now()+interval '120 seconds',%d)";
                assertThatThrownBy(()->statement.execute(insert.formatted(4))).isInstanceOf(SQLException.class)
                        .extracting(ex->((SQLException)ex).getSQLState()).isEqualTo("23514");
                statement.execute(insert.formatted(0));
                try(var row=statement.executeQuery("select count(*) from worker_tasks")) {
                    assertThat(row.next()).isTrue(); assertThat(row.getInt(1)).isEqualTo(1);
                }
            }
        }
    }
}
