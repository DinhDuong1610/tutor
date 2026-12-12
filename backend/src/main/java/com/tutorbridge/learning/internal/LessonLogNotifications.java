package com.tutorbridge.learning.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Notifications;
import com.tutorbridge.platform.api.Outbox;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionOperations;

/** Notifications carry only ids; the target endpoint always checks current access. */
@Component
public class LessonLogNotifications {
    private final JdbcClient jdbc;
    private final Parties parties;
    private final Notifications inbox;
    private final LessonLogRepository logs;
    private final Outbox outbox;
    private final TransactionOperations tx;
    private final Clock clock;
    LessonLogNotifications(JdbcClient jdbc, Parties parties, Notifications inbox, LessonLogRepository logs,
            Outbox outbox, TransactionOperations tx, Clock clock) {
        this.jdbc=jdbc; this.parties=parties; this.inbox=inbox; this.logs=logs;
        this.outbox=outbox; this.tx=tx; this.clock=clock;
    }
    public void deliver(ClaimedEvent event) {
        jdbc.sql("select publication_student_id from lesson_log_versions where id=? and status='PUBLISHED'")
                .param(event.aggregateId()).query(UUID.class).optional().flatMap(parties::parentOf).ifPresent(parent ->
                    inbox.deliver(parent,event.id(),event.eventType(),"LESSON_LOG_VERSION",event.aggregateId(),event.aggregateId().toString()));
    }
    public int remindOnce() {
        var now=clock.instant();
        var due=jdbc.sql("""
                select v.id from lesson_log_versions v join lesson_log_heads h
                    on h.session_id=v.session_id and h.current_published_version_id=v.id
                where h.result_state='AWAITING_PARENT' and v.published_at<=? and v.reminded_at is null
                and v.publication_student_id is not null order by v.published_at,v.id limit 100
                """).param(OffsetDateTime.ofInstant(now.minusSeconds(72*3600),ZoneOffset.UTC)).query(UUID.class).list();
        int count=0;
        for (UUID id: due) {
            Boolean sent=tx.execute(status -> {
                UUID session=logs.sessionOf(id).orElse(null);
                if (session==null) return false;
                var head=logs.head(session,true).orElse(null);
                if (head==null || !id.equals(head.publishedId()) || !"AWAITING_PARENT".equals(head.resultState())) return false;
                var row=logs.log(id,true).orElseThrow();
                if (row.value().publishedAt().plusSeconds(72*3600).isAfter(now)) return false;
                UUID student=jdbc.sql("select publication_student_id from lesson_log_versions where id=? and reminded_at is null")
                        .param(id).query(UUID.class).optional().orElse(null);
                if (student==null) return false;
                UUID parent=parties.parentOf(student).orElse(null);
                if (parent==null || !parties.lockOwnStudent(parent,student)) return false;
                jdbc.sql("update lesson_log_versions set reminded_at=?,reminder_recipient_id=? where id=?")
                        .params(OffsetDateTime.ofInstant(now,ZoneOffset.UTC),parent,id).update();
                outbox.publish("LESSON_LOG_VERSION",id,"LESSON_LOG_CONFIRMATION_REMINDER",Map.of("logVersionId",id),
                        "lesson-log-reminder:"+id+":"+parent+":AFTER_72_HOURS");
                return true;
            });
            if (Boolean.TRUE.equals(sent)) count++;
        }
        return count;
    }
    @Configuration(proxyBeanMethods=false)
    static class Handlers {
        @Bean OutboxHandler lessonLogPublishedNotifier(LessonLogNotifications notifications) {
            return handler("LESSON_LOG_PUBLISHED",notifications);
        }
        @Bean OutboxHandler lessonLogReminderNotifier(LessonLogNotifications notifications) {
            return handler("LESSON_LOG_CONFIRMATION_REMINDER",notifications);
        }
        private static OutboxHandler handler(String type, LessonLogNotifications notifications) {
            return new OutboxHandler() {
                @Override public String eventType() { return type; }
                @Override public void handle(ClaimedEvent event) { notifications.deliver(event); }
            };
        }
    }
    @Configuration(proxyBeanMethods=false)
    @ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
    static class Schedule {
        @Bean Runner lessonLogReminderRunner(LessonLogNotifications notifications) { return new Runner(notifications); }
    }
    static class Runner {
        private final LessonLogNotifications notifications;
        Runner(LessonLogNotifications notifications) { this.notifications=notifications; }
        @Scheduled(initialDelayString="${tutorbridge.worker.lesson-log-reminder.interval:PT1M}",
                fixedDelayString="${tutorbridge.worker.lesson-log-reminder.interval:PT1M}")
        void run() { notifications.remindOnce(); }
    }
}
