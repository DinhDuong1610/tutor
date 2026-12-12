package com.tutorbridge.classes.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Notifications;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods=false)
class ClassCommandNotifications {
    @Bean OutboxHandler sessionCancelled(ClassCommands c, Parties p, Notifications n, ObjectMapper j) { return handler("SESSION_CANCELLED",c,p,n,j); }
    @Bean OutboxHandler classEnded(ClassCommands c, Parties p, Notifications n, ObjectMapper j) { return handler("CLASS_ENDED",c,p,n,j); }
    @Bean OutboxHandler goalProposed(ClassCommands c, Parties p, Notifications n, ObjectMapper j) { return handler("CLASS_GOAL_PROPOSED",c,p,n,j); }
    @Bean OutboxHandler goalEffective(ClassCommands c, Parties p, Notifications n, ObjectMapper j) { return handler("CLASS_GOAL_EFFECTIVE",c,p,n,j); }
    @Bean OutboxHandler goalRejected(ClassCommands c, Parties p, Notifications n, ObjectMapper j) { return handler("CLASS_GOAL_REJECTED",c,p,n,j); }
    private static OutboxHandler handler(String type, ClassCommands commands, Parties parties, Notifications inbox, ObjectMapper json) {
        return new OutboxHandler() {
            @Override public String eventType() { return type; }
            @Override public void handle(ClaimedEvent event) {
                var p=json.readTree(event.payload());
                UUID classId=UUID.fromString(p.path("classId").asString());
                UUID actor=UUID.fromString(p.path("actorId").asString());
                // Resolve the current parent rather than keeping personal data in event payloads.
                var tutorScope=commands.find(classId);
                if (tutorScope==null) return;
                UUID recipient=actor.equals(tutorScope.tutorId()) ? parties.parentOf(tutorScope.studentId()).orElse(null) : tutorScope.tutorId();
                if (recipient!=null) inbox.deliver(recipient,event.id(),type,event.aggregateType(),event.aggregateId(),p.path("revision").asString());
            }
        };
    }
}
