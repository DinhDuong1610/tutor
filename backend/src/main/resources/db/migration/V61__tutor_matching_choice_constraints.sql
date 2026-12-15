-- CR-017 M2. Existing one_current_tutor_profile serves keyset pages; no duplicate index.
SET search_path=tutorbridge,public;
CREATE FUNCTION valid_tutor_choices(choices text[],max_items integer) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path=tutorbridge,pg_temp AS $$
 SELECT cardinality(choices)<=max_items AND cardinality(choices)=(SELECT count(DISTINCT c) FROM unnest(choices) c)
$$;
REVOKE ALL ON FUNCTION valid_tutor_choices(text[],integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION valid_tutor_choices(text[],integer) TO tutorbridge_app;
ALTER TABLE tutor_profiles ADD CONSTRAINT tutor_matching_choices_valid CHECK (
 valid_tutor_choices(learning_goals_taught,5) AND valid_tutor_choices(curricula,4)
 AND valid_tutor_choices(teaching_styles,3) AND valid_tutor_choices(online_tools,4)
 AND valid_tutor_choices(teaching_division_codes,50));
ALTER TABLE tutor_verifications ADD CONSTRAINT verification_unique_kinds CHECK (valid_tutor_choices(verified_kinds,3));
