package com.tutorbridge.learning;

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

class LessonLogMigrationTest {
    @Test void V35_preserves_existing_published_log_and_backfills_confirmed_outcome() {
        String migrator=UUID.randomUUID().toString();
        String app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public")
                    .target("24").load().migrate();
            var ds=new DriverManagerDataSource(url,"tutorbridge_app",app);
            var jdbc=JdbcClient.create(ds);
            var f=new OfferFixture(jdbc,new TransactionTemplate(new DataSourceTransactionManager(ds)));
            var need=f.need(f.student());
            var tutor=f.tutor();
            UUID offer=f.offer(need,tutor);
            UUID classId=UUID.randomUUID();
            UUID session=UUID.randomUUID();
            UUID log=UUID.randomUUID();
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session)
                    values (?,?,?,?,?,'ACTIVE',90,150000)
                    """).params(classId,need.id(),offer,need.student().id(),tutor.id()).update();
            jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state) values (?,?,1,tstzrange(now()-interval '2 hours',now()-interval '30 minutes','[)'),'SCHEDULED')")
                    .params(session,classId).update();
            jdbc.sql("""
                    insert into lesson_log_versions(id,session_id,class_id,version,professional_feedback,status,
                        reported_attendance,actual_during,published_by,published_at,tutor_confirmed_at,parent_attendance_confirmed_at)
                    values (?,?,?,1,'Nhận xét thử','PUBLISHED','PRESENT',
                        tstzrange(now()-interval '2 hours',now()-interval '30 minutes','[)'),?,now(),now(),now())
                    """).params(log,session,classId,tutor.id()).update();
            jdbc.sql("insert into lesson_log_heads(session_id,class_id,current_published_version_id) values (?,?,?)").params(session,classId,log).update();
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").target("35").load().migrate();
            UUID event=UUID.randomUUID();
            UUID evaluation=UUID.randomUUID();
            jdbc.sql("insert into outbox_events(id,aggregate_type,aggregate_id,event_type,payload,dedupe_key) values (?,'SESSION',?,'evaluation.session.confirmed','{}',?)")
                    .params(event,session,event.toString()).update();
            jdbc.sql("""
                    insert into evaluation_events(id,outbox_event_id,event_type,actor_pseudonym,subject_pseudonym,
                        flow_version,object_version,outcome_code,occurred_at)
                    values (?,?,'evaluation.session.confirmed','actor-test','session-test','v1','1','COMPLETED',now())
                    """).params(evaluation,event).update();
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").load().migrate();
            jdbc.sql("delete from outbox_events where id=?").param(event).update();
            assertThat(jdbc.sql("select outbox_event_id from evaluation_events where id=?").param(evaluation).query(UUID.class).single()).isEqualTo(event);
            assertThat(jdbc.sql("select professional_feedback from lesson_log_versions where id=?").param(log).query(String.class).single()).isEqualTo("Nhận xét thử");
            assertThat(jdbc.sql("select revision from lesson_log_versions where id=?").param(log).query(Long.class).single()).isEqualTo(1L);
            assertThat(jdbc.sql("select publication_student_id from lesson_log_versions where id=?").param(log).query(UUID.class).single()).isEqualTo(need.student().id());
            assertThat(jdbc.sql("select result_state from lesson_log_heads where session_id=?").param(session).query(String.class).single()).isEqualTo("COMPLETED");
        }
    }
}
