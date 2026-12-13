package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandResults;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class SupportAccountCommandResults implements CommandResults {
    private final SupportAccountsService accounts;
    SupportAccountCommandResults(SupportAccountsService accounts) { this.accounts=accounts; }
    @Override public Set<String> resultTypes() { return Set.of("SUPPORT_ACCOUNT"); }
    // A receipt has no caseId. Restrict result metadata until account/class scope can be rechecked.
    @Override public boolean visibleTo(Actor actor, String type, UUID id) { return accounts.manager(actor); }
}
