package com.tutorbridge.learning.api;

import java.time.Instant;
import java.util.UUID;

/** UC09 wire data, shared without exposing persistence or another module's tables. */
public final class LessonLogData {

    private LessonLogData() {}

    public enum ReportedAttendance { PRESENT, ABSENT }
    public enum Status { DRAFT, PUBLISHED }
    public enum AttendanceState { NOT_REQUESTED, PENDING, AGREED, DISPUTED }
    public enum Decision { AGREE, DISPUTE }
    public enum ResultState { AWAITING_PARENT, DISPUTED, COMPLETED, ABSENT }

    public record Window(Instant start, Instant end) {}

    public record Input(ReportedAttendance reportedAttendance, Window actualDuring, String taughtContent,
            String professionalFeedback, String nextPlan) {}

    public record Publish(UUID logVersionId, Boolean professionalReviewConfirmed) {}

    public record AttendanceInput(UUID logVersionId, Decision decision, String note) {}

    public record Version(UUID id, UUID classId, UUID sessionId, long version, long headRevision, Status status,
            ReportedAttendance reportedAttendance, Window actualDuring, String taughtContent,
            String professionalFeedback, String nextPlan, Instant publishedAt, AttendanceState attendanceState,
            boolean eligibleForNewAiContext) {}

    public record AttendanceDecision(UUID id, UUID logVersionId, long decisionRevision, Decision decision,
            UUID actorId, String note, Instant decidedAt, ResultState resultState) {}
}
