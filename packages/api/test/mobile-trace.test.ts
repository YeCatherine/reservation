/**
 * The native app's requests over real HTTP: the typed client with request
 * tracing (as mobile/src/api.ts sets it up) sends a W3C traceparent on every
 * call, and the API continues that trace down to the database spans.
 */
import type { INestApplication } from '@nestjs/common';
import {
  createTracer,
  formatTraceparent,
  parseTraceparent,
  type SpanRecord,
} from '@reservation/core/trace';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { inject } from 'vitest';
import { createReservationClient } from '../src/client';
import { traceRequests } from '../src/client/tracing';
import { FIXTURE_DATE, resetFixtures } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { createApi } from '../src/http/app';
import { connect } from './helpers';

const SECRET = 'mobile-trace-secret-mobile-trace-secret-1';
const now = new Date(`${FIXTURE_DATE}T16:00:00Z`);
const W3C = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;
let app: INestApplication;
let db: pg.Client;
let pool: pg.Pool;
let baseUrl: string;
const apiTracer = createTracer({ service: 'reservation-api' });
const mobileTracer = createTracer({ service: 'reservation-mobile' });

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
  await resetFixtures(db);
  pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 4 });
  app = await createApi({
    pool,
    config: { secret: SECRET, demoLogin: true },
    clock: { now: () => now },
    tracer: apiTracer,
  });
  await app.listen(0, '127.0.0.1');
  baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
  await migrateDown(db, { steps: Infinity });
  await db?.end();
});

it('a booking from the native app is one trace from its client spans to the database', async () => {
  const sent: string[] = [];
  const api = createReservationClient(baseUrl, {
    fetch: (request: Request) => {
      sent.push(request.headers.get('traceparent') ?? '');
      return fetch(request);
    },
  });
  api.use(traceRequests(mobileTracer));

  // Outside an action: each call still carries a traceparent, in its own trace.
  const { data: login } = await api.POST('/auth/demo-login', {
    body: { handle: 'client1' },
  });
  api.signIn(login!.token);
  const providerId = (await api.GET('/providers')).data![0].id;
  const from = new Date(`${FIXTURE_DATE}T00:00:00Z`);
  const slots = (
    await api.GET('/providers/{providerId}/slots', {
      params: {
        path: { providerId },
        query: {
          from: from.toISOString(),
          to: new Date(from.getTime() + 2 * 86_400_000).toISOString(),
        },
      },
    })
  ).data!;
  const free = slots.find((s) => s.status === 'free')!;
  expect(sent).toHaveLength(3);
  for (const header of sent) expect(header).toMatch(W3C);
  expect(new Set(sent.map((h) => parseTraceparent(h)!.traceId)).size).toBe(3);

  // One booking action: hold and confirm join the action's trace.
  const action = mobileTracer.start('booking.book');
  const headers = { traceparent: formatTraceparent(action.context) };
  const held = await api.POST('/reservations', {
    body: { slotId: free.id, idempotencyKey: 'mobile-trace-key-0001' },
    headers,
  });
  expect(held.response.status).toBe(201);
  if (held.data!.status !== 'confirmed')
    await api.POST('/reservations/{reservationId}/confirm', {
      params: { path: { reservationId: held.data!.id } },
      headers,
    });
  action.end();

  const { traceId } = action.context;
  const trace: SpanRecord[] = [
    ...mobileTracer.spans(),
    ...apiTracer.spans(),
  ].filter((s) => s.traceId === traceId);
  const clientSpans = new Map(
    mobileTracer
      .spans()
      .filter((s) => s.traceId === traceId && s.kind === 'client')
      .map((s) => [s.spanId, s])
  );
  const server = trace.filter((s) => s.kind === 'server');
  expect(server.map((s) => s.name)).toContain('POST /reservations');
  for (const s of server) {
    // The server span's parent is the app's client span for that request,
    // itself a child of the action.
    const parent = clientSpans.get(s.parentSpanId!);
    expect(parent?.parentSpanId).toBe(action.context.spanId);
    expect(parent?.attributes['http.response.status_code']).toBe(
      s.attributes['http.response.status_code']
    );
  }
  const post = server.find((s) => s.name === 'POST /reservations')!;
  const queries = apiTracer
    .spans()
    .filter((s) => s.parentSpanId === post.spanId && s.name.startsWith('db '));
  expect(queries.map((q) => q.name)).toContain('db INSERT reservations');
  for (const q of queries) expect(q.traceId).toBe(traceId);
});
