package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.privacy.internal.ErasureLedger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class ErasureLedgerTest {
    @TempDir Path directory;
    static String key() {
        byte[] bytes=new byte[32]; new java.security.SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }
    @Test void AC_UC16_04_durable_receipt_survives_new_adapter_and_contains_only_digest_metadata() throws Exception {
        String key=key(); UUID account=UUID.randomUUID(), source=UUID.randomUUID();
        var ledger=new ErasureLedger(directory,key);
        String receipt=ledger.append("ACCOUNT",account,Instant.now());
        assertThat(ledger.append("ACCOUNT",account,Instant.now())).isEqualTo(receipt);
        ledger.append("MATERIAL_VERSION",source,Instant.now());
        var restarted=new ErasureLedger(directory,key);
        assertThat(restarted.read()).hasSize(2);
        assertThat(restarted.read().getFirst().hash()).isEqualTo(receipt);
        assertThat(restarted.read().getFirst().subjectDigest()).isEqualTo(restarted.digest("ACCOUNT",account));
        assertThat(Files.readString(directory.resolve("ledger.v1")))
                .doesNotContain(account.toString(),source.toString(),key);
    }
    @Test void AC_UC16_04_tamper_truncation_wrong_key_and_file_failure_never_return_success() throws Exception {
        var ledger=new ErasureLedger(directory,key());
        ledger.append("ACCOUNT",UUID.randomUUID(),Instant.now());
        Path file=directory.resolve("ledger.v1"); String valid=Files.readString(file);
        assertThatThrownBy(() -> new ErasureLedger(directory,key()).read()).isInstanceOf(IllegalStateException.class);
        Files.writeString(file,valid.substring(0,valid.length()-1));
        assertThatThrownBy(ledger::read).isInstanceOf(IllegalStateException.class);
        Files.writeString(file,valid.replace("ACCOUNT","MATERIAL_VERSION"));
        assertThatThrownBy(ledger::read).isInstanceOf(IllegalStateException.class);
        var blocked=new ErasureLedger(file,key());
        assertThatThrownBy(() -> blocked.append("ACCOUNT",UUID.randomUUID(),Instant.now()))
                .isInstanceOf(IllegalStateException.class);
    }
    @Test void AC_UC16_04_no_file_io_is_allowed_in_database_transaction() {
        var ledger=new ErasureLedger(directory,key());
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try {
            assertThatThrownBy(ledger::read).isInstanceOf(IllegalStateException.class);
            assertThatThrownBy(() -> ledger.append("ACCOUNT",UUID.randomUUID(),Instant.now()))
                    .isInstanceOf(IllegalStateException.class);
        } finally { TransactionSynchronizationManager.setActualTransactionActive(false); }
    }
    @Test void AC_UC16_04_ledger_failure_after_startup_closes_health_traffic_and_jobs() throws Exception {
        var gate=new com.tutorbridge.privacy.internal.ErasureRestoreGate(
                org.mockito.Mockito.mock(com.tutorbridge.identity.api.IdentityErasure.class),
                org.mockito.Mockito.mock(com.tutorbridge.materials.source.api.SourceErasure.class),
                new org.springframework.transaction.support.TransactionTemplate(),
                new org.springframework.mock.env.MockEnvironment().withProperty("TB_ERASURE_LEDGER_KEY",key())
                        .withProperty("tutorbridge.privacy.erasure-ledger-dir",directory.toString()));
        gate.afterSingletonsInstantiated(); assertThat(gate.ready()).isTrue();
        Files.writeString(directory.resolve("ledger.v1"),"tampered\n");
        assertThatThrownBy(() -> gate.append("ACCOUNT",UUID.randomUUID(),Instant.now()))
                .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
        assertThat(gate.ready()).isFalse();
        assertThat(gate.health().getStatus().getCode()).isEqualTo("DOWN");
        var called=new java.util.concurrent.atomic.AtomicBoolean(); gate.guard(() -> called.set(true)).run();
        assertThat(called.get()).isFalse();
    }
}
