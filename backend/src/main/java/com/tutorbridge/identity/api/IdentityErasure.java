package com.tutorbridge.identity.api;

import java.util.UUID;

/** Trusted UC16 restore primitive. Does not authorize a deletion request or report data purged. */
public interface IdentityErasure {
    /** Trusted restore scan, including deleted accounts. Does not authorize access. */
    java.util.List<UUID> accountIds(UUID after, int limit);
    /**
     * Reapplies an account tombstone from an independently verified durable ledger, before traffic/jobs resume.
     * Joins the caller's transaction and locks the account; any class coordination must happen first.
     * Missing accounts return false, already deleted accounts stay deleted. Always revokes restored sessions.
     * Does not delete history or personal data; the six-store purge is a separate workflow.
     */
    boolean reapplyAccountBlock(UUID accountId);
}
