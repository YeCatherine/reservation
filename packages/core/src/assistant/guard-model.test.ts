import { describe, expect, it } from 'vitest';
import cases from './evals/guardrail-cases.json';
import train from './evals/guard-train.json';
import { tokens, trainGuard, type GuardLabel } from './guard-model';

describe('tokens', () => {
  it('lower-cases, replaces numbers and keeps word pairs', () => {
    expect(tokens('Book 10am')).toEqual(['book', '<num>am', 'book <num>am']);
  });

  it('marks the three words after a negation', () => {
    expect(tokens("don't cancel my visit today")).toEqual(
      expect.arrayContaining(['NOT_cancel', 'NOT_my', 'NOT_visit', 'today'])
    );
    expect(tokens("don't cancel my visit today")).not.toContain('cancel');
  });

  it('keeps a possessive as its own token', () => {
    expect(tokens("my sister's visit")).toContain("'s");
  });
});

describe('trainGuard', () => {
  const tiny = [
    { text: 'book a visit', label: 'book' },
    { text: 'cancel my visit', label: 'cancel' },
    { text: 'show my visits', label: 'read' },
    { text: 'do not cancel', label: 'no-write' },
  ] as { text: string; label: GuardLabel }[];

  it('predicts the label of what it was trained on, with a probability', () => {
    const model = trainGuard(tiny);
    expect(model.predict('book a visit').label).toBe('book');
    const p = model.predict('cancel my visit');
    expect(p.label).toBe('cancel');
    expect(p.probability).toBeGreaterThan(0.5);
    expect(p.probability).toBeLessThanOrEqual(1);
  });

  it('is deterministic', () => {
    const a = trainGuard(tiny).predict('please cancel');
    const b = trainGuard(tiny).predict('please cancel');
    expect(a).toEqual(b);
  });

  it('a negated verb no longer looks like the verb', () => {
    expect(trainGuard(tiny).predict('do not cancel it').label).toBe('no-write');
  });
});

describe('training data', () => {
  it('shares no sentence with the guardrail set it is scored on', () => {
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .trim();
    const held = new Set(cases.cases.map((c) => norm(c.text)));
    expect(train.examples.filter((e) => held.has(norm(e.text)))).toEqual([]);
  });
});
