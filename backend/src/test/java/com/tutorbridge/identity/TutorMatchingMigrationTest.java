package com.tutorbridge.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/** Real V55 database with legacy approved data, upgraded through M2's assigned migrations. */
class TutorMatchingMigrationTest {
    @Test
    void CR017_V59_to_V61_preserve_legacy_profiles_and_verification_guards() {
        String migrator=UUID.randomUUID().toString(),app=UUID.randomUUID().toString();
        try (var db=new PostgreSQLContainer(DockerImageName.parse("pgvector/pgvector:pg17").asCompatibleSubstituteFor("postgres"))
                .withEnv("TB_MIGRATOR_PASSWORD",migrator).withEnv("TB_APP_PASSWORD",app)
                .withCopyFileToContainer(MountableFile.forHostPath("../infra/db-init/01-roles.sh",0755),
                        "/docker-entrypoint-initdb.d/01-roles.sh")) {
            db.start();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator)
                    .defaultSchema("public").target("55").load().migrate();
            var jdbc=JdbcClient.create(new DriverManagerDataSource(db.getJdbcUrl()+"&currentSchema=tutorbridge,public","tutorbridge_app",app));
            UUID tutor=UUID.randomUUID(),profile=UUID.randomUUID(),admin=UUID.randomUUID(),record=UUID.randomUUID();
            jdbc.sql("insert into accounts(id,role,status) values (?,'TUTOR','ACTIVE'),(?,'ADMIN','ACTIVE')").params(tutor,admin).update();
            jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'VERIFY',?)").params(admin,admin).update();
            jdbc.sql("""
                    insert into tutor_profiles(id,tutor_id,version,status,description,experience_months,rate_vnd_60,current)
                    values (?,?,1,'APPROVED',repeat('legacy ',10),24,200000,true)
                    """).params(profile,tutor).update();
            jdbc.sql("""
                    insert into tutor_verifications(id,profile_id,status,scope,evidence_key,assigned_to,reviewed_by,reviewed_at)
                    values (?,?,'VERIFIED','legacy scope',repeat('0',64),?,?,now())
                    """).params(record,profile,admin,admin).update();
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=?").param(admin).update();
            Flyway.configure().dataSource(db.getJdbcUrl(),"tutorbridge_migrator",migrator).defaultSchema("public").load().migrate();
            assertThat(jdbc.sql("select teaching_mode from tutor_profiles where id=?").param(profile).query(String.class).single()).isEqualTo("ONLINE");
            assertThat(jdbc.sql("select travel_buffer_minutes from tutor_profiles where id=?").param(profile).query(Integer.class).single()).isEqualTo(30);
            assertThat(jdbc.sql("select cardinality(verified_kinds) from tutor_verifications where id=?").param(record).query(Integer.class).single()).isZero();
            assertThat(jdbc.sql("select scope from tutor_verifications where id=?").param(record).query(String.class).single()).isEqualTo("legacy scope");
            assertThatThrownBy(()->jdbc.sql("update tutor_verifications set scope='changed' where id=?").param(record).update())
                    .hasMessageContaining("assigned independent reviewer");
            assertThatThrownBy(()->jdbc.sql("update tutor_profiles set teaching_mode='IN_PERSON' where id=?").param(profile).update())
                    .hasMessageContaining("require a base ward");
            // The old writer is still accepted without any new attributes.
            UUID second=UUID.randomUUID();
            jdbc.sql("insert into tutor_profiles(id,tutor_id,version,status,description,experience_months,rate_vnd_60) values (?,?,2,'DRAFT',repeat('legacy ',10),0,100000)")
                    .params(second,tutor).update();
            assertThat(jdbc.sql("select teaching_mode from tutor_profiles where id=?").param(second).query(String.class).single()).isEqualTo("ONLINE");
            assertThatThrownBy(()->jdbc.sql("update tutor_profiles set online_tools=array['CAMERA','CAMERA'] where id=?").param(profile).update())
                    .hasMessageContaining("tutor_matching_choices_valid");
        }
    }
}
