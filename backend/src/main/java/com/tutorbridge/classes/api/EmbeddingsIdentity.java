package com.tutorbridge.classes.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Integration port pending M2's identity.api. No identity table may be read by classes.
 * Reads run inside the caller's transaction: adapters must hold identity rows FOR SHARE until
 * commit and return only ACTIVE accounts/current APPROVED profiles. Empty means ineligible,
 * never an instruction to skip privacy filtering. Identity's adapter belongs in classes.internal.
 */
public interface EmbeddingsIdentity {
    record Profile(UUID profileId, String text, List<String> privateNames) {}

    /** All parent's and all children's names, not just the child of this need. */
    Optional<List<String>> familyNames(UUID studentId);
    Optional<Profile> profile(UUID profileId);
    /** Keyset page ordered by profileId, without any price filter, limit <= 100. */
    List<Profile> profiles(UUID afterProfileId, int limit);
}
