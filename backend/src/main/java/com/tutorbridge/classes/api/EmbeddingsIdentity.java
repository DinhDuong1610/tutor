package com.tutorbridge.classes.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Integration port pending M2's identity.api. No identity table may be read by classes.
 * Reads return only ACTIVE accounts/current APPROVED profiles. Approved professional content is
 * immutable; store rechecks the current profile and hash. Empty means ineligible,
 * never an instruction to skip privacy filtering. Identity's adapter belongs in classes.internal.
 */
public interface EmbeddingsIdentity {
    record Profile(UUID profileId, String text, List<String> privateNames, UUID tutorId,
            List<String> learningGoalsTaught, List<String> curricula, List<String> teachingStyles) {
        public Profile(UUID profileId, String text, List<String> privateNames) { this(profileId,text,privateNames,profileId,List.of(),List.of(),List.of()); }
    }

    /** All parent's and all children's names, not just the child of this need. */
    Optional<List<String>> familyNames(UUID studentId);
    Optional<Profile> profile(UUID profileId);
    /** Keyset page ordered by tutorId, without any price filter, limit <= 100. */
    List<Profile> profiles(UUID afterTutorId, int limit);
}
