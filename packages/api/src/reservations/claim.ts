/**
 * Claiming a slot: a client places a hold on it, at most one active hold
 * or booking per slot. The database decides, not the application: the
 * partial unique index reservations_one_active_per_slot lets exactly one
 * of any number of simultaneous claims commit.
 *
 * A request may be retried (network drop, double click) with the same
 * idempotency key; a retry returns the reservation the first request made
 * instead of making a second one, even when both arrive at once.
 */
import type { ClientBase } from 'pg';

export const HOLD_MINUTES = 30;

export interface Reservation {
  id: string;
  slotId: string;
  clientId: string;
  status: 'held' | 'confirmed' | 'cancelled' | 'expired';
  holdExpiresAt: Date | null;
  idempotencyKey: string | null;
}

export type ClaimResult =
  /** A new hold. */
  | { outcome: 'held'; reservation: Reservation }
  /** A retry of an earlier request with the same key: nothing new was made. */
  | { outcome: 'replayed'; reservation: Reservation }
  /** Someone else holds or has booked the slot. */
  | { outcome: 'taken' }
  /** The slot has started (or ended) already. */
  | { outcome: 'past' }
  | { outcome: 'not-found' }
  /** The key was already used by this client for a different slot. */
  | { outcome: 'key-reused' };

export interface ClaimInput {
  clientId: string;
  slotId: string;
  /** 8-128 characters, chosen by the client per booking attempt. */
  idempotencyKey: string;
}

export interface ClaimOptions {
  /** The current time (tests pass a fixed clock). */
  now?: Date;
  holdMinutes?: number;
}

const COLUMNS = `id, slot_id AS "slotId", client_id AS "clientId", status,
  hold_expires_at AS "holdExpiresAt", idempotency_key AS "idempotencyKey"`;

const isUniqueViolation = (error: unknown, constraint: string) =>
  (error as { code?: string; constraint?: string })?.code === '23505' &&
  (error as { constraint?: string }).constraint === constraint;

async function byKey(db: ClientBase, clientId: string, key: string) {
  const { rows } = await db.query<Reservation>(
    `SELECT ${COLUMNS} FROM reservations WHERE client_id = $1 AND idempotency_key = $2`,
    [clientId, key]
  );
  return rows[0];
}

function replay(existing: Reservation, slotId: string): ClaimResult {
  return existing.slotId === slotId
    ? { outcome: 'replayed', reservation: existing }
    : { outcome: 'key-reused' };
}

/**
 * Places a hold of `holdMinutes` on the slot for the client, in one
 * transaction on `db` (a dedicated connection, not a shared pool).
 */
export async function claimSlot(
  db: ClientBase,
  { clientId, slotId, idempotencyKey }: ClaimInput,
  { now = new Date(), holdMinutes = HOLD_MINUTES }: ClaimOptions = {}
): Promise<ClaimResult> {
  const earlier = await byKey(db, clientId, idempotencyKey);
  if (earlier) return replay(earlier, slotId);

  await db.query('BEGIN');
  try {
    // FOR SHARE: the slot cannot be withdrawn until this claim commits.
    const slot = await db.query<{ startsAt: Date }>(
      'SELECT starts_at AS "startsAt" FROM slots WHERE id = $1 AND withdrawn_at IS NULL FOR SHARE',
      [slotId]
    );
    if (slot.rowCount === 0) {
      await db.query('ROLLBACK');
      return { outcome: 'not-found' };
    }
    if (slot.rows[0].startsAt <= now) {
      await db.query('ROLLBACK');
      return { outcome: 'past' };
    }
    // A hold that has run out no longer blocks the slot.
    await db.query(
      `UPDATE reservations SET status = 'expired', updated_at = $2
       WHERE slot_id = $1 AND status = 'held' AND hold_expires_at <= $2`,
      [slotId, now]
    );
    const { rows } = await db.query<Reservation>(
      `INSERT INTO reservations
         (slot_id, client_id, status, hold_expires_at, idempotency_key, created_at, updated_at)
       VALUES ($1, $2, 'held',
               -- Never hold past the visit's start: a hold that outlives it could be confirmed late.
               LEAST($3::timestamptz + make_interval(mins => $4), $6::timestamptz),
               $5, $3, $3)
       RETURNING ${COLUMNS}`,
      [
        slotId,
        clientId,
        now,
        holdMinutes,
        idempotencyKey,
        slot.rows[0].startsAt,
      ]
    );
    await db.query('COMMIT');
    return { outcome: 'held', reservation: rows[0] };
  } catch (error) {
    await db.query('ROLLBACK');
    if (isUniqueViolation(error, 'reservations_one_active_per_slot')) {
      return { outcome: 'taken' };
    }
    if (
      isUniqueViolation(error, 'reservations_client_id_idempotency_key_key')
    ) {
      // The same request arrived twice at once and the other copy won.
      const winner = await byKey(db, clientId, idempotencyKey);
      if (winner) return replay(winner, slotId);
    }
    throw error;
  }
}
