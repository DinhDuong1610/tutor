SET search_path = tutorbridge, public;
ALTER TABLE ai_policies ADD COLUMN change_reason varchar(500), ADD COLUMN created_by uuid REFERENCES accounts,
 ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE ai_policy_head (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 policy_version varchar(100) NOT NULL REFERENCES ai_policies,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0)
);
INSERT INTO ai_policy_head(singleton,policy_version) VALUES(true,'UNCONFIGURED');
CREATE TABLE ai_policy_commands (
 command_id uuid PRIMARY KEY, policy_version varchar(100) NOT NULL REFERENCES ai_policies,
 revision bigint NOT NULL CHECK(revision>0)
);
INSERT INTO budget_ledgers(policy_version) SELECT version FROM ai_policies ON CONFLICT DO NOTHING;
