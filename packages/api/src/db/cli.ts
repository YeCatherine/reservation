/**
 * npm -w @reservation/api run db:<migrate|rollback|status|seed|reset>
 * Reads DATABASE_URL. `rollback` takes an optional step count or "all".
 */
import pg from 'pg';
import { resetFixtures } from './fixtures';
import {
  appliedVersions,
  loadMigrations,
  migrateDown,
  migrateUp,
} from './migrate';

const [command, arg] = process.argv.slice(2).filter((a) => a !== '--');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    'DATABASE_URL is not set (e.g. postgres://postgres@127.0.0.1:5107/reservation)'
  );
  process.exit(2);
}

const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  switch (command) {
    case 'up':
      console.log('applied:', (await migrateUp(db)).join(', ') || 'nothing');
      break;
    case 'down': {
      const steps = arg === 'all' ? Infinity : Number(arg ?? 1);
      console.log(
        'reverted:',
        (await migrateDown(db, { steps })).join(', ') || 'nothing'
      );
      break;
    }
    case 'status': {
      const applied = await appliedVersions(db);
      for (const m of loadMigrations()) {
        console.log(
          `${applied.has(m.version) ? 'applied' : 'pending'}  ${m.version}_${m.name}`
        );
      }
      break;
    }
    case 'seed':
      await resetFixtures(db);
      console.log('fixtures loaded');
      break;
    case 'reset':
      await migrateDown(db, { steps: Infinity });
      await migrateUp(db);
      await resetFixtures(db);
      console.log('schema rebuilt and fixtures loaded');
      break;
    default:
      console.error(
        `Unknown command "${command}". Use up | down [n|all] | status | seed | reset.`
      );
      process.exitCode = 2;
  }
} finally {
  await db.end();
}
