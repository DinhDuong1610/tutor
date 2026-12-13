package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.tutorbridge.learning.internal.LearningResultReplay;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.List;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;

@Import(LessonLogReminderClockTest.TimeConfig.class)
class LearningResultReplayTest extends LessonLogTestSupport {
    @Autowired LearningResultReplay replay;
    @Autowired LessonLogReminderClockTest.Time clock;
    @Autowired List<OutboxHandler> handlers;

    @Test void K13_replays_old_completed_result_once_even_after_retention() throws Exception {
        String id=draft();
        publish(id,1,key()).andExpect(status().isOk());
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk());
        jdbc.sql("delete from outbox_events where aggregate_id=?").param(session).update();
        // Simulate a pre-K13 head after outbox retention, before V37 replay has run.
        jdbc.sql("update lesson_log_heads set result_replayed=false,result_event_at=null where session_id=?").param(session).update();
        while(replay.replayBatch()>0) { }
        var event=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where aggregate_id=? and event_type='session.result.classes'")
                .param(session).query(ClaimedEvent.class).single();
        handlers.stream().filter(h->h.eventType().equals(event.eventType())).findFirst().orElseThrow().handle(event);
        assertThat(jdbc.sql("select result_state from lesson_sessions where id=?").param(session).query(String.class).single()).isEqualTo("COMPLETED");
        jdbc.sql("delete from outbox_events where aggregate_id=?").param(session).update();
        replay.replayBatch();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=?").param(session).query(Integer.class).single()).isZero();
    }

    @Test void K13_clock_boundary_awaits_tutor_only_after_end_and_allows_first_draft() throws Exception {
        Instant end=jdbc.sql("select upper(during) from lesson_sessions where id=?").param(session).query(java.sql.Timestamp.class).single().toInstant();
        clock.now=end.minusNanos(1000);
        replay.advanceOverdue();
        assertThat(jdbc.sql("select count(*) from lesson_log_heads where session_id=?").param(session).query(Integer.class).single()).isZero();
        clock.now=end;
        replay.advanceOverdue();
        replay.advanceOverdue();
        assertThat(jdbc.sql("select result_state from lesson_log_heads where session_id=?").param(session).query(String.class).single()).isEqualTo("AWAITING_TUTOR");
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='session.result.classes'").param(session).query(Integer.class).single()).isEqualTo(1);
        draft();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type like 'evaluation.%'").param(session).query(Integer.class).single()).isZero();
    }
    @Test void K13_existing_draft_advances_at_end_once_and_survives_outbox_cleanup() throws Exception {
        Instant end=jdbc.sql("select upper(during) from lesson_sessions where id=?").param(session).query(java.sql.Timestamp.class).single().toInstant();
        clock.now=end.minusSeconds(1);
        draft();
        while(replay.replayBatch()>0) { }
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='session.result.classes'").param(session).query(Integer.class).single()).isZero();
        clock.now=end;
        replay.advanceOverdue();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='session.result.classes'").param(session).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("delete from outbox_events where aggregate_id=?").param(session).update();
        replay.advanceOverdue(); replay.replayBatch();
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=?").param(session).query(Integer.class).single()).isZero();
    }
    @Test void K13_same_clock_and_reversed_delivery_keep_latest_result() throws Exception {
        String id=draft();
        publish(id,1,key()).andExpect(status().isOk());
        respond(parent,id,2,key(),"AGREE").andExpect(status().isOk());
        respond(parent,id,3,key(),"DISPUTE").andExpect(status().isOk());
        var rows=jdbc.sql("select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts from outbox_events where aggregate_id=? and event_type='session.result.classes' order by (payload->>'headRevision')::bigint desc")
                .param(session).query(ClaimedEvent.class).list();
        var handler=handlers.stream().filter(h->h.eventType().equals("session.result.classes")).findFirst().orElseThrow();
        for (var event:rows) handler.handle(event);
        assertThat(jdbc.sql("select result_state from lesson_sessions where id=?").param(session).query(String.class).single()).isEqualTo("DISPUTED");
    }
    @Test void BR08_cancelled_or_ended_sessions_do_not_advance() {
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(session).update();
        replay.advanceOverdue();
        assertThat(jdbc.sql("select count(*) from lesson_log_heads where session_id=?").param(session).query(Integer.class).single()).isZero();
        jdbc.sql("update lesson_sessions set state='SCHEDULED' where id=?").param(session).update();
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        replay.advanceOverdue();
        assertThat(jdbc.sql("select count(*) from lesson_log_heads where session_id=?").param(session).query(Integer.class).single()).isZero();
    }
}
