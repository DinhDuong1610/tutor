SET search_path = tutorbridge, public;

-- Nullable so existing requests/grants and the previous application remain compatible.
ALTER TABLE support_grant_requests ADD COLUMN decision_reason varchar(500);
ALTER TABLE support_grant_requests ADD CONSTRAINT support_request_reason_nonblank
    CHECK (decision_reason IS NULL OR length(trim(decision_reason)) > 0);
ALTER TABLE support_access_grants ADD COLUMN revocation_reason varchar(500);
ALTER TABLE support_access_grants ADD CONSTRAINT support_revoke_reason_nonblank
    CHECK (revocation_reason IS NULL OR length(trim(revocation_reason)) > 0);
