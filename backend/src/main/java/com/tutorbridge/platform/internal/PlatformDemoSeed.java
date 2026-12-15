package com.tutorbridge.platform.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.LocalSeed;
import com.tutorbridge.platform.api.Notifications;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Delivers existing seed business events; does not manufacture new events or private content. */
@Component @Profile("local") @Order(70)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class PlatformDemoSeed implements LocalSeed {
    private final JdbcClient jdbc;
    private final NotificationService service;

    public PlatformDemoSeed(JdbcClient jdbc, NotificationService service) {
        this.jdbc=jdbc;
        this.service=service;
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8));
    }

    @Override public void seed() {
        var parent=new Actor(id("PH-A"),Actor.Role.PARENT,id("PH-A-seed-session"));
        for(int ordinal:new int[]{1,2,3,4,6}) {
            String key="L1-log-"+ordinal;
            var event=jdbc.sql("select id from outbox_events where dedupe_key=? and event_type='LESSON_LOG_PUBLISHED'")
                    .param("seed-log-published:"+id(key)).query(UUID.class).optional();
            if(event.isEmpty()) continue;
            // Stable fixture ID; production handler re-delivery still deduplicates by recipient/event.
            new Notifications(jdbc,()->id(key+"-notification")).deliver(parent.accountId(),event.get(),
                    "LESSON_LOG_PUBLISHED","LESSON_LOG_VERSION",id(key),id(key).toString());
            UUID notification=jdbc.sql("select id from notifications where recipient_id=? and event_id=?")
                    .params(parent.accountId(),event.get()).query(UUID.class).single();
            if(ordinal<=2) service.markRead(parent,notification,new IdempotencyKey("seed-read-notification:"+id(key)));
        }
    }
}
