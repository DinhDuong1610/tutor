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
}
