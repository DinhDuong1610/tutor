package com.tutorbridge.materials.source.api;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.Actor;
import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;

/** Source metadata and mutations; locking methods join the caller's transaction. */
public interface SourceVersions {
    record Version(UUID id, UUID ownerId, ClassAccess.ClassInfo classroom, String state, long revision, long epoch) {}
    record File(String mediaType, long sizeBytes, InputStream bytes) {}
    Version owned(Actor actor, UUID id, boolean lock);
    Version lock(Actor actor, UUID id);
    void advance(UUID id, boolean revoke);
    /** Storage I/O outside the caller's transaction; only PDF/plain text, never DOCX. */
    Optional<File> supportFile(UUID id);
}
