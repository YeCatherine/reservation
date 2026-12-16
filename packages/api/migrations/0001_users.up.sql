-- People who use the app. A provider offers time; a client books it.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- True for names PostgreSQL knows as IANA zones (e.g. America/Los_Angeles).
CREATE FUNCTION is_iana_timezone(tz text) RETURNS boolean
  LANGUAGE sql STABLE
  AS $$ SELECT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = tz) $$;

CREATE TABLE users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stable public id, e.g. "provider1"; the web app routes by it.
  handle       text NOT NULL UNIQUE CHECK (handle ~ '^[a-z0-9_-]{3,32}$'),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
  role         text NOT NULL CHECK (role IN ('provider', 'client')),
  timezone     text NOT NULL DEFAULT 'UTC' CHECK (is_iana_timezone(timezone)),
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Target of composite foreign keys that also pin the role.
  UNIQUE (id, role)
);
