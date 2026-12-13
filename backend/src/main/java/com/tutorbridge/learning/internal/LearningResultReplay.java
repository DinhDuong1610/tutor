package com.tutorbridge.learning.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.learning.api.LessonLogData.ResultState;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.support.TransactionOperations;

/** One durable replay per head, including pre-K13 data; no dependency on retained outbox rows. */
@Component
public class LearningResultReplay {
    private final JdbcClient jdbc;
    private final ClassAccess classes;
    private final LessonLogRepository logs;
    private final LessonLogEvents events;
    private final TransactionOperations tx;
    private final Clock clock;
    public LearningResultReplay(JdbcClient jdbc, ClassAccess classes, LessonLogRepository logs,
            LessonLogEvents events, TransactionOperations tx, Clock clock) {
        this.jdbc=jdbc; this.classes=classes; this.logs=logs; this.events=events; this.tx=tx; this.clock=clock;
    }
    public int replayBatch() {
        var ids=jdbc.sql("select session_id from lesson_log_heads where not result_replayed order by session_id limit 100")
                .query(UUID.class).list();
        int count=0;
        for (UUID id:ids) {
            if (Boolean.TRUE.equals(tx.execute(status -> {
                var scope=classes.lockResultSession(id);
                var head=logs.head(id,true).orElseThrow();
                if (jdbc.sql("select result_replayed from lesson_log_heads where session_id=?").param(id).query(Boolean.class).single()) return false;
                if (head.publishedId()==null && scope.plannedEnd().isAfter(clock.instant())) {
                    jdbc.sql("update lesson_log_heads set result_replayed=true where session_id=?").param(id).update();
                    return true; // No result yet; advanceOverdue will emit at the actual end boundary.
                }
                // Use source time, never replay time: delayed delivery cannot overwrite a newer live result.
                Instant at=head.publishedId()==null ? (scope.plannedEnd().isAfter(clock.instant()) ? clock.instant() : scope.plannedEnd()) : jdbc.sql("""
                        select coalesce((select max(decided_at) from attendance_decisions where log_version_id=v.id),
                            v.published_at) from lesson_log_versions v where id=?
                        """).param(head.publishedId()).query(java.sql.Timestamp.class).single().toInstant();
                events.result(scope,head.publishedId(),head.revision(),head.resultState(),at,"learning-result-replay-v1:"+id);
                jdbc.sql("update lesson_log_heads set result_replayed=true where session_id=?").param(id).update();
                return true;
            }))) count++;
        }
        return count;
    }
    public int advanceOverdue() {
        UUID after=null;
        int count=0;
        // A keyset cursor skips heads already initialized, so they cannot starve later overdue sessions.
        while (true) {
            var ids=classes.overdueSessions(clock.instant(),after,100);
            if (ids.isEmpty()) return count;
            for (UUID id:ids) {
                if (Boolean.TRUE.equals(tx.execute(status -> {
                    var scope=classes.lockResultSession(id);
                    if (!"SCHEDULED".equals(scope.scheduleState()) || "ENDED".equals(scope.classroom().status())
                            || scope.plannedEnd().isAfter(clock.instant())) return false;
                    var head=logs.head(id,true).orElse(null);
                    if (head!=null && (head.publishedId()!=null || jdbc.sql(
                            "select result_event_at is not null from lesson_log_heads where session_id=?")
                            .param(id).query(Boolean.class).single())) return false;
                    if (head==null) head=logs.createHead(id,scope.classroom().classId());
                    events.result(scope,null,head.revision(),"AWAITING_TUTOR",scope.plannedEnd(),"session-result:"+id+":"+head.revision());
                    jdbc.sql("update lesson_log_heads set result_replayed=true where session_id=?").param(id).update();
                    return true;
                }))) count++;
            }
            after=ids.getLast();
        }
    }
    @org.springframework.context.annotation.Configuration(proxyBeanMethods=false)
    @ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
    static class Worker {
        @Bean ApplicationRunner replayLearningResults(LearningResultReplay service) {
            return args -> { while (service.replayBatch()>0) { /* bounded transactions */ } service.advanceOverdue(); };
        }
        private final LearningResultReplay service;
        Worker(LearningResultReplay service) { this.service=service; }
        @Scheduled(fixedDelayString="${tutorbridge.worker.learning-result-interval:60000}")
        void advance() { service.advanceOverdue(); }
    }
}
