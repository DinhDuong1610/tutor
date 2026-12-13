package com.tutorbridge.learning.internal;

import com.tutorbridge.platform.api.LocalSeed;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.transaction.support.TransactionOperations;

@Component @Profile("local") @Order(30)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class LearningDemoSeed implements LocalSeed {
    private final JdbcClient jdbc;
    private final Clock clock;
    private final com.tutorbridge.classes.api.ClassAccess classes;
    public LearningDemoSeed(JdbcClient jdbc, Clock clock, com.tutorbridge.classes.api.ClassAccess classes) { this.jdbc=jdbc; this.clock=clock; this.classes=classes; }
    private static UUID id(String key) { return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8)); }
    @Override public void seed() {
        for (int i=1;i<=5;i++) {
            UUID session=id("L1-session-"+i), log=id("L1-log-"+i);
            classes.lockResultSession(session);
            if (jdbc.sql("select count(*) from lesson_log_versions where session_id=?").param(session).query(Integer.class).single()>0) continue;
            OffsetDateTime at=clock.instant().atOffset(ZoneOffset.UTC).minusDays(7-i);
            String result=switch(i) { case 1 -> "COMPLETED"; case 2 -> "ABSENT"; case 3 -> "DISPUTED"; case 4 -> "AWAITING_PARENT"; default -> "AWAITING_TUTOR"; };
            boolean published=i<5;
            jdbc.sql("""
                    insert into lesson_log_versions(id,session_id,class_id,version,professional_feedback,taught_content,next_plan,
                        reported_attendance,actual_during,status,published_by,published_at,tutor_confirmed_at,publication_student_id)
                    values (?,?,?,1,'[DEMO] Synthetic feedback','[DEMO] Algebra practice','[DEMO] Next practice',?,
                        case when ? then tstzrange(?,?,'[)') end,?,?,?,?,?) on conflict do nothing
                    """).params(log,session,id("L1"),i==2 ? "ABSENT" : "PRESENT",i!=2,at.minusHours(2),at.minusMinutes(30),
                            published ? "PUBLISHED" : "DRAFT",published ? id("GS-1") : null,published ? at : null,
                            published ? at : null,published ? id("A1") : null).update();
            jdbc.sql("insert into lesson_log_heads(session_id,class_id,current_published_version_id,revision,result_state) values (?,?,?,?,?) on conflict(session_id) do update set current_published_version_id=excluded.current_published_version_id,revision=excluded.revision,result_state=excluded.result_state,result_replayed=false")
                    .params(session,id("L1"),published ? log : null,i<4 ? 3 : published ? 2 : 1,result).update();
            if(i<4) jdbc.sql("""
                    insert into attendance_decisions(id,log_version_id,class_id,decision_revision,actor_id,decision,note,decided_at,command_id,result_state)
                    values (?,?,?,1,?,?,?, ?,?,?) on conflict do nothing
                    """).params(id("L1-decision-"+i),log,id("L1"),id("PH-A"),i==3 ? "DISPUTE" : "AGREE",
                            "[DEMO] Synthetic parent decision",at.plusMinutes(1),id("L1-command-"+i),result).update();
        }
    }
    /** A separate local process can seed and exit without binding the demo's :8080 port. */
    @Bean @ConditionalOnBooleanProperty("tutorbridge.demo-seed.exit")
    ApplicationRunner finishDemoSeed(ObjectProvider<LocalSeed> seeds, TransactionOperations tx,
            LearningResultReplay replay, ConfigurableApplicationContext context) {
        return args -> {
            for (var seed:seeds.orderedStream().toList()) tx.executeWithoutResult(status->seed.seed());
            while (replay.replayBatch()>0) { }
            replay.advanceOverdue();
            System.exit(SpringApplication.exit(context,()->0));
        };
    }
}
