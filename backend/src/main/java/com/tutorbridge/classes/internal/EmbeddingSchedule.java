package com.tutorbridge.classes.internal;

import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name="tutorbridge.embedding.scan-enabled",havingValue="true",matchIfMissing=true)
@ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
class EmbeddingSchedule {
    private final EmbeddingService embeddings;
    EmbeddingSchedule(EmbeddingService embeddings) { this.embeddings = embeddings; }

    @Scheduled(initialDelayString = "PT1M", fixedDelayString = "PT1M")
    void run() { embeddings.sweep(); embeddings.scan(); }
}
