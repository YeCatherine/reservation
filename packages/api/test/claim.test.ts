import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FIXTURE_DATE, resetFixtures, users } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { claimSlot } from '../src/reservations/claim';
import { connect } from './helpers';

const [, , C1, C2] = users.map((u) => u.id);
/** The e2e tests' frozen clock: 09:00 Pacific on the fixture date. */
const NOW = new Date(`${FIXTURE_DATE}T16:00:00Z`);

let db: pg.Client;
/** Separate connections, as separate API requests would have. */
let clients: pg.Client[];

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
  clients = await Promise.all(Array.from({ length: 12 }, () => connect()));
});
afterAll(async () => {
  await Promise.all(clients.map((c) => c.end()));
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
beforeEach(async () => {
  await resetFixtures(db);
});

const slotAt = async (local: string, tz = 'America/Los_Angeles') =>
  (
    await db.query(
      `SELECT id FROM slots WHERE provider_id = $1 AND starts_at = $2::timestamp AT TIME ZONE $3`,
      [users[0].id, local, tz]
    )
  ).rows[0].id as string;

const activeClaims = async (slotId: string) =>
  (
    await db.query(
      `SELECT client_id FROM reservations WHERE slot_id = $1 AND status IN ('held', 'confirmed')`,
      [slotId]
    )
  ).rows.map((r) => r.client_id as string);

describe('claiming a slot', () => {
  it('holds a free slot for 30 minutes', async () => {
    const slot = await slotAt('2026-06-12 11:00');
    const result = await claimSlot(
      clients[0],
      { clientId: C1, slotId: slot, idempotencyKey: 'attempt-0001' },
      { now: NOW }
    );
    expect(result.outcome).toBe('held');
    if (result.outcome !== 'held') return;
    expect(result.reservation.holdExpiresAt?.toISOString()).toBe(
      '2026-06-10T16:30:00.000Z'
    );
    expect(await activeClaims(slot)).toEqual([C1]);
  });

  it('lets exactly one of two simultaneous clients have the slot', async () => {
    const slot = await slotAt('2026-06-12 11:00');
    const results = await Promise.all([
      claimSlot(
        clients[0],
        { clientId: C1, slotId: slot, idempotencyKey: 'client-one-1' },
        { now: NOW }
      ),
      claimSlot(
        clients[1],
        { clientId: C2, slotId: slot, idempotencyKey: 'client-two-1' },
        { now: NOW }
      ),
    ]);
    expect(results.map((r) => r.outcome).sort()).toEqual(['held', 'taken']);
    expect(await activeClaims(slot)).toHaveLength(1);
  });

  it('stays at one winner with twelve simultaneous claims, repeated', async () => {
    for (const local of [
      '2026-06-12 11:15',
      '2026-06-12 11:30',
      '2026-06-12 11:45',
    ]) {
      const slot = await slotAt(local);
      const results = await Promise.all(
        clients.map((c, i) =>
          claimSlot(
            c,
            {
              clientId: i % 2 ? C1 : C2,
              slotId: slot,
              idempotencyKey: `race-${local}-${i}`,
            },
            { now: NOW }
          )
        )
      );
      expect(results.filter((r) => r.outcome === 'held')).toHaveLength(1);
      expect(results.filter((r) => r.outcome === 'taken')).toHaveLength(11);
      expect(await activeClaims(slot)).toHaveLength(1);
    }
  });

  it('answers a retried request with the same reservation, not a second one', async () => {
    const slot = await slotAt('2026-06-12 12:00');
    const input = { clientId: C1, slotId: slot, idempotencyKey: 'retry-me-01' };
    const first = await claimSlot(clients[0], input, { now: NOW });
    const again = await claimSlot(clients[1], input, { now: NOW });
    expect(first.outcome).toBe('held');
    expect(again.outcome).toBe('replayed');
    if (first.outcome !== 'held' || again.outcome !== 'replayed') return;
    expect(again.reservation.id).toBe(first.reservation.id);
    expect(await activeClaims(slot)).toEqual([C1]);
  });

  it('makes one reservation when the same request arrives on several connections at once', async () => {
    const slot = await slotAt('2026-06-12 12:15');
    const input = {
      clientId: C2,
      slotId: slot,
      idempotencyKey: 'double-click',
    };
    const results = await Promise.all(
      clients.slice(0, 6).map((c) => claimSlot(c, input, { now: NOW }))
    );
    const ids = new Set(
      results.map((r) => ('reservation' in r ? r.reservation.id : r.outcome))
    );
    expect(ids.size).toBe(1);
    expect(results.filter((r) => r.outcome === 'held')).toHaveLength(1);
    expect(results.filter((r) => r.outcome === 'replayed')).toHaveLength(5);
    const { rows } = await db.query(
      'SELECT count(*)::int AS n FROM reservations WHERE idempotency_key = $1',
      ['double-click']
    );
    expect(rows[0].n).toBe(1);
  });

  it('answers a late retry with the reservation even once the slot has started', async () => {
    const slot = await slotAt('2026-06-10 10:00');
    const input = {
      clientId: C1,
      slotId: slot,
      idempotencyKey: 'slow-network',
    };
    const first = await claimSlot(clients[0], input, { now: NOW });
    const afterStart = new Date(`${FIXTURE_DATE}T17:05:00Z`); // 10:05 Pacific
    const retry = await claimSlot(clients[1], input, { now: afterStart });
    expect(first.outcome).toBe('held');
    expect(retry.outcome).toBe('replayed');
  });

  it('refuses to reuse a key for a different slot', async () => {
    const a = await slotAt('2026-06-12 12:30');
    const b = await slotAt('2026-06-12 12:45');
    await claimSlot(
      clients[0],
      { clientId: C1, slotId: a, idempotencyKey: 'one-key-only' },
      { now: NOW }
    );
    const other = await claimSlot(
      clients[0],
      { clientId: C1, slotId: b, idempotencyKey: 'one-key-only' },
      { now: NOW }
    );
    expect(other.outcome).toBe('key-reused');
    expect(await activeClaims(b)).toEqual([]);
  });

  it('reports a slot that is already booked or held as taken', async () => {
    // Fixtures: 08:15 confirmed by client one, 09:30 held by client two until 09:30 Pacific.
    for (const local of ['2026-06-12 08:15', '2026-06-12 09:30']) {
      const result = await claimSlot(
        clients[0],
        {
          clientId: C1,
          slotId: await slotAt(local),
          idempotencyKey: `late-${local}`,
        },
        { now: NOW }
      );
      expect(result.outcome).toBe('taken');
    }
  });

  it('lets a slot whose hold ran out be claimed again', async () => {
    const slot = await slotAt('2026-06-12 09:30');
    const later = new Date(NOW.getTime() + 31 * 60_000); // after 09:30 Pacific
    const result = await claimSlot(
      clients[0],
      { clientId: C1, slotId: slot, idempotencyKey: 'after-expiry' },
      { now: later }
    );
    expect(result.outcome).toBe('held');
    const { rows } = await db.query(
      `SELECT status FROM reservations WHERE id = '00000000-0000-4000-8000-000000000102'`
    );
    expect(rows[0].status).toBe('expired');
  });

  it('refuses a slot that has started, and one that does not exist', async () => {
    const started = await claimSlot(
      clients[0],
      {
        clientId: C1,
        slotId: await slotAt('2026-06-10 08:45'),
        idempotencyKey: 'too-late-1',
      },
      { now: NOW }
    );
    expect(started.outcome).toBe('past');
    const missing = await claimSlot(
      clients[0],
      {
        clientId: C1,
        slotId: '00000000-0000-4000-8000-00000000ffff',
        idempotencyKey: 'nowhere-1',
      },
      { now: NOW }
    );
    expect(missing.outcome).toBe('not-found');
  });
});
