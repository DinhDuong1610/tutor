SET search_path = tutorbridge, public;

-- A retained store is accounted for, not described as physically purged. Its evidence and current,
-- notified retention decision are mandatory. Expired holds cannot justify a new completion.
CREATE OR REPLACE FUNCTION guard_privacy_completion() RETURNS trigger
LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 IF NEW.state IN ('ACTIVE_STORES_PURGED','CLOSED') AND (
   (SELECT count(*) FROM privacy_store_tasks WHERE request_id=NEW.id
     AND state IN ('SUCCEEDED','HELD_MINIMAL')
     AND completed_at IS NOT NULL AND evidence_ref IS NOT NULL AND length(trim(evidence_ref))>0)<>6
   OR (EXISTS(SELECT 1 FROM privacy_store_tasks WHERE request_id=NEW.id AND state='HELD_MINIMAL')
       AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds WHERE request_id=NEW.id
         AND released_at IS NULL AND review_at>statement_timestamp() AND notified_at IS NOT NULL)))
 THEN RAISE EXCEPTION 'all six stores require purge or justified retention evidence' USING ERRCODE='23514'; END IF;
 IF NEW.state='CLOSED' AND (NEW.closed_at IS NULL OR NEW.backup_expires_at IS NULL
 OR NEW.backup_expires_at>NEW.closed_at OR NEW.closed_at>statement_timestamp()
 OR NOT EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=NEW.deletion_ledger_id
   AND e.state='CONFIRMED' AND e.external_receipt IS NOT NULL AND e.exported_at IS NOT NULL))
 THEN RAISE EXCEPTION 'close requires expired backup and durable ledger export evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE INDEX privacy_pending_work_idx ON privacy_requests(requested_at,id) WHERE state<>'CLOSED';
CREATE INDEX privacy_subject_requests_idx ON privacy_requests(scope,subject_id,requested_at,id);
CREATE INDEX support_accounts_assigned_page_idx ON support_cases(assignee_id,id)
 WHERE state IN ('NEW','IN_PROGRESS','WAITING_INFO');
