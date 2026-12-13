package com.tutorbridge.privacy.internal;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
@Component
@ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
class PrivacyPurgeSchedule {
    private final PrivacyPurgeService purge;
    PrivacyPurgeSchedule(PrivacyPurgeService purge) { this.purge=purge; }
    @Scheduled(fixedDelayString="${tutorbridge.privacy.purge-interval:PT1M}")
    void run() { purge.sweep(); }
}
