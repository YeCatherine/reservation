/**
 * The REST API end to end: a real HTTP server on a random port, the
 * throwaway database, a fixed clock and the generated typed client. Every
 * response is checked against the status codes and schemas the OpenAPI
 * contract declares for its operation.
 */
import type { INestApplication } from '@nestjs/common';
import pg from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { createReservationClient, type ReservationClient } from '../src/client';
import {
  FIXTURE_DATE,
  FIXTURE_PASSWORD,
  resetFixtures,
  users,
} from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { createSession, issueToken } from '../src/http/auth';
import { createApi } from '../src/http/app';
import { document } from '../src/http/openapi';
import { responseSchema, validator } from '../src/http/validation';
import { connect } from './helpers';
import { inject } from 'vitest';

const [P1, P2, C1, C2] = users.map((u) => u.id);
const SECRET = 'test-secret-'.padEnd(40, 'x');
let now = new Date(`${FIXTURE_DATE}T16:00:00Z`); // 09:00 Pacific
const minutes = (m: number) => new Date(now.getTime() + m * 60_000);

let db: pg.Client;
let pool: pg.Pool;
let app: INestApplication;
let baseUrl: string;
/** Contract problems seen in any response: must stay empty. */
const violations: string[] = [];

/** The OpenAPI path template a concrete URL path belongs to. */
function templateOf(path: string): string | undefined {
  return Object.keys(document.paths).find((template) =>
    new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`).test(path)
  );
}

async function checkContract(request: Request, response: Response) {
  const path = new URL(request.url).pathname;
  const template = templateOf(path);
  const method = request.method.toLowerCase();
  const operation =
    template &&
    (document.paths as Record<string, Record<string, { responses: object }>>)[
      template
    ][method];
  if (!operation) {
    violations.push(`${request.method} ${path}: not in the contract`);
    return;
  }
  if (!(String(response.status) in operation.responses)) {
    violations.push(
      `${request.method} ${template}: undeclared status ${response.status}`
    );
    return;
  }
  if (response.status === 204) return;
  const schema = responseSchema(template, method, response.status);
  const body = await response.clone().json();
  const fn = validator(schema ?? {});
  if (schema && !fn(body)) {
    violations.push(
      `${request.method} ${template} ${response.status}: ${JSON.stringify(fn.errors)}`
    );
  }
}

function client(token?: string): ReservationClient {
  const api = createReservationClient(baseUrl);
  api.use({
    async onResponse({ request, response }) {
      await checkContract(request, response);
      return response;
    },
  });
  if (token) api.signIn(token);
  return api;
}
/**
 * One session per fixture user, created after each fixture reset. They last
 * 30 days because tests move the clock across days; real sessions last
 * SESSION_HOURS (see "a session ends at its expiry").
 */
const sessionOf = new Map<string, string>();
const as = (userId: string) =>
  client(issueToken(SECRET, userId, now, sessionOf.get(userId)!).token);

const slotAt = async (
  local: string,
  provider = P1,
  tz = 'America/Los_Angeles'
) =>
  (
    await db.query(
      'SELECT id FROM slots WHERE provider_id = $1 AND starts_at = $2::timestamp AT TIME ZONE $3',
      [provider, local, tz]
    )
  ).rows[0].id as string;

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
  pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 8 });
  app = await createApi({
    pool,
    config: { secret: SECRET, demoLogin: true },
    clock: { now: () => now },
  });
  await app.listen(0, '127.0.0.1');
  baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
afterEach(() => {
  // Every response of the test matched the contract.
  expect(violations.splice(0)).toEqual([]);
});
beforeEach(async () => {
  now = new Date(`${FIXTURE_DATE}T16:00:00Z`);
  await resetFixtures(db);
  sessionOf.clear();
  for (const u of users) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO sessions (user_id, created_at, expires_at)
       VALUES ($1, $2, $2::timestamptz + interval '30 days') RETURNING id`,
      [u.id, now]
    );
    sessionOf.set(u.id, rows[0].id);
  }
});

describe('signing in', () => {
  it('signs in a demo user and returns who they are', async () => {
    const api = client();
    const { data, response } = await api.POST('/auth/demo-login', {
      body: { handle: 'client1' },
    });
    expect(response.status).toBe(200);
    expect(data?.user).toMatchObject({
      id: C1,
      role: 'client',
      handle: 'client1',
    });
    api.signIn(data!.token);
    expect((await api.GET('/me')).data?.id).toBe(C1);
  });

  it('refuses missing, forged, tampered and expired tokens', async () => {
    expect((await client().GET('/me')).response.status).toBe(401);
    expect((await client('nonsense').GET('/me')).response.status).toBe(401);
    const forged = issueToken(
      'another-secret'.padEnd(40, 'y'),
      C1,
      now,
      sessionOf.get(C1)!
    ).token;
    expect((await client(forged).GET('/me')).response.status).toBe(401);
    const [payload, signature] = issueToken(
      SECRET,
      C1,
      now,
      sessionOf.get(C1)!
    ).token.split('.');
    const otherUser = Buffer.from(
      JSON.stringify({ sub: P1, sid: sessionOf.get(C1), exp: 9_999_999_999 })
    ).toString('base64url');
    expect(
      (await client(`${otherUser}.${signature}`).GET('/me')).response.status
    ).toBe(401);
    expect(payload).not.toBe(otherUser);
    const old = issueToken(
      SECRET,
      C1,
      new Date(now.getTime() - 13 * 3_600_000),
      sessionOf.get(C1)!
    ).token;
    expect((await client(old).GET('/me')).response.status).toBe(401);
  });

  it('answers an unknown handle and a malformed body clearly', async () => {
    expect(
      (await client().POST('/auth/demo-login', { body: { handle: 'nobody' } }))
        .response.status
    ).toBe(404);
    const bad = await client().POST('/auth/demo-login', {
      body: { handle: 'client1', admin: true } as never,
    });
    expect(bad.response.status).toBe(400);
    expect(JSON.stringify(bad.error)).toContain('admin');
  });
});

describe('sessions', () => {
  const login = async (handle: string) => {
    const { data } = await client().POST('/auth/login', {
      body: { handle, password: FIXTURE_PASSWORD },
    });
    return data!.token;
  };

  it('signing out ends the token on every copy of it, not only this device', async () => {
    const token = await login('client1');
    const phone = client(token);
    const copied = client(token);
    expect((await copied.GET('/me')).response.status).toBe(200);
    expect(await phone.logout()).toBe(true);
    expect((await phone.GET('/me')).response.status).toBe(401);
    expect((await copied.GET('/me')).response.status).toBe(401);
    // Signing out twice: the session is already ended.
    expect((await client(token).POST('/auth/logout', {})).response.status).toBe(
      401
    );
  });

  it("signing out everywhere ends that user's sessions and no one else's", async () => {
    const laptop = client(await login('client1'));
    const phone = client(await login('client1'));
    const someoneElse = client(await login('client2'));
    expect(await phone.logout({ everywhere: true })).toBe(true);
    expect((await laptop.GET('/me')).response.status).toBe(401);
    expect((await someoneElse.GET('/me')).response.status).toBe(200);
    // A new sign-in works again.
    expect((await client(await login('client1')).GET('/me')).data?.id).toBe(C1);
  });

  it('refuses tokens without a session, for an unknown session, or for another user', async () => {
    const legacy = Buffer.from(
      JSON.stringify({ sub: C1, exp: 9_999_999_999 })
    ).toString('base64url');
    const { createHmac } = await import('node:crypto');
    const sig = createHmac('sha256', SECRET).update(legacy).digest('base64url');
    expect((await client(`${legacy}.${sig}`).GET('/me')).response.status).toBe(
      401
    );
    const unknown = issueToken(
      SECRET,
      C1,
      now,
      '00000000-0000-4000-8000-000000000000'
    ).token;
    expect((await client(unknown).GET('/me')).response.status).toBe(401);
    // A valid signature over C2's id with C1's session must not pass.
    const crossed = issueToken(SECRET, C2, now, sessionOf.get(C1)!).token;
    expect((await client(crossed).GET('/me')).response.status).toBe(401);
  });

  it('a session ends at its expiry even if never signed out', async () => {
    const { token } = await createSession(pool, SECRET, C1, now);
    expect((await client(token).GET('/me')).response.status).toBe(200);
    now = new Date(now.getTime() + 12 * 3_600_000 + 1000);
    expect((await client(token).GET('/me')).response.status).toBe(401);
  });

  it('refuses to sign out without a session', async () => {
    expect((await client().POST('/auth/logout', {})).response.status).toBe(401);
    expect((await client().POST('/auth/logout-all', {})).response.status).toBe(
      401
    );
  });
});

describe('password sign-in', () => {
  const login = (handle: string, password: string) =>
    client().POST('/auth/login', { body: { handle, password } });

  it('signs in with handle and password, without exposing the hash', async () => {
    const { data, response } = await login('provider1', FIXTURE_PASSWORD);
    expect(response.status).toBe(200);
    expect(data?.user).toMatchObject({ id: P1, role: 'provider' });
    expect(JSON.stringify(data)).not.toMatch(/scrypt|password/i);
    expect((await client(data!.token).GET('/me')).data?.id).toBe(P1);
  });

  it('answers a wrong password and an unknown handle the same way', async () => {
    const wrong = await login('client1', 'not-the-password');
    const unknown = await login('nobody', FIXTURE_PASSWORD);
    expect(wrong.response.status).toBe(401);
    expect(unknown.response.status).toBe(401);
    expect(wrong.error).toEqual(unknown.error);
  });

  it('locks a handle for the rest of the window after 5 wrong passwords', async () => {
    for (let i = 0; i < 5; i++)
      expect((await login('client1', 'wrong-' + i)).response.status).toBe(401);
    const locked = await login('client1', FIXTURE_PASSWORD);
    expect(locked.response.status).toBe(429);
    expect(locked.response.headers.get('retry-after')).toBe('900');
    // Other handles are not affected.
    expect((await login('client2', FIXTURE_PASSWORD)).response.status).toBe(
      200
    );
    now = minutes(10);
    expect(
      (await login('client1', FIXTURE_PASSWORD)).response.headers.get(
        'retry-after'
      )
    ).toBe('300');
    now = minutes(6);
    expect((await login('client1', FIXTURE_PASSWORD)).response.status).toBe(
      200
    );
  });

  it('a success clears earlier failures', async () => {
    for (let i = 0; i < 4; i++) await login('client1', 'wrong-' + i);
    expect((await login('client1', FIXTURE_PASSWORD)).response.status).toBe(
      200
    );
    for (let i = 0; i < 4; i++)
      expect((await login('client1', 'wrong-' + i)).response.status).toBe(401);
  });

  it('parallel guesses cannot get past the limit', async () => {
    const answers = await Promise.all(
      Array.from({ length: 12 }, (_, i) => login('client2', 'guess-' + i))
    );
    const statuses = answers.map((a) => a.response.status).sort();
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(7);
    const { rows } = await db.query(
      "SELECT failures FROM sign_in_throttle WHERE handle = 'client2'"
    );
    expect(rows[0].failures).toBe(5);
    expect((await login('client2', FIXTURE_PASSWORD)).response.status).toBe(
      429
    );
  });

  it('throttles unknown handles too, so a lockout does not reveal an account', async () => {
    for (let i = 0; i < 5; i++) await login('ghost_user', 'x' + i);
    expect((await login('ghost_user', 'x')).response.status).toBe(429);
  });
});

describe('creating an account', () => {
  const body = {
    handle: 'new_client',
    displayName: '  New Client ',
    password: 'a long enough passphrase',
    role: 'client' as const,
    timezone: 'Europe/Berlin',
  };

  it('creates the account, signs it in and stores only a hash', async () => {
    const { data, response } = await client().POST('/auth/register', { body });
    expect(response.status).toBe(201);
    expect(data?.user).toMatchObject({
      handle: 'new_client',
      displayName: 'New Client',
      role: 'client',
      timezone: 'Europe/Berlin',
    });
    expect((await client(data!.token).GET('/me')).data?.handle).toBe(
      'new_client'
    );
    const { rows } = await db.query(
      'SELECT password_hash FROM credentials WHERE user_id = $1',
      [data!.user.id]
    );
    expect(rows[0].password_hash).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(rows[0].password_hash).not.toContain(body.password);
    const again = await client().POST('/auth/login', {
      body: { handle: 'new_client', password: body.password },
    });
    expect(again.response.status).toBe(200);
  });

  it('refuses a taken handle, a short password, an unknown zone and extra fields', async () => {
    expect(
      (
        await client().POST('/auth/register', {
          body: { ...body, handle: 'client1' },
        })
      ).response.status
    ).toBe(409);
    expect(
      (
        await client().POST('/auth/register', {
          body: { ...body, password: 'short' },
        })
      ).response.status
    ).toBe(400);
    expect(
      (
        await client().POST('/auth/register', {
          body: { ...body, timezone: 'Mars/Base' },
        })
      ).response.status
    ).toBe(400);
    expect(
      (
        await client().POST('/auth/register', {
          body: { ...body, role: 'admin' } as never,
        })
      ).response.status
    ).toBe(400);
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM users WHERE handle = 'new_client'"
    );
    expect(rows[0].n).toBe(0);
  });
});

describe('slots', () => {
  it("lists a provider's day with taken and past slots, without saying who holds them", async () => {
    const { data } = await as(C2).GET('/providers/{providerId}/slots', {
      params: {
        path: { providerId: P1 },
        query: { from: '2026-06-12T07:00:00Z', to: '2026-06-13T07:00:00Z' },
      },
    });
    expect(data).toHaveLength(28);
    const at = (iso: string) => data!.find((s) => s.startsAt === iso)?.status;
    expect(at('2026-06-12T15:15:00.000Z')).toBe('taken'); // 08:15 confirmed
    expect(at('2026-06-12T16:30:00.000Z')).toBe('taken'); // 09:30 held until 09:30 today
    expect(at('2026-06-12T17:30:00.000Z')).toBe('free'); // 10:30 cancelled
    expect(Object.keys(data![0]).sort()).toEqual([
      'endsAt',
      'id',
      'providerId',
      'startsAt',
      'status',
    ]);
    const today = await as(C2).GET('/providers/{providerId}/slots', {
      params: {
        path: { providerId: P1 },
        query: { from: '2026-06-10T15:00:00Z', to: '2026-06-10T16:45:00Z' },
      },
    });
    expect(today.data?.map((s) => s.status)).toEqual([
      'past',
      'past',
      'past',
      'past',
      'past',
      'free',
      'free',
    ]);
    now = minutes(31); // the hold has run out
    const later = await as(C2).GET('/providers/{providerId}/slots', {
      params: {
        path: { providerId: P1 },
        query: { from: '2026-06-12T16:30:00Z', to: '2026-06-12T16:45:00Z' },
      },
    });
    expect(later.data?.[0].status).toBe('free');
  });

  it('rejects bad ranges and unknown providers', async () => {
    const get = (providerId: string, from: string, to: string) =>
      as(C1).GET('/providers/{providerId}/slots', {
        params: { path: { providerId }, query: { from, to } },
      });
    expect(
      (await get(P1, 'yesterday', '2026-06-12T00:00:00Z')).response.status
    ).toBe(400);
    expect(
      (await get(P1, '2026-06-12T00:00:00Z', '2026-06-11T00:00:00Z')).response
        .status
    ).toBe(400);
    expect(
      (await get(P1, '2026-06-01T00:00:00Z', '2026-07-15T00:00:00Z')).response
        .status
    ).toBe(400);
    expect(
      (await get('not-a-uuid', '2026-06-12T00:00:00Z', '2026-06-13T00:00:00Z'))
        .response.status
    ).toBe(400);
    expect(
      (await get(C1, '2026-06-12T00:00:00Z', '2026-06-13T00:00:00Z')).response
        .status
    ).toBe(404);
  });
});

describe('reserving', () => {
  it('holds, confirms and lists a reservation; a retry returns the same one', async () => {
    const api = as(C1);
    const slotId = await slotAt('2026-06-12 11:00');
    const body = { slotId, idempotencyKey: 'web-attempt-1' };
    const held = await api.POST('/reservations', { body });
    expect(held.response.status).toBe(201);
    expect(held.data).toMatchObject({
      status: 'held',
      holdExpiresAt: '2026-06-10T16:30:00.000Z',
      providerId: P1,
    });
    const retry = await api.POST('/reservations', { body });
    expect(retry.response.status).toBe(200);
    expect(retry.data?.id).toBe(held.data?.id);
    now = minutes(10);
    const confirmed = await api.POST('/reservations/{reservationId}/confirm', {
      params: { path: { reservationId: held.data!.id } },
    });
    expect(confirmed.data?.status).toBe('confirmed');
    const mine = await api.GET('/reservations');
    expect(mine.data?.map((r) => r.status)).toContain('confirmed');
    expect(mine.data?.every((r) => r.clientId === C1)).toBe(true);
  });

  it('gives one of two simultaneous clients the slot and the other a 409', async () => {
    const slotId = await slotAt('2026-06-12 11:15');
    const [a, b] = await Promise.all([
      as(C1).POST('/reservations', {
        body: { slotId, idempotencyKey: 'race-client-1' },
      }),
      as(C2).POST('/reservations', {
        body: { slotId, idempotencyKey: 'race-client-2' },
      }),
    ]);
    expect([a.response.status, b.response.status].sort()).toEqual([201, 409]);
  });

  it('maps every refusal to its declared status', async () => {
    const api = as(C1);
    const post = (slotId: string, idempotencyKey: string) =>
      api.POST('/reservations', { body: { slotId, idempotencyKey } });
    expect(
      (await post(await slotAt('2026-06-12 08:15'), 'taken-slot-1')).response
        .status
    ).toBe(409);
    expect(
      (await post(await slotAt('2026-06-10 08:00'), 'past-slot-01')).response
        .status
    ).toBe(422);
    expect(
      (await post('00000000-0000-4000-8000-00000000ffff', 'no-such-slot'))
        .response.status
    ).toBe(404);
    await post(await slotAt('2026-06-12 12:00'), 'reused-key-1');
    expect(
      (await post(await slotAt('2026-06-12 12:15'), 'reused-key-1')).response
        .status
    ).toBe(422);
    expect(
      (
        await api.POST('/reservations', {
          body: { slotId: 'x', idempotencyKey: 'short' },
        })
      ).response.status
    ).toBe(400);
    expect(
      (
        await as(P1).POST('/reservations', {
          body: {
            slotId: await slotAt('2026-06-12 12:30'),
            idempotencyKey: 'provider-try',
          },
        })
      ).response.status
    ).toBe(403);
  });

  it('refuses a late confirmation and frees the slot', async () => {
    const slotId = await slotAt('2026-06-12 12:45');
    const held = await as(C1).POST('/reservations', {
      body: { slotId, idempotencyKey: 'too-slow-01' },
    });
    now = minutes(30);
    const late = await as(C1).POST('/reservations/{reservationId}/confirm', {
      params: { path: { reservationId: held.data!.id } },
    });
    expect(late.response.status).toBe(409);
    expect(
      (
        await as(C2).POST('/reservations', {
          body: { slotId, idempotencyKey: 'next-in-line' },
        })
      ).response.status
    ).toBe(201);
  });

  it('keeps reservations private: others get 404 and their own lists', async () => {
    const theirs = '00000000-0000-4000-8000-000000000101'; // confirmed by client one
    const confirm = await as(C2).POST('/reservations/{reservationId}/confirm', {
      params: { path: { reservationId: theirs } },
    });
    const cancel = await as(C2).POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: theirs } },
    });
    expect([confirm.response.status, cancel.response.status]).toEqual([
      404, 404,
    ]);
    const c2 = await as(C2).GET('/reservations');
    expect(c2.data?.map((r) => r.id)).not.toContain(theirs);
    const provider1 = await as(P1).GET('/reservations');
    expect(provider1.data?.every((r) => r.providerId === P1)).toBe(true);
    expect(provider1.data?.map((r) => r.id)).toContain(theirs);
    const provider2 = await as(P2).GET('/reservations');
    expect(provider2.data?.map((r) => r.id)).not.toContain(theirs);
  });

  it('cancels until the slot starts', async () => {
    const theirs = '00000000-0000-4000-8000-000000000101';
    const done = await as(C1).POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: theirs } },
    });
    expect(done.data?.status).toBe('cancelled');
    const again = await as(C1).POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: theirs } },
    });
    expect(again.response.status).toBe(200);
    now = new Date('2026-06-12T15:20:00Z');
    const slotId = await slotAt('2026-06-12 13:00');
    const held = await as(C1).POST('/reservations', {
      body: { slotId, idempotencyKey: 'late-cancel' },
    });
    now = new Date('2026-06-12T20:05:00Z'); // 13:05 Pacific
    const late = await as(C1).POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: held.data!.id } },
    });
    expect(late.response.status).toBe(409);
  });

  it('moves a confirmed booking to a free time of the same provider', async () => {
    const mine = '00000000-0000-4000-8000-000000000101'; // confirmed by client one
    const to = await slotAt('2026-06-12 12:15');
    const reschedule = (who: string, slotId: string) =>
      as(who).POST('/reservations/{reservationId}/reschedule', {
        params: { path: { reservationId: mine } },
        body: { slotId },
      });
    const moved = await reschedule(C1, to);
    expect(moved.response.status).toBe(200);
    expect(moved.data).toMatchObject({ slotId: to, status: 'confirmed' });
    expect((await reschedule(C1, to)).response.status).toBe(200);
    // Not theirs to move.
    expect((await reschedule(C2, to)).response.status).toBe(404);
    // A time someone holds.
    const blocking = await as(C2).POST('/reservations', {
      body: {
        slotId: await slotAt('2026-06-12 12:30'),
        idempotencyKey: 'blocking-move',
      },
    });
    expect(blocking.response.status).toBe(201);
    const taken = await reschedule(C1, await slotAt('2026-06-12 12:30'));
    expect(taken.response.status).toBe(409);
    // Not a slot id at all.
    expect((await reschedule(C1, 'not-a-uuid')).response.status).toBe(400);
  });
});

describe('availability', () => {
  const window = {
    startsAt: '2026-06-15T15:00:00Z',
    endsAt: '2026-06-15T17:00:00Z',
    timezone: 'America/Los_Angeles',
  };

  it('lets a provider publish, list and withdraw a window', async () => {
    const api = as(P1);
    const created = await api.POST('/availability', { body: window });
    expect(created.response.status).toBe(201);
    expect(created.data).toMatchObject({ slotCount: 8, providerId: P1 });
    expect((await api.GET('/availability')).data?.map((a) => a.id)).toContain(
      created.data!.id
    );
    expect(
      (await api.POST('/availability', { body: window })).response.status
    ).toBe(409);
    const gone = await api.DELETE('/availability/{availabilityId}', {
      params: { path: { availabilityId: created.data!.id } },
    });
    expect(gone.response.status).toBe(204);
  });

  it('validates the window', async () => {
    const post = (body: typeof window) =>
      as(P1).POST('/availability', { body });
    expect(
      (await post({ ...window, timezone: 'Mars/Olympus' })).response.status
    ).toBe(400);
    expect(
      (await post({ ...window, endsAt: window.startsAt })).response.status
    ).toBe(400);
    expect(
      (await post({ ...window, startsAt: '2026-06-15T15:07:00Z' })).response
        .status
    ).toBe(400);
    expect(
      (await post({ ...window, startsAt: '2026-06-01T15:00:00Z' })).response
        .status
    ).toBe(400);
    expect(
      (await post({ ...window, endsAt: '2026-06-16T15:00:00Z' })).response
        .status
    ).toBe(400);
  });

  it('keeps windows to their owner and protects reserved ones', async () => {
    expect(
      (await as(C1).POST('/availability', { body: window })).response.status
    ).toBe(403);
    const fixtureWindow = (
      await db.query(
        "SELECT id FROM availability WHERE provider_id = $1 AND starts_at::date = '2026-06-12'",
        [P1]
      )
    ).rows[0].id;
    expect(
      (
        await as(P2).DELETE('/availability/{availabilityId}', {
          params: { path: { availabilityId: fixtureWindow } },
        })
      ).response.status
    ).toBe(404);
    expect(
      (
        await as(P1).DELETE('/availability/{availabilityId}', {
          params: { path: { availabilityId: fixtureWindow } },
        })
      ).response.status
    ).toBe(409);
  });
  it('withdraws hours whose reservations are only history, and keeps that history', async () => {
    const created = await as(P1).POST('/availability', { body: window });
    expect(created.response.status).toBe(201);
    const slotId = (
      await db.query(
        'SELECT id FROM slots WHERE availability_id = $1 ORDER BY starts_at LIMIT 2',
        [created.data!.id]
      )
    ).rows.map((r) => r.id as string);
    // One reservation cancelled, one hold that ran out.
    const cancelled = await as(C1).POST('/reservations', {
      body: { slotId: slotId[0], idempotencyKey: 'history-cancelled' },
    });
    await as(C1).POST('/reservations/{reservationId}/cancel', {
      params: { path: { reservationId: cancelled.data!.id } },
    });
    const lapsed = await as(C2).POST('/reservations', {
      body: { slotId: slotId[1], idempotencyKey: 'history-lapsed' },
    });
    expect(lapsed.response.status).toBe(201);
    now = new Date(now.getTime() + 31 * 60_000);

    const withdrawn = await as(P1).DELETE('/availability/{availabilityId}', {
      params: { path: { availabilityId: created.data!.id } },
    });
    expect(withdrawn.response.status).toBe(204);

    // Gone for everyone: not listed, no slots, cannot be claimed.
    const listed = await as(P1).GET('/availability');
    expect(listed.data?.map((w) => w.id)).not.toContain(created.data!.id);
    const slots = await as(C2).GET('/providers/{providerId}/slots', {
      params: {
        path: { providerId: P1 },
        query: { from: window.startsAt, to: window.endsAt },
      },
    });
    expect(slots.data).toEqual([]);
    const claim = await as(C2).POST('/reservations', {
      body: { slotId: slotId[0], idempotencyKey: 'after-withdraw' },
    });
    expect(claim.response.status).toBe(404);

    // The clients' history stays.
    const mine = await as(C1).GET('/reservations');
    expect(mine.data?.find((r) => r.id === cancelled.data!.id)?.status).toBe(
      'cancelled'
    );

    // The same hours can be published again.
    const again = await as(P1).POST('/availability', { body: window });
    expect(again.response.status).toBe(201);
  });

  it('still refuses to withdraw hours with a live hold or booking', async () => {
    const created = await as(P1).POST('/availability', { body: window });
    const slotId = (
      await db.query(
        'SELECT id FROM slots WHERE availability_id = $1 LIMIT 1',
        [created.data!.id]
      )
    ).rows[0].id as string;
    await as(C1).POST('/reservations', {
      body: { slotId, idempotencyKey: 'live-hold-1' },
    });
    const refused = await as(P1).DELETE('/availability/{availabilityId}', {
      params: { path: { availabilityId: created.data!.id } },
    });
    expect(refused.response.status).toBe(409);
    expect(
      (await as(P1).GET('/availability')).data?.map((w) => w.id)
    ).toContain(created.data!.id);
  });
});

describe('team', () => {
  const window = {
    startsAt: '2026-06-15T15:00:00Z',
    endsAt: '2026-06-15T17:00:00Z',
    timezone: 'America/Los_Angeles',
  };
  const share = (
    owner: string,
    handle: string,
    permission: 'view' | 'manage'
  ) =>
    as(owner).PUT('/team/{handle}', {
      params: { path: { handle } },
      body: { permission },
    });
  const unshare = (owner: string, handle: string) =>
    as(owner).DELETE('/team/{handle}', { params: { path: { handle } } });
  const onP1 = { params: { query: { providerId: P1 } } };

  it('lets an owner add, list, change and remove a member', async () => {
    const added = await share(P1, 'provider2', 'view');
    expect(added.response.status).toBe(200);
    expect(added.data).toMatchObject({
      member: { id: P2, handle: 'provider2', displayName: 'Provider B' },
      permission: 'view',
    });
    expect((await as(P1).GET('/team')).data).toEqual([added.data]);
    expect((await as(P2).GET('/team/calendars')).data).toMatchObject([
      { provider: { id: P1, handle: 'provider1' }, permission: 'view' },
    ]);
    // The member's own team is a different list.
    expect((await as(P2).GET('/team')).data).toEqual([]);

    const changed = await share(P1, 'provider2', 'manage');
    expect(changed.data?.permission).toBe('manage');
    expect((await as(P1).GET('/team')).data).toHaveLength(1);

    expect((await unshare(P1, 'provider2')).response.status).toBe(204);
    expect((await as(P2).GET('/team/calendars')).data).toEqual([]);
    expect((await unshare(P1, 'provider2')).response.status).toBe(404);
  });

  it('refuses clients, oneself, clients as members and bad input', async () => {
    expect((await share(C1, 'provider2', 'view')).response.status).toBe(403);
    expect((await as(C1).GET('/team')).response.status).toBe(403);
    expect((await share(P1, 'client1', 'view')).response.status).toBe(404);
    expect((await share(P1, 'nobody', 'view')).response.status).toBe(404);
    expect((await share(P1, 'provider1', 'manage')).response.status).toBe(422);
    const bad = await as(P1).PUT('/team/{handle}', {
      params: { path: { handle: 'provider2' } },
      body: { permission: 'owner' as 'view' },
    });
    expect(bad.response.status).toBe(400);
  });

  it('lets a viewer see the calendar but not change it', async () => {
    await share(P1, 'provider2', 'view');
    const own = await as(P1).GET('/availability');
    const seen = await as(P2).GET('/availability', onP1);
    expect(seen.response.status).toBe(200);
    expect(seen.data).toEqual(own.data);
    expect((await as(P2).GET('/reservations', onP1)).data).toEqual(
      (await as(P1).GET('/reservations')).data
    );
    expect(
      (await as(P2).POST('/availability', { ...onP1, body: window })).response
        .status
    ).toBe(403);
    const withdraw = await as(P2).DELETE('/availability/{availabilityId}', {
      params: {
        path: { availabilityId: own.data![0].id },
        query: { providerId: P1 },
      },
    });
    expect(withdraw.response.status).toBe(403);
    expect((await as(P1).GET('/availability')).data).toEqual(own.data);
  });

  it("lets a manager publish and withdraw on the owner's calendar", async () => {
    await share(P1, 'provider2', 'manage');
    const created = await as(P2).POST('/availability', {
      ...onP1,
      body: window,
    });
    expect(created.response.status).toBe(201);
    expect(created.data).toMatchObject({ providerId: P1, slotCount: 8 });
    const ids = async (user: string) =>
      (await as(user).GET('/availability')).data?.map((a) => a.id);
    expect(await ids(P1)).toContain(created.data!.id);
    expect(await ids(P2)).not.toContain(created.data!.id);
    expect(
      (await as(P2).POST('/availability', { ...onP1, body: window })).response
        .status
    ).toBe(409);
    const gone = await as(P2).DELETE('/availability/{availabilityId}', {
      params: {
        path: { availabilityId: created.data!.id },
        query: { providerId: P1 },
      },
    });
    expect(gone.response.status).toBe(204);
    expect(await ids(P1)).not.toContain(created.data!.id);
  });

  it('hides calendars that are not shared, and access ends when removed', async () => {
    expect((await as(P2).GET('/availability', onP1)).response.status).toBe(404);
    expect((await as(P2).GET('/reservations', onP1)).response.status).toBe(404);
    expect((await as(C1).GET('/availability', onP1)).response.status).toBe(403);
    expect((await as(C1).GET('/reservations', onP1)).response.status).toBe(403);
    const badId = await as(P2).GET('/availability', {
      params: { query: { providerId: 'not-a-uuid' } },
    });
    expect(badId.response.status).toBe(400);

    await share(P1, 'provider2', 'manage');
    await unshare(P1, 'provider2');
    expect(
      (await as(P2).POST('/availability', { ...onP1, body: window })).response
        .status
    ).toBe(404);
  });

  it('removes memberships with the member', async () => {
    await share(P1, 'provider2', 'manage');
    // Provider B's fixture bookings keep their slots; clear them first.
    await db.query(
      'DELETE FROM reservations r USING slots s WHERE s.id = r.slot_id AND s.provider_id = $1',
      [P2]
    );
    await db.query('DELETE FROM users WHERE id = $1', [P2]);
    expect((await as(P1).GET('/team')).data).toEqual([]);
  });
});

describe('the contract', () => {
  it('is served and the health check reaches the database', async () => {
    const health = await client().GET('/health');
    expect(health.data).toEqual({ status: 'ok' });
    const served = await fetch(`${baseUrl}/openapi.json`).then(
      (r) => r.json() as Promise<{ openapi: string; paths: object }>
    );
    expect(served.openapi).toBe('3.1.0');
    expect(Object.keys(served.paths)).toEqual(Object.keys(document.paths));
  });

  it('does not leak internals on unexpected input', async () => {
    const response = await fetch(`${baseUrl}/reservations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${issueToken(SECRET, C1, now, sessionOf.get(C1)!).token}`,
      },
      body: '{not json',
    });
    expect(response.status).toBe(400);
    expect(response.headers.get('x-powered-by')).toBeNull();
    const text = await response.text();
    expect(text).not.toMatch(/at \w+ \(|node_modules/);
  });
});
