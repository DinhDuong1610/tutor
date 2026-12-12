package com.tutorbridge.materials.access.api;

import java.util.List;
import java.util.UUID;

/**
 * Plan versions hit by revoking a material version (TX09, {@code RevocationResult.affectedPlanVersionIds}).
 * {@code materials.access} declares this port and calls it inside the revocation transaction;
 * {@code materials.planning} implements it (S2), so access never depends on planning.
 */
public interface RevocationImpact {

    /**
     * Marks every plan version that cites the material version as affected (blocks new publication from
     * it) and returns their ids, sorted. Runs in the caller's transaction; an empty list when none cites it.
     */
    List<UUID> markAffected(UUID materialVersionId);
}
