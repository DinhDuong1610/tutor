package com.tutorbridge.identity.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Account state for the admin account view and lock, unlock (UC14 AD05, owned by privacy). The caller
 * checks who may act (DECISIONS "S0 vòng 4"); this port only reads and changes the account row.
 * Methods that change state join the caller's transaction.
 */
public interface AccountStatus {

    record View(UUID accountId, String role, String status, long revision) {}

    Optional<View> view(UUID accountId);

    /**
     * ACTIVE to LOCKED when {@code expectedRevision} is current, and revokes every live session of the
     * account. Returns the new view; empty when the account is missing; throws a 412 ApiException on a
     * stale revision and a 409 one when the account is not ACTIVE.
     */
    Optional<View> lock(UUID accountId, long expectedRevision);

    /** LOCKED to ACTIVE under the same rules; sessions stay revoked (the user signs in again). */
    Optional<View> unlock(UUID accountId, long expectedRevision);
}
