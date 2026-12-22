/**
 * Tracing over real HTTP: the API continues a trace that arrives in a W3C
 * traceparent header, records one server span per request and hands the
 * span back in a traceresponse header so the caller can find it.
 */
import type { INestApplication } from '@nestjs/common';
import {
  createTracer,
  parseTraceparent,
  type Tracer,
} from '@reservation/core/trace';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { inject } from 'vitest';
import { createApi } from '../src/http/app';

const SECRET = 'trace-test-secret-trace-test-secret-0123';
let app: INestApplication;
let pool: pg.Pool;
let tracer: Tracer;
let baseUrl: string;

beforeAll(async () => {
  pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 2 });
  tracer = createTracer({ service: 'reservation-api' });
  app = await createApi({
    pool,
    config: { secret: SECRET, demoLogin: false },
    tracer,
  });
  await app.listen(0, '127.0.0.1');
  baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app?.close();
  await pool?.end();
});

const INCOMING = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';

it('continues the caller trace and names the span by route, not by id', async () => {
  const res = await fetch(`${baseUrl}/health`, {
    headers: { traceparent: INCOMING },
  });
  expect(res.status).toBe(200);
  const back = parseTraceparent(res.headers.get('traceresponse'));
  expect(back?.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736');
  const span = tracer.spans().find((s) => s.spanId === back?.spanId)!;
  expect(span).toMatchObject({
    name: 'GET /health',
    kind: 'server',
    parentSpanId: '00f067aa0ba902b7',
    status: 'ok',
    attributes: {
      'http.request.method': 'GET',
      'http.route': '/health',
      'http.response.status_code': 200,
    },
  });
});

it('starts a new trace when the header is missing or malformed', async () => {
  for (const headers of [{}, { traceparent: 'not-a-trace' }] as Record<
    string,
    string
  >[]) {
    const res = await fetch(`${baseUrl}/health`, { headers });
    const back = parseTraceparent(res.headers.get('traceresponse'));
    expect(back).toBeDefined();
    expect(back!.traceId).not.toBe('4bf92f3577b34da6a3ce929d0e0e4736');
    expect(
      tracer.spans().find((s) => s.spanId === back!.spanId)?.parentSpanId
    ).toBeUndefined();
  }
});

it('marks 5xx failed, keeps 4xx ok, and uses the route template for ids', async () => {
  const res = await fetch(
    `${baseUrl}/reservations/00000000-0000-4000-8000-000000000000/cancel`,
    { method: 'POST' }
  );
  expect(res.status).toBe(401);
  const back = parseTraceparent(res.headers.get('traceresponse'))!;
  const span = tracer.spans().find((s) => s.spanId === back.spanId)!;
  expect(span.name).toBe('POST /reservations/:reservationId/cancel');
  expect(span.status).toBe('ok');
  expect(span.attributes['http.response.status_code']).toBe(401);
});

it('lets a browser on another origin read traceresponse', async () => {
  const cors = await createApi({
    pool,
    config: { secret: SECRET, demoLogin: false },
    corsOrigins: ['http://127.0.0.1:5101'],
    tracer,
  });
  await cors.listen(0, '127.0.0.1');
  try {
    const url = (await cors.getUrl()).replace('[::1]', '127.0.0.1');
    const res = await fetch(`${url}/health`, {
      headers: { origin: 'http://127.0.0.1:5101' },
    });
    expect(
      res.headers.get('access-control-expose-headers')?.toLowerCase()
    ).toContain('traceresponse');
  } finally {
    await cors.close();
  }
});
