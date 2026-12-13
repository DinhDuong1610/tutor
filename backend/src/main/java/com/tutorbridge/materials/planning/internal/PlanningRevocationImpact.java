package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.materials.access.api.RevocationImpact;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Dependency coverage includes source-derived content even when no explicit citation remains. */
@Component
public class PlanningRevocationImpact implements RevocationImpact {
    private final JdbcClient jdbc;
    public PlanningRevocationImpact(JdbcClient jdbc) { this.jdbc=jdbc; }
    @Override
    @Transactional(propagation=Propagation.MANDATORY)
    public List<UUID> markAffected(UUID materialVersionId) {
        jdbc.sql("""
                update plan_versions set source_affected=true
                where id in (select plan_version_id from plan_dependencies where material_version_id=?)
                """).param(materialVersionId).update();
        return jdbc.sql("select plan_version_id from plan_dependencies where material_version_id=? order by plan_version_id limit 200")
                .param(materialVersionId).query(UUID.class).list();
    }
}
