SET search_path=tutorbridge,public;

CREATE INDEX attendance_decisions_history ON attendance_decisions(log_version_id,decided_at DESC,id DESC);
