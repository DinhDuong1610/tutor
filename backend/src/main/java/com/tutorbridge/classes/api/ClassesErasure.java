package com.tutorbridge.classes.api;

import java.util.Optional;
import java.util.UUID;

/** Trusted UC16 preparation facts. Callers authorize operations; locked accounts remain represented. */
public interface ClassesErasure {
    record Scope(UUID classId, UUID studentId, UUID tutorId, UUID parentId, String status, long revision) {
        public boolean containsAccount(UUID id) { return id.equals(tutorId) || id.equals(parentId); }
    }
    Optional<Scope> scope(UUID classId);
    /** Joins the caller's transaction; acquire before any source/account/erasure task lock. */
    Optional<Scope> lock(UUID classId);
}
