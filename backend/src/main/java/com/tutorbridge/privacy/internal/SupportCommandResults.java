package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandResults;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class SupportCommandResults implements CommandResults {
    private final SupportService support;
    SupportCommandResults(SupportService support) { this.support=support; }
    @Override public Set<String> resultTypes() { return Set.of("SUPPORT_CASE","SUPPORT_MESSAGE"); }
    @Override public boolean visibleTo(Actor actor, String type, UUID id) { return support.mayRead(actor,type,id); }
}
