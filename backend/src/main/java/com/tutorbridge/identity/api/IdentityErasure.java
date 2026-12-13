package com.tutorbridge.identity.api;

import java.util.UUID;

/** Trusted UC16 restore primitive. Does not authorize a deletion request or report data purged. */
public interface IdentityErasure {
    /** Locks the account and consumes a fresh REAUTH challenge belonging to it. */
    boolean consumeReauthentication(UUID accountId, String token);
    /** Current status, including locked/deleted accounts; used for command replay authorization. */
    String status(UUID accountId);
    void lockAccount(UUID accountId);
    java.util.List<UUID> studentIds(UUID parentId);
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
