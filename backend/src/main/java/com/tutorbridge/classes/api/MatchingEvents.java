package com.tutorbridge.classes.api;

import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** CR-017 E4/F2. Internal port; reports contain pseudonymous tutor IDs and counts only. */
public interface MatchingEvents {
    record Distribution(UUID tutorId, long displayed, long profileViewed, long offersSent) {}
    /** Keyset page ordered by tutorId, half-open time interval; max 200 rows. */
    List<Distribution> distribution(Instant from, Instant to, UUID afterTutorId, int limit);
    /** Caller supplies the source view event ID so delivery retries cannot inflate the count. */
    void profileViewed(Actor parent, UUID runId, UUID tutorId, UUID eventId);
}
