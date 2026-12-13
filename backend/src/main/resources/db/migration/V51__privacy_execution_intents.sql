SET search_path=tutorbridge,public;

-- Accepted, reauthenticated commands can resume after a process crash, without storing any secret.
CREATE TABLE privacy_creation_intents (
 id uuid PRIMARY KEY, requester_id uuid NOT NULL REFERENCES accounts,
 scope text NOT NULL CHECK(scope IN ('ACCOUNT','MATERIAL_VERSION')), subject_id uuid NOT NULL,
 command_id uuid NOT NULL UNIQUE, created_at timestamptz NOT NULL,
 completed_at timestamptz, external_receipt varchar(500)
);
CREATE UNIQUE INDEX privacy_one_subject_intent ON privacy_creation_intents(scope,subject_id);
CREATE TABLE privacy_request_sources (
 request_id uuid NOT NULL REFERENCES privacy_requests, source_version_id uuid NOT NULL REFERENCES material_versions,
 PRIMARY KEY(request_id,source_version_id)
);
CREATE TABLE privacy_request_classes (
 request_id uuid NOT NULL REFERENCES privacy_requests, class_id uuid NOT NULL REFERENCES classes,
 PRIMARY KEY(request_id,class_id)
);
ALTER TABLE privacy_store_tasks ADD COLUMN lease_until timestamptz;
ALTER TABLE privacy_store_tasks ADD COLUMN retry_at timestamptz;
CREATE INDEX privacy_intents_pending ON privacy_creation_intents(created_at,id) WHERE completed_at IS NULL;
