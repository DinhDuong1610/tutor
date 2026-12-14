package com.tutorbridge.privacy.internal;
import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
@Component
class PrivacyRequestCommandResults implements CommandResults {
    private final PrivacyRequestsRepository requests;
    private final com.tutorbridge.identity.api.IdentityErasure identity;
    private final com.tutorbridge.identity.api.AdminCapabilities capabilities;
    PrivacyRequestCommandResults(PrivacyRequestsRepository requests,com.tutorbridge.identity.api.IdentityErasure identity,
            com.tutorbridge.identity.api.AdminCapabilities capabilities) {
        this.requests=requests; this.identity=identity; this.capabilities=capabilities;
    }
    @Override public Set<String> resultTypes() { return Set.of("PRIVACY_REQUEST"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        return identity.status(actor.accountId()).equals("ACTIVE")
                && requests.find(id).filter(r -> r.requesterId().equals(actor.accountId())
                    || actor.role()==Actor.Role.ADMIN && capabilities.has(actor.accountId(),"PRIVACY")).isPresent();
    }
}
