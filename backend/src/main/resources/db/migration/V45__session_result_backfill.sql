-- Fill result_state on schedule rows that predate V30 (S4 coordination note, S0 13/12/2026).
-- Rows with a learning head take the head's own result: the authoritative source, not schedule state.
-- result_occurred_at stays NULL so the learning replay (K13) still overwrites them.
UPDATE tutorbridge.lesson_sessions s
   SET result_state = h.result_state
  FROM tutorbridge.lesson_log_heads h
 WHERE h.session_id = s.id AND s.result_state IS NULL;

-- No head: nothing was logged. Cancelled stays cancelled; ended sessions wait for the tutor
-- (what the overdue job emits); future ones are upcoming.
UPDATE tutorbridge.lesson_sessions
   SET result_state = CASE
         WHEN state = 'CANCELLED' THEN 'CANCELLED'
         WHEN upper(during) <= now() THEN 'AWAITING_TUTOR'
         ELSE 'UPCOMING' END
 WHERE result_state IS NULL;

ALTER TABLE tutorbridge.lesson_sessions ALTER COLUMN result_state SET NOT NULL;
