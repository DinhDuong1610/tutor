package com.tutorbridge.classes.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Trusted aggregate reads; callers must authorize the class or AUDIT scope first. */
public interface ClassSchedule {
    record Session(UUID sessionId, Instant plannedStart, Instant plannedEnd, String scheduleState, long revision) {}
    record DueCount(String scheduleState, long count) {}

    /** All calendar states, ordered by (plannedStart, id); at most 200 rows. */
    List<Session> page(UUID classId, Instant from, Instant to, UUID afterSessionId, int limit);
    List<DueCount> dueCounts(Instant from, Instant to, Instant asOf);
}
