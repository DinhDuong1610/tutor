-- S1 / TX08. V25 assigned to worker_tasks (FK-09). Additive, safe for pre-worker code.
SET search_path = tutorbridge, public;

ALTER TABLE material_versions ADD COLUMN failure_code varchar(100);

CREATE TABLE worker_tasks (
 id uuid PRIMARY KEY,
 material_version_id uuid NOT NULL UNIQUE REFERENCES material_versions(id),
 kind text NOT NULL DEFAULT 'EXTRACTION' CHECK(kind='EXTRACTION'),
 source_epoch bigint NOT NULL CHECK(source_epoch>0),
 state text NOT NULL DEFAULT 'QUEUED'
   CHECK(state IN ('QUEUED','RUNNING','COMPLETED','FAILED','CANCELLED','TIMED_OUT')),
 worker_id varchar(100),
 fencing_token bigint NOT NULL DEFAULT 0 CHECK(fencing_token>=0),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 created_at timestamptz NOT NULL,
 deadline_at timestamptz NOT NULL CHECK(deadline_at>created_at),
 lease_until timestamptz,
 failure_code varchar(100),
 result_sha256 char(64) CHECK(result_sha256~'^[0-9a-f]{64}$'),
 result_state text CHECK(result_state IN ('COMPLETED','FAILED','QUEUED')),
 CHECK((state='RUNNING')=(lease_until IS NOT NULL)),
 CHECK(state<>'RUNNING' OR (worker_id IS NOT NULL AND fencing_token>0 AND attempts>0
   AND lease_until<=deadline_at))
);
CREATE INDEX worker_tasks_queue ON worker_tasks(created_at,id) WHERE state='QUEUED';
CREATE INDEX worker_tasks_expiry ON worker_tasks(deadline_at,lease_until) WHERE state IN ('QUEUED','RUNNING');
