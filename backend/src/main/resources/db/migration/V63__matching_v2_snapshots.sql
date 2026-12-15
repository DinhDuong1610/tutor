SET search_path = tutorbridge, public;
ALTER TABLE matching_runs
 ADD COLUMN excluded_missing_vector integer NOT NULL DEFAULT 0 CHECK (excluded_missing_vector >= 0);
ALTER TABLE matching_candidates
 DROP CONSTRAINT matching_candidates_rank_check,
 ADD CONSTRAINT matching_candidates_rank_check CHECK (rank BETWEEN 1 AND 8),
 ADD COLUMN m numeric(7,6) CHECK (m BETWEEN 0 AND 1),
 ADD COLUMN v numeric(7,6) CHECK (v BETWEEN 0 AND 1),
 ADD COLUMN d numeric(7,6) CHECK (d BETWEEN 0 AND 1),
 ADD COLUMN distance_km numeric CHECK (distance_km >= 0),
 ADD COLUMN pinned_previous boolean NOT NULL DEFAULT false,
 ADD COLUMN history text NOT NULL DEFAULT 'NONE' CHECK (history IN ('NONE','THIS_STUDENT','SIBLING')),
 ADD COLUMN response_time_hours numeric CHECK (response_time_hours >= 0),
 ADD COLUMN reason_items jsonb,
 ADD CONSTRAINT matching_candidate_pin_rank CHECK ((rank <= 5 AND NOT pinned_previous) OR (rank BETWEEN 6 AND 8 AND pinned_previous));
-- Historical runs keep their original components and compute their original reasons.
ALTER TABLE matching_candidates ADD CONSTRAINT matching_v2_snapshot_complete CHECK
 (m IS NULL OR (v IS NOT NULL AND reason_items IS NOT NULL AND jsonb_typeof(reason_items) = 'array'));
