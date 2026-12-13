package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.materials.planning.api.PlanningErasure;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class JdbcPlanningErasure implements PlanningErasure {
    private final JdbcClient jdbc;
    JdbcPlanningErasure(JdbcClient jdbc) { this.jdbc=jdbc; }
    @Override @Transactional public String purge(UUID request) {
        int scrubbed=jdbc.sql("select privacy_scrub_plans(?)").param(request).query(Integer.class).single();
        return "postgres-constrained-plan-scrub:"+scrubbed;
    }
}
