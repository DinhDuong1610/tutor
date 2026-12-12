-- Learning owns revisions and the participation outcome; schedule state remains owned by classes.
SET search_path=tutorbridge,public;
ALTER TABLE lesson_log_versions ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0);
ALTER TABLE lesson_log_versions ADD COLUMN publication_student_id uuid REFERENCES students;
-- Durable dedupe survives outbox retention; a log belongs to one student's owning parent.
ALTER TABLE lesson_log_versions ADD COLUMN reminder_recipient_id uuid REFERENCES accounts;
ALTER TABLE lesson_log_versions ADD COLUMN reminded_at timestamptz;
ALTER TABLE lesson_log_versions ADD CONSTRAINT reminder_metadata_complete
    CHECK ((reminder_recipient_id IS NULL) = (reminded_at IS NULL));
ALTER TABLE lesson_log_heads ADD COLUMN result_state text NOT NULL DEFAULT 'AWAITING_TUTOR'
    CHECK (result_state IN ('AWAITING_TUTOR','AWAITING_PARENT','COMPLETED','ABSENT','DISPUTED'));
ALTER TABLE attendance_decisions ADD COLUMN result_state text
    CHECK (result_state IN ('AWAITING_PARENT','COMPLETED','ABSENT','DISPUTED'));
UPDATE lesson_log_versions v SET publication_student_id=c.student_id
    FROM classes c WHERE c.id=v.class_id AND v.status='PUBLISHED';
UPDATE attendance_decisions d SET result_state=CASE
    WHEN d.decision='DISPUTE' THEN 'DISPUTED'
    WHEN v.reported_attendance='PRESENT' THEN 'COMPLETED' ELSE 'ABSENT' END
    FROM lesson_log_versions v WHERE v.id=d.log_version_id;
UPDATE lesson_log_heads h SET result_state=CASE
    WHEN h.current_published_version_id IS NULL THEN 'AWAITING_TUTOR'
    ELSE coalesce((SELECT d.result_state FROM attendance_decisions d
                   WHERE d.log_version_id=h.current_published_version_id ORDER BY d.decision_revision DESC LIMIT 1),
                  (SELECT CASE WHEN v.disputed THEN 'DISPUTED'
                       WHEN v.parent_attendance_confirmed_at IS NOT NULL THEN
                           CASE WHEN v.reported_attendance='PRESENT' THEN 'COMPLETED' ELSE 'ABSENT' END
                       ELSE 'AWAITING_PARENT' END
                   FROM lesson_log_versions v WHERE v.id=h.current_published_version_id)) END;
CREATE INDEX lesson_logs_pending_reminder ON lesson_log_versions(published_at, session_id) WHERE status='PUBLISHED';
