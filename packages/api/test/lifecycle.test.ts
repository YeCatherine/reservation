import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_DATE, resetFixtures, users } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { claimSlot } from '../src/reservations/claim';
import {
  cancelReservation,
  confirmHold,
  expireHolds,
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
