package com.tutorbridge.materials.worker.internal;

import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class AiPolicyCommandResults implements CommandResults {
    private final AiPolicies policies;
    private final JdbcClient jdbc;
    AiPolicyCommandResults(AiPolicies policies,JdbcClient jdbc) { this.policies=policies; this.jdbc=jdbc; }
    @Override public Set<String> resultTypes() { return Set.of("AI_POLICY_UPDATE"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        try { policies.authorize(actor); }
        catch(ApiException denied) { return false; }
        return jdbc.sql("select exists(select 1 from ai_policy_commands where command_id=?)").param(id).query(Boolean.class).single();
    }
}
