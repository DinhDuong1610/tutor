package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.identity.api.IdentityErasure;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class IdentityErasureTest extends IntegrationTest {
    @Autowired IdentityErasure erasure;
    @Autowired TransactionTemplate tx;
    @Test void AC_UC16_04_account_tombstone_reapplication_revokes_restored_sessions_and_is_idempotent() {
        UUID id=UUID.randomUUID(), session=UUID.randomUUID();
        jdbc.sql("insert into accounts(id,role,status) values (?,'PARENT','ACTIVE')").param(id).update();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,id,UUID.randomUUID().toString()).update();
        long epoch=epoch(id);
        assertThat(Boolean.TRUE.equals(tx.execute(s -> erasure.reapplyAccountBlock(id)))).isTrue();
        assertThat(jdbc.sql("select status from accounts where id=?").param(id).query(String.class).single()).isEqualTo("DELETED");
        assertThat(epoch(id)).isGreaterThan(epoch);
        assertThat(jdbc.sql("select count(*) from auth_sessions where account_id=? and revoked_at is null")
                .param(id).query(Integer.class).single()).isZero();
        long blockedEpoch=epoch(id);
        assertThat(Boolean.TRUE.equals(tx.execute(s -> erasure.reapplyAccountBlock(id)))).isTrue();
        assertThat(epoch(id)).isEqualTo(blockedEpoch);
        assertThat(Boolean.FALSE.equals(tx.execute(s -> erasure.reapplyAccountBlock(UUID.randomUUID())))).isTrue();
        // Simulate restoring an older snapshot after deletion, then replay the independently supplied tombstone.
        jdbc.sql("update accounts set status='ACTIVE' where id=?").param(id).update();
        jdbc.sql("update auth_sessions set revoked_at=null where id=?").param(session).update();
        assertThat(Boolean.TRUE.equals(tx.execute(s -> erasure.reapplyAccountBlock(id)))).isTrue();
        assertThat(jdbc.sql("select count(*) from auth_sessions s join accounts a on a.id=s.account_id "
                +"where s.id=? and s.revoked_at is null and a.status='ACTIVE'")
                .param(session).query(Integer.class).single()).isZero();
    }
    @Test void AC_UC16_04_restore_block_requires_transaction_and_rolls_back_with_ledger_application() {
        UUID id=UUID.randomUUID();
        jdbc.sql("insert into accounts(id,role,status) values (?,'PARENT','ACTIVE')").param(id).update();
        assertThatThrownBy(() -> erasure.reapplyAccountBlock(id))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
        tx.executeWithoutResult(s -> { erasure.reapplyAccountBlock(id); s.setRollbackOnly(); });
        assertThat(jdbc.sql("select status from accounts where id=?").param(id).query(String.class).single()).isEqualTo("ACTIVE");
    }
    private long epoch(UUID id) {
        return jdbc.sql("select auth_epoch from accounts where id=?").param(id).query(Long.class).single();
    }
}
