-- Existing results need authoritative learning events; do not guess them from schedule state.
ALTER TABLE tutorbridge.lesson_sessions ADD COLUMN result_state text
    CHECK (result_state IN ('UPCOMING','AWAITING_TUTOR','AWAITING_PARENT','DISPUTED','COMPLETED','ABSENT','CANCELLED'));
ALTER TABLE tutorbridge.lesson_sessions ADD COLUMN result_occurred_at timestamptz;
ALTER TABLE tutorbridge.lesson_sessions ALTER COLUMN result_state SET DEFAULT 'UPCOMING';
