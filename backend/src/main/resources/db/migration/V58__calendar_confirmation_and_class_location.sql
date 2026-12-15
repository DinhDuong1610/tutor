SET search_path = tutorbridge, public;
ALTER TABLE calendars ADD COLUMN confirmed_at timestamptz;
-- Historical calendars have no created_at in V1-V55. Backfill awaits Manager decision.
ALTER TABLE class_offers
    ADD COLUMN teaching_mode text NOT NULL DEFAULT 'ONLINE' CHECK (teaching_mode IN ('ONLINE','IN_PERSON','BOTH')),
    ADD COLUMN ward_code text REFERENCES admin_divisions(code);
ALTER TABLE classes
    ADD COLUMN teaching_mode text NOT NULL DEFAULT 'ONLINE' CHECK (teaching_mode IN ('ONLINE','IN_PERSON','BOTH')),
    ADD COLUMN ward_code text REFERENCES admin_divisions(code);


-- Preserve the exact command result across later confirmations/replacements.
-- Lifetime follows its receipt; no state is kept only in RAM.
CREATE TABLE tutor_calendar_confirmations (
    receipt_id uuid PRIMARY KEY REFERENCES command_receipts(id) ON DELETE CASCADE,
    calendar_id uuid NOT NULL REFERENCES calendars(id),
    confirmed_at timestamptz NOT NULL
);

CREATE FUNCTION protect_class_location() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.teaching_mode, NEW.ward_code) IS DISTINCT FROM (OLD.teaching_mode, OLD.ward_code) THEN
        RAISE EXCEPTION 'class location is an agreed snapshot' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER immutable_class_location BEFORE UPDATE ON classes
    FOR EACH ROW EXECUTE FUNCTION protect_class_location();
REVOKE ALL ON FUNCTION protect_class_location() FROM PUBLIC;
