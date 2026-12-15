-- CR-017 M2. Legacy free-text scope remains; old decisions assert no new structured kind.
SET search_path=tutorbridge,public;
ALTER TABLE tutor_verifications
 ADD COLUMN verified_kinds text[] NOT NULL DEFAULT '{}',
 ADD COLUMN criminal_record_issued_on date,
 ADD CONSTRAINT verification_kinds_valid CHECK (
   cardinality(verified_kinds)<=3 AND verified_kinds <@ ARRAY['DEGREE','EXPERIENCE','CRIMINAL_RECORD']::text[]
   AND (NOT ('CRIMINAL_RECORD'=ANY(verified_kinds)) OR criminal_record_issued_on IS NOT NULL)
   AND (cardinality(verified_kinds)=0 OR status='VERIFIED'));

CREATE OR REPLACE FUNCTION guard_verification() RETURNS trigger LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
DECLARE owner uuid; profile_status text;
BEGIN
 -- UC16: only remove the new private metadata of a deleted tutor; preserve the decision/audit fields.
 IF TG_OP='UPDATE' AND NEW.verified_kinds='{}'::text[] AND NEW.criminal_record_issued_on IS NULL
 AND (to_jsonb(NEW)-ARRAY['verified_kinds','criminal_record_issued_on'])
     =(to_jsonb(OLD)-ARRAY['verified_kinds','criminal_record_issued_on'])
 AND EXISTS(SELECT 1 FROM tutor_profiles p JOIN accounts a ON a.id=p.tutor_id
            WHERE p.id=OLD.profile_id AND a.status='DELETED') THEN
  RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' AND NEW.profile_id IS DISTINCT FROM OLD.profile_id THEN
  RAISE EXCEPTION 'a verification stays with its profile version' USING ERRCODE='23514';
 END IF;
 SELECT tutor_id, status INTO owner, profile_status FROM tutor_profiles WHERE id=NEW.profile_id FOR SHARE;
 IF profile_status='RETIRED' THEN
  RAISE EXCEPTION 'the verification of a retired profile version is closed' USING ERRCODE='23514';
 END IF;
 IF NEW.status='VERIFIED' THEN
  IF NEW.reviewed_by IS NULL OR NEW.reviewed_by=owner OR NEW.assigned_to IS DISTINCT FROM NEW.reviewed_by
  OR NEW.reviewed_at IS NULL OR NOT EXISTS(SELECT 1 FROM admin_assignments g JOIN accounts a ON a.id=g.account_id
  WHERE g.account_id=NEW.reviewed_by AND g.capability='VERIFY' AND g.revoked_at IS NULL AND a.role='ADMIN' AND a.status='ACTIVE')
  THEN RAISE EXCEPTION 'verification needs assigned independent reviewer' USING ERRCODE='23514'; END IF;
 END IF; RETURN NEW;
END $$;
