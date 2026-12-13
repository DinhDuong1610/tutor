package com.tutorbridge.materials.source.internal;

import com.tutorbridge.materials.source.api.SourceErasure;
import com.tutorbridge.materials.source.api.SourceOwners;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class JdbcSourceErasure implements SourceErasure {
    private final SourceOwners owners;
    private final JdbcClient jdbc;
    JdbcSourceErasure(SourceOwners owners, JdbcClient jdbc) { this.owners=owners; this.jdbc=jdbc; }
    @Override public java.util.List<UUID> ownedVersions(UUID owner, UUID after, int limit) {
        return jdbc.sql("""
                select v.id from material_versions v join materials m on m.id=v.material_id
                where m.owner_id=:owner and (cast(:after as uuid) is null or v.id>:after) order by v.id limit :limit
                """).param("owner",owner).param("after",after).param("limit",Math.clamp(limit,1,200)).query(UUID.class).list();
    }
    @Override public java.util.List<UUID> versionIds(UUID after, int limit) {
        return jdbc.sql("select id from material_versions where (cast(:after as uuid) is null or id>:after) order by id limit :limit")
                .param("after",after).param("limit",Math.clamp(limit,1,200)).query(UUID.class).list();
    }
    @Override
    @Transactional(propagation=Propagation.MANDATORY)
    public Optional<Block> reapplySourceBlock(UUID id, long minimumEpoch) {
        if (minimumEpoch<1) throw new IllegalArgumentException("A positive durable ledger epoch is required");
        if (owners.lock(id).isEmpty()) return Optional.empty();
        return jdbc.sql("""
                update material_versions set
                  access_epoch=greatest(:epoch,access_epoch+case when state in ('REVOKED','DELETED') then 0 else 1 end),
                  state=case when state='DELETED' then 'DELETED' else 'REVOKED' end,
                  revision=revision+case when state in ('REVOKED','DELETED') and access_epoch>=:epoch then 0 else 1 end
                where id=:id returning access_epoch,state
                """).param("epoch",minimumEpoch).param("id",id)
                .query((rs,n) -> new Block(id,rs.getLong("access_epoch"),rs.getString("state"))).optional();
    }
}
