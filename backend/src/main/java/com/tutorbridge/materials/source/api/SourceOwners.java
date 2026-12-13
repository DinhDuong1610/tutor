package com.tutorbridge.materials.source.api;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Current source metadata only; callers must enforce permissions. */
public interface SourceOwners {
    record Owner(UUID sourceVersionId, UUID sourceId, UUID ownerAccountId, String status, UUID classId, String title) {}

    /** At most 200 IDs (including duplicates); missing IDs are omitted, revoked/deleted rows retained. */
    Map<UUID, Owner> of(Collection<UUID> sourceVersionIds);

    /**
     * Requires the caller's transaction; locks the version then its source owner row until completion.
     * Callers acquire any class lock first and lock multiple versions in stable UUID order.
     * Missing versions return empty; status is the current material version state.
     */
    Optional<Owner> lock(UUID sourceVersionId);
}
