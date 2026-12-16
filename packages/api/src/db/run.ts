/**
 * The db:* commands, testable without a process: see cli.ts for usage.
 * Destructive commands (seed, reset, down) are guarded by guard.ts.
 */
import pg from 'pg';
import { resetFixtures } from './fixtures';
import {
  assertLiveTarget,
  destructiveRefusal,
  DESTRUCTIVE_COMMANDS,
} from './guard';
import {
  appliedVersions,
  loadMigrations,
  migrateDown,
  migrateUp,
} from './migrate';

type Client = Pick<pg.Client, 'connect' | 'end' | 'query'>;

export interface CliOptions {
  env: Partial<Record<string, string | undefined>>;
  createClient?: (url: string) => Client;
  log?: (line: string) => void;
  error?: (line: string) => void;
}

/** Runs one command and returns the process exit code. */
export async function runCli(
  argv: string[],
  options: CliOptions
): Promise<number> {
  const log = options.log ?? console.log;
  const error = options.error ?? options.log ?? console.error;
  const flags = argv.filter((a) => a.startsWith('--'));
  const [command, arg] = argv.filter((a) => !a.startsWith('--'));
  const confirm = flags
    .find((f) => f.startsWith('--yes-reset='))
    ?.slice('--yes-reset='.length);

  const url = options.env.DATABASE_URL;
  if (!url) {
    error(
      'DATABASE_URL is not set (e.g. postgres://postgres@127.0.0.1:5107/reservation)'
    );
    return 2;
  }

  const destructive = DESTRUCTIVE_COMMANDS.includes(command);
  if (destructive) {
    const refusal = destructiveRefusal({ url, confirm, env: options.env });
    if (refusal) {
      error(`Refusing to run "${command}": ${refusal}. Nothing was changed.`);
      return 2;
    }
  }

  const db = (
    options.createClient ?? ((u) => new pg.Client({ connectionString: u }))
  )(url);
  await db.connect();
  try {
    if (destructive) {
      try {
        await assertLiveTarget(db, confirm as string);
      } catch (e) {
        error(
          `Refusing to run "${command}": ${(e as Error).message}. Nothing was changed.`
        );
        return 2;
      }
    }
    switch (command) {
      case 'up':
        log(
          `applied: ${(await migrateUp(db as pg.Client)).join(', ') || 'nothing'}`
        );
        return 0;
      case 'down': {
        const steps = arg === 'all' ? Infinity : Number(arg ?? 1);
        if (!(steps >= 1)) {
          error(`Invalid step count "${arg}". Use a positive number or "all".`);
          return 2;
        }
        const reverted = await migrateDown(db as pg.Client, { steps });
        log(`reverted: ${reverted.join(', ') || 'nothing'}`);
        return 0;
      }
      case 'status': {
        const applied = await appliedVersions(db as pg.Client);
        for (const m of loadMigrations()) {
          log(
            `${applied.has(m.version) ? 'applied' : 'pending'}  ${m.version}_${m.name}`
          );
        }
        return 0;
      }
      case 'seed':
        await resetFixtures(db as pg.Client);
        log('fixtures loaded');
        return 0;
      case 'reset':
        await migrateDown(db as pg.Client, { steps: Infinity });
        await migrateUp(db as pg.Client);
        await resetFixtures(db as pg.Client);
        log('schema rebuilt and fixtures loaded');
        return 0;
      default:
        error(
          `Unknown command "${command}". Use up | down [n|all] | status | seed | reset.`
        );
        return 2;
    }
  } finally {
    await db.end();
  }
}
