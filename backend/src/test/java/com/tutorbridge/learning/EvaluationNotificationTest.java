package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.platform.internal.OutboxDispatcher;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

/** S4 subscriptions deliver telemetry independently of the single tutor notification. */
class EvaluationNotificationTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired Outbox outbox;
    @Autowired OutboxQueue queue;
    @Autowired List<OutboxHandler> handlers;
    @Autowired Clock clock;

    @Test void AC_UC15_04_telemetry_and_notification_are_delivered_independently_within_ten_seconds() throws Exception {
        var fixture=new OfferFixture(jdbc,tx);
        var need=fixture.need(fixture.student());
        var tutor=fixture.tutor();
        var offer=fixture.offer(need,tutor);
        jdbc.sql("delete from outbox_events").update();
        // Synthetic event envelopes of a committed send, handled by production worker/consumers.
        tx.executeWithoutResult(s->{
            outbox.publish("OFFER",offer,"OFFER_SENT",Map.of("offerId",offer),"OFFER_SENT:"+offer);
            outbox.publish("EVALUATION",offer,"evaluation.offer.sent",Map.of("actorPseudonym","synthetic-actor",
                    "subjectPseudonym","synthetic-subject","flowVersion","matching-v1","objectVersion","1",
                    "outcomeCode","PENDING","occurredAt",clock.instant()),"evaluation.offer.sent:"+offer);
        });
        long committed=System.nanoTime();
        var dispatcher=new OutboxDispatcher(queue,handlers,20,Duration.ofMinutes(1));
        var worker=Executors.newSingleThreadScheduledExecutor();
        worker.scheduleWithFixedDelay(dispatcher::dispatchOnce,2,2,TimeUnit.SECONDS);
        try {
            await().atMost(Duration.ofSeconds(10)).pollInterval(Duration.ofMillis(50)).untilAsserted(()->{
                assertThat(jdbc.sql("select count(*) from notifications where recipient_id=? and target_id=?")
                        .params(tutor.id(),offer).query(Long.class).single()).isEqualTo(1);
                assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and delivered_at is not null")
                        .param(offer).query(Long.class).single()).isEqualTo(2);
                assertThat(jdbc.sql("select count(*) from evaluation_events e join outbox_events o on o.id=e.outbox_event_id where o.aggregate_id=? and e.event_type='evaluation.offer.sent'")
                        .param(offer).query(Long.class).single()).isEqualTo(1);
            });
            assertThat(Duration.ofNanos(System.nanoTime()-committed)).isLessThan(Duration.ofSeconds(10));
        } finally {
            worker.shutdownNow();
            worker.awaitTermination(10,TimeUnit.SECONDS);
        }
    }
}
