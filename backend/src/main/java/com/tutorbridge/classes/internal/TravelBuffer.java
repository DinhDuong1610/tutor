package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.internal.MatchingSchedule.Interval;
import java.time.Instant;

/** INV-39: pairwise travel time is the larger applicable minimum, never a sum of two buffers. */
final class TravelBuffer {
    private TravelBuffer() {}

    record Slot(Instant start, Instant end, String mode, String ward, int buffer) {}

    static boolean conflicts(Slot left, Slot right) {
        Interval blocked = occupied(left, right.mode(), right.ward(), right.buffer());
        return right.start().isBefore(blocked.end()) && blocked.start().isBefore(right.end());
    }

    static Interval occupied(Slot existing, String mode, String ward, int buffer) {
        boolean sameWard = "IN_PERSON".equals(existing.mode()) && "IN_PERSON".equals(mode)
                && ward != null && ward.equals(existing.ward());
        int minutes = sameWard ? 0 : Math.max("IN_PERSON".equals(existing.mode()) ? existing.buffer() : 0,
                "IN_PERSON".equals(mode) ? buffer : 0);
        return new Interval(existing.start().minusSeconds(minutes * 60L), existing.end().plusSeconds(minutes * 60L));
    }
}
