package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.*;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

@Configuration(proxyBeanMethods=false)
class MaterialNotifications {
    @Bean OutboxHandler extractionReviewNotification(JdbcClient jdbc,Notifications inbox,MaterialReads reads) {
        return handler("MATERIAL_EXTRACTION_REVIEW",jdbc,inbox,reads);
    }
    @Bean OutboxHandler extractionFailedNotification(JdbcClient jdbc,Notifications inbox,MaterialReads reads) {
        return handler("MATERIAL_EXTRACTION_FAILED",jdbc,inbox,reads);
    }
    private OutboxHandler handler(String type,JdbcClient jdbc,Notifications inbox,MaterialReads reads) {
        return new OutboxHandler() {
            @Override public String eventType() { return type; }
            @Override public void handle(OutboxQueue.ClaimedEvent event) {
                jdbc.sql("select m.owner_id from materials m join material_versions v on v.material_id=m.id where v.id=?")
                        .param(event.aggregateId()).query(UUID.class).optional().ifPresent(owner->{
                            try { reads.get(new Actor(owner,Actor.Role.TUTOR,event.id()),event.aggregateId()); }
                            catch(ApiException denied) { return; }
                            inbox.deliver(owner,event.id(),type,"MATERIAL_VERSION",event.aggregateId(),event.aggregateId().toString());
                        });
            }
        };
    }
}
