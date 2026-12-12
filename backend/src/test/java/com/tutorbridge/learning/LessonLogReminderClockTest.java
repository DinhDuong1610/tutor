package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tutorbridge.learning.internal.LessonLogNotifications;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;

@Import(LessonLogReminderClockTest.TimeConfig.class)
class LessonLogReminderClockTest extends LessonLogTestSupport {
    static class Time extends Clock {
        Instant now=Instant.now().truncatedTo(ChronoUnit.MICROS);
        @Override public Instant instant() { return now; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(now,zone); }
    }
    @TestConfiguration(proxyBeanMethods=false)
    static class TimeConfig {
        @Bean @Primary Time learningClock() { return new Time(); }
    }
    @Autowired Time clock;
    @Autowired LessonLogNotifications reminders;

    @Test void INV_51_fake_clock_72_hours_only_reminds_without_result_or_evaluation_event() throws Exception {
        String id=draft();
        publish(id,1,key()).andExpect(status().isOk());
        Instant published=clock.instant();
        clock.now=published.plus(72,ChronoUnit.HOURS).minusSeconds(1);
        reminders.remindOnce();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='LESSON_LOG_CONFIRMATION_REMINDER'")
                .param(UUID.fromString(id)).query(Integer.class).single()).isZero();
        clock.now=published.plus(72,ChronoUnit.HOURS);
        reminders.remindOnce();
        reminders.remindOnce();
        assertThat(jdbc.sql("select result_state from lesson_log_heads where session_id=?").param(session).query(String.class).single()).isEqualTo("AWAITING_PARENT");
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='LESSON_LOG_CONFIRMATION_REMINDER'")
                .param(UUID.fromString(id)).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type like 'evaluation.%'")
                .param(session).query(Integer.class).single()).isZero();
    }
}
