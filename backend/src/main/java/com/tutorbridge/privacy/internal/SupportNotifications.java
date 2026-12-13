package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Notifications;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

/** Only metadata reaches the inbox; opening the case rechecks current access. */
@Configuration(proxyBeanMethods=false)
class SupportNotifications {
    @Bean OutboxHandler supportMessageNotifier(Notifications inbox, ObjectMapper json) {
        return notifier("SUPPORT_MESSAGE_APPENDED",inbox,json);
    }
    @Bean OutboxHandler supportAssignmentNotifier(Notifications inbox, ObjectMapper json) {
        return notifier("SUPPORT_CASE_ASSIGNED",inbox,json);
    }
    @Bean OutboxHandler supportTransitionNotifier(Notifications inbox, ObjectMapper json) {
        return notifier("SUPPORT_CASE_TRANSITIONED",inbox,json);
    }
    private OutboxHandler notifier(String type, Notifications inbox, ObjectMapper json) {
        return new OutboxHandler() {
            @Override public String eventType() { return type; }
            @Override public void handle(ClaimedEvent event) {
                var payload=json.readTree(event.payload());
                inbox.deliver(UUID.fromString(payload.path("recipientId").asString()),event.id(),event.eventType(),
                        "SUPPORT_CASE",event.aggregateId(),payload.path("revision").asString());
            }
        };
    }
}
