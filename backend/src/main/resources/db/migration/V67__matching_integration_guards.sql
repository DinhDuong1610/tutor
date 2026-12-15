-- M13: validate newly confirmed wards against the application's active catalog.
-- The catalog setting is transaction-local, never relied upon across pooled connections.
SET search_path = tutorbridge, public;
CREATE OR REPLACE FUNCTION require_need_ward() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.confirmed_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.confirmed_at IS NULL)
       AND NEW.teaching_mode IN ('IN_PERSON','BOTH')
       AND NOT EXISTS (SELECT 1 FROM admin_divisions WHERE code=NEW.ward_code AND level='WARD'
           AND catalog_version=current_setting('tutorbridge.division_catalog',true)) THEN
        RAISE EXCEPTION 'in-person need requires an active catalog ward' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION require_need_ward() FROM PUBLIC;
