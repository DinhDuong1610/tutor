SET search_path=tutorbridge,public;

-- Expand only: old writers may omit this deduplication marker.
ALTER TABLE privacy_minimal_holds ADD COLUMN review_reminded_at timestamptz;
CREATE INDEX privacy_hold_review_idx ON privacy_minimal_holds(review_at,request_id) WHERE released_at IS NULL;

-- Holds retain class/session/log/support data only; they never prevent derivative scrubbing.
CREATE OR REPLACE FUNCTION privacy_plan_erasable(p_plan uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=tutorbridge,pg_temp AS $$
 SELECT EXISTS (
   SELECT 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
   WHERE t.store='DERIVATIVES' AND t.state='RUNNING' AND r.state='PURGING'
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND (EXISTS(SELECT 1 FROM plan_dependencies d JOIN privacy_request_sources s
     ON s.source_version_id=d.material_version_id JOIN material_versions v ON v.id=s.source_version_id
     WHERE s.request_id=r.id AND d.plan_version_id=p_plan AND v.state IN ('REVOKED','DELETED'))
    OR (r.scope='ACCOUNT' AND EXISTS(SELECT 1 FROM plan_versions v JOIN privacy_request_classes c ON c.class_id=v.class_id
     WHERE c.request_id=r.id AND v.id=p_plan))))
$$;
REVOKE ALL ON FUNCTION privacy_plan_erasable(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION privacy_scrub_plans(p_request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=tutorbridge,pg_temp AS $$
DECLARE p uuid; total integer:=0;
BEGIN
 PERFORM 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
 WHERE r.id=p_request AND r.state='PURGING' AND t.store='DERIVATIVES' AND t.state='RUNNING'
   AND t.lease_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=r.deletion_ledger_id AND e.state='CONFIRMED')
   FOR UPDATE OF r,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'active erasure lease required' USING ERRCODE='23514'; END IF;
 FOR p IN SELECT v.id FROM plan_versions v
 WHERE EXISTS(SELECT 1 FROM plan_dependencies d JOIN privacy_request_sources s ON s.source_version_id=d.material_version_id
   WHERE s.request_id=p_request AND d.plan_version_id=v.id)
 OR EXISTS(SELECT 1 FROM privacy_requests r JOIN privacy_request_classes c ON c.request_id=r.id
   WHERE r.id=p_request AND r.scope='ACCOUNT' AND c.class_id=v.class_id)
 ORDER BY v.id FOR UPDATE LOOP
   IF NOT privacy_plan_erasable(p) THEN RAISE EXCEPTION 'source not blocked' USING ERRCODE='23514'; END IF;
   IF EXISTS(SELECT 1 FROM assignment_versions WHERE source_plan_version_id=p) THEN
     RAISE EXCEPTION 'legacy P1 derivatives require an erasure adapter' USING ERRCODE='23514'; END IF;
   DELETE FROM answer_releases WHERE plan_version_id=p;
   DELETE FROM private_plan_answers WHERE plan_version_id=p;
   DELETE FROM plan_citations WHERE plan_version_id=p;
   DELETE FROM plan_activities WHERE plan_version_id=p;
   UPDATE plan_versions SET title='[erased]',goal='[erased]',homework='',source_affected=true,revision=revision+1
     WHERE id=p AND (title<>'[erased]' OR goal<>'[erased]' OR homework<>'' OR NOT source_affected);
   total:=total+1;
 END LOOP;
 UPDATE preparation_contexts c SET topic='[erased]' WHERE
   EXISTS(SELECT 1 FROM context_sources cs JOIN privacy_request_sources s ON s.source_version_id=cs.material_version_id
     WHERE s.request_id=p_request AND cs.context_id=c.id)
   OR EXISTS(SELECT 1 FROM privacy_requests r JOIN privacy_request_classes pc ON pc.request_id=r.id
     WHERE r.id=p_request AND r.scope='ACCOUNT' AND pc.class_id=c.class_id);
 UPDATE context_logs l SET summary=null,confirmed_at=null WHERE EXISTS(
   SELECT 1 FROM privacy_requests r JOIN privacy_request_classes pc ON pc.request_id=r.id
   WHERE r.id=p_request AND r.scope='ACCOUNT' AND pc.class_id=l.class_id);
 UPDATE planning_log_projections l SET summary=null,confirmed_at=null,withdrawn_at=statement_timestamp() WHERE EXISTS(
   SELECT 1 FROM privacy_requests r JOIN privacy_request_classes pc ON pc.request_id=r.id
   WHERE r.id=p_request AND r.scope='ACCOUNT' AND pc.class_id=l.class_id);
 INSERT INTO audit_events(id,actor_id,command_id,event_type,object_type,object_id,outcome,trace_id)
 SELECT gen_random_uuid(),r.requester_id,i.command_id,'PRIVACY_APPROVED_CONTENT_SCRUBBED','PRIVACY_REQUEST',r.id,'SCRUBBED',p_request::text
 FROM privacy_requests r JOIN privacy_creation_intents i ON i.id=r.id WHERE r.id=p_request;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION privacy_scrub_plans(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION privacy_scrub_plans(uuid) TO tutorbridge_app;

CREATE OR REPLACE FUNCTION privacy_scrub_class_data(p_request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=tutorbridge,pg_temp AS $$
DECLARE account uuid; total integer;
BEGIN
 SELECT r.subject_id INTO account FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
 WHERE r.id=p_request AND r.scope='ACCOUNT' AND r.state='PURGING' AND t.store='DB_CONTENT'
   AND t.state='RUNNING' AND t.lease_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=r.subject_id AND a.status='DELETED') FOR UPDATE OF r,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'blocked account and active erasure lease required' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT 1 FROM assignments a JOIN privacy_request_classes c ON c.class_id=a.class_id WHERE c.request_id=p_request) THEN
   RAISE EXCEPTION 'legacy P1 learning stores require an erasure adapter' USING ERRCODE='23514';
 END IF;
 UPDATE class_goal_versions SET goal='[erased personal goal]' WHERE class_id IN (SELECT class_id FROM privacy_request_classes WHERE request_id=p_request)
   AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds h WHERE h.request_id=p_request AND h.released_at IS NULL);
 GET DIAGNOSTICS total=ROW_COUNT;
 UPDATE need_versions SET goal='[erased personal goal]' WHERE need_id IN
   (SELECT n.id FROM learning_needs n JOIN students s ON s.id=n.student_id WHERE s.parent_id=account);
 UPDATE class_offers SET goal_snapshot='[erased personal goal]' WHERE tutor_id=account
   OR need_id IN (SELECT n.id FROM learning_needs n JOIN students s ON s.id=n.student_id WHERE s.parent_id=account);
 DELETE FROM availability_windows WHERE calendar_id IN (SELECT id FROM calendars WHERE
   (owner_kind='TUTOR' AND owner_id=account) OR (owner_kind='STUDENT' AND owner_id IN (SELECT id FROM students WHERE parent_id=account)));
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION privacy_scrub_class_data(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION privacy_scrub_class_data(uuid) TO tutorbridge_app;
CREATE OR REPLACE FUNCTION guard_privacy_completion() RETURNS trigger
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
         AND released_at IS NULL AND review_at>statement_timestamp() AND notified_at IS NOT NULL)))
 THEN RAISE EXCEPTION 'all six stores require purge or justified retention evidence' USING ERRCODE='23514'; END IF;
 IF NEW.state='CLOSED' AND (NEW.closed_at IS NULL OR NEW.backup_expires_at IS NULL
 OR NEW.backup_expires_at>NEW.closed_at OR NEW.closed_at>statement_timestamp()
 OR NOT EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=NEW.deletion_ledger_id
   AND e.state='CONFIRMED' AND e.external_receipt IS NOT NULL AND e.exported_at IS NOT NULL))
 THEN RAISE EXCEPTION 'close requires expired backup and durable ledger export evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

