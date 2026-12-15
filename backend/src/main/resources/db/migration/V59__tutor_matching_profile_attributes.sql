-- CR-017 M2; additive defaults preserve pre-CR online profiles.
SET search_path=tutorbridge,public;
ALTER TABLE tutor_profiles
 ADD COLUMN teaching_mode text NOT NULL DEFAULT 'ONLINE' CHECK(teaching_mode IN ('ONLINE','IN_PERSON','BOTH')),
 ADD COLUMN base_ward_code text CHECK(base_ward_code ~ '^[0-9]{5}$'),
 ADD COLUMN teaching_area_kind text CHECK(teaching_area_kind IN ('RADIUS','LIST')),
 ADD COLUMN radius_km integer CHECK(radius_km BETWEEN 1 AND 30),
 ADD COLUMN teaching_division_codes text[] NOT NULL DEFAULT '{}',
 ADD COLUMN travel_buffer_minutes integer NOT NULL DEFAULT 30 CHECK(travel_buffer_minutes BETWEEN 0 AND 120),
 ADD COLUMN gender_self_declared text CHECK(gender_self_declared IN ('FEMALE','MALE')),
 ADD COLUMN learning_goals_taught text[] NOT NULL DEFAULT '{}' CHECK(learning_goals_taught <@ ARRAY['FOUNDATION','CONSOLIDATE','ADVANCED','GIFTED_EXAM','GRADE10_ENTRANCE']::text[]),
 ADD COLUMN curricula text[] NOT NULL DEFAULT '{}' CHECK(curricula <@ ARRAY['KET_NOI_TRI_THUC','CHAN_TROI_SANG_TAO','CANH_DIEU','INTERNATIONAL']::text[]),
 ADD COLUMN teaching_styles text[] NOT NULL DEFAULT '{}' CHECK(teaching_styles <@ ARRAY['PATIENT_EXPLAINING','PRACTICE_FOCUSED','ENCOURAGING','STRUCTURED_STRICT','INTERACTIVE']::text[]),
 ADD COLUMN online_tools text[] NOT NULL DEFAULT '{}' CHECK(online_tools <@ ARRAY['DRAWING_TABLET','CAMERA','WHITEBOARD_APP','SCREEN_SHARING']::text[]),
 ADD COLUMN available_until date,
 ADD COLUMN max_active_classes integer CHECK(max_active_classes BETWEEN 1 AND 20),
 ADD COLUMN occupation text CHECK(occupation IN ('UNIVERSITY_STUDENT','SCHOOL_TEACHER','RETIRED_TEACHER','OTHER')),
 ADD COLUMN verification_profile_id uuid REFERENCES tutor_profiles;
-- Inherited verification is a reference to a decision on unchanged professional claims, never a new decision.
CREATE FUNCTION guard_tutor_matching_attributes() RETURNS trigger LANGUAGE plpgsql SET search_path=tutorbridge,pg_temp AS $$
DECLARE source tutor_profiles%ROWTYPE;
BEGIN
 IF NEW.status IN ('PENDING','APPROVED') AND NEW.teaching_mode IN ('IN_PERSON','BOTH') AND
    (NEW.base_ward_code IS NULL OR NEW.teaching_area_kind IS NULL) THEN
  RAISE EXCEPTION 'in-person profiles require a base ward and teaching area' USING ERRCODE='23514';
 END IF;
 IF NEW.teaching_area_kind='RADIUS' AND NEW.radius_km IS NULL OR
    NEW.teaching_area_kind='LIST' AND cardinality(NEW.teaching_division_codes)=0 THEN
  RAISE EXCEPTION 'incomplete teaching area' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.teaching_division_codes) c WHERE c !~ '^([0-9]{2}|[0-9]{5})$') OR
    cardinality(NEW.teaching_division_codes)>50 THEN
  RAISE EXCEPTION 'invalid division codes' USING ERRCODE='23514';
 END IF;
 IF NEW.verification_profile_id IS NOT NULL THEN
  SELECT * INTO source FROM tutor_profiles WHERE id=NEW.verification_profile_id;
  IF source.id IS NULL OR source.id=NEW.id OR source.tutor_id<>NEW.tutor_id OR source.version>=NEW.version
     OR source.status<>'APPROVED' OR
     (source.description,source.experience_months,source.subject,source.learning_goals_taught,source.curricula,
      source.teaching_styles,source.online_tools,source.occupation) IS DISTINCT FROM
     (NEW.description,NEW.experience_months,NEW.subject,NEW.learning_goals_taught,NEW.curricula,
      NEW.teaching_styles,NEW.online_tools,NEW.occupation) THEN
   RAISE EXCEPTION 'inherited verification requires unchanged professional claims' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tutor_matching_attributes_guard BEFORE INSERT OR UPDATE ON tutor_profiles
 FOR EACH ROW EXECUTE FUNCTION guard_tutor_matching_attributes();
