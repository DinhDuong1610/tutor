SET search_path = tutorbridge, public;

-- Unknown historical snapshots stay NULL. Readers fall back to the current profile.
ALTER TABLE class_offers ADD COLUMN travel_buffer_minutes integer
    CHECK (travel_buffer_minutes IS NULL OR (travel_buffer_minutes BETWEEN 0 AND 120 AND teaching_mode = 'IN_PERSON'));
ALTER TABLE classes ADD COLUMN travel_buffer_minutes integer
    CHECK (travel_buffer_minutes IS NULL OR (travel_buffer_minutes BETWEEN 0 AND 120 AND teaching_mode = 'IN_PERSON'));

-- protect_offer_terms already compares every immutable column, including the new snapshot.
CREATE FUNCTION protect_class_travel_buffer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.travel_buffer_minutes IS DISTINCT FROM OLD.travel_buffer_minutes THEN
        RAISE EXCEPTION 'class travel buffer is an agreed snapshot' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER immutable_class_travel_buffer BEFORE UPDATE ON classes
    FOR EACH ROW EXECUTE FUNCTION protect_class_travel_buffer();
REVOKE ALL ON FUNCTION protect_class_travel_buffer() FROM PUBLIC;
