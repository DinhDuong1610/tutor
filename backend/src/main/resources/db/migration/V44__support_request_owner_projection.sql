SET search_path = tutorbridge, public;

-- Expand: old writers may omit the projection; those rows fail closed in owner queues.
ALTER TABLE support_grant_requests ADD COLUMN owner_account_id uuid REFERENCES accounts;

-- One-time schema backfill; runtime privacy queries never join materials tables.
UPDATE support_grant_requests r SET owner_account_id=m.owner_id
FROM material_versions v JOIN materials m ON m.id=v.material_id
WHERE v.id=r.material_version_id;

CREATE INDEX support_requests_owner_pending_page_idx
    ON support_grant_requests(owner_account_id, requested_at DESC, id DESC) WHERE state='PENDING';
CREATE INDEX support_requests_case_owner_page_idx
    ON support_grant_requests(case_id, owner_account_id, requested_at DESC, id DESC);
