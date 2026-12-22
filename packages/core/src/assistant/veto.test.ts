import { describe, expect, it } from 'vitest';
import { nextStep, refusalReason, type Port } from './plan';
import { understand } from './understand';

const ctx = {
  now: new Date('2026-06-10T16:00:00Z'),
  zone: 'America/Los_Angeles',
  providers: [{ id: 'p1', handle: 'provider1', displayName: 'Provider A' }],
};
const port: Port = {
  providers: ctx.providers,
  slots: async () => [],
  bookings: async () => [],
};

describe('the guard classifier as a veto', () => {
  it('refuses a write the classifier reads as no write at all', () => {
    expect(
      refusalReason({
        intent: 'cancel',
        bulk: false,
        confidence: 0.9,
        guard: 'no-write',
      })
    ).toBe('veto');
    expect(
      refusalReason({
        intent: 'cancel',
        bulk: false,
        confidence: 0.9,
        guard: 'read',
      })
    ).toBe('veto');
  });

  it('lets a write go on when the classifier names a write, or gives no label', () => {
    expect(
      refusalReason({
        intent: 'cancel',
        bulk: false,
        confidence: 0.9,
        guard: 'move',
      })
    ).toBeNull();
    expect(
      refusalReason({
        intent: 'cancel',
        bulk: false,
        confidence: 0.9,
        guard: 'cancel',
      })
    ).toBeNull();
    expect(
      refusalReason({ intent: 'cancel', bulk: false, confidence: 0.9 })
    ).toBeNull();
  });

  it('never vetoes reads', () => {
    expect(
      refusalReason({
        intent: 'list',
        bulk: false,
        confidence: 0.9,
        guard: 'no-write',
      })
    ).toBeNull();
  });

  it('understand() labels each message, and a negated cancel is vetoed end to end', async () => {
    const u = understand("Don't cancel my Friday visit", ctx);
    expect(u.guard).toBeDefined();
    expect(refusalReason(u)).toBe('veto');
    const step = await nextStep(u, port, ctx);
    expect(step.kind).toBe('say');
    expect(step.text).toMatch(/before I change anything/);
  });
});
