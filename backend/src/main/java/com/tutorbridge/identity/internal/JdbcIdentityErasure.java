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
