package com.tutorbridge.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.identity.api.AccountStatus;
import com.tutorbridge.platform.api.ApiException;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

/** identity.api.AccountStatus: lock revokes sessions, revision guards both ways (AD05, S5). */
class AccountStatusTest extends IntegrationTest {

    @Autowired
    private AccountStatus accounts;

    @Autowired
    private TransactionTemplate tx;

    private UUID parentWithSession() {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into accounts(id, role, status) values (?, 'PARENT', 'ACTIVE')").param(id).update();
        jdbc.sql("insert into auth_sessions(id, account_id, token_digest, expires_at) values (?, ?, ?, now() + interval '1 day')")
                .params(UUID.randomUUID(), id, "digest-" + UUID.randomUUID()).update();
        return id;
    }

    private int liveSessions(UUID id) {
        return jdbc.sql("select count(*) from auth_sessions where account_id = ? and revoked_at is null")
                .param(id).query(Integer.class).single();
    }

    @Test
    void lock_revokes_sessions_and_unlock_needs_the_new_revision() {
        UUID id = parentWithSession();
        assertThat(accounts.view(id)).get().extracting(AccountStatus.View::status, AccountStatus.View::revision)
                .containsExactly("ACTIVE", 1L);

        AccountStatus.View locked = tx.execute(s -> accounts.lock(id, 1).orElseThrow());
        assertThat(locked.status()).isEqualTo("LOCKED");
        assertThat(liveSessions(id)).isZero();

        assertThatThrownBy(() -> tx.execute(s -> accounts.unlock(id, 1)))
                .isInstanceOf(ApiException.class).hasMessage("VERSION_CONFLICT");
        assertThatThrownBy(() -> tx.execute(s -> accounts.lock(id, locked.revision())))
                .isInstanceOf(ApiException.class).hasMessage("ACCOUNT_STATE_CONFLICT");

        AccountStatus.View active = tx.execute(s -> accounts.unlock(id, locked.revision()).orElseThrow());
        assertThat(active.status()).isEqualTo("ACTIVE");
        assertThat(liveSessions(id)).isZero();
    }

    @Test
    void changes_need_the_callers_transaction_and_a_missing_account_is_empty() {
        assertThatThrownBy(() -> accounts.lock(UUID.randomUUID(), 1)).isInstanceOf(IllegalTransactionStateException.class);
        java.util.Optional<AccountStatus.View> missing = tx.execute(s -> accounts.lock(UUID.randomUUID(), 1));
        assertThat(missing).isEmpty();
        assertThat(accounts.view(UUID.randomUUID())).isEmpty();
    }
}
