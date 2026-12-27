/**
 * What happens to a hold after claimSlot: the client confirms it within
 * its 30 minutes, cancels it (or a confirmed booking), or lets it run
 * out. Every step is safe to repeat: confirming twice, cancelling twice
 * or a late copy of an old request leaves the same single outcome.
 */
import type { ClientBase } from 'pg';
import type { Reservation } from './claim';

export type ConfirmResult =
  | { outcome: 'confirmed'; reservation: Reservation }
  /** Already confirmed by an earlier copy of this request. */
  | { outcome: 'already-confirmed'; reservation: Reservation }
  /** The hold ran out before the confirmation arrived. */
  | { outcome: 'expired' }
  /** Cancelled before the confirmation arrived. */
  | { outcome: 'cancelled' }
  /** No such reservation for this client (others' are not revealed). */
  | { outcome: 'not-found' };

export type CancelResult =
  | { outcome: 'cancelled'; reservation: Reservation }
  | { outcome: 'already-cancelled'; reservation: Reservation }
  /** The slot has started: too late to cancel. */
  | { outcome: 'started' }
  /** Nothing to cancel: the hold had already run out. */
  | { outcome: 'expired' }
  | { outcome: 'not-found' };

export type RescheduleResult =
  | { outcome: 'moved'; reservation: Reservation }
  /** Already on that slot: a repeat of an earlier request. */
  | { outcome: 'already-there'; reservation: Reservation }
  /** Someone else holds or has booked the new slot. */
  | { outcome: 'taken' }
  /** The new slot has started. */
  | { outcome: 'past' }
  /** The booking itself has started: too late to move. */
  | { outcome: 'started' }
  /** Only confirmed bookings move; a hold is cancelled and claimed anew. */
  | { outcome: 'not-confirmed' }
  /** The new slot belongs to another provider. */
  | { outcome: 'other-provider' }
  /** No such reservation for this client, or no such slot. */
  | { outcome: 'not-found' };

const COLUMNS = `r.id, r.slot_id AS "slotId", r.client_id AS "clientId", r.status,
  r.hold_expires_at AS "holdExpiresAt", r.idempotency_key AS "idempotencyKey"`;

type Row = Reservation & { startsAt: Date };

/** The client's reservation, locked for the rest of the transaction. */
async function lockOwn(
  db: ClientBase,
  reservationId: string,
  clientId: string
): Promise<Row | undefined> {
  const { rows } = await db.query<Row>(
    `SELECT ${COLUMNS}, s.starts_at AS "startsAt"
     FROM reservations r JOIN slots s ON s.id = r.slot_id
     WHERE r.id = $1 AND r.client_id = $2
     FOR UPDATE OF r`,
    [reservationId, clientId]
  );
  return rows[0];
}

async function setStatus(
  db: ClientBase,
  id: string,
  status: 'confirmed' | 'cancelled' | 'expired',
  now: Date
): Promise<Reservation> {
  const stamp =
    status === 'confirmed'
      ? ', confirmed_at = $3'
      : status === 'cancelled'
        ? ', cancelled_at = $3'
        : '';
  const { rows } = await db.query<Reservation>(
    `UPDATE reservations r SET status = $2, updated_at = $3${stamp}
     WHERE r.id = $1 RETURNING ${COLUMNS}`,
    [id, status, now]
  );
  return rows[0];
}

async function inTransaction<T>(
  db: ClientBase,
  fn: () => Promise<T>
): Promise<T> {
  await db.query('BEGIN');
  try {
    const result = await fn();
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

/** Turns the client's hold into a booking, if it has not run out. */
export function confirmHold(
  db: ClientBase,
  { reservationId, clientId }: { reservationId: string; clientId: string },
  { now = new Date() }: { now?: Date } = {}
): Promise<ConfirmResult> {
  return inTransaction(db, async () => {
    const own = await lockOwn(db, reservationId, clientId);
    if (!own) return { outcome: 'not-found' };
    switch (own.status) {
      case 'confirmed':
        return { outcome: 'already-confirmed', reservation: own };
      case 'cancelled':
        return { outcome: 'cancelled' };
      case 'expired':
        return { outcome: 'expired' };
    }
    // Holds made before they were capped at the visit's start can outlive it:
    // a visit already under way is never confirmed.
    if (!own.holdExpiresAt || own.holdExpiresAt <= now || own.startsAt <= now) {
      await setStatus(db, own.id, 'expired', now);
      return { outcome: 'expired' };
    }
    return {
      outcome: 'confirmed',
      reservation: await setStatus(db, own.id, 'confirmed', now),
    };
  });
}

/** Cancels the client's hold or booking before the slot starts. */
export function cancelReservation(
  db: ClientBase,
  { reservationId, clientId }: { reservationId: string; clientId: string },
  { now = new Date() }: { now?: Date } = {}
): Promise<CancelResult> {
  return inTransaction(db, async () => {
    const own = await lockOwn(db, reservationId, clientId);
    if (!own) return { outcome: 'not-found' };
    if (own.status === 'cancelled')
      return { outcome: 'already-cancelled', reservation: own };
    if (own.status === 'expired') return { outcome: 'expired' };
    if (
      own.status === 'held' &&
      own.holdExpiresAt &&
      own.holdExpiresAt <= now
    ) {
      await setStatus(db, own.id, 'expired', now);
      return { outcome: 'expired' };
    }
    if (own.startsAt <= now) return { outcome: 'started' };
    return {
      outcome: 'cancelled',
      reservation: await setStatus(db, own.id, 'cancelled', now),
    };
  });
}

/**
 * Moves the client's confirmed booking to another free slot of the same
 * provider before either starts. The partial unique index that settles
 * claims also settles moves: of two moves (or a move and a claim) to one
 * slot, one wins and the other is told it is taken; the booking that
 * loses stays where it was.
 */
export function rescheduleReservation(
  db: ClientBase,
  {
    reservationId,
    clientId,
    toSlotId,
  }: { reservationId: string; clientId: string; toSlotId: string },
  { now = new Date() }: { now?: Date } = {}
): Promise<RescheduleResult> {
  return inTransaction(db, async () => {
    // The new slot cannot be withdrawn until this move commits. Locked before
    // the reservation, the order a withdrawal uses, so the two cannot deadlock.
    await db.query('SELECT 1 FROM slots WHERE id = $1 FOR SHARE', [toSlotId]);
    const own = await lockOwn(db, reservationId, clientId);
    if (!own) return { outcome: 'not-found' };
    if (own.status !== 'confirmed') return { outcome: 'not-confirmed' };
    if (own.slotId === toSlotId)
      return { outcome: 'already-there', reservation: own };
    if (own.startsAt <= now) return { outcome: 'started' };

    const target = await db.query<{ startsAt: Date; same: boolean }>(
      `SELECT s.starts_at AS "startsAt", s.provider_id = cur.provider_id AS same
       FROM slots s, slots cur WHERE s.id = $1 AND cur.id = $2 AND s.withdrawn_at IS NULL`,
      [toSlotId, own.slotId]
    );
    if (target.rowCount === 0) return { outcome: 'not-found' };
    if (!target.rows[0].same) return { outcome: 'other-provider' };
    if (target.rows[0].startsAt <= now) return { outcome: 'past' };

    // A hold that has run out no longer blocks the slot.
    await db.query(
      `UPDATE reservations SET status = 'expired', updated_at = $2
       WHERE slot_id = $1 AND status = 'held' AND hold_expires_at <= $2`,
      [toSlotId, now]
    );
    await db.query('SAVEPOINT move');
    try {
      const { rows } = await db.query<Reservation>(
        `UPDATE reservations r SET slot_id = $2, updated_at = $3
         WHERE r.id = $1 RETURNING ${COLUMNS}`,
        [own.id, toSlotId, now]
      );
      return { outcome: 'moved', reservation: rows[0] };
    } catch (error) {
      const e = error as { code?: string; constraint?: string };
      if (
        e.code === '23505' &&
        e.constraint === 'reservations_one_active_per_slot'
      ) {
        await db.query('ROLLBACK TO SAVEPOINT move');
        return { outcome: 'taken' };
      }
      throw error;
    }
  });
}

/** Marks every hold that has run out as expired; returns how many. */
export async function expireHolds(
  db: ClientBase,
  { now = new Date() }: { now?: Date } = {}
): Promise<number> {
  const { rowCount } = await db.query(
    `UPDATE reservations SET status = 'expired', updated_at = $1
     WHERE status = 'held' AND hold_expires_at <= $1`,
    [now]
  );
  return rowCount ?? 0;
}
