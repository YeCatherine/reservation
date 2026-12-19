import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_DATE, resetFixtures, users } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { claimSlot } from '../src/reservations/claim';
import {
  cancelReservation,
  confirmHold,
  expireHolds,
  rescheduleReservation,
} from '../src/reservations/lifecycle';
import { connect } from './helpers';

const [, , C1, C2] = users.map((u) => u.id);
const NOW = new Date(`${FIXTURE_DATE}T16:00:00Z`); // 09:00 Pacific
const minutes = (m: number) => new Date(NOW.getTime() + m * 60_000);
/** Fixture rows. */
const HELD_BY_C2 = '00000000-0000-4000-8000-000000000102'; // until 09:30 Pacific
const CONFIRMED_BY_C1 = '00000000-0000-4000-8000-000000000101';

let db: pg.Client;
let other: pg.Client;

beforeAll(async () => {
  db = await connect();
  other = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
});
afterAll(async () => {
  await other.end();
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
beforeEach(async () => {
  await resetFixtures(db);
});

const slotAt = async (local: string) =>
  (
    await db.query(
      `SELECT id FROM slots WHERE provider_id = $1 AND starts_at = $2::timestamp AT TIME ZONE 'America/Los_Angeles'`,
      [users[0].id, local]
    )
  ).rows[0].id as string;

const statusOf = async (id: string) =>
  (await db.query('SELECT status FROM reservations WHERE id = $1', [id]))
    .rows[0].status;

async function hold(local: string, client = C1, at = NOW) {
  const result = await claimSlot(
    db,
    {
      clientId: client,
      slotId: await slotAt(local),
      idempotencyKey: `hold-${local}-${client}`,
    },
    { now: at }
  );
  if (result.outcome !== 'held') throw new Error(`no hold: ${result.outcome}`);
  return result.reservation;
}

describe('confirming a hold', () => {
  it('confirms within the 30 minutes', async () => {
    const r = await hold('2026-06-12 11:00');
    const result = await confirmHold(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(29) }
    );
    expect(result.outcome).toBe('confirmed');
    expect(await statusOf(r.id)).toBe('confirmed');
  });

  it('never holds past the start of the visit, so it cannot be confirmed once the visit began', async () => {
    // Held at 09:45 for the 10:00 visit: the hold ends at 10:00, not 10:15.
    const r = await hold(`${FIXTURE_DATE} 10:00`, C1, minutes(45));
    expect(r.holdExpiresAt?.toISOString()).toBe(minutes(60).toISOString());
    const late = await confirmHold(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(70) }
    );
    expect(late.outcome).toBe('expired');
    expect(await statusOf(r.id)).toBe('expired');
  });

  it('refuses to confirm an older hold that outlived the start of its visit', async () => {
    const r = await hold(`${FIXTURE_DATE} 10:00`, C1, minutes(45));
    // A hold written before holds were capped: it runs to 10:15.
    await db.query(
      'UPDATE reservations SET hold_expires_at = $2 WHERE id = $1',
      [r.id, minutes(75)]
    );
    const late = await confirmHold(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(70) }
    );
    expect(late.outcome).toBe('expired');
  });

  it('refuses a confirmation that arrives after the hold ran out, and frees the slot', async () => {
    const r = await hold('2026-06-12 11:00');
    expect(
      (
        await confirmHold(
          db,
          { reservationId: r.id, clientId: C1 },
          { now: minutes(30) }
        )
      ).outcome
    ).toBe('expired');
    expect(await statusOf(r.id)).toBe('expired');
    const next = await claimSlot(
      db,
      {
        clientId: C2,
        slotId: await slotAt('2026-06-12 11:00'),
        idempotencyKey: 'second-try',
      },
      { now: minutes(31) }
    );
    expect(next.outcome).toBe('held');
  });

  it('treats a repeated confirmation as the same booking', async () => {
    const r = await hold('2026-06-12 11:15');
    const first = await confirmHold(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(5) }
    );
    const again = await confirmHold(
      other,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(6) }
    );
    expect(first.outcome).toBe('confirmed');
    expect(again.outcome).toBe('already-confirmed');
  });

  it('confirms once when two copies arrive together', async () => {
    const r = await hold('2026-06-12 11:30');
    // A third connection holds the row so both copies are in flight at once
    // before either can finish: they must then take turns.
    const blocker = await connect();
    await blocker.query('BEGIN');
    await blocker.query('SELECT 1 FROM reservations WHERE id = $1 FOR UPDATE', [
      r.id,
    ]);
    const racing = Promise.all([
      confirmHold(
        db,
        { reservationId: r.id, clientId: C1 },
        { now: minutes(5) }
      ),
      confirmHold(
        other,
        { reservationId: r.id, clientId: C1 },
        { now: minutes(5) }
      ),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await blocker.query('COMMIT');
    await blocker.end();
    const results = await racing;
    expect(results.map((x) => x.outcome).sort()).toEqual([
      'already-confirmed',
      'confirmed',
    ]);
  });

  it('will not confirm a hold of another client, nor say it exists', async () => {
    expect(
      (
        await confirmHold(
          db,
          { reservationId: HELD_BY_C2, clientId: C1 },
          { now: NOW }
        )
      ).outcome
    ).toBe('not-found');
    expect(await statusOf(HELD_BY_C2)).toBe('held');
  });

  it('refuses to confirm a stale request for a hold that was cancelled', async () => {
    const r = await hold('2026-06-12 11:45');
    await cancelReservation(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(1) }
    );
    expect(
      (
        await confirmHold(
          db,
          { reservationId: r.id, clientId: C1 },
          { now: minutes(2) }
        )
      ).outcome
    ).toBe('cancelled');
    expect(await statusOf(r.id)).toBe('cancelled');
  });
});

describe('cancelling', () => {
  it('cancels a hold and a booking, freeing the slot', async () => {
    const r = await hold('2026-06-12 12:00');
    expect(
      (
        await cancelReservation(
          db,
          { reservationId: r.id, clientId: C1 },
          { now: minutes(1) }
        )
      ).outcome
    ).toBe('cancelled');
    expect(
      (
        await cancelReservation(
          db,
          { reservationId: CONFIRMED_BY_C1, clientId: C1 },
          { now: NOW }
        )
      ).outcome
    ).toBe('cancelled');
    const again = await claimSlot(
      db,
      {
        clientId: C2,
        slotId: await slotAt('2026-06-12 08:15'),
        idempotencyKey: 'freed-slot',
      },
      { now: NOW }
    );
    expect(again.outcome).toBe('held');
  });

  it('treats a repeated cancellation as done', async () => {
    const r = await hold('2026-06-12 12:15');
    await cancelReservation(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(1) }
    );
    expect(
      (
        await cancelReservation(
          other,
          { reservationId: r.id, clientId: C1 },
          { now: minutes(2) }
        )
      ).outcome
    ).toBe('already-cancelled');
  });

  it('cannot cancel once the slot has started', async () => {
    const r = await hold('2026-06-10 10:00');
    await confirmHold(
      db,
      { reservationId: r.id, clientId: C1 },
      { now: minutes(1) }
    );
    expect(
      (
        await cancelReservation(
          db,
          { reservationId: r.id, clientId: C1 },
          { now: minutes(61) }
        )
      ).outcome
    ).toBe('started');
    expect(await statusOf(r.id)).toBe('confirmed');
  });

  it('reports a hold that already ran out instead of cancelling it', async () => {
    expect(
      (
        await cancelReservation(
          db,
          { reservationId: HELD_BY_C2, clientId: C2 },
          { now: minutes(45) }
        )
      ).outcome
    ).toBe('expired');
    expect(await statusOf(HELD_BY_C2)).toBe('expired');
  });

  it('will not cancel a reservation of another client', async () => {
    expect(
      (
        await cancelReservation(
          db,
          { reservationId: CONFIRMED_BY_C1, clientId: C2 },
          { now: NOW }
        )
      ).outcome
    ).toBe('not-found');
    expect(await statusOf(CONFIRMED_BY_C1)).toBe('confirmed');
  });
});

describe('expiring holds', () => {
  it('expires only holds whose 30 minutes are over', async () => {
    const fresh = await hold('2026-06-12 12:30', C1, minutes(10)); // until 09:40
    expect(await expireHolds(db, { now: minutes(30) })).toBe(1); // the fixture hold (09:30)
    expect(await statusOf(HELD_BY_C2)).toBe('expired');
    expect(await statusOf(fresh.id)).toBe('held');
    expect(await expireHolds(db, { now: minutes(40) })).toBe(1);
    expect(await expireHolds(db, { now: minutes(40) })).toBe(0);
  });
});

describe('rescheduling a booking', () => {
  async function booking(local: string, client = C1) {
    const r = await hold(local, client);
    const done = await confirmHold(
      db,
      { reservationId: r.id, clientId: client },
      { now: NOW }
    );
    if (done.outcome !== 'confirmed') throw new Error(done.outcome);
    return r;
  }
  const move = (
    conn: pg.Client,
    reservationId: string,
    local: string,
    client = C1,
    now = NOW
  ) =>
    slotAt(local).then((toSlotId) =>
      rescheduleReservation(
        conn,
        { reservationId, clientId: client, toSlotId },
        { now }
      )
    );

  it('moves a confirmed booking to a free time and frees the old one', async () => {
    const r = await booking('2026-06-12 11:00');
    const result = await move(db, r.id, '2026-06-12 11:30');
    expect(result.outcome).toBe('moved');
    if (result.outcome !== 'moved') return;
    expect(result.reservation.slotId).toBe(await slotAt('2026-06-12 11:30'));
    expect(result.reservation.status).toBe('confirmed');
    // The old time can be booked again.
    expect((await hold('2026-06-12 11:00', C2)).status).toBe('held');
  });

  it('treats a repeated request as done', async () => {
    const r = await booking('2026-06-12 11:00');
    await move(db, r.id, '2026-06-12 11:30');
    expect((await move(db, r.id, '2026-06-12 11:30')).outcome).toBe(
      'already-there'
    );
  });

  it('refuses a time someone else holds, keeping the booking where it was', async () => {
    const r = await booking('2026-06-12 11:00');
    await hold('2026-06-12 11:45', C2);
    expect((await move(db, r.id, '2026-06-12 11:45')).outcome).toBe('taken');
    expect(
      (await db.query('SELECT slot_id FROM reservations WHERE id = $1', [r.id]))
        .rows[0].slot_id
    ).toBe(await slotAt('2026-06-12 11:00'));
  });

  it('lets one of two simultaneous moves to the same time win', async () => {
    const mine = await booking('2026-06-12 11:00', C1);
    const theirs = await booking('2026-06-12 11:15', C2);
    const results = await Promise.all([
      move(db, mine.id, '2026-06-12 12:00', C1),
      move(other, theirs.id, '2026-06-12 12:00', C2),
    ]);
    expect(results.map((x) => x.outcome).sort()).toEqual(['moved', 'taken']);
    const active = await db.query(
      `SELECT count(*)::int AS n FROM reservations WHERE slot_id = $1 AND status IN ('held', 'confirmed')`,
      [await slotAt('2026-06-12 12:00')]
    );
    expect(active.rows[0].n).toBe(1);
  });

  it('moves only confirmed bookings, before they start, to a later free time', async () => {
    const held = await hold('2026-06-12 11:00');
    expect((await move(db, held.id, '2026-06-12 11:30')).outcome).toBe(
      'not-confirmed'
    );

    const r = await booking('2026-06-12 12:00');
    // 11:05 Pacific: 11:00 has started, the booking at 12:00 has not.
    const at1105 = new Date('2026-06-12T18:05:00Z');
    expect((await move(db, r.id, '2026-06-12 11:00', C1, at1105)).outcome).toBe(
      'past'
    );
    // 12:05 Pacific: the booking itself has started.
    const at1205 = new Date('2026-06-12T19:05:00Z');
    expect((await move(db, r.id, '2026-06-12 12:30', C1, at1205)).outcome).toBe(
      'started'
    );
  });

  it('stays with the same provider and with the owner', async () => {
    const r = await booking('2026-06-12 11:00');
    const theirs = (
      await db.query(
        'SELECT id FROM slots WHERE provider_id = $1 AND starts_at > $2 ORDER BY starts_at LIMIT 1',
        [users[1].id, NOW]
      )
    ).rows[0].id as string;
    expect(
      (
        await rescheduleReservation(
          db,
          { reservationId: r.id, clientId: C1, toSlotId: theirs },
          { now: NOW }
        )
      ).outcome
    ).toBe('other-provider');
    expect((await move(db, r.id, '2026-06-12 11:30', C2)).outcome).toBe(
      'not-found'
    );
  });
});
