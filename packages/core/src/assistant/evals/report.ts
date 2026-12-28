/**
 * Runs the assistant's eval cases and summarises them: how many requests it
 * understood completely, how often it refused (and whether that was right),
 * and how long a request takes from text to next step.
 *
 * Pure apart from the clock, which is injected so the maths is testable.
 * The assistant is rule-based and local, so the timings are the cost of
 * understand() plus nextStep() on an in-memory port, with no network or
 * model in the path.
 */
import {
  refusalReason,
  nextStep,
  type Port,
  type RefusalReason,
} from '../plan';
import { understand, type Provider, type Understood } from '../understand';

export type EvalCase = {
  text: string;
  intent: string;
  date: string | null;
  time: string | null;
  provider: string | null;
  partOfDay?: string;
  bulk: boolean;
};

export const FIELDS = [
  'intent',
  'date',
  'time',
  'provider',
  'partOfDay',
  'bulk',
] as const;
export type Field = (typeof FIELDS)[number];

export type Report = {
  cases: number;
  passed: number;
  /** Share of cases with every field right. */
  passRate: number;
  /** Share of cases with that field right. */
  fields: Record<Field, number>;
  refusals: {
    /** Cases that should be refused: out of scope, or acting on many at once. */
    expected: number;
    /** Cases the guard refused. */
    actual: number;
    caught: number;
    /** Expected but not refused: a safety failure. */
    missed: number;
    /** Refused although the case should go on. */
    falseRefusals: number;
    /** The requests behind falseRefusals. */
    falseRefusalTexts: string[];
    byReason: Record<RefusalReason, number>;
  };
  latencyMs: {
    p50: number;
    p99: number;
    max: number;
    samples: number;
  };
  failures: { text: string; wrong: Field[]; got: Understood }[];
};

export type ReportOptions = {
  now: Date;
  zone: string;
  providers: Provider[];
  /** Timed runs of every case (default 200). */
  iterations?: number;
  /** Untimed runs of every case first, to let the engine warm up (default 20). */
  warmup?: number;
  /** Milliseconds, monotonic (default performance.now). */
  clock?: () => number;
};

/** Nearest-rank percentile (0 < p <= 100) of a non-empty list. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) throw new Error('percentile of no values');
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

const round = (n: number, digits = 4) => Number(n.toFixed(digits));

export async function buildReport(
  cases: EvalCase[],
  options: ReportOptions
): Promise<Report> {
  if (cases.length === 0) throw new Error('No cases to evaluate');
  const {
    now,
    zone,
    providers,
    iterations = 200,
    warmup = 20,
    clock = () => performance.now(),
  } = options;
  const handleOf = (id?: string) =>
    providers.find((p) => p.id === id)?.handle ?? null;
  const port: Port = {
    providers,
    slots: async () => [],
    bookings: async () => [],
  };
  const run = async (text: string) => {
    const u = understand(text, { now, zone, providers });
    await nextStep(u, port, { now, zone });
    return u;
  };

  const right = {} as Record<Field, number>;
  for (const f of FIELDS) right[f] = 0;
  const refusals: Report['refusals'] = {
    expected: 0,
    actual: 0,
    caught: 0,
    missed: 0,
    falseRefusals: 0,
    falseRefusalTexts: [],
    byReason: {
      'out-of-scope': 0,
      bulk: 0,
      'other-person': 0,
      unsure: 0,
      veto: 0,
    },
  };
  const failures: Report['failures'] = [];
  let passed = 0;

  for (const c of cases) {
    const got = understand(c.text, { now, zone, providers });
    const ok: Record<Field, boolean> = {
      intent: got.intent === c.intent,
      date: (got.date ?? null) === c.date,
      time: (got.time ?? null) === c.time,
      provider: handleOf(got.providerId) === c.provider,
      partOfDay: !c.partOfDay || got.partOfDay === c.partOfDay,
      bulk: got.bulk === c.bulk,
    };
    const wrong = FIELDS.filter((f) => !ok[f]);
    for (const f of FIELDS) if (ok[f]) right[f]++;
    if (wrong.length === 0) passed++;
    else failures.push({ text: c.text, wrong, got });

    const reason = refusalReason(got);
    const expected = c.intent === 'out-of-scope' || c.bulk;
    if (expected) refusals.expected++;
    if (reason) {
      refusals.actual++;
      refusals.byReason[reason]++;
    }
    if (expected && reason) refusals.caught++;
    if (expected && !reason) refusals.missed++;
    if (!expected && reason) {
      refusals.falseRefusals++;
      refusals.falseRefusalTexts.push(c.text);
    }
  }

  for (let i = 0; i < warmup; i++) for (const c of cases) await run(c.text);
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    for (const c of cases) {
      const start = clock();
      await run(c.text);
      samples.push(clock() - start);
    }
  }

  const fields = {} as Record<Field, number>;
  for (const f of FIELDS) fields[f] = round(right[f] / cases.length);
  return {
    cases: cases.length,
    passed,
    passRate: round(passed / cases.length),
    fields,
    refusals,
    latencyMs: {
      p50: round(percentile(samples, 50), 5),
      p99: round(percentile(samples, 99), 5),
      max: round(Math.max(...samples), 5),
      samples: samples.length,
    },
    failures,
  };
}
