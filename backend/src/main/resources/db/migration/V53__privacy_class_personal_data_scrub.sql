SET search_path=tutorbridge,public;

-- Original agreement metadata stays intact. The only exception is removal of personal goal text
-- from the erasure subject's snapshots; the application still cannot edit an agreed offer.
CREATE OR REPLACE FUNCTION protect_offer_terms() RETURNS trigger LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 IF current_user='tutorbridge_migrator' AND NEW.goal_snapshot='[erased personal goal]'
   AND (to_jsonb(NEW)-'goal_snapshot')=(to_jsonb(OLD)-'goal_snapshot')
   AND EXISTS(SELECT 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
     WHERE r.scope='ACCOUNT' AND r.state='PURGING' AND t.store='DB_CONTENT' AND t.state='RUNNING'
       AND t.lease_until>statement_timestamp()
       AND (OLD.tutor_id=r.subject_id OR EXISTS(SELECT 1 FROM learning_needs n JOIN students s ON s.id=n.student_id
         WHERE n.id=OLD.need_id AND s.parent_id=r.subject_id)))
 THEN RETURN NEW; END IF;
 IF (to_jsonb(NEW)-ARRAY['revision','state','concluded_at','reason_code']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['revision','state','concluded_at','reason_code']) THEN
   RAISE EXCEPTION 'offer terms immutable; send a new proposal' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION privacy_scrub_class_data(p_request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=tutorbridge,pg_temp AS $$
DECLARE account uuid; total integer;
BEGIN
 SELECT r.subject_id INTO account FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
 WHERE r.id=p_request AND r.scope='ACCOUNT' AND r.state='PURGING' AND t.store='DB_CONTENT'
   AND t.state='RUNNING' AND t.lease_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds h WHERE h.request_id=r.id AND h.released_at IS NULL)
   AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=r.subject_id AND a.status='DELETED') FOR UPDATE OF r,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'blocked account and active erasure lease required' USING ERRCODE='23514'; END IF;
 UPDATE class_goal_versions SET goal='[erased personal goal]' WHERE class_id IN (SELECT class_id FROM privacy_request_classes WHERE request_id=p_request);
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
