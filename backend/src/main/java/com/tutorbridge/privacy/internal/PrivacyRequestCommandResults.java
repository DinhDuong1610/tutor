package com.tutorbridge.privacy.internal;
import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
@Component
class PrivacyRequestCommandResults implements CommandResults {
    private final PrivacyRequestsRepository requests;
    private final com.tutorbridge.identity.api.IdentityErasure identity;
    PrivacyRequestCommandResults(PrivacyRequestsRepository requests,com.tutorbridge.identity.api.IdentityErasure identity) {
        this.requests=requests; this.identity=identity;
    }
    @Override public Set<String> resultTypes() { return Set.of("PRIVACY_REQUEST"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        return identity.status(actor.accountId()).equals("ACTIVE")
                && requests.find(id).filter(r -> r.requesterId().equals(actor.accountId())).isPresent();
    }
}
