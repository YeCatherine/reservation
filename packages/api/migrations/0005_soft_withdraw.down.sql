-- Rolling back would have to delete withdrawn hours and the history that
-- points at them. Refuse instead; the operator decides what to keep.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM availability WHERE withdrawn_at IS NOT NULL) THEN
    RAISE EXCEPTION 'withdrawn opening hours exist; remove them deliberately before rolling back 0005';
  END IF;
END $$;

ALTER TABLE slots DROP CONSTRAINT slots_no_overlap;
ALTER TABLE slots ADD CONSTRAINT slots_no_overlap
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&);
DROP INDEX slots_provider_start_live;
ALTER TABLE slots ADD CONSTRAINT slots_provider_id_starts_at_key UNIQUE (provider_id, starts_at);

ALTER TABLE availability DROP CONSTRAINT availability_no_overlap;
ALTER TABLE availability ADD CONSTRAINT availability_no_overlap
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&);

ALTER TABLE slots DROP COLUMN withdrawn_at;
ALTER TABLE availability DROP COLUMN withdrawn_at;
