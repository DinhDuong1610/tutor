package com.tutorbridge.materials.access.internal;

import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class GrantCommandResults implements CommandResults {
    private final JdbcClient jdbc;
    private final SourceVersions sources;
    GrantCommandResults(JdbcClient jdbc,SourceVersions sources) { this.jdbc=jdbc; this.sources=sources; }
    @Override public Set<String> resultTypes() { return Set.of("MATERIAL_GRANT"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        var source=jdbc.sql("select material_version_id from material_grants where id=? and revoked_at is null and (expires_at is null or expires_at>now())")
                .param(id).query(UUID.class).optional();
        if(source.isEmpty()) return false;
        try { sources.owned(actor,source.get(),false); return true; }
        catch(ApiException ex) { return false; }
    }
}
