package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.planning.internal.PlanningLogSnapshots;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.ObjectMapper;
import org.springframework.transaction.support.TransactionTemplate;

class PlanningLogEventsTest extends IntegrationTest {
    @Autowired List<OutboxHandler> handlers;
    @Autowired ObjectMapper json;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired PlanningLogSnapshots snapshots;

    private void deliver(boolean withdrawn, UUID log, UUID session, UUID classroom, String at, String summary) throws Exception {
        String type="lesson-log."+(withdrawn?"withdrawn":"confirmed")+".materials";
        var payload=withdrawn ? Map.of("logVersionId",log,"sessionId",session,"occurredAt",at)
                : Map.of("logVersionId",log,"sessionId",session,"classId",classroom,"confirmedAt",at,"summary",summary);
        handlers.stream().filter(h->h.eventType().equals(type)).findFirst().orElseThrow().handle(
                new ClaimedEvent(UUID.randomUUID(),"SESSION",session,type,json.writeValueAsString(payload),"synthetic",1));
    }

    @Test void K1_duplicate_confirmation_is_idempotent_and_old_delivery_does_not_replace_summary() throws Exception {
        UUID log=UUID.randomUUID(), session=UUID.randomUUID(), classroom=UUID.randomUUID();
        deliver(false,log,session,classroom,"2026-12-13T01:00:00Z","Synthetic current summary");
        deliver(false,log,session,classroom,"2026-12-13T01:00:00Z","Synthetic current summary");
        deliver(false,log,session,classroom,"2026-12-12T01:00:00Z","Synthetic old summary");
        assertThat(jdbc.sql("select summary from planning_log_projections where log_version_id=?")
                .param(log).query(String.class).single()).isEqualTo("Synthetic current summary");
        assertThat(jdbc.sql("select count(*) from planning_log_projections where log_version_id=?")
                .param(log).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC09_03_withdrawal_tombstone_survives_late_confirmation_and_duplicate_withdrawal() throws Exception {
        UUID log=UUID.randomUUID(), session=UUID.randomUUID(), classroom=UUID.randomUUID();
        deliver(true,log,session,classroom,"2026-12-13T02:00:00Z","");
        deliver(false,log,session,classroom,"2026-12-13T01:00:00Z","Synthetic summary");
        deliver(true,log,session,classroom,"2026-12-13T01:30:00Z","");
        assertThat(jdbc.sql("select withdrawn_at>confirmed_at from planning_log_projections where log_version_id=?")
                .param(log).query(Boolean.class).single()).isTrue();
    }

    @Test void K1_invalid_summary_does_not_create_projection() {
        UUID log=UUID.randomUUID(), session=UUID.randomUUID(), classroom=UUID.randomUUID();
        assertThatThrownBy(()->deliver(false,log,session,classroom,"2026-12-13T01:00:00Z","x".repeat(5001)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(jdbc.sql("select count(*) from planning_log_projections where log_version_id=?")
                .param(log).query(Integer.class).single()).isZero();
    }

    private UUID context(UUID classroom,UUID session,UUID tutor) {
        UUID id=UUID.randomUUID();
        jdbc.sql("""
                insert into preparation_contexts(id,class_id,session_id,goal_version_id,topic,duration_minutes,config_version,created_by)
                select ?,?,?,id,'Synthetic topic',60,'UNCONFIGURED',? from class_goal_versions where class_id=? and status='EFFECTIVE'
                """).params(id,classroom,session,tutor,classroom).update();
        return id;
    }

    @Test void AC_UC09_03_snapshot_is_immutable_after_withdrawal_and_new_context_rejects_the_old_log() throws Exception {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var tutor=f.tutor();
        UUID classroom=accept.accept(tutor.id(),f.offer(n,tutor),1,UUID.randomUUID().toString()).id();
        UUID session=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1")
                .param(classroom).query(UUID.class).single();
        UUID log=UUID.randomUUID();
        jdbc.sql("insert into lesson_log_versions(id,session_id,class_id,version,professional_feedback) values (?,?,?,1,'Synthetic feedback')")
                .params(log,session,classroom).update();
        UUID first=context(classroom,session,tutor.id()), second=context(classroom,session,tutor.id());
        deliver(false,log,session,classroom,"2026-12-13T01:00:00Z","Synthetic confirmed summary");
        tx.executeWithoutResult(s->snapshots.capture(first,classroom,List.of(log)));
        deliver(true,log,session,classroom,"2026-12-13T02:00:00Z","");
        assertThatThrownBy(()->tx.executeWithoutResult(s->snapshots.capture(second,classroom,List.of(log))))
                .isInstanceOf(ApiException.class);
        assertThat(jdbc.sql("select summary from context_logs where context_id=?").param(first).query(String.class).single())
                .isEqualTo("Synthetic confirmed summary");
        assertThat(jdbc.sql("select count(*) from context_logs where context_id=?").param(second).query(Integer.class).single()).isZero();
        // A later confirmation can make the same version eligible again; old context remains unchanged.
        deliver(false,log,session,classroom,"2026-12-13T03:00:00Z","Synthetic reconfirmed summary");
        tx.executeWithoutResult(s->snapshots.capture(second,classroom,List.of(log)));
        assertThat(jdbc.sql("select summary from context_logs where context_id=?").param(second).query(String.class).single())
                .isEqualTo("Synthetic reconfirmed summary");
        assertThat(jdbc.sql("select summary from context_logs where context_id=?").param(first).query(String.class).single())
                .isEqualTo("Synthetic confirmed summary");
        UUID third=context(classroom,session,tutor.id());
        assertThatThrownBy(()->tx.executeWithoutResult(s->snapshots.capture(third,UUID.randomUUID(),List.of(log))))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(()->tx.executeWithoutResult(s->snapshots.capture(third,classroom,List.of(log,log))))
                .isInstanceOf(ApiException.class);
        tx.executeWithoutResult(s->snapshots.capture(third,classroom,List.of()));
        assertThat(jdbc.sql("select count(*) from context_logs where context_id=?").param(third).query(Integer.class).single()).isZero();
    }
}
