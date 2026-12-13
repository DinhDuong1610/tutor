package com.tutorbridge.classes.api;

import java.util.List;
import java.util.UUID;

/**
 * Trusted class facts for UC14/AD05. The caller (privacy) must authorize access;
 * this port neither requires an Actor nor filters out locked accounts.
 */
public interface AccountClasses {
    record Counterpart(UUID accountId) {}

    /** Classes in WAITING or ACTIVE, counted once per class across all of a parent's children. */
    int activeClassCount(UUID accountId);

    /** Two distinct parent/tutor accounts share a class, including an ended class's history. */
    boolean shareClass(UUID accountA, UUID accountB);

    /**
     * Distinct other parent/tutor accounts in WAITING/ACTIVE classes, ordered by PostgreSQL UUID order.
     * Null afterId starts the scan; otherwise it is exclusive. Limit is clamped to 1..200.
     * The last returned accountId is the next page's afterId; an empty page ends the scan.
     */
    List<Counterpart> counterparts(UUID accountId, UUID afterId, int limit);
}
