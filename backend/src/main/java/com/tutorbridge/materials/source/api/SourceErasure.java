package com.tutorbridge.materials.source.api;

import java.util.Optional;
import java.util.UUID;

/** Trusted UC16 restore gate; callers verify a durable ledger before invoking it in isolation. */
public interface SourceErasure {
    java.util.List<UUID> ownedVersions(UUID accountId, UUID after, int limit);
    /** Trusted restore scan, including revoked and deleted versions. */
    java.util.List<UUID> versionIds(UUID after, int limit);
    record Block(UUID versionId, long epoch, String state) {}
    /**
     * Reapplies the source tombstone and minimum ledger epoch in the caller's transaction.
     * Any class locks must be acquired first; multiple versions must be processed in stable UUID order.
     * DELETED stays DELETED. An active snapshot gets a fresh epoch, repeated blocks are idempotent.
     * Does not erase bytes/derivatives or certify any store as purged.
     */
    Optional<Block> reapplySourceBlock(UUID sourceVersionId, long minimumEpoch);
}
