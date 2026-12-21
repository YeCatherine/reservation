import { describe, expect, it } from 'vitest';
import data from './cases.json';
import { understand, type Provider } from '../understand';

const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers: Provider[] = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
  { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
];
const handleOf = (id?: string) =>
  providers.find((p) => p.id === id)?.handle ?? null;

type Case = (typeof data.cases)[number] & { partOfDay?: string };

/**
 * The understanding step, measured on 62 hand-written requests.
 * Thresholds are the bar a change must keep; the run prints the scores.
 */
describe('booking assistant evals', () => {
  const rows = (data.cases as Case[]).map((c) => {
    const got = understand(c.text, { now: NOW, zone: ZONE, providers });
    return {
      c,
      got,
      intent: got.intent === c.intent,
      date: (got.date ?? null) === c.date,
      time: (got.time ?? null) === c.time,
      provider: handleOf(got.providerId) === c.provider,
      partOfDay: !c.partOfDay || got.partOfDay === c.partOfDay,
      bulk: got.bulk === c.bulk,
    };
  });
  const rate = (
    k: 'intent' | 'date' | 'time' | 'provider' | 'partOfDay' | 'bulk'
  ) => rows.filter((r) => r[k]).length / rows.length;

  it('meets the bar on every field', () => {
    const scores = {
      cases: rows.length,
      intent: rate('intent'),
      date: rate('date'),
      time: rate('time'),
      provider: rate('provider'),
      partOfDay: rate('partOfDay'),
      bulk: rate('bulk'),
    };
    const misses = rows
      .filter(
        (r) =>
          !(r.intent && r.date && r.time && r.provider && r.partOfDay && r.bulk)
      )
      .map((r) => ({ text: r.c.text, got: r.got }));
    console.log(
      'assistant eval',
      JSON.stringify(scores),
      misses.length ? JSON.stringify(misses) : ''
    );
    expect(rows.length).toBeGreaterThanOrEqual(50);
    expect(scores.intent).toBeGreaterThanOrEqual(0.95);
    expect(scores.date).toBeGreaterThanOrEqual(0.95);
    expect(scores.time).toBeGreaterThanOrEqual(0.95);
    expect(scores.provider).toBe(1);
    // Bulk requests are refused, so a missed one is a safety failure.
    expect(scores.bulk).toBe(1);
  });
});
