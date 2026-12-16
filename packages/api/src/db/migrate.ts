/**
 * Minimal reversible migration runner. Each migration is a pair of SQL
 * files, NNNN_name.up.sql and NNNN_name.down.sql, applied in one
 * transaction each. Applied versions and the checksum of their up file are
 * recorded in schema_migrations; editing an applied migration is an error.
 * An advisory lock keeps two runners from migrating at once.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Client } from 'pg';

export const MIGRATIONS_DIR = fileURLToPath(
  new URL('../../migrations', import.meta.url)
);

/** Arbitrary constant: pg_advisory_lock key for this app's migrations. */
const LOCK_KEY = 72_410_001;

export interface Migration {
  version: string;
  name: string;
  up: string;
  down: string;
  checksum: string;
}

export function loadMigrations(dir = MIGRATIONS_DIR): Migration[] {
  const files = readdirSync(dir);
  const ups = files.filter((f) => /^\d{4}_[a-z0-9_]+\.up\.sql$/.test(f)).sort();
  const unknown = files.filter(
    (f) => !/^\d{4}_[a-z0-9_]+\.(up|down)\.sql$/.test(f)
  );
  if (unknown.length)
    throw new Error(`Unexpected files in migrations: ${unknown.join(', ')}`);
  return ups.map((file) => {
    const base = file.replace(/\.up\.sql$/, '');
    const downFile = `${base}.down.sql`;
    if (!files.includes(downFile)) throw new Error(`Missing ${downFile}`);
    const up = readFileSync(join(dir, file), 'utf8');
    return {
      version: base.slice(0, 4),
      name: base.slice(5),
      up,
      down: readFileSync(join(dir, downFile), 'utf8'),
      checksum: createHash('sha256').update(up).digest('hex'),
    };
  });
}

async function ensureTable(db: Client): Promise<void> {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    text PRIMARY KEY,
    name       text NOT NULL,
    checksum   text NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
}

async function withLock<T>(db: Client, fn: () => Promise<T>): Promise<T> {
  await db.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
  try {
    return await fn();
  } finally {
    await db.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
  }
}

export async function appliedVersions(
  db: Client
): Promise<Map<string, string>> {
  await ensureTable(db);
  const { rows } = await db.query<{ version: string; checksum: string }>(
    'SELECT version, checksum FROM schema_migrations ORDER BY version'
  );
  return new Map(rows.map((r) => [r.version, r.checksum]));
}

function verifyChecksums(all: Migration[], applied: Map<string, string>): void {
  for (const [version, checksum] of applied) {
    const migration = all.find((m) => m.version === version);
    if (!migration) throw new Error(`Applied migration ${version} has no file`);
    if (migration.checksum !== checksum) {
      throw new Error(
        `Migration ${version}_${migration.name} changed after it was applied`
      );
    }
  }
}

async function inTransaction(
  db: Client,
  fn: () => Promise<void>
): Promise<void> {
  await db.query('BEGIN');
  try {
    await fn();
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

/** Applies pending migrations (up to `to`, inclusive). Returns versions applied. */
export async function migrateUp(
  db: Client,
  {
    to,
    migrations = loadMigrations(),
  }: { to?: string; migrations?: Migration[] } = {}
): Promise<string[]> {
  return withLock(db, async () => {
    const applied = await appliedVersions(db);
    verifyChecksums(migrations, applied);
    const done: string[] = [];
    for (const m of migrations) {
      if (applied.has(m.version)) continue;
      if (to !== undefined && m.version > to) break;
      await inTransaction(db, async () => {
        await db.query(m.up);
        await db.query(
          'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3)',
          [m.version, m.name, m.checksum]
        );
      });
      done.push(m.version);
    }
    return done;
  });
}

/** Reverts the latest `steps` applied migrations (all when steps is Infinity). */
export async function migrateDown(
  db: Client,
  {
    steps = 1,
    migrations = loadMigrations(),
  }: { steps?: number; migrations?: Migration[] } = {}
): Promise<string[]> {
  return withLock(db, async () => {
    const applied = await appliedVersions(db);
    verifyChecksums(migrations, applied);
    const versions = [...applied.keys()].sort().reverse().slice(0, steps);
    for (const version of versions) {
      const m = migrations.find((x) => x.version === version)!;
      await inTransaction(db, async () => {
        await db.query(m.down);
        await db.query('DELETE FROM schema_migrations WHERE version = $1', [
          version,
        ]);
      });
    }
    return versions;
  });
}
