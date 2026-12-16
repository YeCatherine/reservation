/**
 * npm -w @reservation/api run db:<migrate|rollback|status|seed|reset>
 * Reads DATABASE_URL. `rollback` takes an optional step count or "all".
 * seed, reset and rollback destroy data: they need --yes-reset=<database>
 * and a local, allow-listed database (see guard.ts).
 */
import { runCli } from './run';

process.exitCode = await runCli(
  process.argv.slice(2).filter((a) => a !== '--'),
  { env: process.env, log: console.log, error: console.error }
);
