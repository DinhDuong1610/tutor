-- CR-017 M12. Keep agreement snapshots immutable except for removal under a leased UC16 purge.
SET search_path=tutorbridge,public;

CREATE FUNCTION privacy_matching_account_leased(p_account uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=tutorbridge,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
   JOIN accounts a ON a.id=r.subject_id
   WHERE r.scope='ACCOUNT' AND r.subject_id=p_account AND a.status='DELETED'
     AND r.state='PURGING' AND t.store='DB_CONTENT' AND t.state='RUNNING'
     AND t.lease_until>statement_timestamp()
     AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
     AND EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=r.deletion_ledger_id AND e.state='CONFIRMED'));
$$;
REVOKE ALL ON FUNCTION privacy_matching_account_leased(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION protect_offer_terms() RETURNS trigger
LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 IF current_user='tutorbridge_migrator' THEN
 IF ((NEW.goal_snapshot='[erased personal goal]'
          AND (to_jsonb(NEW)-'goal_snapshot')=(to_jsonb(OLD)-'goal_snapshot'))
     OR (NEW.ward_code IS NULL AND (to_jsonb(NEW)-'ward_code')=(to_jsonb(OLD)-'ward_code')))
   AND (privacy_matching_account_leased(OLD.tutor_id) OR EXISTS(
     SELECT 1 FROM learning_needs n JOIN students s ON s.id=n.student_id
     WHERE n.id=OLD.need_id AND privacy_matching_account_leased(s.parent_id)))
 THEN RETURN NEW; END IF;
 END IF;
 IF (to_jsonb(NEW)-ARRAY['revision','state','concluded_at','reason_code']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['revision','state','concluded_at','reason_code']) THEN
   RAISE EXCEPTION 'offer terms immutable; send a new proposal' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION protect_class_location() RETURNS trigger
LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 IF current_user='tutorbridge_migrator' THEN
 IF NEW.ward_code IS NULL
   AND (to_jsonb(NEW)-'ward_code')=(to_jsonb(OLD)-'ward_code')
   AND (privacy_matching_account_leased(OLD.tutor_id) OR EXISTS(
     SELECT 1 FROM students s WHERE s.id=OLD.student_id AND privacy_matching_account_leased(s.parent_id)))
 THEN RETURN NEW; END IF;
 END IF;
 IF (NEW.teaching_mode,NEW.ward_code) IS DISTINCT FROM (OLD.teaching_mode,OLD.ward_code) THEN
   RAISE EXCEPTION 'class location is an agreed snapshot' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION privacy_scrub_matching_data(p_request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=tutorbridge,pg_temp AS $$
DECLARE account uuid; needs uuid[]; versions uuid[]; profiles uuid[]; total integer;
BEGIN
 SELECT r.subject_id INTO account FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
 WHERE r.id=p_request AND r.scope='ACCOUNT' AND r.state='PURGING' AND t.store='DB_CONTENT'
   AND t.state='RUNNING' AND t.lease_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=r.deletion_ledger_id AND e.state='CONFIRMED')
   AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=r.subject_id AND a.status='DELETED') FOR UPDATE OF r,t;
 IF NOT FOUND THEN RAISE EXCEPTION 'blocked account and active erasure lease required' USING ERRCODE='23514'; END IF;

 -- Serialize with EmbeddingService.scanPage: a scan that saw an active account must finish
 -- enqueueing before this purge deletes its tasks. Workers remain fenced by the task row locks.
 PERFORM pg_advisory_xact_lock(170062);

 SELECT coalesce(array_agg(n.id),'{}'::uuid[]) INTO needs FROM learning_needs n
 JOIN students s ON s.id=n.student_id WHERE s.parent_id=account;
 SELECT coalesce(array_agg(id),'{}'::uuid[]) INTO versions FROM need_versions WHERE need_id=ANY(needs);
 SELECT coalesce(array_agg(id),'{}'::uuid[]) INTO profiles FROM tutor_profiles WHERE tutor_id=account;
 -- A minimal hold preserves class records, not location/preferences/vectors or interaction history.
 UPDATE need_versions SET teaching_mode='ONLINE',ward_code=NULL,learning_goals='{}',curriculum=NULL,
   teaching_styles='{}',tutor_gender_required=NULL,criminal_record_required=false WHERE id=ANY(versions);
 GET DIAGNOSTICS total=ROW_COUNT;
 UPDATE class_offers SET ward_code=NULL WHERE ward_code IS NOT NULL AND (tutor_id=account OR need_id=ANY(needs));
 UPDATE classes SET ward_code=NULL WHERE ward_code IS NOT NULL AND
   (tutor_id=account OR student_id IN (SELECT id FROM students WHERE parent_id=account));
 -- Delete queue rows before vectors: an in-flight completion must finish before its task can be removed.
 DELETE FROM embedding_tasks WHERE (subject_kind='NEED_VERSION' AND subject_id=ANY(versions))
   OR (subject_kind='TUTOR_PROFILE' AND subject_id=ANY(profiles));
 DELETE FROM need_version_embeddings WHERE need_version_id=ANY(versions);
 DELETE FROM tutor_profile_embeddings WHERE profile_id=ANY(profiles);
 DELETE FROM need_hidden_tutors WHERE need_id=ANY(needs) OR tutor_id=account;
 DELETE FROM matching_events WHERE tutor_id=account OR run_id IN
   (SELECT id FROM matching_runs WHERE need_version_id=ANY(versions));
 UPDATE matching_candidates SET m=NULL,v=NULL,d=NULL,distance_km=NULL,reason_items=NULL,
   history='NONE',response_time_hours=NULL WHERE tutor_id=account OR run_id IN
   (SELECT id FROM matching_runs WHERE need_version_id=ANY(versions));
 DELETE FROM tutor_calendar_confirmations WHERE calendar_id IN
   (SELECT id FROM calendars WHERE owner_kind='TUTOR' AND owner_id=account);
 UPDATE calendars SET confirmed_at=NULL WHERE (owner_kind='TUTOR' AND owner_id=account)
   OR (owner_kind='STUDENT' AND owner_id IN (SELECT id FROM students WHERE parent_id=account));
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION privacy_scrub_matching_data(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION privacy_scrub_matching_data(uuid) TO tutorbridge_app;
