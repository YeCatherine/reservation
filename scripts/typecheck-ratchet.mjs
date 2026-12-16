#!/usr/bin/env node
/**
 * The web app still has type errors inherited from main. CI cannot require
 * zero yet, so it requires "no more than before": the count may only go
 * down. Lower the number in typecheck-baseline.json when you fix some.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const baseline = JSON.parse(
  readFileSync(new URL('./typecheck-baseline.json', import.meta.url), 'utf8')
).app;
const run = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], {
  encoding: 'utf8',
});
const errors = (run.stdout + run.stderr)
  .split('\n')
  .filter((line) => / error TS\d+:/.test(line));

if (errors.length > baseline) {
  console.error(errors.join('\n'));
  console.error(
    `\n${errors.length} type errors; the baseline allows ${baseline}. Fix the new ones above.`
  );
  process.exit(1);
}
if (errors.length < baseline) {
  console.log(
    `${errors.length} type errors, below the baseline of ${baseline}: lower it in scripts/typecheck-baseline.json.`
  );
} else {
  console.log(
    `${errors.length} type errors (baseline ${baseline}, inherited from main).`
  );
}
