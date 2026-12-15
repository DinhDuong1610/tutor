package com.tutorbridge.materials.access.internal;

import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Explicit initial grants only; a repeat must never undo a user's revocation. */
@Component
@Profile("local")
@Order(50)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class MaterialGrantsDemoSeed implements LocalSeed {
    private final MaterialGrants grants;
    private final SourceVersions sources;
    private final JdbcClient jdbc;

    public MaterialGrantsDemoSeed(MaterialGrants grants,SourceVersions sources,JdbcClient jdbc) {
        this.grants=grants; this.sources=sources; this.jdbc=jdbc;
    }

    private static UUID id(String key) {
        return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8));
    }

    @Override public void seed() {
        String previous=TraceContext.current();
        if (previous==null) org.slf4j.MDC.put(TraceContext.MDC_KEY,UUID.randomUUID().toString().replace("-",""));
        try {
            seedGrants("L1", "GS-1", "gs1");
            seedGrants("L2", "GS-2", "gs2");
            seedGrants("L1", "GS-1", "gs1-pdf");
            seedGrants("L1", "GS-1", "gs1-identities");
        } finally {
            if (previous==null) org.slf4j.MDC.remove(TraceContext.MDC_KEY);
        }
    }

    private void seedGrants(String classKey,String tutorKey,String sourceKey) {
        String prefix="demo-v1-"+classKey+"-"+sourceKey;
        UUID version=id(classKey+"-material-"+sourceKey+":2");
        var actor=new Actor(id(tutorKey),Actor.Role.TUTOR,id(tutorKey+"-demo-material-session"));
        var source=sources.owned(actor,version,true);
        // Epoch also protects against regranting after the grant/receipt has been cleaned up.
        if (!source.state().equals("READY") || source.epoch()!=1) return;
        if (jdbc.sql("select exists(select 1 from material_grants where material_version_id=?)")
                .param(version).query(Boolean.class).single()) return;
        org.slf4j.LoggerFactory.getLogger(MaterialGrantsDemoSeed.class).info("Applying initial demo material grants");
        grants.grant(actor,version,new IdempotencyKey(prefix+"-ai-owner"),source.revision(),
                new MaterialGrants.Input(MaterialGrants.Audience.OWNER,null,MaterialGrants.Capability.USE_AI,
                        "Tác giả cho phép dùng tài liệu tự biên soạn này để hỗ trợ chuẩn bị bài học trong lớp.",null));
        grants.grant(actor,version,new IdempotencyKey(prefix+"-derivative-members"),source.revision()+1,
                new MaterialGrants.Input(MaterialGrants.Audience.CLASS_MEMBERS,null,MaterialGrants.Capability.READ_DERIVATIVE,
                        "Cho phép thành viên lớp đọc bài soạn từ tài liệu; quyền xem bản gốc được cấp riêng.",null));
    }
}
