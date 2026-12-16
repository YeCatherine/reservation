-- A client's claim on a slot: held for a limited time, then confirmed,
-- cancelled or expired. At most one held or confirmed reservation per slot.
CREATE TABLE reservations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id         uuid NOT NULL REFERENCES slots (id) ON DELETE RESTRICT,
  client_id       uuid NOT NULL,
  client_role     text NOT NULL DEFAULT 'client' CHECK (client_role = 'client'),
  status          text NOT NULL CHECK (status IN ('held', 'confirmed', 'cancelled', 'expired')),
  hold_expires_at timestamptz,
  -- Client-chosen key that makes a retried request return the same row.
  idempotency_key text CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  confirmed_at    timestamptz,
  cancelled_at    timestamptz,
  FOREIGN KEY (client_id, client_role) REFERENCES users (id, role) ON DELETE CASCADE,
  CONSTRAINT reservations_hold_has_expiry CHECK (status <> 'held' OR hold_expires_at IS NOT NULL),
  CONSTRAINT reservations_confirmed_has_time CHECK (status <> 'confirmed' OR confirmed_at IS NOT NULL),
  CONSTRAINT reservations_cancelled_has_time CHECK (status <> 'cancelled' OR cancelled_at IS NOT NULL),
  UNIQUE (client_id, idempotency_key)
);
-- The database, not the application, guarantees one active claim per slot.
CREATE UNIQUE INDEX reservations_one_active_per_slot
  ON reservations (slot_id) WHERE status IN ('held', 'confirmed');
CREATE INDEX reservations_client_status ON reservations (client_id, status);
CREATE INDEX reservations_hold_expiry ON reservations (hold_expires_at) WHERE status = 'held';
