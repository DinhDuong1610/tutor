SET search_path=tutorbridge,public;

-- K12: approved versions stay immutable for the application role. Only this narrowly scoped
-- SECURITY DEFINER function can scrub an accepted request's blocked content; no caller-set GUC.
CREATE FUNCTION privacy_plan_erasable(p_plan uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path=tutorbridge,pg_temp AS $$
 SELECT EXISTS (
   SELECT 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
   WHERE t.store='DERIVATIVES' AND t.state='RUNNING' AND r.state='PURGING'
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds h WHERE h.request_id=r.id AND h.released_at IS NULL)
   AND (EXISTS(SELECT 1 FROM plan_dependencies d JOIN privacy_request_sources s
     ON s.source_version_id=d.material_version_id JOIN material_versions v ON v.id=s.source_version_id
     WHERE s.request_id=r.id AND d.plan_version_id=p_plan AND v.state IN ('REVOKED','DELETED'))
    OR (r.scope='ACCOUNT' AND EXISTS(SELECT 1 FROM plan_versions v JOIN privacy_request_classes c ON c.class_id=v.class_id
     WHERE c.request_id=r.id AND v.id=p_plan))))
$$;
REVOKE ALL ON FUNCTION privacy_plan_erasable(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION forbid_approved_mutation() RETURNS trigger LANGUAGE plpgsql
SET search_path=tutorbridge,pg_temp AS $$
DECLARE target uuid; st text;
BEGIN
 IF TG_TABLE_NAME='plan_versions' THEN target=OLD.id;
 ELSE target=CASE WHEN TG_OP='DELETE' THEN OLD.plan_version_id ELSE NEW.plan_version_id END;
 END IF;
 IF current_user='tutorbridge_migrator' THEN
 IF privacy_plan_erasable(target) THEN
   IF TG_TABLE_NAME='plan_versions' THEN
     IF TG_OP='UPDATE' AND NEW.title='[erased]' AND NEW.goal='[erased]' AND NEW.homework=''
      AND NEW.source_affected AND NEW.revision=OLD.revision+1
      AND (to_jsonb(NEW)-ARRAY['title','goal','homework','source_affected','revision'])
        =(to_jsonb(OLD)-ARRAY['title','goal','homework','source_affected','revision']) THEN RETURN NEW; END IF;
   ELSIF TG_TABLE_NAME IN ('plan_activities','plan_citations','private_plan_answers') AND TG_OP='DELETE' THEN RETURN OLD;
   END IF;
 END IF;
 END IF;
 IF TG_TABLE_NAME='plan_versions' THEN
   IF OLD.status='APPROVED' THEN RAISE EXCEPTION 'approved version is immutable' USING ERRCODE='23514'; END IF;
 ELSE
   SELECT status INTO st FROM plan_versions WHERE id=target FOR UPDATE;
   IF st='APPROVED' THEN RAISE EXCEPTION 'approved content is immutable' USING ERRCODE='23514'; END IF;
   IF TG_OP='UPDATE' AND OLD.plan_version_id<>NEW.plan_version_id THEN
     RAISE EXCEPTION 'cannot move content' USING ERRCODE='23514'; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;

CREATE FUNCTION privacy_scrub_plans(p_request uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=tutorbridge,pg_temp AS $$
DECLARE p uuid; total integer:=0;
BEGIN
 PERFORM 1 FROM privacy_requests r JOIN privacy_store_tasks t ON t.request_id=r.id
 WHERE r.id=p_request AND r.state='PURGING' AND t.store='DERIVATIVES' AND t.state='RUNNING'
   AND t.lease_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM privacy_creation_intents i WHERE i.id=r.id AND i.completed_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM privacy_ledger_exports e WHERE e.deletion_ledger_id=r.deletion_ledger_id AND e.state='CONFIRMED')
   AND NOT EXISTS(SELECT 1 FROM privacy_minimal_holds h WHERE h.request_id=r.id AND h.released_at IS NULL)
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

-- Ownership cannot be transferred after a freshly authenticated erasure was accepted.
CREATE FUNCTION privacy_guard_source_owner() RETURNS trigger LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
BEGIN
 IF NEW.owner_id IS DISTINCT FROM OLD.owner_id AND EXISTS(
   SELECT 1 FROM privacy_creation_intents i WHERE
     (i.scope='ACCOUNT' AND i.subject_id=OLD.owner_id)
     OR (i.scope='MATERIAL_VERSION' AND EXISTS(SELECT 1 FROM material_versions v WHERE v.material_id=OLD.id AND v.id=i.subject_id)))
 THEN RAISE EXCEPTION 'accepted erasure prevents owner transfer' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER privacy_source_owner BEFORE UPDATE OF owner_id ON materials FOR EACH ROW EXECUTE FUNCTION privacy_guard_source_owner();
