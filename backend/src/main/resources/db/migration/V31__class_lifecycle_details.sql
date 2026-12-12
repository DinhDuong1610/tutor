ALTER TABLE tutorbridge.lesson_sessions ADD COLUMN cancellation_reason varchar(500);
ALTER TABLE tutorbridge.class_end_records ADD COLUMN cancelled_future_sessions integer NOT NULL DEFAULT 0
    CHECK (cancelled_future_sessions >= 0);
