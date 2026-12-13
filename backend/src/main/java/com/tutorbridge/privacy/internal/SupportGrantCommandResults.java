package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandResults;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class SupportGrantCommandResults implements CommandResults {
    private final SupportGrantsService grants;
    SupportGrantCommandResults(SupportGrantsService grants) { this.grants = grants; }
    @Override public Set<String> resultTypes() { return Set.of("SUPPORT_GRANT", "SUPPORT_GRANT_REQUEST"); }
    @Override public boolean visibleTo(Actor actor, String type, UUID id) { return grants.visibleTo(actor, type, id); }
}
