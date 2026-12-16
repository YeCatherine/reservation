-- A provider's bookable window and the fixed-length slots cut from it.
-- Times are instants (timestamptz); `timezone` records the provider's zone
-- the window was entered in, for display and DST-aware editing.
CREATE TABLE availability (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id   uuid NOT NULL,
  provider_role text NOT NULL DEFAULT 'provider' CHECK (provider_role = 'provider'),
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  timezone      text NOT NULL CHECK (is_iana_timezone(timezone)),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  FOREIGN KEY (provider_id, provider_role) REFERENCES users (id, role) ON DELETE CASCADE,
  -- One provider cannot publish overlapping windows.
  CONSTRAINT availability_no_overlap
    EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
);
CREATE INDEX availability_provider_start ON availability (provider_id, starts_at);

CREATE TABLE slots (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  availability_id uuid NOT NULL REFERENCES availability (id) ON DELETE CASCADE,
  provider_id     uuid NOT NULL,
  starts_at       timestamptz NOT NULL,
  ends_at         timestamptz NOT NULL,
  CHECK (ends_at > starts_at),
  UNIQUE (provider_id, starts_at),
  CONSTRAINT slots_no_overlap
    EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
);
CREATE INDEX slots_start ON slots (starts_at);

-- A slot must lie inside its window and belong to the window's provider.
CREATE FUNCTION slots_within_availability() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM availability a
    WHERE a.id = NEW.availability_id
      AND a.provider_id = NEW.provider_id
      AND NEW.starts_at >= a.starts_at
      AND NEW.ends_at <= a.ends_at
  ) THEN
    RAISE EXCEPTION 'slot % is outside availability %', NEW.id, NEW.availability_id
      USING ERRCODE = 'check_violation', CONSTRAINT = 'slots_within_availability';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER slots_within_availability
  BEFORE INSERT OR UPDATE ON slots
  FOR EACH ROW EXECUTE FUNCTION slots_within_availability();
