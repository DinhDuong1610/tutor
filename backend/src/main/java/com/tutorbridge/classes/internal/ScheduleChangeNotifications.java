package com.tutorbridge.classes.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Notifications;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods=false)
class ScheduleChangeNotifications {
    @Bean OutboxHandler scheduleExpired(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("EXPIRED", r, p, n, json);
    }
    @Bean OutboxHandler scheduleProposed(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("PENDING", r, p, n, json);
    }
    @Bean OutboxHandler scheduleApplied(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("APPLIED", r, p, n, json);
    }
    @Bean OutboxHandler scheduleRejected(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("REJECTED", r, p, n, json);
    }
    @Bean OutboxHandler scheduleWithdrawn(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("CANCELLED", r, p, n, json);
    }
    @Bean OutboxHandler scheduleNotApplicable(ScheduleChangeRepository r, Parties p, Notifications n, ObjectMapper json) {
        return handler("NOT_APPLICABLE", r, p, n, json);
    }

    private static OutboxHandler handler(String state, ScheduleChangeRepository requests, Parties parties,
            Notifications inbox, ObjectMapper json) {
        return new OutboxHandler() {
            @Override public String eventType() { return "SCHEDULE_CHANGE_" + state; }
            @Override public void handle(ClaimedEvent event) {
                requests.find(event.aggregateId(), false).ifPresent(r -> requests.agreement(r.classId(), false).ifPresent(c -> {
                    JsonNode payload = json.readTree(event.payload());
                    UUID actor = UUID.fromString(payload.path("actorId").asString());
                    UUID recipient = actor.equals(c.tutorId()) ? parties.parentOf(c.studentId()).orElse(null) : c.tutorId();
                    if (recipient != null) inbox.deliver(recipient, event.id(), eventType(),
                            ScheduleChangeService.RESULT_TYPE, r.id(), Long.toString(payload.path("revision").asLong()));
                }));
            }
        };
    }
}
