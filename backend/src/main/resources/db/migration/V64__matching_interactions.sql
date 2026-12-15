SET search_path = tutorbridge, public;
CREATE TABLE need_hidden_tutors (
 need_id uuid NOT NULL REFERENCES learning_needs,
 tutor_id uuid NOT NULL REFERENCES accounts,
 hidden_at timestamptz NOT NULL,
 PRIMARY KEY (need_id,tutor_id)
);
-- Pseudonymous identifiers only; no names, free text or child's location.
CREATE TABLE matching_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 run_id uuid NOT NULL REFERENCES matching_runs,
 tutor_id uuid NOT NULL,
 event_type text NOT NULL CHECK (event_type IN ('DISPLAYED','PROFILE_VIEWED','OFFER_SENT')),
 object_id uuid NOT NULL,
 created_at timestamptz NOT NULL,
 FOREIGN KEY (run_id,tutor_id) REFERENCES matching_candidates(run_id,tutor_id),
 UNIQUE (event_type,object_id,tutor_id)
);
CREATE INDEX matching_events_distribution ON matching_events(event_type,created_at,tutor_id);
CREATE FUNCTION record_matching_offer_event() RETURNS trigger LANGUAGE plpgsql
 SET search_path = tutorbridge,pg_temp AS $$
BEGIN
 INSERT INTO matching_events(run_id,tutor_id,event_type,object_id,created_at)
 SELECT NEW.run_id,NEW.tutor_id,'OFFER_SENT',NEW.id,NEW.sent_at
 WHERE EXISTS(SELECT 1 FROM matching_candidates WHERE run_id=NEW.run_id AND tutor_id=NEW.tutor_id)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER matching_offer_event AFTER INSERT ON class_offers
 FOR EACH ROW EXECUTE FUNCTION record_matching_offer_event();
REVOKE ALL ON need_hidden_tutors,matching_events FROM PUBLIC;
REVOKE ALL ON FUNCTION record_matching_offer_event() FROM PUBLIC;
