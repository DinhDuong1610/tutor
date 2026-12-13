-- Preserve assignment and resolution history without changing existing case events.
ALTER TABLE support_case_events ADD COLUMN previous_assignee_id uuid REFERENCES accounts;
ALTER TABLE support_case_events ADD COLUMN assignee_id uuid REFERENCES accounts;
ALTER TABLE support_case_events ADD COLUMN result varchar(2000);
