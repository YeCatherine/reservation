-- Withdrawing opening hours whose slots carry only history (cancelled
-- bookings, holds that ran out) used to fail forever: reservations point at
-- their slot with ON DELETE RESTRICT. Such hours are now marked withdrawn
-- instead of deleted, so the history keeps its slot and time. Withdrawn
-- windows and slots no longer block publishing the same hours again.
ALTER TABLE availability ADD COLUMN withdrawn_at timestamptz;
ALTER TABLE slots ADD COLUMN withdrawn_at timestamptz;

ALTER TABLE availability DROP CONSTRAINT availability_no_overlap;
ALTER TABLE availability ADD CONSTRAINT availability_no_overlap
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (withdrawn_at IS NULL);

ALTER TABLE slots DROP CONSTRAINT slots_provider_id_starts_at_key;
CREATE UNIQUE INDEX slots_provider_start_live ON slots (provider_id, starts_at)
  WHERE withdrawn_at IS NULL;
ALTER TABLE slots DROP CONSTRAINT slots_no_overlap;
ALTER TABLE slots ADD CONSTRAINT slots_no_overlap
  EXCLUDE USING gist (provider_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (withdrawn_at IS NULL);
