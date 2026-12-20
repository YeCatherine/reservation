import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  appliedVersions,
  loadMigrations,
  migrateDown,
  migrateUp,
  type Migration,
} from '../src/db/migrate';
import { connect, schemaObjects, tables } from './helpers';

let db: pg.Client;
const all = loadMigrations();

beforeAll(async () => {
  db = await connect();
});
afterAll(async () => {
  await migrateDown(db, { steps: Infinity });
  await db.end();
});
beforeEach(async () => {
  await migrateDown(db, { steps: Infinity });
});

describe('migration files', () => {
  it('are ordered pairs of up and down files', () => {
    expect(all.map((m) => `${m.version}_${m.name}`)).toEqual([
      '0001_users',
      '0002_availability_slots',
      '0003_reservations',
      '0004_team_members',
      '0005_soft_withdraw',
      '0006_credentials',
      '0007_sessions',
    ]);
    for (const m of all) expect(m.down.trim()).not.toBe('');
  });
});

describe('btree_gist ownership', () => {
  const extension = async () =>
    (
      await db.query(
        `SELECT obj_description(oid, 'pg_extension') AS note
           FROM pg_extension WHERE extname = 'btree_gist'`
      )
    ).rows[0];

  it('down keeps a btree_gist that existed before 0001', async () => {
    await db.query('CREATE EXTENSION btree_gist');
    await db.query(
      `COMMENT ON EXTENSION btree_gist IS 'owned by someone else'`
    );
    try {
      await migrateUp(db);
      await migrateDown(db, { steps: Infinity });
      expect(await extension()).toEqual({ note: 'owned by someone else' });
    } finally {
      await db.query('DROP EXTENSION IF EXISTS btree_gist');
    }
  });

  it('down drops the btree_gist that 0001 created', async () => {
    await migrateUp(db);
    expect(await extension()).toBeDefined();
    await migrateDown(db, { steps: Infinity });
    expect(await extension()).toBeUndefined();
  });
});

describe('up and down', () => {
  it('up from empty creates the schema; down all returns to empty', async () => {
    const empty = await schemaObjects(db);
    expect(empty).toEqual([
      'index:schema_migrations_pkey',
      'table:schema_migrations',
    ]);
    expect(await migrateUp(db)).toEqual([
      '0001',
      '0002',
      '0003',
      '0004',
      '0005',
      '0006',
      '0007',
    ]);
    expect(await tables(db)).toEqual([
      'availability',
      'credentials',
      'reservations',
      'schema_migrations',
      'sessions',
      'sign_in_throttle',
      'slots',
      'team_members',
      'users',
    ]);
    expect(await migrateUp(db)).toEqual([]); // idempotent
    expect(await migrateDown(db, { steps: Infinity })).toEqual([
      '0007',
      '0006',
      '0005',
      '0004',
      '0003',
      '0002',
      '0001',
    ]);
    expect(await schemaObjects(db)).toEqual(empty);
  });

  it('every migration is reversible on its own (up, down, up gives the same schema)', async () => {
    const states = [await schemaObjects(db)];
    for (const m of all) {
      await migrateUp(db, { to: m.version });
      states.push(await schemaObjects(db));
    }
    for (let i = all.length; i > 0; i--) {
      expect(await migrateDown(db)).toEqual([all[i - 1].version]);
      expect(
        await schemaObjects(db),
        `after reverting ${all[i - 1].version}`
      ).toEqual(states[i - 1]);
      await migrateUp(db, { to: all[i - 1].version });
      expect(
        await schemaObjects(db),
        `after re-applying ${all[i - 1].version}`
      ).toEqual(states[i]);
      await migrateDown(db);
    }
  });

  it('refuses to run when an applied migration was edited', async () => {
    await migrateUp(db);
    const edited: Migration[] = all.map((m) =>
      m.version === '0002' ? { ...m, up: m.up + '\n-- edit', checksum: 'x' } : m
    );
    await expect(migrateUp(db, { migrations: edited })).rejects.toThrow(
      'Migration 0002_availability_slots changed after it was applied'
    );
  });

  it('a failing migration leaves nothing behind', async () => {
    const broken: Migration = {
      version: '0099',
      name: 'broken',
      checksum: 'b',
      down: 'SELECT 1',
      up: 'CREATE TABLE half_done (id int); SELECT * FROM no_such_table;',
    };
    await expect(
      migrateUp(db, { migrations: [...all, broken] })
    ).rejects.toThrow('no_such_table');
    expect([...(await appliedVersions(db)).keys()]).toEqual([
      '0001',
      '0002',
      '0003',
      '0004',
      '0005',
      '0006',
      '0007',
    ]);
    expect(await tables(db)).not.toContain('half_done');
  });

  it('DDL is rolled back when recording the migration fails', async () => {
    // The up SQL succeeds; the bookkeeping insert fails (name is NOT NULL).
    const unrecordable = {
      version: '0099',
      name: null as unknown as string,
      checksum: 'c',
      down: 'SELECT 1',
      up: 'CREATE TABLE orphan (id int)',
    };
    await expect(
      migrateUp(db, { migrations: [...all, unrecordable] })
    ).rejects.toThrow('null value');
    expect(await tables(db)).not.toContain('orphan');
  });

  it('two runners at once apply each migration exactly once', async () => {
    const other = await connect();
    try {
      const [a, b] = await Promise.all([migrateUp(db), migrateUp(other)]);
      expect([...a, ...b].sort()).toEqual([
        '0001',
        '0002',
        '0003',
        '0004',
        '0005',
        '0006',
        '0007',
      ]);
      const { rows } = await db.query(
        'SELECT count(*)::int AS n FROM schema_migrations'
      );
      expect(rows[0].n).toBe(7);
    } finally {
      await other.end();
    }
  });
});
