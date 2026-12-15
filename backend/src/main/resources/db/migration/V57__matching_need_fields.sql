SET search_path = tutorbridge, public;
ALTER TABLE need_versions
    ADD COLUMN teaching_mode text NOT NULL DEFAULT 'ONLINE' CHECK (teaching_mode IN ('ONLINE','IN_PERSON','BOTH')),
    ADD COLUMN ward_code text REFERENCES admin_divisions(code),
    ADD COLUMN learning_goals text[] NOT NULL DEFAULT '{}' CHECK (cardinality(learning_goals) <= 3 AND learning_goals <@ ARRAY['FOUNDATION','CONSOLIDATE','ADVANCED','GIFTED_EXAM','GRADE10_ENTRANCE']::text[]),
    ADD COLUMN curriculum text CHECK (curriculum IN ('KET_NOI_TRI_THUC','CHAN_TROI_SANG_TAO','CANH_DIEU','INTERNATIONAL')),
    ADD COLUMN teaching_styles text[] NOT NULL DEFAULT '{}' CHECK (cardinality(teaching_styles) <= 3 AND teaching_styles <@ ARRAY['PATIENT_EXPLAINING','PRACTICE_FOCUSED','ENCOURAGING','STRUCTURED_STRICT','INTERACTIVE']::text[]),
    ADD COLUMN tutor_gender_required text CHECK (tutor_gender_required IN ('FEMALE','MALE')),
    ADD COLUMN criminal_record_required boolean NOT NULL DEFAULT false;
-- Constrain new confirmations without rewriting historical confirmed versions.
CREATE FUNCTION require_need_ward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.confirmed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.confirmed_at IS NULL)
       AND NEW.teaching_mode IN ('IN_PERSON','BOTH')
       AND NOT EXISTS (SELECT 1 FROM admin_divisions WHERE code=NEW.ward_code AND level='WARD') THEN
        RAISE EXCEPTION 'in-person need requires a ward' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER need_ward_at_confirmation BEFORE INSERT OR UPDATE ON need_versions
    FOR EACH ROW EXECUTE FUNCTION require_need_ward();
REVOKE ALL ON FUNCTION require_need_ward() FROM PUBLIC;
