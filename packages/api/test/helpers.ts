import pg from 'pg';
import { inject } from 'vitest';

export async function connect(): Promise<pg.Client> {
  const db = new pg.Client({ connectionString: inject('databaseUrl') });
  await db.connect();
  return db;
}

/** Runs `fn` and returns the PostgreSQL error it raised (fails if none). */
export async function pgError(
  fn: () => Promise<unknown>
): Promise<{ code: string; constraint?: string }> {
  try {
    await fn();
  } catch (error) {
    return error as { code: string; constraint?: string };
  }
  throw new Error('expected a database error');
}

export async function tables(db: pg.Client): Promise<string[]> {
  const { rows } = await db.query<{ t: string }>(
    `SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`
  );
  return rows.map((r) => r.t);
}

/** Every object in the public schema: tables, functions, extensions, indexes. */
export async function schemaObjects(db: pg.Client): Promise<string[]> {
  const { rows } = await db.query<{ o: string }>(`
    SELECT 'table:' || tablename AS o FROM pg_tables WHERE schemaname = 'public'
    UNION ALL SELECT 'index:' || indexname FROM pg_indexes WHERE schemaname = 'public'
    UNION ALL SELECT 'function:' || p.proname FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
    UNION ALL SELECT 'extension:' || extname FROM pg_extension WHERE extname <> 'plpgsql'
    ORDER BY 1`);
  return rows.map((r) => r.o);
}
