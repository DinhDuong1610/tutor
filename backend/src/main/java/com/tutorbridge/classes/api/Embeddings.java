package com.tutorbridge.classes.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Spring owns the queue and vectors; the worker receives only the filtered input. */
public interface Embeddings {
    record Claimed(UUID taskId, String kind, long fencingToken, Instant leaseUntil, Instant deadlineAt) {}
    record Input(String subject, UUID subjectId, String text, String contentSha256,
            String configVersion, String model, int dimensions) {}
    record Lease(Instant leaseUntil, Instant deadlineAt) {}

    void enqueueNeed(UUID needVersionId);
    /** UC16 only: joins a leased DB_CONTENT purge; SQL validates the request and blocked subject. */
    void purgeForErasure(UUID requestId);
    List<Claimed> claim(int limit, int leaseSeconds);
    Input input(UUID taskId, long leaseToken);
    void store(UUID taskId, long leaseToken, String sha, String configVersion, List<Double> vector);
    boolean owns(UUID taskId);
    Lease heartbeat(UUID taskId, long leaseToken);
}
