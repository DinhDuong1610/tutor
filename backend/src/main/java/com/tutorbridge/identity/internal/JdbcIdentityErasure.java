package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.IdentityErasure;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class JdbcIdentityErasure implements IdentityErasure {
    private final JdbcClient jdbc;
    JdbcIdentityErasure(JdbcClient jdbc) { this.jdbc=jdbc; }
    @Override public java.util.List<UUID> studentIds(UUID parent) {
        var ids=jdbc.sql("select id from students where parent_id=? order by id limit 11").param(parent).query(UUID.class).list();
        if (ids.size()>10) throw new IllegalStateException("Student ownership exceeds the supported bound");
        return ids;
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void lockAccount(UUID id) {
        jdbc.sql("select id from accounts where id=? for update").param(id).query(UUID.class).single();
    }
    @Override public String status(UUID id) {
        return jdbc.sql("select status from accounts where id=?").param(id).query(String.class).optional().orElse("");
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public boolean consumeReauthentication(UUID id, String token) {
        var status=jdbc.sql("select status from accounts where id=? for update").param(id).query(String.class).optional();
        if (status.isEmpty() || !status.get().equals("ACTIVE") || token==null || token.length()>256) return false;
        return jdbc.sql("""
                update auth_challenges set consumed_at=statement_timestamp()
                where account_id=? and purpose='REAUTH' and token_digest=? and consumed_at is null
                  and created_at<=statement_timestamp() and expires_at>statement_timestamp()
                """).params(id,AccountSecrets.linkTokenDigest(token)).update()==1;
    }
    @Override public java.util.List<UUID> accountIds(UUID after, int limit) {
        return jdbc.sql("select id from accounts where (cast(:after as uuid) is null or id>:after) order by id limit :limit")
                .param("after",after).param("limit",Math.clamp(limit,1,200)).query(UUID.class).list();
    }
    @Override
    @Transactional(propagation=Propagation.MANDATORY)
    public boolean reapplyAccountBlock(UUID id) {
        var status=jdbc.sql("select status from accounts where id=? for update").param(id).query(String.class).optional();
        if (status.isEmpty()) return false;
        if (!status.get().equals("DELETED"))
            jdbc.sql("update accounts set status='DELETED',revision=revision+1 where id=?").param(id).update();
        // Also handles a snapshot that restored a live session alongside an already tombstoned account.
        jdbc.sql("update auth_sessions set revoked_at=statement_timestamp() where account_id=? and revoked_at is null")
                .param(id).update();
        return true;
    }
}
