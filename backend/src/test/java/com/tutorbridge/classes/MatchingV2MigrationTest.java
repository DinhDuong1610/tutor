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

class MatchingV2MigrationTest {
    @Test void CR017_upgrade_populated_V62_keeps_v1_and_enforces_v2_pin_snapshots_and_interactions() {
        String migrator=UUID.randomUUID().toString(), app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            String url=db.getJdbcUrl()+"&currentSchema=tutorbridge,public";
            Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public")
                    .target("62").load().migrate();
            var ds=new DriverManagerDataSource(url,"tutorbridge_app",app);
            var jdbc=JdbcClient.create(ds);
            var fx=new OfferFixture(jdbc,new TransactionTemplate(new DataSourceTransactionManager(ds)));
            var need=fx.need(fx.student()); var tutor=fx.tutor(); UUID oldOffer=fx.offer(need,tutor);
            UUID run=jdbc.sql("select run_id from class_offers where id=?").param(oldOffer).query(UUID.class).single();
            jdbc.sql("update matching_runs set algorithm_version='B-v1',config_version='none' where id=?").param(run).update();
            jdbc.sql("""
                    insert into matching_candidates(run_id,tutor_id,profile_id,tutor_calendar_id,rank,e,a,score,quoted_price,hard_filters_passed)
                    select ?,?,?,id,1,.4,.5,.4375,150000,true from calendars where owner_id=? and effective
                    """).params(run,tutor.id(),tutor.profileId(),tutor.id()).update();
            var upgrade=Flyway.configure().dataSource(url,"tutorbridge_migrator",migrator).defaultSchema("public").target("64").load();
            assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(2);
            assertThat(upgrade.migrate().migrationsExecuted).isZero();
            assertThat(jdbc.sql("select algorithm_version from matching_runs where id=?").param(run).query(String.class).single()).isEqualTo("B-v1");
            assertThat(jdbc.sql("select score from matching_candidates where run_id=?").param(run).query(java.math.BigDecimal.class).single())
                    .isEqualByComparingTo(".4375");
            assertThat(jdbc.sql("select count(*) from matching_candidates where run_id=? and m is null and reason_items is null")
                    .param(run).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select count(*) from matching_events").query(Integer.class).single()).isZero();
            assertThatThrownBy(()->jdbc.sql("update matching_candidates set rank=6 where run_id=?").param(run).update())
                    .isInstanceOf(DataIntegrityViolationException.class);
            jdbc.sql("update matching_candidates set rank=6,pinned_previous=true where run_id=?").param(run).update();
            assertThatThrownBy(()->jdbc.sql("update matching_candidates set rank=9 where run_id=?").param(run).update())
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(()->jdbc.sql("update matching_candidates set m=.5 where run_id=?").param(run).update())
                    .isInstanceOf(DataIntegrityViolationException.class);
            jdbc.sql("insert into need_hidden_tutors values (?,?,now())").params(need.id(),tutor.id()).update();
            assertThat(jdbc.sql("select count(*) from need_hidden_tutors").query(Integer.class).single()).isEqualTo(1);
            jdbc.sql("""
                    insert into matching_events(run_id,tutor_id,event_type,object_id,created_at) values (?,?,'DISPLAYED',?,now())
                    on conflict do nothing
                    """).params(run,tutor.id(),run).update();
            jdbc.sql("""
                    insert into matching_events(run_id,tutor_id,event_type,object_id,created_at) values (?,?,'DISPLAYED',?,now())
                    on conflict do nothing
                    """).params(run,tutor.id(),run).update();
            assertThat(jdbc.sql("select count(*) from matching_events").query(Integer.class).single()).isEqualTo(1);
            // A real offer insert records one pseudonymous event in that same transaction.
            jdbc.sql("update class_offers set state='CANCELLED',concluded_at=now() where id=?").param(oldOffer).update();
            UUID next=UUID.randomUUID();
            var tx=new TransactionTemplate(new DataSourceTransactionManager(ds));
            tx.executeWithoutResult(st->{
            jdbc.sql("""
                    insert into class_offers(id,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,
                      student_calendar_id,run_id,state,goal_snapshot,duration_minutes,frequency,cycle_start_date,
                      rate_vnd_60,price_vnd_session,sent_at,expires_at)
                    select ?,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,student_calendar_id,
                      run_id,'PENDING',goal_snapshot,duration_minutes,frequency,cycle_start_date,rate_vnd_60,
                      price_vnd_session,now(),now()+interval '48 hours' from class_offers where id=?
                    """).params(next,oldOffer).update();
                // The deferred offer guard needs the same four blocks of sessions in the same transaction.
                jdbc.sql("insert into offer_sessions(offer_id,ordinal,during) select ?,ordinal,during from offer_sessions where offer_id=?")
                        .params(next,oldOffer).update();
            });
            assertThat(jdbc.sql("select count(*) from matching_events where event_type='OFFER_SENT' and object_id=?")
                    .param(next).query(Integer.class).single()).isEqualTo(1);
        }
    }
}
