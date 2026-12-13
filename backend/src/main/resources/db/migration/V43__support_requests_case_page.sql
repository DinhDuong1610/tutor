SET search_path = tutorbridge, public;

CREATE INDEX support_requests_case_page_idx ON support_grant_requests(case_id, requested_at DESC, id DESC);
