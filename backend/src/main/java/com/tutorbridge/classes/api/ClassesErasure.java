package com.tutorbridge.classes.api;

import java.util.Optional;
import java.util.UUID;

/** Trusted UC16 preparation facts. Callers authorize operations; locked accounts remain represented. */
public interface ClassesErasure {
    java.util.List<UUID> accountClasses(UUID accountId, UUID after, int limit);
    /** Ends an authorized erasure subject's class, including after restore has blocked its account. */
    void endForErasure(UUID classId, UUID accountId, UUID commandId, java.time.Instant now);
    void purgePersonalData(UUID requestId);
    /** Locks session/request rows, then all booking resources in global hash order. Class rows come first. */
    void prepareEnd(java.util.List<UUID> classIds);
    record Scope(UUID classId, UUID studentId, UUID tutorId, UUID parentId, String status, long revision) {
        public boolean containsAccount(UUID id) { return id.equals(tutorId) || id.equals(parentId); }
    }
    Optional<Scope> scope(UUID classId);
    /** Joins the caller's transaction; acquire before any source/account/erasure task lock. */
    Optional<Scope> lock(UUID classId);
}
