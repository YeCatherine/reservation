import type pg from 'pg';
import { afterEach, beforeEach, expect, inject, it } from 'vitest';
import { createPool } from '../src/db/pool';
import { connect } from './helpers';

let db: pg.Client;
let pool: pg.Pool;
const lost: string[] = [];

beforeEach(async () => {
  lost.length = 0;
  db = await connect();
  pool = createPool(inject('databaseUrl'), (message) => lost.push(message));
});
afterEach(async () => {
  await pool.end();
  await db.end();
});

const backend = async (on: pg.Pool | pg.PoolClient) =>
  (await on.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
    .pid;
/** What a database restart does to one of the pool's connections. */
const cut = async (pid: number) => {
  await db.query('SELECT pg_terminate_backend($1)', [pid]);
  await expect.poll(() => lost.length).toBeGreaterThan(0);
};

// An unhandled 'error' event ends the process (and fails the test run).
it('survives losing an idle connection and serves the next query', async () => {
  const pid = await backend(pool);
  await cut(pid);
  expect(await backend(pool)).not.toBe(pid);
});

it('survives losing a connection that is checked out', async () => {
  const client = await pool.connect();
  const pid = await backend(client);
  await cut(pid);
  await expect(client.query('SELECT 1')).rejects.toThrow();
  client.release();
  expect(await backend(pool)).not.toBe(pid);
});
