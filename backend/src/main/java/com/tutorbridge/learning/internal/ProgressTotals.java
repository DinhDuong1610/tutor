package com.tutorbridge.learning.internal;

import java.time.Instant;

/** TX29 counts one effective schedule row, including the original and any makeup separately. */
final class ProgressTotals {
    record Counts(long completed, long absent, long cancelled, long awaitingTutor,
            long awaitingParent, long disputed) {}
    record Ratio(long numerator, long denominator, Double value, String status) {}

    private long completed;
    private long absent;
    private long cancelled;
    private long awaitingTutor;
    private long awaitingParent;
    private long disputed;
    private long notYetDue;

    /** result is derived from the current published version and its latest decision, not calendar state. */
    boolean include(Instant start, Instant end, boolean isCancelled, String result,
            Instant from, Instant to, Instant asOf) {
        if (start.isBefore(from) || !start.isBefore(to)) return false;
        if (end.isAfter(asOf)) {
            notYetDue++;
            return true;
        }
        if (isCancelled) cancelled++;
        else if (result == null) awaitingTutor++;
        else switch (result) {
            case "COMPLETED" -> completed++;
            case "ABSENT" -> absent++;
            case "AWAITING_TUTOR" -> awaitingTutor++;
            case "AWAITING_PARENT" -> awaitingParent++;
            case "DISPUTED" -> disputed++;
            default -> throw new IllegalArgumentException("Unknown participation result");
        }
        return true;
    }

    Counts counts() { return new Counts(completed, absent, cancelled, awaitingTutor, awaitingParent, disputed); }
    long notYetDue() { return notYetDue; }
    Ratio ratio() {
        long denominator = completed + absent + cancelled + awaitingTutor + awaitingParent + disputed;
        return new Ratio(completed, denominator, denominator == 0 ? null : (double) completed / denominator,
                denominator == 0 ? "NOT_APPLICABLE" : "AVAILABLE");
    }
}
