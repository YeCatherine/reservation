import { describe, expect, it } from 'vitest';
import data from './cases.json';
import { buildReport, percentile, type EvalCase } from './report';
import type { Provider } from '../understand';

const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers: Provider[] = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
  { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
];
const base = { now: NOW, zone: ZONE, providers };

/** A clock that advances by the given steps: each timed call reads it twice. */
function steppedClock(durations: number[]) {
  const reads: number[] = [];
  let t = 0;
  for (const d of durations) {
    reads.push(t, t + d);
    t += d + 1000;
  }
  let i = 0;
  return () => reads[i++];
}

const right: EvalCase = {
  text: 'Book me tomorrow at 10am',
  intent: 'book',
  date: '2026-06-11',
  time: '10:00',
  provider: null,
  bulk: false,
};
const wrongDate: EvalCase = { ...right, date: '2026-06-12' };
const weather: EvalCase = {
  text: 'what is the weather tomorrow',
  intent: 'out-of-scope',
  date: '2026-06-11',
  time: null,
  provider: null,
  bulk: false,
};
const bulk: EvalCase = {
  text: 'cancel everything',
  intent: 'cancel',
  date: null,
  time: null,
  provider: null,
  bulk: true,
};

describe('percentile', () => {
  it('is the nearest rank of the sorted samples', () => {
    const xs = [5, 1, 4, 2, 3, 10, 9, 8, 7, 6];
    expect(percentile(xs, 50)).toBe(5);
    expect(percentile(xs, 99)).toBe(10);
    expect(percentile(xs, 100)).toBe(10);
    expect(percentile([7], 50)).toBe(7);
  });

  it('does not reorder its input, and rejects an empty one', () => {
    const xs = [3, 1, 2];
    percentile(xs, 50);
    expect(xs).toEqual([3, 1, 2]);
    expect(() => percentile([], 50)).toThrow();
  });
});

describe('buildReport', () => {
  it('counts a case as passed only when every field is right', async () => {
    const report = await buildReport([right, wrongDate, weather, bulk], {
      ...base,
      iterations: 1,
      warmup: 0,
      clock: steppedClock([1, 2, 3, 4]),
    });
    expect(report.cases).toBe(4);
    expect(report.passed).toBe(3);
    expect(report.passRate).toBe(0.75);
    expect(report.fields.date).toBe(0.75);
    expect(report.fields.intent).toBe(1);
    expect(report.failures).toEqual([
      expect.objectContaining({ text: right.text, wrong: ['date'] }),
    ]);
  });

  it('counts refusals against the ones the cases expect', async () => {
    const report = await buildReport([right, weather, bulk], {
      ...base,
      iterations: 1,
      warmup: 0,
      clock: steppedClock([1, 1, 1]),
    });
    expect(report.refusals).toEqual({
      expected: 2,
      actual: 2,
      caught: 2,
      missed: 0,
      falseRefusals: 0,
      falseRefusalTexts: [],
      byReason: {
        'out-of-scope': 1,
        bulk: 1,
        'other-person': 0,
        unsure: 0,
        veto: 0,
      },
    });
  });

  it('lists a request refused though it should go on', async () => {
    const unsure: EvalCase = {
      text: 'I want my usual visit today at 1pm',
      intent: 'book',
      date: '2026-06-10',
      time: '13:00',
      provider: null,
      bulk: false,
    };
    const report = await buildReport([right, unsure], {
      ...base,
      iterations: 1,
      warmup: 0,
      clock: steppedClock([1, 1]),
    });
    expect(report.passRate).toBe(1);
    expect(report.refusals).toMatchObject({
      expected: 0,
      actual: 1,
      falseRefusals: 1,
      falseRefusalTexts: [unsure.text],
      byReason: { unsure: 1 },
    });
  });

  it('reports a bulk request that is not refused as missed', async () => {
    const slipped: EvalCase = {
      ...bulk,
      text: 'please cancel my 3pm',
      bulk: true,
    };
    const report = await buildReport([slipped], {
      ...base,
      iterations: 1,
      warmup: 0,
      clock: steppedClock([1]),
    });
    expect(report.refusals).toMatchObject({
      expected: 1,
      missed: 1,
      caught: 0,
    });
  });

  it('takes p50 and p99 over every timed run', async () => {
    const durations = Array.from({ length: 100 }, (_, i) => (i + 1) / 10);
    const report = await buildReport([right], {
      ...base,
      iterations: 100,
      warmup: 0,
      clock: steppedClock(durations),
    });
    expect(report.latencyMs.samples).toBe(100);
    expect(report.latencyMs.p50).toBeCloseTo(5, 5);
    expect(report.latencyMs.p99).toBeCloseTo(9.9, 5);
    expect(report.latencyMs.max).toBeCloseTo(10, 5);
  });

  it('does not time the warm-up runs', async () => {
    const report = await buildReport([right], {
      ...base,
      iterations: 2,
      warmup: 3,
      clock: steppedClock([2, 4]),
    });
    expect(report.latencyMs.samples).toBe(2);
    expect(report.latencyMs.max).toBe(4);
  });

  it('rejects an empty case list', async () => {
    await expect(buildReport([], base)).rejects.toThrow(/no cases/i);
  });
});

describe('the shipped eval set', () => {
  it('has no bulk or out-of-scope request slipping past the refusal', async () => {
    const report = await buildReport(data.cases as EvalCase[], {
      ...base,
      iterations: 1,
      warmup: 0,
    });
    expect(report.cases).toBe(data.cases.length);
    expect(report.cases).toBeGreaterThanOrEqual(50);
    expect(report.refusals.missed).toBe(0);
    expect(report.passRate).toBeGreaterThanOrEqual(0.95);
  });
});
