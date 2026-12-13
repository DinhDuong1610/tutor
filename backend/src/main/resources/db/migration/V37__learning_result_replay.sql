-- Durable completion survives outbox retention; existing application remains compatible.
ALTER TABLE tutorbridge.lesson_log_heads ADD COLUMN result_replayed boolean NOT NULL DEFAULT false;
ALTER TABLE tutorbridge.lesson_log_heads ADD COLUMN result_event_at timestamptz;
CREATE INDEX learning_results_to_replay ON tutorbridge.lesson_log_heads(session_id) WHERE NOT result_replayed;
