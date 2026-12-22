/**
 * One booking turn end to end over real HTTP: the assistant's spans (web) and
 * the API's server spans join into one trace through the traceparent header.
 * The rendered tree is the README's sample trace.
 */
import type { INestApplication } from '@nestjs/common';
import {
  tracedTurn,
  type FreeSlot,
  type Port,
  type Provider,
} from '@reservation/core/assistant';
import {
  createTracer,
  renderTree,
  type SpanRecord,
} from '@reservation/core/trace';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { inject } from 'vitest';
import { createReservationClient } from '../src/client';
import { FIXTURE_DATE, resetFixtures } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { createApi } from '../src/http/app';
import { connect } from './helpers';

const SECRET = 'assistant-trace-secret-assistant-trace-01';
const ZONE = 'America/Los_Angeles';
const now = new Date(`${FIXTURE_DATE}T16:00:00Z`);
let app: INestApplication;
let db: pg.Client;
let pool: pg.Pool;
let baseUrl: string;
const apiTracer = createTracer({ service: 'reservation-api' });
const webTracer = createTracer({ service: 'reservation-web' });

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

it('one booking turn is one trace from the assistant through the API', async () => {
  const api = createReservationClient(baseUrl);
  const { data: login } = await api.POST('/auth/demo-login', {
    body: { handle: 'client1' },
  });
  api.signIn(login!.token);
  const providers = ((await api.GET('/providers')).data ?? []) as Provider[];
  const headers = (traceparent?: string) =>
    traceparent ? { traceparent } : undefined;
  const port: Port = {
    providers,
    slots: async (providerId, date, traceparent) => {
      const from = new Date(`${date}T00:00:00-07:00`);
      const to = new Date(from.getTime() + 86_400_000);
      const { data } = await api.GET('/providers/{providerId}/slots', {
        params: {
          path: { providerId },
          query: { from: from.toISOString(), to: to.toISOString() },
        },
        headers: headers(traceparent),
      });
      return (data ?? []) as FreeSlot[];
    },
    bookings: async (traceparent) =>
      ((await api.GET('/reservations', { headers: headers(traceparent) }))
        .data ?? []) as never,
  };

  const turn = await tracedTurn(
    webTracer,
    'book with provider a tomorrow at 10:00',
    { now, zone: ZONE },
    port
  );
  expect(turn.step.kind).toBe('confirm');
  if (turn.step.kind !== 'confirm' || turn.step.action.type !== 'book')
    throw new Error('expected a booking');
  const { slot } = turn.step.action;
  const outcome = await turn.confirm(async (traceparent) => {
    const held = await api.POST('/reservations', {
      body: { slotId: slot.id, idempotencyKey: 'trace-test-key-0001' },
      headers: headers(traceparent),
    });
    if (!held.data) return 'refused';
    if (held.data.status === 'confirmed') return 'done';
    const confirmed = await api.POST('/reservations/{reservationId}/confirm', {
      params: { path: { reservationId: held.data.id } },
      headers: headers(traceparent),
    });
    return confirmed.data ? 'done' : 'refused';
  });
  expect(outcome).toBe('done');

  const trace: SpanRecord[] = [
    ...webTracer.spans(),
    ...apiTracer.spans(),
  ].filter((s) => s.traceId === turn.traceId);
  const named = (name: string) => trace.filter((s) => s.name === name);
  const web = new Map(webTracer.spans().map((s) => [s.spanId, s]));
  // Every API span of this trace hangs off a web client span.
  const server = trace.filter((s) => s.kind === 'server');
  expect(server.map((s) => s.name).sort()).toEqual([
    'GET /providers/:providerId/slots',
    'POST /reservations',
    'POST /reservations/:reservationId/confirm',
  ]);
  for (const s of server) expect(web.get(s.parentSpanId!)?.kind).toBe('client');
  const write = named('assistant.write')[0];
  expect(named('POST /reservations')[0].parentSpanId).toBe(write.spanId);
  expect(
    named('POST /reservations')[0].attributes['http.response.status_code']
  ).toBe(201);
  console.log(`sample trace (durations from this run)\n${renderTree(trace)}`);
});
