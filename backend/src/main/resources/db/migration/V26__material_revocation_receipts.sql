-- Additive TX09 replay metadata. Existing ledger rows remain valid.
SET search_path = tutorbridge, public;
ALTER TABLE revocation_ledger ADD COLUMN command_id uuid;
ALTER TABLE revocation_ledger ADD COLUMN affected_plan_version_ids uuid[] NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX revocation_command ON revocation_ledger(command_id) WHERE command_id IS NOT NULL;
ALTER TABLE material_grants ADD COLUMN granted_epoch bigint CHECK(granted_epoch>0);
