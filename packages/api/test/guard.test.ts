import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inject } from 'vitest';
import {
  assertLiveTarget,
  destructiveRefusal,
  RESETTABLE_DATABASES,
} from '../src/db/guard';
import { runCli } from '../src/db/run';
import { migrateDown } from '../src/db/migrate';
import { connect } from './helpers';

const local = 'postgres://postgres@127.0.0.1:5107/reservation_dev';

describe('destructiveRefusal (checked before connecting)', () => {
  it('allows a confirmed, local, allow-listed database', () => {
    for (const host of ['127.0.0.1', 'localhost', '[::1]'])
      for (const db of RESETTABLE_DATABASES)
        expect(
          destructiveRefusal({
            url: `postgres://postgres@${host}:5107/${db}`,
            confirm: db,
            env: {},
          })
        ).toBeNull();
  });

  it('requires --yes-reset naming the same database', () => {
    expect(
      destructiveRefusal({ url: local, confirm: undefined, env: {} })
    ).toMatch(/--yes-reset=reservation_dev/);
    expect(
      destructiveRefusal({ url: local, confirm: 'reservation_test', env: {} })
    ).toMatch(/names "reservation_test", not "reservation_dev"/);
  });

  it('refuses a remote host, an unknown database and production', () => {
    expect(
      destructiveRefusal({
        url: 'postgres://app@db.example.com:5432/reservation',
        confirm: 'reservation',
        env: {},
      })
    ).toMatch(/host "db\.example\.com" is not a loopback/);
    expect(
      destructiveRefusal({
        url: 'postgres://postgres@127.0.0.1:5107/customer_prod',
        confirm: 'customer_prod',
        env: {},
      })
    ).toMatch(/database "customer_prod" is not one of/);
    expect(
      destructiveRefusal({
        url: local,
        confirm: 'reservation_dev',
        env: { NODE_ENV: 'production' },
      })
    ).toMatch(/NODE_ENV is production/);
  });

  it('resolves host and database the way pg does when the URL omits them', () => {
    // No host in the URL: pg falls back to PGHOST.
    expect(
      destructiveRefusal({
        url: 'postgres:///reservation_dev',
        confirm: 'reservation_dev',
        env: { PGHOST: 'db.internal' },
      })
    ).toMatch(/host "db\.internal"/);
    // No database in the URL: pg falls back to PGDATABASE.
    expect(
      destructiveRefusal({
        url: 'postgres://postgres@127.0.0.1:5107',
        confirm: 'reservation_dev',
        env: { PGDATABASE: 'billing' },
      })
    ).toMatch(/database "billing"/);
    // A unix socket directory is local.
    expect(
      destructiveRefusal({
        url: 'postgres://postgres@/reservation_dev?host=/tmp/pg',
        confirm: 'reservation_dev',
        env: {},
      })
    ).toBeNull();
  });
});

describe('runCli', () => {
  const noClient = () => {
    throw new Error('must not connect');
  };

  it('refuses seed, reset and rollback without connecting', async () => {
    for (const argv of [['seed'], ['reset'], ['down', 'all']]) {
      const out: string[] = [];
      const code = await runCli(argv, {
        env: { DATABASE_URL: 'postgres://app@203.0.113.7:5432/prod' },
        createClient: noClient,
        log: (l) => out.push(l),
      });
      expect(code).toBe(2);
      expect(out.join('\n')).toMatch(
        /Refusing to run "\w+".*Nothing was changed/
      );
    }
  });

  it('re-checks on the live connection and stops if the server disagrees', async () => {
    const queries: string[] = [];
    let ended = false;
    const fake = () => ({
      connect: async () => {},
      end: async () => {
        ended = true;
      },
      query: async (sql: string) => {
        queries.push(sql);
        return { rows: [{ db: 'customer_prod', addr: '10.0.0.5' }] };
      },
    });
    const out: string[] = [];
    const code = await runCli(['reset', '--yes-reset=reservation_dev'], {
      env: { DATABASE_URL: local },
      createClient: fake as never,
      log: (l) => out.push(l),
    });
    expect(code).toBe(2);
    expect(out.join('\n')).toMatch(
      /connected to "customer_prod", not "reservation_dev".*10\.0\.0\.5 is not loopback/
    );
    expect(queries).toHaveLength(1); // only the identity query ran
    expect(ended).toBe(true);
  });

  it('runs read-only and additive commands without confirmation', async () => {
    const out: string[] = [];
    const code = await runCli(['status'], {
      env: { DATABASE_URL: inject('databaseUrl') },
      log: (l) => out.push(l),
    });
    expect(code).toBe(0);
    expect(out.join('\n')).toMatch(/0001_users/);
  });
});

describe('on the live connection', () => {
  let db: pg.Client;
  beforeAll(async () => {
    db = await connect();
  });
  afterAll(async () => {
    await migrateDown(db, { steps: Infinity });
    await db.end();
  });

  it('accepts the database that was confirmed', async () => {
    await expect(assertLiveTarget(db, 'reservation_test')).resolves.toBe(
      undefined
    );
  });

  it('refuses when the server reports another database', async () => {
    await expect(assertLiveTarget(db, 'reservation_dev')).rejects.toThrow(
      /connected to "reservation_test", not "reservation_dev"/
    );
  });

  it('seed with the right confirmation loads fixtures; wrong one changes nothing', async () => {
    const url = inject('databaseUrl');
    const run = (argv: string[]) =>
      runCli(argv, { env: { DATABASE_URL: url }, log: () => {} });
    expect(await run(['up'])).toBe(0);
    expect(await run(['seed', '--yes-reset=reservation_test'])).toBe(0);
    const count = async () =>
      (await db.query('SELECT count(*)::int AS n FROM users')).rows[0].n;
    expect(await count()).toBe(4);
    expect(await run(['seed', '--yes-reset=reservation'])).toBe(2);
    expect(await run(['reset'])).toBe(2);
    expect(await run(['down', 'all', '--yes-reset=wrong'])).toBe(2);
    expect(await count()).toBe(4);
  });
});

describe('the npm script', () => {
  it('exits 2 with the refusal before touching a remote database', () => {
    const root = fileURLToPath(new URL('../../..', import.meta.url));
    const res = spawnSync(
      'npm',
      [
        '-w',
        '@reservation/api',
        'run',
        '-s',
        'db:seed',
        '--',
        '--yes-reset=prod',
      ],
      {
        cwd: root,
        encoding: 'utf8',
        env: {
          ...process.env,
          HUSKY: '0',
          DATABASE_URL: 'postgres://app@203.0.113.7:5432/prod',
        },
        timeout: 60_000,
      }
    );
    // npm reports any script failure as 1; runCli's own code is 2.
    expect(res.status).not.toBe(0);
    expect(res.stderr).toMatch(/host "203\.0\.113\.7" is not a loopback/);
    expect(res.stderr).not.toMatch(/ETIMEDOUT|ECONNREFUSED/);
  });
});
