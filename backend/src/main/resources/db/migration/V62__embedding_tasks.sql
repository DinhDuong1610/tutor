-- CR-017 M3 / S1. Additive queue; V6 remains the owner of vector storage.
SET search_path = tutorbridge, public;

INSERT INTO embedding_configs(version,model,dimensions,active)
VALUES ('e5s-v1','multilingual-e5-small',384,
        NOT EXISTS(SELECT 1 FROM embedding_configs WHERE active))
ON CONFLICT(version) DO NOTHING;

CREATE TABLE embedding_tasks (
 id uuid PRIMARY KEY,
 subject_kind text NOT NULL CHECK(subject_kind IN ('NEED_VERSION','TUTOR_PROFILE')),
 subject_id uuid NOT NULL,
 config_version varchar(100) NOT NULL REFERENCES embedding_configs(version),
 content_sha256 char(64) NOT NULL CHECK(content_sha256 ~ '^[0-9a-f]{64}$'),
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','LEASED','DONE','FAILED')),
 lease_token bigint NOT NULL DEFAULT 0 CHECK(lease_token>=0),
 lease_until timestamptz,
 deadline_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 result_sha256 char(64) CHECK(result_sha256 ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL,
 updated_at timestamptz NOT NULL,
 UNIQUE(subject_kind,subject_id,config_version,content_sha256),
 CHECK((state='LEASED')=(lease_until IS NOT NULL)),
 CHECK(state<>'LEASED' OR (lease_token>0 AND attempts>0 AND deadline_at IS NOT NULL AND deadline_at>=lease_until)),
 CHECK(state<>'DONE' OR result_sha256 IS NOT NULL)
);
CREATE INDEX embedding_tasks_queue ON embedding_tasks(created_at,id) WHERE state='QUEUED';
CREATE INDEX embedding_tasks_expiry ON embedding_tasks(lease_until,id) WHERE state='LEASED';
REVOKE ALL ON embedding_tasks FROM PUBLIC;
