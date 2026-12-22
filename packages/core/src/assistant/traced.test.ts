import { describe, expect, it } from 'vitest';
import {
  createTracer,
  parseTraceparent,
  renderTree,
  type SpanRecord,
} from '../trace';
import { proposal, tracedTurn } from './traced';
import type { FreeSlot, Port } from './plan';

const ZONE = 'America/Los_Angeles';
const NOW = new Date('2026-06-10T16:00:00Z');
const providers = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
];
const slot: FreeSlot = {
  id: 's1',
  startsAt: '2026-06-11T17:00:00Z',
  endsAt: '2026-06-11T17:15:00Z',
  status: 'free',
};

function fakePort(seen: (string | undefined)[]): Port {
  return {
    providers,
    slots: async (_p, _d, traceparent) => {
      seen.push(traceparent);
      return [slot];
    },
    bookings: async (traceparent) => {
      seen.push(traceparent);
      return [];
    },
  };
}

const ticking = () => {
  let t = 0;
  return () => (t += 1);
};
const byName = (spans: SpanRecord[], name: string) =>
  spans.find((s) => s.name === name)!;

describe('tracedTurn', () => {
  it('records understand, guard and plan under one turn, and passes the trace to reads', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const seen: (string | undefined)[] = [];
    const turn = await tracedTurn(
      tracer,
      'book with provider a tomorrow at 10:00',
      { now: NOW, zone: ZONE },
      fakePort(seen)
    );
    expect(turn.step.kind).toBe('confirm');
    turn.decline();
    const spans = tracer.spans();
    const root = byName(spans, 'assistant.turn');
    for (const name of [
      'assistant.understand',
      'assistant.guard',
      'assistant.plan',
      'assistant.confirm',
    ])
      expect(byName(spans, name).parentSpanId).toBe(root.spanId);
    expect(byName(spans, 'assistant.understand').attributes).toMatchObject({
      'assistant.intent': 'book',
    });
    expect(byName(spans, 'assistant.guard').attributes).toMatchObject({
      'assistant.refusal': 'none',
    });
    expect(byName(spans, 'assistant.plan').attributes).toMatchObject({
      'assistant.step': 'confirm',
    });
    expect(byName(spans, 'assistant.confirm').attributes).toMatchObject({
      'assistant.decision': 'declined',
    });
    expect(root.attributes).toMatchObject({ 'assistant.outcome': 'declined' });
    // Every read carried a traceparent of this turn, from a port span under plan.
    expect(seen.length).toBeGreaterThan(0);
    for (const header of seen) {
      const ctx = parseTraceparent(header)!;
      expect(ctx.traceId).toBe(root.traceId);
      const portSpan = spans.find((s) => s.spanId === ctx.spanId)!;
      expect(portSpan.name).toMatch(/^port\./);
      expect(portSpan.parentSpanId).toBe(
        byName(spans, 'assistant.plan').spanId
      );
    }
    expect(turn.traceId).toBe(root.traceId);
  });

  it('ends at once when the guard refuses, with the reason on the span', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const turn = await tracedTurn(
      tracer,
      'cancel all my bookings',
      { now: NOW, zone: ZONE },
      fakePort([])
    );
    expect(turn.step.kind).toBe('say');
    const spans = tracer.spans();
    expect(
      byName(spans, 'assistant.guard').attributes['assistant.refusal']
    ).toBe('bulk');
    expect(
      byName(spans, 'assistant.turn').attributes['assistant.outcome']
    ).toBe('answered');
    expect(spans.some((s) => s.name === 'assistant.confirm')).toBe(false);
  });

  it('confirm runs the write in a client span whose traceparent reaches the caller', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const turn = await tracedTurn(
      tracer,
      'book with provider a tomorrow at 10:00',
      { now: NOW, zone: ZONE },
      fakePort([])
    );
    let header: string | undefined;
    const outcome = await turn.confirm(async (traceparent) => {
      header = traceparent;
      return 'done';
    });
    expect(outcome).toBe('done');
    const spans = tracer.spans();
    const write = byName(spans, 'assistant.write');
    expect(parseTraceparent(header)).toEqual({
      traceId: write.traceId,
      spanId: write.spanId,
    });
    expect(write).toMatchObject({
      kind: 'client',
      attributes: {
        'assistant.action': 'book',
        'assistant.write.outcome': 'done',
      },
    });
    expect(
      byName(spans, 'assistant.confirm').attributes['assistant.decision']
    ).toBe('confirmed');
    expect(
      byName(spans, 'assistant.turn').attributes['assistant.outcome']
    ).toBe('done');
    expect(renderTree(spans).split('\n')[0]).toMatch(/^assistant\.turn /);
  });

  it('a failed write marks the write and the turn failed and rethrows', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const turn = await tracedTurn(
      tracer,
      'book with provider a tomorrow at 10:00',
      { now: NOW, zone: ZONE },
      fakePort([])
    );
    await expect(
      turn.confirm(async () => {
        throw new Error('offline');
      })
    ).rejects.toThrow('offline');
    const spans = tracer.spans();
    expect(byName(spans, 'assistant.write').status).toBe('error');
    expect(byName(spans, 'assistant.turn').status).toBe('error');
  });

  it('decides once: a second confirm or decline is ignored', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const turn = await tracedTurn(
      tracer,
      'book with provider a tomorrow at 10:00',
      { now: NOW, zone: ZONE },
      fakePort([])
    );
    turn.decline();
    expect(await turn.confirm(async () => 'done')).toBe('ignored');
    expect(tracer.spans().filter((s) => s.name === 'assistant.write')).toEqual(
      []
    );
  });

  it('a proposal picked from a list is its own trace', async () => {
    const tracer = createTracer({ service: 'web', now: ticking() });
    const picked = proposal(tracer, { type: 'book', slot, providerId: 'p1' });
    await picked.confirm(async () => 'refused');
    const spans = tracer.spans();
    const root = byName(spans, 'assistant.pick');
    expect(byName(spans, 'assistant.confirm').parentSpanId).toBe(root.spanId);
    expect(
      byName(spans, 'assistant.write').attributes['assistant.write.outcome']
    ).toBe('refused');
    expect(root.attributes['assistant.outcome']).toBe('refused');
  });
});
