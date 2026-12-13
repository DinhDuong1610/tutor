package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionOperations;

/** Closing an abandoned ticket only removes a slot, so it needs no class lock. Never takes one later. */
@Component
public class MaterialCleanup {
    private final JdbcClient jdbc;
    private final ObjectStore store;
    private final TransactionOperations tx;
    private final Clock clock;
    public MaterialCleanup(JdbcClient jdbc,@MaterialStore ObjectStore store,TransactionOperations tx,Clock clock) {
        this.jdbc=jdbc; this.store=store; this.tx=tx; this.clock=clock;
    }
    public int sweep() throws IOException {
        var cutoff=clock.instant().minus(Duration.ofMinutes(15));
        int count=tx.execute(s -> jdbc.sql("""
                update material_versions set state='DELETED',revision=revision+1
                where id in (select id from material_versions where state='UPLOADING' and expires_at<=?
                    order by expires_at,id limit 100 for update skip locked)
                """).param(MaterialUploads.at(cutoff)).update());
        // A PUT may finish after the row closes. Old unreferenced keys are reconciled on each sweep.
        try(var keys=store.keysWrittenBefore(cutoff)) {
            for(String key:keys.toList()) {
                boolean live=jdbc.sql("select exists(select 1 from material_versions where object_key=? and state<>'DELETED')")
                        .param(key).query(Boolean.class).single();
                if(!live) store.delete(key);
            }
        }
        store.deleteStagedBefore(clock.instant().minus(Duration.ofHours(1)));
        return count;
    }
    @Configuration(proxyBeanMethods=false)
    @ConditionalOnBooleanProperty("tutorbridge.worker.enabled")
    static class Schedule {
        @Bean Runner materialCleanupRunner(MaterialCleanup cleanup) { return new Runner(cleanup); }
    }
    static class Runner {
        private final MaterialCleanup cleanup;
        Runner(MaterialCleanup cleanup) { this.cleanup=cleanup; }
        @Scheduled(initialDelayString="${tutorbridge.worker.material-cleanup.interval:PT1M}",
                fixedDelayString="${tutorbridge.worker.material-cleanup.interval:PT1M}")
        void run() throws IOException { cleanup.sweep(); }
    }
}
