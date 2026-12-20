/**
 * Synthetic demo data around 2026-06-10 (the date the e2e tests freeze the
 * clock at). No real people: handles match the web app's demo accounts.
 * IDs are fixed (slot IDs derive from provider and start), so a reset
 * always produces identical rows.
 */
import type { Client } from 'pg';
import { hashPassword } from '../http/passwords';

/**
 * Password of every fixture account (local demo and tests only; these
 * accounts exist only in throwaway and local databases).
 */
export const FIXTURE_PASSWORD = 'local-demo-password';
// One scrypt per process: every fixture user shares this hash.
let fixtureHash: Promise<string> | undefined;
const fixturePasswordHash = () =>
  (fixtureHash ??= hashPassword(FIXTURE_PASSWORD));

export const FIXTURE_DATE = '2026-06-10';

export const users = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    handle: 'provider1',
    displayName: 'Provider A',
    role: 'provider',
    timezone: 'America/Los_Angeles',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    handle: 'provider2',
    displayName: 'Provider B',
    role: 'provider',
    timezone: 'America/New_York',
  },
  {
    id: '00000000-0000-4000-8000-000000000011',
    handle: 'client1',
    displayName: 'Client One',
    role: 'client',
    timezone: 'America/Los_Angeles',
  },
  {
    id: '00000000-0000-4000-8000-000000000012',
    handle: 'client2',
    displayName: 'Client Two',
    role: 'client',
    timezone: 'Europe/Berlin',
  },
] as const;

const P1 = users[0].id;
const P2 = users[1].id;
const C1 = users[2].id;
const C2 = users[3].id;

/** Windows in the provider's own zone: [date, start, end]. */
const windows: Record<
  string,
  { tz: string; days: [string, string, string][] }
> = {
  [P1]: {
    tz: 'America/Los_Angeles',
    days: [
      ['2026-06-10', '08:00', '15:00'],
      ['2026-06-11', '09:15', '14:15'],
      ['2026-06-12', '08:00', '15:00'],
      ['2026-06-20', '08:00', '15:00'],
    ],
  },
  [P2]: {
    tz: 'America/New_York',
    days: [
      ['2026-06-10', '09:00', '15:00'],
      ['2026-06-11', '08:00', '15:00'],
      ['2026-06-12', '10:00', '15:00'],
      ['2026-06-13', '08:00', '14:00'],
    ],
  },
};

export const SLOT_MINUTES = 15;

/** Reservations by provider, local start and client. */
const reservations = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    provider: P1,
    local: '2026-06-12 08:15',
    client: C1,
    status: 'confirmed',
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    provider: P1,
    local: '2026-06-12 09:30',
    client: C2,
    status: 'held',
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    provider: P1,
    local: '2026-06-12 10:30',
    client: C2,
    status: 'cancelled',
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    provider: P2,
    local: '2026-06-11 10:00',
    client: C2,
    status: 'confirmed',
  },
] as const;

/** Data tables in dependency order (schema_migrations is never touched). */
export const DATA_TABLES = [
  'sessions',
  'sign_in_throttle',
  'credentials',
  'team_members',
  'reservations',
  'slots',
  'availability',
  'users',
];

/** Replaces all data with the fixtures, in one transaction. */
export async function resetFixtures(db: Client): Promise<void> {
  await db.query('BEGIN');
  try {
    await db.query(`TRUNCATE ${DATA_TABLES.join(', ')} RESTART IDENTITY`);
    for (const u of users) {
      await db.query(
        'INSERT INTO users (id, handle, display_name, role, timezone) VALUES ($1, $2, $3, $4, $5)',
        [u.id, u.handle, u.displayName, u.role, u.timezone]
      );
      await db.query(
        'INSERT INTO credentials (user_id, password_hash) VALUES ($1, $2)',
        [u.id, await fixturePasswordHash()]
      );
    }
    for (const [provider, { tz, days }] of Object.entries(windows)) {
      for (const [date, start, end] of days) {
        // Local wall time -> instant in the provider's zone (DST-aware).
        await db.query(
          `INSERT INTO availability (id, provider_id, starts_at, ends_at, timezone)
           VALUES (md5($1::text || $2)::uuid, $1::uuid,
                   ($2 || ' ' || $3)::timestamp AT TIME ZONE $5,
                   ($2 || ' ' || $4)::timestamp AT TIME ZONE $5, $5)`,
          [provider, date, start, end, tz]
        );
      }
    }
    await db.query(
      `INSERT INTO slots (id, availability_id, provider_id, starts_at, ends_at)
       SELECT md5(a.provider_id::text || g::text)::uuid, a.id, a.provider_id,
              g, g + make_interval(mins => $1)
       FROM availability a,
            generate_series(a.starts_at, a.ends_at - make_interval(mins => $1),
                            make_interval(mins => $1)) AS g`,
      [SLOT_MINUTES]
    );
    // Holds last 30 minutes from the frozen e2e clock (09:00 Pacific).
    const heldUntil = `${FIXTURE_DATE} 09:30`;
    for (const r of reservations) {
      const tz = windows[r.provider].tz;
      await db.query(
        `INSERT INTO reservations
           (id, slot_id, client_id, status, hold_expires_at, confirmed_at, cancelled_at)
         SELECT $1, s.id, $3, $4,
                CASE WHEN $4 = 'held' THEN $6::timestamp AT TIME ZONE 'America/Los_Angeles' END,
                CASE WHEN $4 = 'confirmed' THEN s.starts_at - interval '2 days' END,
                CASE WHEN $4 = 'cancelled' THEN s.starts_at - interval '1 day' END
         FROM slots s
         WHERE s.provider_id = $2 AND s.starts_at = $5::timestamp AT TIME ZONE $7`,
        [r.id, r.provider, r.client, r.status, r.local, heldUntil, tz]
      );
    }
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
