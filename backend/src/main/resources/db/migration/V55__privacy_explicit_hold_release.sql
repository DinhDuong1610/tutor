SET search_path=tutorbridge,public;
ALTER TABLE privacy_minimal_holds ADD COLUMN release_reason text
 CHECK (release_reason IS NULL OR length(trim(release_reason)) BETWEEN 1 AND 2000);
-- Separate name prevents V50/V54 restoring the expiry rule on fresh installs.
CREATE OR REPLACE FUNCTION guard_privacy_completion_fk15() RETURNS trigger
LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 -- Revalidate retention when entering completion, not when updating an already closed request.
 IF (TG_OP='INSERT' OR NEW.state IS DISTINCT FROM OLD.state)
 AND NEW.state IN ('ACTIVE_STORES_PURGED','CLOSED') AND (
   (SELECT count(*) FROM privacy_store_tasks WHERE request_id=NEW.id
     AND state IN ('SUCCEEDED','HELD_MINIMAL')
     AND completed_at IS NOT NULL AND evidence_ref IS NOT NULL AND length(trim(evidence_ref))>0)<>6
   OR EXISTS(SELECT 1 FROM privacy_store_tasks WHERE request_id=NEW.id AND state='HELD_MINIMAL' AND store<>'DB_CONTENT')
   OR (EXISTS(SELECT 1 FROM privacy_store_tasks WHERE request_id=NEW.id AND state='HELD_MINIMAL')
       AND NOT EXISTS(SELECT 1 FROM privacy_request_classes WHERE request_id=NEW.id))
   OR (EXISTS(SELECT 1 FROM privacy_store_tasks WHERE request_id=NEW.id AND state='HELD_MINIMAL')
       AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds WHERE request_id=NEW.id
         AND released_at IS NULL AND notified_at IS NOT NULL)))
 THEN RAISE EXCEPTION 'all six stores require purge or justified retention evidence' USING ERRCODE='23514'; END IF;
 IF NEW.state='CLOSED' AND (NEW.closed_at IS NULL OR NEW.backup_expires_at IS NULL
 OR NEW.backup_expires_at>NEW.closed_at OR NEW.closed_at>statement_timestamp()
 OR NOT EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=NEW.deletion_ledger_id
   AND e.state='CONFIRMED' AND e.external_receipt IS NOT NULL AND e.exported_at IS NOT NULL))
 THEN RAISE EXCEPTION 'close requires expired backup and durable ledger export evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;


DROP TRIGGER privacy_completion ON privacy_requests;
CREATE TRIGGER privacy_completion BEFORE INSERT OR UPDATE ON privacy_requests
 FOR EACH ROW EXECUTE FUNCTION guard_privacy_completion_fk15();
