import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetFixtures, users } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { connect, pgError } from './helpers';

let db: pg.Client;
const [P1, , C1, C2] = users.map((u) => u.id);

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
});
afterAll(async () => {
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
beforeEach(async () => {
  await resetFixtures(db);
});

const count = async (table: string) =>
  (await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]
    .n as number;

/** Slot of provider 1 at a Pacific wall time. */
const slotAt = async (
  local: string,
  provider = P1,
  tz = 'America/Los_Angeles'
) =>
  (
    await db.query(
      `SELECT id FROM slots WHERE provider_id = $1 AND starts_at = $2::timestamp AT TIME ZONE $3`,
      [provider, local, tz]
    )
  ).rows[0]?.id as string;

const hold = (slot: string, client = C1, key?: string) =>
  db.query(
    `INSERT INTO reservations (slot_id, client_id, status, hold_expires_at, idempotency_key)
     VALUES ($1, $2, 'held', now() + interval '30 minutes', $3) RETURNING id`,
    [slot, client, key ?? null]
  );

describe('fixtures', () => {
  it('load the synthetic data set', async () => {
    expect(await count('users')).toBe(4);
    expect(await count('availability')).toBe(8);
    // Provider A: 28 + 20 + 28 + 28; Provider B: 24 + 28 + 20 + 24 (15-minute slots).
    expect(await count('slots')).toBe(200);
    const { rows } = await db.query(
      'SELECT status, count(*)::int AS n FROM reservations GROUP BY 1 ORDER BY 1'
    );
    expect(rows).toEqual([
      { status: 'cancelled', n: 1 },
      { status: 'confirmed', n: 2 },
      { status: 'held', n: 1 },
    ]);
  });

  it('are deterministic: a second reset yields identical rows', async () => {
    const dump = async () =>
      (
        await db.query(`SELECT json_agg(t ORDER BY t::text) AS j FROM (
          SELECT id::text, starts_at, ends_at FROM slots
          UNION ALL SELECT id::text, hold_expires_at, confirmed_at FROM reservations) t`)
      ).rows[0].j;
    const first = await dump();
    await resetFixtures(db);
    expect(await dump()).toEqual(first);
  });

  it('store wall times as instants in the provider zone', async () => {
    const { rows } = await db.query(
      `SELECT to_char(min(starts_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS utc
       FROM slots WHERE provider_id = $1 GROUP BY provider_id`,
      [P1]
    );
    expect(rows[0].utc).toBe('2026-06-10 15:00'); // 08:00 PDT
    const b = await slotAt('2026-06-10 09:00', users[1].id, 'America/New_York');
    const utc = await db.query(
      `SELECT to_char(starts_at AT TIME ZONE 'UTC', 'HH24:MI') AS t FROM slots WHERE id = $1`,
      [b]
    );
    expect(utc.rows[0].t).toBe('13:00'); // 09:00 EDT
  });

  it('never touch schema_migrations', async () => {
    expect(await count('schema_migrations')).toBe(7);
  });
});

describe('reservation integrity', () => {
  it('a slot has at most one held or confirmed reservation', async () => {
    const booked = await slotAt('2026-06-12 08:15'); // confirmed in fixtures
    const err = await pgError(() => hold(booked, C2));
    expect(err).toMatchObject({
      code: '23505',
      constraint: 'reservations_one_active_per_slot',
    });
  });

  it('a cancelled reservation frees the slot', async () => {
    const freed = await slotAt('2026-06-12 10:30'); // cancelled in fixtures
    await expect(hold(freed)).resolves.toBeTruthy();
  });

  it('two clients claiming one slot at the same moment: exactly one wins', async () => {
    const slot = await slotAt('2026-06-10 11:00');
    const other = await connect();
    try {
      const results = await Promise.allSettled([
        hold(slot, C1),
        other.query(
          `INSERT INTO reservations (slot_id, client_id, status, hold_expires_at)
           VALUES ($1, $2, 'held', now() + interval '30 minutes')`,
          [slot, C2]
        ),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find(
        (r) => r.status === 'rejected'
      ) as PromiseRejectedResult;
      expect(rejected.reason).toMatchObject({ code: '23505' });
    } finally {
      await other.end();
    }
  });

  it('an idempotency key is unique per client', async () => {
    await hold(await slotAt('2026-06-10 11:00'), C1, 'retry-key-0001');
    const another = await slotAt('2026-06-10 11:15');
    const err = await pgError(() => hold(another, C1, 'retry-key-0001'));
    expect(err).toMatchObject({ code: '23505' });
  });

  it('a hold needs an expiry; confirmed and cancelled need their timestamps', async () => {
    const slot = await slotAt('2026-06-10 12:00');
    for (const [sql, constraint] of [
      [
        `INSERT INTO reservations (slot_id, client_id, status) VALUES ($1, $2, 'held')`,
        'reservations_hold_has_expiry',
      ],
      [
        `INSERT INTO reservations (slot_id, client_id, status) VALUES ($1, $2, 'confirmed')`,
        'reservations_confirmed_has_time',
      ],
      [
        `INSERT INTO reservations (slot_id, client_id, status) VALUES ($1, $2, 'cancelled')`,
        'reservations_cancelled_has_time',
      ],
    ]) {
      expect(await pgError(() => db.query(sql, [slot, C1]))).toMatchObject({
        code: '23514',
        constraint,
      });
    }
  });

  it('only clients reserve and only providers publish availability', async () => {
    const slot = await slotAt('2026-06-10 12:00');
    expect(await pgError(() => hold(slot, P1))).toMatchObject({
      code: '23503',
    });
    expect(
      await pgError(() =>
        db.query(
          `INSERT INTO availability (provider_id, starts_at, ends_at, timezone)
           VALUES ($1, '2026-07-01T08:00:00Z', '2026-07-01T09:00:00Z', 'UTC')`,
          [C1]
        )
      )
    ).toMatchObject({ code: '23503' });
  });

  it('a slot with an active reservation cannot be deleted with its window', async () => {
    const booked = await slotAt('2026-06-12 08:15');
    const err = await pgError(() =>
      db.query(
        `DELETE FROM availability WHERE id = (SELECT availability_id FROM slots WHERE id = $1)`,
        [booked]
      )
    );
    expect(err).toMatchObject({ code: '23503' });
  });
});

describe('availability and slot integrity', () => {
  it('a provider cannot publish overlapping windows', async () => {
    const err = await pgError(() =>
      db.query(
        `INSERT INTO availability (provider_id, starts_at, ends_at, timezone)
         VALUES ($1, '2026-06-10 14:00'::timestamp AT TIME ZONE 'America/Los_Angeles',
                     '2026-06-10 16:00'::timestamp AT TIME ZONE 'America/Los_Angeles', 'America/Los_Angeles')`,
        [P1]
      )
    );
    expect(err).toMatchObject({
      code: '23P01',
      constraint: 'availability_no_overlap',
    });
  });

  it('rejects unknown time zones and empty or reversed windows', async () => {
    const insert = (start: string, end: string, tz: string) =>
      db.query(
        `INSERT INTO availability (provider_id, starts_at, ends_at, timezone) VALUES ($1, $2, $3, $4)`,
        [P1, start, end, tz]
      );
    expect(
      await pgError(() =>
        insert('2026-07-01T08:00Z', '2026-07-01T09:00Z', 'Mars/Olympus')
      )
    ).toMatchObject({ code: '23514' });
    expect(
      await pgError(() =>
        insert('2026-07-01T09:00Z', '2026-07-01T09:00Z', 'UTC')
      )
    ).toMatchObject({ code: '23514' });
    expect(
      await pgError(() =>
        insert('2026-07-01T10:00Z', '2026-07-01T09:00Z', 'UTC')
      )
    ).toMatchObject({ code: '23514' });
    await expect(
      insert('2026-07-01T08:00Z', '2026-07-01T09:00Z', 'Europe/Berlin')
    ).resolves.toBeTruthy();
  });

  it('a slot must lie inside its window', async () => {
    const { rows } = await db.query(
      `SELECT id, ends_at FROM availability WHERE provider_id = $1 ORDER BY starts_at LIMIT 1`,
      [P1]
    );
    const err = await pgError(() =>
      db.query(
        `INSERT INTO slots (availability_id, provider_id, starts_at, ends_at)
         VALUES ($1, $2, $3, $3::timestamptz + interval '15 minutes')`,
        [rows[0].id, P1, rows[0].ends_at]
      )
    );
    expect(err).toMatchObject({
      code: '23514',
      constraint: 'slots_within_availability',
    });
  });
});
