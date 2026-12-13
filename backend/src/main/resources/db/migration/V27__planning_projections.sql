SET search_path = tutorbridge, public;

ALTER TABLE context_logs ADD COLUMN summary varchar(5000), ADD COLUMN confirmed_at timestamptz;
-- Current eligibility is separate from immutable context snapshots. Tombstones reject late delivery.
CREATE TABLE planning_log_projections (
 log_version_id uuid PRIMARY KEY, session_id uuid NOT NULL, class_id uuid,
 summary varchar(5000), confirmed_at timestamptz, withdrawn_at timestamptz,
 CHECK ((summary IS NULL) = (confirmed_at IS NULL))
);
CREATE INDEX planning_logs_by_class ON planning_log_projections(class_id,confirmed_at,log_version_id)
 WHERE withdrawn_at IS NULL;
ALTER TABLE plan_versions ADD COLUMN source_affected boolean NOT NULL DEFAULT false;
CREATE INDEX plan_dependencies_by_source ON plan_dependencies(material_version_id,plan_version_id);
