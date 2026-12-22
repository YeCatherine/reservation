/**
 * Database spans: every query the API runs while serving a request becomes a
 * client span under that request's server span, named by SQL operation and
 * table. Parameters and statement text are never recorded.
 */
import type { INestApplication } from '@nestjs/common';
import {
  createTracer,
  parseTraceparent,
  type Tracer,
} from '@reservation/core/trace';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import { resetFixtures } from '../src/db/fixtures';
import { migrateDown, migrateUp } from '../src/db/migrate';
import { createApi } from '../src/http/app';
import { summarizeSql, traceQueries, withSpan } from '../src/http/dbtrace';
import { connect } from './helpers';

const SECRET = 'db-trace-secret-db-trace-secret-db-trace-0';
const INCOMING = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
let app: INestApplication;
let db: pg.Client;
let pool: pg.Pool;
let tracer: Tracer;
let baseUrl: string;

beforeAll(async () => {
  db = await connect();
  await migrateDown(db, { steps: Infinity });
  await migrateUp(db);
  await resetFixtures(db);
  pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 2 });
  tracer = createTracer({ service: 'reservation-api' });
  app = await createApi({
    pool,
    config: { secret: SECRET, demoLogin: true },
    tracer,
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

describe('summarizeSql', () => {
  it('names the operation and the first table, nothing else', () => {
    expect(summarizeSql('SELECT id FROM users WHERE handle = $1')).toEqual({
      operation: 'SELECT',
      table: 'users',
    });
    expect(summarizeSql('  insert into reservations (id) values ($1)')).toEqual(
      {
        operation: 'INSERT',
        table: 'reservations',
      }
    );
    expect(summarizeSql('UPDATE availability SET status = $1')).toEqual({
      operation: 'UPDATE',
      table: 'availability',
    });
    expect(summarizeSql('DELETE FROM sessions WHERE id = $1')).toEqual({
      operation: 'DELETE',
      table: 'sessions',
    });
    expect(summarizeSql('BEGIN')).toEqual({ operation: 'BEGIN' });
    expect(summarizeSql('SAVEPOINT move')).toEqual({ operation: 'SAVEPOINT' });
  });
});

describe('over real HTTP and PostgreSQL', () => {
  it('records the queries of a POST under its server span', async () => {
    const res = await fetch(`${baseUrl}/auth/demo-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', traceparent: INCOMING },
      body: JSON.stringify({ handle: 'client1' }),
    });
    expect(res.status).toBe(200);
    const server = parseTraceparent(res.headers.get('traceresponse'))!;
    const queries = tracer
      .spans()
      .filter((s) => s.parentSpanId === server.spanId);
    expect(queries.length).toBeGreaterThan(0);
    for (const q of queries) {
      expect(q.traceId).toBe(server.traceId);
      expect(q.kind).toBe('client');
      expect(q.name).toMatch(/^db [A-Z]+/);
      expect(q.attributes['db.system']).toBe('postgresql');
    }
    expect(queries.map((q) => q.name)).toContain('db SELECT users');
  });

  it('a query outside a request records nothing and still works', async () => {
    const traced = traceQueries(pool, tracer);
    const before = tracer.spans().length;
    const { rows } = await traced.query('SELECT 1 AS one');
    expect(rows[0].one).toBe(1);
    expect(tracer.spans().length).toBe(before);
  });

  it('marks a failed query and keeps the error', async () => {
    const traced = traceQueries(pool, tracer);
    const parent = tracer.start('test parent');
    await expect(
      withSpan(parent.context, () =>
        traced.query('SELECT * FROM no_such_table')
      )
    ).rejects.toThrow(/no_such_table/);
    parent.end();
    const failed = tracer
      .spans()
      .find((s) => s.parentSpanId === parent.context.spanId)!;
    expect(failed.status).toBe('error');
    expect(failed.attributes['db.response.status_code']).toBe('42P01');
  });

  it('traces queries on a checked-out client, and never records parameters', async () => {
    const traced = traceQueries(pool, tracer);
    const parent = tracer.start('test parent');
    await withSpan(parent.context, async () => {
      const client = await traced.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT $1::text AS v', ['secret-parameter-value']);
        await client.query('COMMIT');
      } finally {
        client.release();
      }
    });
    parent.end();
    const children = tracer
      .spans()
      .filter((s) => s.parentSpanId === parent.context.spanId);
    expect(children.map((s) => s.name)).toEqual([
      'db BEGIN',
      'db SELECT',
      'db COMMIT',
    ]);
    expect(JSON.stringify(children)).not.toContain('secret-parameter-value');
  });
});
