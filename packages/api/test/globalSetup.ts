/**
 * Starts a throwaway PostgreSQL cluster for the tests, unless DATABASE_URL
 * points at one (CI service). The cluster lives in the OS temp folder,
 * listens on 127.0.0.1:${PGTEST_PORT:-5107} only, trusts local
 * connections, and is stopped and deleted afterwards.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GlobalSetupContext } from 'vitest/node';

export default function setup({ provide }: GlobalSetupContext) {
  if (process.env.DATABASE_URL) {
    // The tests drop and recreate the schema: never point them at real data.
    const name = new URL(process.env.DATABASE_URL).pathname.slice(1);
    if (!/test/i.test(name)) {
      throw new Error(
        `Refusing to run tests against database "${name}": its name must contain "test".`
      );
    }
    provide('databaseUrl', process.env.DATABASE_URL);
    return;
  }
  const port = process.env.PGTEST_PORT ?? '5107';
  const dir = mkdtempSync(join(tmpdir(), 'reservation-pg-'));
  const data = join(dir, 'data');
  const run = (cmd: string, args: string[]) =>
    execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  run('initdb', [
    '-D',
    data,
    '-U',
    'postgres',
    '-A',
    'trust',
    '--no-sync',
    '-E',
    'UTF8',
    '--locale=C',
  ]);
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    join(dir, 'server.log'),
    '-w',
    'start',
    '-o',
    `-p ${port} -c listen_addresses=127.0.0.1 -k ${dir} -c fsync=off`,
  ]);
  run('createdb', [
    '-h',
    '127.0.0.1',
    '-p',
    port,
    '-U',
    'postgres',
    'reservation_test',
  ]);
  provide(
    'databaseUrl',
    `postgres://postgres@127.0.0.1:${port}/reservation_test`
  );
  return () => {
    try {
      run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
}

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}
