package com.tutorbridge.platform.api;

import java.time.Instant;
import java.util.UUID;

/** Metadata-only audit reads. The caller must authorize access and audit the read in its transaction. */
public interface AuditLog {
    record Filter(UUID actorId, String objectType, UUID objectId, String eventType, String traceId,
            Instant from, Instant to) {}

    // Free-form reasons and source payloads are deliberately not read from business records.
    record Entry(UUID id, UUID actorId, String eventType, String objectType, UUID objectId,
            String objectVersion, String reason, String outcome, String traceId, Instant createdAt) {}

    /** Newest first, with id as the tie breaker; requires a caller transaction, limit 1..100. */
    Page<Entry> page(Filter filter, Cursor after, int limit);
}
