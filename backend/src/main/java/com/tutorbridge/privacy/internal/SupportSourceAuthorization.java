package com.tutorbridge.privacy.internal;

import java.util.UUID;

/** Current source/owner/class metadata check inside the caller's transaction; never opens storage. */
public interface SupportSourceAuthorization {
    boolean mayRead(UUID materialVersionId, UUID approvedBy, UUID relatedClassId);
}
