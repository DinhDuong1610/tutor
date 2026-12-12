package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.tutorbridge.Concurrently;
import com.tutorbridge.PostgresTestSupport;
import com.tutorbridge.TutorBridgeApplication;
import com.tutorbridge.learning.api.LessonLogData.*;
import com.tutorbridge.learning.internal.LessonLogService;
import com.tutorbridge.platform.api.*;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

/** Two independent application pools blocked on a held class lock before racing. */
class LessonLogConcurrencyTest extends LessonLogTestSupport {
    static ConfigurableApplicationContext second;
    @Autowired LessonLogService first;
    @BeforeAll static void startSecond() {
        second=new SpringApplicationBuilder(TutorBridgeApplication.class).web(WebApplicationType.NONE)
                .run(java.util.stream.Stream.concat(java.util.stream.Stream.of(
                        "--spring.datasource.url="+PostgresTestSupport.jdbcUrl(),
                        "--spring.datasource.password="+PostgresTestSupport.APP_PASSWORD,"--spring.flyway.enabled=false"),
                        identityProperties().entrySet().stream().map(e->"--"+e.getKey()+"="+e.getValue())).toArray(String[]::new));
    }
    @AfterAll static void stopSecond() { if (second!=null) second.close(); }
    private static int outcome(Supplier<?> task) {
        try { task.get(); return 200; } catch (ApiException rejected) { return rejected.status().value(); }
    }
    private List<Integer> race(Supplier<?> a, Supplier<?> b) throws Exception {
        CompletableFuture<Integer> one;
        CompletableFuture<Integer> two;
        try (var gate=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            gate.setAutoCommit(false);
            try (var hold=gate.prepareStatement("select id from classes where id=? for update")) {
                hold.setObject(1,classId); hold.execute();
            }
            one=Concurrently.supply(()->outcome(a));
            two=Concurrently.supply(()->outcome(b));
            await().atMost(Duration.ofSeconds(20)).pollInterval(Duration.ofMillis(20)).until(()->
                    jdbc.sql("select count(*) from pg_stat_activity where wait_event_type='Lock' and query like '%from classes where id=%'")
                            .query(Integer.class).single()>=2);
            gate.commit();
        }
        return List.of(one.get(30,TimeUnit.SECONDS),two.get(30,TimeUnit.SECONDS));
    }
    private LessonLogService other() { return second.getBean(LessonLogService.class); }
    @Test void AC_UC09_03_two_publishers_only_one_commits_with_receipt_and_event() throws Exception {
        UUID id=UUID.fromString(draft());
        var expected=new WritePrecondition.Expected(1);
        var input=new Publish(id,true);
        assertThat(race(()->first.publish(tutor,session,new IdempotencyKey(key()),expected,input),
                ()->other().publish(tutor,session,new IdempotencyKey(key()),expected,input))).containsExactlyInAnyOrder(200,412);
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='LESSON_LOG_PUBLISHED'")
                .param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC09_01_two_parent_responses_only_one_commits() throws Exception {
        UUID id=UUID.fromString(draft());
        first.publish(tutor,session,new IdempotencyKey(key()),new WritePrecondition.Expected(1),new Publish(id,true));
        var expected=new WritePrecondition.Expected(2);
        assertThat(race(()->first.respond(parent,session,new IdempotencyKey(key()),expected,new AttendanceInput(id,Decision.AGREE,"")),
                ()->other().respond(parent,session,new IdempotencyKey(key()),expected,new AttendanceInput(id,Decision.DISPUTE,"Khác biệt thử"))))
                .containsExactlyInAnyOrder(200,412);
        assertThat(jdbc.sql("select count(*) from attendance_decisions where log_version_id=?").param(id).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type like 'evaluation.session.%'")
                .param(session).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and event_type='session.result.classes'")
                .param(session).query(Integer.class).single()).isEqualTo(2);
    }
    @Test void AC_UC09_03_publish_again_races_response_to_old_version() throws Exception {
        UUID old=UUID.fromString(draft());
        first.publish(tutor,session,new IdempotencyKey(key()),new WritePrecondition.Expected(1),new Publish(old,true));
        var v=first.get(tutor,old).value();
        UUID next=first.create(tutor,session,new IdempotencyKey(key()),new WritePrecondition.Expected(2),
                new Input(v.reportedAttendance(),v.actualDuring(),v.taughtContent(),v.professionalFeedback(),v.nextPlan())).value().value().id();
        assertThat(race(()->first.publish(tutor,session,new IdempotencyKey(key()),new WritePrecondition.Expected(2),new Publish(next,true)),
                ()->other().respond(parent,session,new IdempotencyKey(key()),new WritePrecondition.Expected(2),new AttendanceInput(old,Decision.AGREE,""))))
                .containsExactlyInAnyOrder(200,412);
        var current=first.current(parent,session).value();
        assertThat(current.id()).isIn(old,next);
        assertThat(current.eligibleForNewAiContext()).isEqualTo(current.id().equals(old));
        assertThat(first.get(tutor,next).value().status()).isEqualTo(current.id().equals(next) ? Status.PUBLISHED : Status.DRAFT);
    }
}
