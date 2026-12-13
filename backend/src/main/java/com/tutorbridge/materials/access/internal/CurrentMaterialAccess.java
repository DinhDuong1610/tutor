package com.tutorbridge.materials.access.internal;

import com.tutorbridge.materials.access.api.MaterialAccess;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CurrentMaterialAccess implements MaterialAccess {
    private final SourceVersions sources;
    private final JdbcClient jdbc;
    private final Clock clock;
    public CurrentMaterialAccess(SourceVersions sources,JdbcClient jdbc,Clock clock) {
        this.sources=sources; this.jdbc=jdbc; this.clock=clock;
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void lockAndCheck(Actor actor,UUID id,long expectedEpoch,Capability capability) {
        var source=sources.lock(actor,id);
        boolean active=source.classroom().status().equals("WAITING") || source.classroom().status().equals("ACTIVE");
        boolean readWindow=active || source.classroom().readUntil()!=null && clock.instant().isBefore(source.classroom().readUntil());
        if(source.epoch()!=expectedEpoch || !source.state().equals("READY")
                || capability==Capability.USE_AI && !active || capability==Capability.READ_DERIVATIVE && !readWindow) throw denied();
        boolean owner=source.ownerId().equals(actor.accountId());
        // USE_AI is never implied, not even for the owner (DECISIONS, S0 13/12/2026): it needs an explicit grant.
        if(owner && capability!=Capability.USE_AI) return;
        boolean granted=jdbc.sql("""
                select exists(select 1 from material_grants where material_version_id=:id and class_id=:classId
                  and capability=:cap and revoked_at is null and (expires_at is null or expires_at>:now)
                  and (audience='CLASS_MEMBERS' or audience='CLASS_TUTOR' and :tutor or audience='OWNER' and :owner
                    or audience='ACCOUNT' and account_id=:actor)
                  and (:active or capability='READ_DERIVATIVE' and :readWindow
                    or capability in ('VIEW_ORIGINAL','DOWNLOAD_ORIGINAL') and audience='ACCOUNT'))
                """).param("id",id).param("classId",source.classroom().classId()).param("cap",capability.name())
                .param("now",clock.instant().atOffset(ZoneOffset.UTC)).param("actor",actor.accountId())
                .param("tutor",actor.role()==Actor.Role.TUTOR).param("owner",owner).param("active",active).param("readWindow",readWindow)
                .query(Boolean.class).single();
        if(!granted) throw denied();
    }
    private static ApiException denied() { return new ApiException(HttpStatus.CONFLICT,"SOURCE_REVOKED","Nguồn không còn quyền sử dụng hoặc phiên bản quyền đã đổi."); }
}
