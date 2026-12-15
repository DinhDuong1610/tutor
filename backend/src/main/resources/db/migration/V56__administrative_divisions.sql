SET search_path = tutorbridge, public;
CREATE TABLE admin_divisions (
    code text PRIMARY KEY CHECK (code ~ '^([0-9]{2}|[0-9]{5})$'),
    name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    level text NOT NULL CHECK (level IN ('PROVINCE', 'WARD')),
    province_code text REFERENCES admin_divisions(code),
    latitude double precision CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision CHECK (longitude BETWEEN -180 AND 180),
    catalog_version text NOT NULL,
    CHECK ((level = 'PROVINCE' AND length(code) = 2 AND province_code IS NULL)
        OR (level = 'WARD' AND length(code) = 5 AND province_code IS NOT NULL)),
    CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE INDEX admin_divisions_province_page ON admin_divisions(province_code, code);
