SET search_path = tutorbridge, public;

-- Expand only: old application versions neither read nor write this history.
CREATE TABLE support_account_decisions (
 command_id uuid PRIMARY KEY REFERENCES command_receipts,
 account_id uuid NOT NULL REFERENCES accounts,
 actor_id uuid NOT NULL REFERENCES accounts,
 case_id uuid REFERENCES support_cases,
 action text NOT NULL CHECK (action IN ('LOCK', 'UNLOCK')),
 reason varchar(500) NOT NULL CHECK (length(trim(reason)) > 0),
 account_revision bigint NOT NULL CHECK (account_revision > 0),
 occurred_at timestamptz NOT NULL
);
CREATE INDEX support_account_decisions_account_idx ON support_account_decisions(account_id, occurred_at);
