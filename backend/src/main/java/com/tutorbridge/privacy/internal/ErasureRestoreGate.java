package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.IdentityErasure;
import com.tutorbridge.materials.source.api.SourceErasure;
import java.nio.file.Path;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/** Initializes before scheduled processors activate. Failure leaves both HTTP and scheduled work closed. */
@Component
public final class ErasureRestoreGate implements SmartInitializingSingleton, org.springframework.boot.health.contributor.HealthIndicator {
    private final ErasureRestore restore;
    private final Environment environment;
    private ErasureLedger ledger;
    private volatile boolean ready;
    public ErasureRestoreGate(IdentityErasure identity, SourceErasure sources, TransactionTemplate tx, Environment environment) {
        restore=new ErasureRestore(identity,sources,tx); this.environment=environment;
    }
    @org.springframework.beans.factory.annotation.Autowired
    public ErasureRestoreGate(IdentityErasure identity, SourceErasure sources,
            com.tutorbridge.classes.api.ClassesErasure classes,TransactionTemplate tx,Environment environment) {
        restore=new ErasureRestore(identity,sources,classes,tx); this.environment=environment;
    }
    @Override public void afterSingletonsInstantiated() {
        ready=false;
        try {
            ledger=new ErasureLedger(Path.of(environment.getProperty("tutorbridge.privacy.erasure-ledger-dir",
                    "../tutor-runs/erasure-ledger")),environment.getProperty("TB_ERASURE_LEDGER_KEY",""));
            restore.apply(ledger);
            ready=true;
        } catch (RuntimeException e) {
            // No exception text, paths or subjects enter health/log output.
            org.slf4j.LoggerFactory.getLogger(getClass()).error("Erasure restore verification failed; traffic and jobs remain blocked");
        }
    }
    public boolean ready() { return ready && restore.ready(); }
    @Override public org.springframework.boot.health.contributor.Health health() {
        return ready() ? org.springframework.boot.health.contributor.Health.up().build()
                : org.springframework.boot.health.contributor.Health.down().build();
    }
    public ErasureLedger ledger() {
        if (!ready()) throw new IllegalStateException("Erasure restoration is not ready");
        return ledger;
    }
    public String append(String type,java.util.UUID subject,java.time.Instant at) {
        try { return ledger().append(type,subject,at); }
        catch (RuntimeException e) {
            ready=false;
            throw new com.tutorbridge.platform.api.ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "ERASURE_LEDGER_UNAVAILABLE","Sổ xóa chưa sẵn sàng. Vui lòng kiểm tra lại trạng thái yêu cầu.");
        }
    }
    public Runnable guard(Runnable task) { return () -> { if (ready()) task.run(); }; }
}
