package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandResults;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class PrivacyHoldCommandResults implements CommandResults {
    private final PrivacyHoldsService holds;
    PrivacyHoldCommandResults(PrivacyHoldsService holds) { this.holds=holds; }
    @Override public Set<String> resultTypes() { return Set.of("PRIVACY_HOLD"); }
    @Override public boolean visibleTo(Actor actor, String type, UUID id) { return holds.visibleTo(actor,id); }
}
