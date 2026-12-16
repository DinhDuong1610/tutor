package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;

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

class MatchingErasureMigrationTest {
    @Test void AC_UC16_CR017_V69_upgrades_populated_V67_without_erasing_or_relaxing_old_agreements() {
        String migrator=UUID.randomUUID().toString(),app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator)
                    .defaultSchema("public").target("67").load().migrate();
            var dataSource=new DriverManagerDataSource(db.getJdbcUrl()+"&currentSchema=tutorbridge,public","tutorbridge_app",app);
            var jdbc=JdbcClient.create(dataSource);
            var fixture=new OfferFixture(jdbc,new TransactionTemplate(new DataSourceTransactionManager(dataSource)));
            var student=fixture.student(); var tutor=fixture.tutor(); var need=fixture.need(student);
            UUID offer=fixture.offer(need,tutor);
            jdbc.sql("update need_versions set learning_goals='{FOUNDATION}',curriculum='CANH_DIEU' where id=?").param(need.versionId()).update();
            jdbc.sql("insert into need_version_embeddings(need_version_id,config_version,content_sha256,embedding) select ?,'e5s-v1',repeat('a',64),array_fill(0.1::real,array[384])::vector")
                    .param(need.versionId()).update();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public").load().migrate();
            assertThat(jdbc.sql("select curriculum from need_versions where id=?").param(need.versionId()).query(String.class).single()).isEqualTo("CANH_DIEU");
            assertThat(jdbc.sql("select count(*) from need_version_embeddings where need_version_id=?").param(need.versionId()).query(Integer.class).single()).isEqualTo(1);
            assertThatThrownBy(() -> jdbc.sql("update class_offers set teaching_mode='IN_PERSON' where id=?").param(offer).update())
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.sql("select privacy_scrub_matching_data(?)").param(UUID.randomUUID()).query(Integer.class).single())
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
            // The old writer can still transition state while all agreed terms remain intact.
            jdbc.sql("update class_offers set state='CANCELLED',revision=revision+1 where id=?").param(offer).update();
            assertThat(jdbc.sql("select state from class_offers where id=?").param(offer).query(String.class).single()).isEqualTo("CANCELLED");
        }
    }
}
