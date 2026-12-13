package com.tutorbridge.privacy.internal;

import java.util.UUID;

/**
 * Pending adapter to the materials API requested from S0/S1 in S5.md. No production implementation
 * exists yet: original reads fail closed until source ACL checks can be performed through that API.
 * Implementations must check current source/owner/class state without opening storage or doing I/O.
 */
public interface SupportSourceAuthorization {
    boolean mayRead(UUID materialVersionId, UUID approvedBy, UUID relatedClassId);
}
