/**
 * Runs the assistant evals and writes the report.
 *
 *   npm -w @reservation/core run eval [-- <output.json>]
 *
 * The file holds the report plus the machine it was timed on, including the
 * load average before and after: latency numbers mean little without it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, platform, arch } from 'node:os';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import data from './cases.json';
import type { Provider } from '../understand';
import { buildReport, type EvalCase } from './report';

// The clock written in cases.json's "about": Wednesday 09:00 Los Angeles.
const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers: Provider[] = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
  { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
];
const ITERATIONS = 200;
const WARMUP = 20;

const out =
  process.argv[2] ??
  fileURLToPath(new URL('./results/report.json', import.meta.url));
const load = () => loadavg().map((n) => Number(n.toFixed(2)));

const loadBefore = load();
const report = await buildReport(data.cases as EvalCase[], {
  now: NOW,
  zone: ZONE,
  providers,
  iterations: ITERATIONS,
  warmup: WARMUP,
});
const loadAfter = load();

const result = {
  generatedAt: new Date().toISOString(),
  about:
    'Booking-assistant evals (cases.json). Latency is one request: understand() plus nextStep() on an in-memory port, no network or model.',
  setup: {
    clock: NOW.toISOString(),
    zone: ZONE,
    iterations: ITERATIONS,
    warmup: WARMUP,
  },
  machine: {
    node: process.version,
    platform: platform(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    cpuCount: cpus().length,
    loadAverage1m5m15m: { before: loadBefore, after: loadAfter },
  },
  report,
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');

const pct = (n: number) => (n * 100).toFixed(1) + '%';
const { refusals, latencyMs } = report;
console.log(
  [
    `cases        ${report.cases}`,
    `pass rate    ${pct(report.passRate)} (${report.passed}/${report.cases})`,
    `refusals     ${refusals.caught}/${refusals.expected} expected caught, ${refusals.missed} missed, ${refusals.falseRefusals} false`,
    `latency (ms) p50 ${latencyMs.p50}  p99 ${latencyMs.p99}  max ${latencyMs.max}  (${latencyMs.samples} runs)`,
    `load average ${loadBefore.join(' ')} -> ${loadAfter.join(' ')}`,
    `wrote        ${out}`,
  ].join('\n')
);
