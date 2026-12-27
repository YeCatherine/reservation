/**
 * Withdrawing opening hours while a client claims or moves to one of their
 * slots. The client's transaction is paused at a chosen statement, on real
 * connections, so each order of events is exercised every time.
 */
import type { INestApplication } from '@nestjs/common';
import pg from 'pg';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  inject,
  it,
} from 'vitest';
import { createReservationClient } from '../src/client';
import { FIXTURE_DATE, resetFixtures, users } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { createApi } from '../src/http/app';
import { createSession } from '../src/http/auth';
import { claimSlot } from '../src/reservations/claim';
import {
  confirmHold,
  rescheduleReservation,
} from '../src/reservations/lifecycle';
import { connect } from './helpers';

const [P1, , C1] = users.map((u) => u.id);
const NOW = new Date(`${FIXTURE_DATE}T16:00:00Z`);
const SECRET = 'race-test-secret-'.padEnd(40, 'x');
/** Provider A's hours on 20 June: no reservations in the fixtures. */
const WINDOW_START = '2026-06-20T15:00:00Z';
const CONFIRMED_BY_C1 = '00000000-0000-4000-8000-000000000101';

let db: pg.Client;
let pool: pg.Pool;
let app: INestApplication;
let api: ReturnType<typeof createReservationClient>;

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
  pool = new pg.Pool({ connectionString: inject('databaseUrl') });
  app = await createApi({
    pool,
    clock: { now: () => NOW },
    config: { secret: SECRET, demoLogin: false },
  });
  await app.listen(0, '127.0.0.1');
  api = createReservationClient(await app.getUrl());
});
afterAll(async () => {
  await app.close();
  await pool.end();
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
beforeEach(async () => {
  await resetFixtures(db);
  api.signIn((await createSession(pool, SECRET, P1, NOW)).token);
});

/** The window's id and its first two slots. */
async function target() {
  const { rows } = await db.query<{ id: string; window: string }>(
    `SELECT s.id, s.availability_id AS window FROM slots s
       JOIN availability a ON a.id = s.availability_id
      WHERE a.provider_id = $1 AND a.starts_at = $2 ORDER BY s.starts_at LIMIT 2`,
    [P1, WINDOW_START]
  );
  return { window: rows[0].window, slot: rows[0].id, second: rows[1].id };
}

/** Leaves a cancelled booking in the window, so withdrawing keeps the rows. */
const addHistory = (slot: string) =>
  db.query(
    `INSERT INTO reservations (slot_id, client_id, status, cancelled_at)
     VALUES ($1, $2, 'cancelled', $3)`,
    [slot, C1, NOW]
  );

/** Runs `work`, pausing it before `statement` until the withdrawal is under way. */
async function whileWithdrawing<T>(
  window: string,
  statement: string,
  work: (client: pg.PoolClient) => Promise<T>
) {
  const client = await pool.connect();
  let open!: () => void;
  let arrived!: () => void;
  const gate = new Promise<void>((resolve) => (open = resolve));
  const reached = new Promise<void>((resolve) => (arrived = resolve));
  const paused = new Proxy(client, {
    get(real, prop) {
      if (prop !== 'query') return Reflect.get(real, prop);
      return async (sql: string, values?: unknown[]) => {
        if (sql.trim().startsWith(statement)) {
          arrived();
          await gate;
        }
        return real.query(sql, values);
      };
    },
  });
  try {
    const working = work(paused);
    await reached;
    const withdrawing = api
      .DELETE('/availability/{availabilityId}', {
        params: { path: { availabilityId: window } },
      })
      .then((r) => r.response.status);
    // Long enough for the withdrawal to finish, or to wait on our locks.
    await Promise.race([
      withdrawing,
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]);
    open();
    const [result, status] = await Promise.all([working, withdrawing]);
    return { result, status };
  } finally {
    client.release();
  }
}

const liveOnWithdrawn = async () =>
  (
    await db.query(
      `SELECT r.id FROM reservations r JOIN slots s ON s.id = r.slot_id
        WHERE s.withdrawn_at IS NOT NULL AND r.status IN ('held', 'confirmed')`
    )
  ).rowCount;

describe('withdrawing hours while one of their slots is claimed', () => {
  for (const history of [true, false]) {
    for (const statement of ['INSERT', 'COMMIT']) {
      it(`keeps the booking and refuses the withdrawal (claim before ${statement}, ${history ? 'with' : 'no'} history)`, async () => {
        const { window, slot, second } = await target();
        if (history) await addHistory(second);
        const { result, status } = await whileWithdrawing(
          window,
          statement,
          (client) =>
            claimSlot(
              client,
              { clientId: C1, slotId: slot, idempotencyKey: 'race-claim' },
              { now: NOW }
            )
        );
        expect(result.outcome).toBe('held');
        expect(status).toBe(409);
        expect(await liveOnWithdrawn()).toBe(0);
        if (result.outcome !== 'held') return;
        const confirmed = await confirmHold(
          db,
          { reservationId: result.reservation.id, clientId: C1 },
          { now: NOW }
        );
        expect(confirmed.outcome).toBe('confirmed');
      });
    }
  }

  it('answers not-found when the withdrawal came first', async () => {
    const { window, slot, second } = await target();
    await addHistory(second);
    const { result, status } = await whileWithdrawing(
      window,
      'SELECT starts_at',
      (client) =>
        claimSlot(
          client,
          { clientId: C1, slotId: slot, idempotencyKey: 'race-late' },
          { now: NOW }
        )
    );
    expect(status).toBe(204);
    expect(result.outcome).toBe('not-found');
  });

  for (const statement of ['UPDATE reservations r', 'COMMIT']) {
    it(`keeps a booking being moved into the hours (before ${statement})`, async () => {
      const { window, slot, second } = await target();
      await addHistory(second);
      const { result, status } = await whileWithdrawing(
        window,
        statement,
        (client) =>
          rescheduleReservation(
            client,
            { reservationId: CONFIRMED_BY_C1, clientId: C1, toSlotId: slot },
            { now: NOW }
          )
      );
      expect(result.outcome).toBe('moved');
      expect(status).toBe(409);
      expect(await liveOnWithdrawn()).toBe(0);
    });
  }

  it('does not deadlock when a booking moves within the hours', async () => {
    const { window, slot, second } = await target();
    await db.query('UPDATE reservations SET slot_id = $1 WHERE id = $2', [
      slot,
      CONFIRMED_BY_C1,
    ]);
    const { result, status } = await whileWithdrawing(
      window,
      'SELECT s.starts_at',
      (client) =>
        rescheduleReservation(
          client,
          { reservationId: CONFIRMED_BY_C1, clientId: C1, toSlotId: second },
          { now: NOW }
        )
    );
    expect(result.outcome).toBe('moved');
    expect(status).toBe(409);
  });
});
