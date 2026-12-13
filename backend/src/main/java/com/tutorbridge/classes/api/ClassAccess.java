package com.tutorbridge.classes.api;

import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.util.UUID;

/** Current class scope. Locks join the caller's transaction and always take class before session. */
public interface ClassAccess {
    record ClassInfo(UUID classId, UUID studentId, UUID tutorId, String status, long revision, Instant readUntil) {}
    record SessionInfo(UUID sessionId, ClassInfo classroom, Instant plannedStart, Instant plannedEnd,
            String scheduleState, long revision) {}

    /** Trusted learning maintenance only; bounded keyset scan. */
    java.util.List<UUID> overdueSessions(Instant now, UUID after, int limit);
    /** Locks class then session for trusted result maintenance; does not grant HTTP access. */
    SessionInfo lockResultSession(UUID sessionId);

    ClassInfo readClass(Actor actor, UUID classId);
    /** Locks the class row for the caller's transaction (e.g. TX07 counts versions under it). */
    ClassInfo lockClass(Actor actor, UUID classId);
    SessionInfo readSession(Actor actor, UUID sessionId);
    SessionInfo lockSession(Actor actor, UUID sessionId);
}
