package com.tutorbridge.materials.worker.internal;

import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration(proxyBeanMethods=false)
class ExtractionTaskConfiguration {
    @Bean OutboxHandler extractionRequested(ExtractionTasks tasks) {
        return new OutboxHandler() {
            @Override public String eventType() { return "material.extraction.requested"; }
            @Override public void handle(ClaimedEvent event) { tasks.enqueue(event.aggregateId()); }
        };
    }
    @Configuration(proxyBeanMethods=false)
    @ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
    static class Schedule {
        @Bean Runner extractionLeaseRunner(ExtractionTasks tasks) { return new Runner(tasks); }
    }
    static class Runner {
        private final ExtractionTasks tasks;
        Runner(ExtractionTasks tasks) { this.tasks=tasks; }
        @Scheduled(initialDelayString="${tutorbridge.worker.extraction-sweep.interval:PT10S}",
                fixedDelayString="${tutorbridge.worker.extraction-sweep.interval:PT10S}")
        void run() { tasks.sweep(); }
    }
}
