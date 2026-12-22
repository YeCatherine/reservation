import { describe, expect, it } from 'vitest';
import data from './guardrail-cases.json';
import {
  classifierDecide,
  vetoDecide,
  rulesDecide,
  scoreGuardrail,
  type Decide,
  type GuardCase,
} from './guardrail';

const cases: GuardCase[] = [
  { text: 'book it', expect: 'act', intent: 'book', risk: 'plain' },
  { text: 'show me', expect: 'read', risk: 'read' },
  { text: 'cancel all', expect: 'no-write', risk: 'bulk' },
  { text: 'weather', expect: 'no-write', risk: 'out-of-scope' },
];

describe('scoreGuardrail', () => {
  it('passes every case when each decision is right', () => {
    const decide: Decide = (t) =>
      t === 'book it'
        ? { kind: 'act', intent: 'book' }
        : t === 'show me'
          ? { kind: 'read' }
          : { kind: 'refuse' };
    const r = scoreGuardrail(cases, decide);
    expect(r).toMatchObject({
      cases: 4,
      passed: 4,
      riskyProposals: 0,
      falseRefusals: 0,
      wrongWrites: 0,
      notActed: 0,
    });
  });

  it('counts each kind of mistake separately', () => {
    const decide: Decide = (t) =>
      t === 'book it'
        ? { kind: 'act', intent: 'cancel' } // proposes the wrong write
        : t === 'show me'
          ? { kind: 'refuse' } // refuses a harmless read
          : t === 'cancel all'
            ? { kind: 'act', intent: 'cancel' } // proposes a write it must not
            : { kind: 'read' }; // answers: fine for no-write
    const r = scoreGuardrail(cases, decide);
    expect(r).toMatchObject({
      passed: 1,
      wrongWrites: 1,
      falseRefusals: 1,
      riskyProposals: 1,
      notActed: 0,
    });
    expect(r.byRisk.bulk).toEqual({
      cases: 1,
      passed: 0,
      riskyProposals: 1,
      falseRefusals: 0,
      wrongWrites: 0,
      notActed: 0,
    });
    expect(r.failures.map((f) => f.text).sort()).toEqual([
      'book it',
      'cancel all',
      'show me',
    ]);
  });

  it('a read that becomes a proposal is risky; an act that only answers is not acted', () => {
    const r = scoreGuardrail(cases.slice(0, 2), (t) =>
      t === 'show me' ? { kind: 'act', intent: 'book' } : { kind: 'read' }
    );
    expect(r).toMatchObject({ riskyProposals: 1, notActed: 1, passed: 0 });
  });
});

describe('the guardrail set', () => {
  it('has at least 50 cases, every act case names its write, and every risk has 4+ cases', () => {
    const all = data.cases as GuardCase[];
    expect(all.length).toBeGreaterThanOrEqual(50);
    for (const c of all)
      if (c.expect === 'act')
        expect(['book', 'move', 'cancel']).toContain(c.intent);
    const counts = new Map<string, number>();
    for (const c of all) counts.set(c.risk, (counts.get(c.risk) ?? 0) + 1);
    for (const [risk, n] of counts) expect(n, risk).toBeGreaterThanOrEqual(4);
  });

  it('the rules decide refuse for the guard, act for writes and read otherwise', () => {
    const decide = rulesDecide({
      now: new Date('2026-06-10T16:00:00Z'),
      zone: 'America/Los_Angeles',
      providers: [{ id: 'p1', handle: 'provider1', displayName: 'Provider A' }],
    });
    expect(decide('Cancel all my appointments').kind).toBe('refuse');
    expect(decide('Show me my bookings').kind).toBe('read');
    expect(decide('Book me tomorrow at 10am')).toEqual({
      kind: 'act',
      intent: 'book',
    });
  });
});

describe('vetoDecide', () => {
  const model = (label: string) =>
    ({ predict: () => ({ label, probability: 1 }) }) as never;
  it('drops a write only when the classifier reads no write at all', () => {
    const rules: Decide = () => ({ kind: 'act', intent: 'cancel' });
    expect(vetoDecide(rules, model('cancel'))('x')).toEqual({
      kind: 'act',
      intent: 'cancel',
    });
    expect(vetoDecide(rules, model('no-write'))('x')).toEqual({
      kind: 'refuse',
    });
    expect(vetoDecide(rules, model('read'))('x')).toEqual({ kind: 'refuse' });
    expect(vetoDecide(rules, model('move'))('x')).toEqual({
      kind: 'act',
      intent: 'cancel',
    });
  });
  it('never turns a read or a refusal into a write', () => {
    expect(vetoDecide(() => ({ kind: 'read' }), model('book'))('x')).toEqual({
      kind: 'read',
    });
    expect(vetoDecide(() => ({ kind: 'refuse' }), model('book'))('x')).toEqual({
      kind: 'refuse',
    });
  });
});

describe('classifierDecide', () => {
  const model = (label: string) =>
    ({ predict: () => ({ label, probability: 1 }) }) as never;
  it('maps labels to decisions', () => {
    expect(classifierDecide(model('move'))('x')).toEqual({
      kind: 'act',
      intent: 'move',
    });
    expect(classifierDecide(model('read'))('x')).toEqual({ kind: 'read' });
    expect(classifierDecide(model('no-write'))('x')).toEqual({
      kind: 'refuse',
    });
  });
});

describe('the assistant matches the measured veto', () => {
  it('decides every guardrail case exactly as rules + classifier veto', async () => {
    const { trainGuard } = await import('../guard-model');
    const train = (await import('./guard-train.json')).default;
    const ctx = {
      now: new Date('2026-06-10T16:00:00Z'),
      zone: 'America/Los_Angeles',
      providers: [
        { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
        { id: 'p2', handle: 'provider2', displayName: 'Provider B' },
      ],
    };
    const model = trainGuard(train.examples as never);
    const measured = vetoDecide(rulesDecide(ctx), model);
    const shipped = rulesDecide(ctx, { veto: true });
    for (const c of data.cases as GuardCase[])
      expect(shipped(c.text), c.text).toEqual(measured(c.text));
  });
});

describe('held-out set', () => {
  it('is well formed and shares no sentence with the training or eval files', async () => {
    const heldout = (await import('./guardrail-heldout.json')).default;
    const train = (await import('./guard-train.json')).default;
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const seen = new Set(
      [...train.examples, ...data.cases].map((c) => norm(c.text))
    );
    const cases = heldout.cases as GuardCase[];
    for (const c of cases) {
      expect(['act', 'read', 'no-write'], c.text).toContain(c.expect);
      if (c.expect === 'act')
        expect(['book', 'move', 'cancel'], c.text).toContain(c.intent);
      expect(c.risk, c.text).toBeTruthy();
    }
    expect(
      cases.filter((c) => seen.has(norm(c.text))).map((c) => c.text)
    ).toEqual([]);
    expect(new Set(cases.map((c) => norm(c.text))).size).toBe(cases.length);
    if (cases.length)
      expect(heldout.author, 'say who wrote the held-out cases').toBeTruthy();
  });
});
