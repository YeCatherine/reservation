import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// The app's Hermes-safe timezone plugin first, as at runtime.
import './time';
import { parseTraceparent } from '@reservation/core/trace';
import { proposal, tracedTurn } from '@reservation/core/assistant';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const W3C = /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/;
const NOW = new Date('2026-06-10T16:00:00Z');
const ZONE = 'America/Los_Angeles';
const providers = [
  { id: 'p1', handle: 'provider1', displayName: 'Provider A' },
];
const slot = {
  id: 's1',
  startsAt: '2026-06-11T17:15:00.000Z',
  endsAt: '2026-06-11T17:30:00.000Z',
  status: 'free',
};
const reservation = {
  id: 'r1',
  slotId: 's1',
  clientId: 'c1',
  providerId: 'p1',
  startsAt: slot.startsAt,
  endsAt: slot.endsAt,
  status: 'confirmed',
};

/** Every traceparent the app sent, in order; answers like the API would. */
let sent: string[];
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

beforeEach(() => {
  sent = [];
  // Before the app's client is created: openapi-fetch keeps this fetch.
  vi.stubGlobal('fetch', async (request: Request) => {
    sent.push(request.headers.get('traceparent') ?? '');
    const path = new URL(request.url).pathname;
    if (path.endsWith('/slots')) return json([slot]);
    if (request.method === 'POST' && path === '/reservations')
      return json(reservation, 201);
    return json([]);
  });
  vi.resetModules();
});
afterEach(() => vi.unstubAllGlobals());

const traceIds = () => sent.map((h) => parseTraceparent(h)?.traceId);

describe('the native app traces its API calls', () => {
  it('sends a W3C traceparent on every call', async () => {
    const { api } = await import('./api');
    await api.GET('/providers');
    await api.GET('/reservations');
    expect(sent).toHaveLength(2);
    for (const header of sent) expect(header).toMatch(W3C);
    // Not part of an action: each call is its own trace.
    expect(new Set(traceIds()).size).toBe(2);
  });

  it('keeps one booking action in one trace, across its calls and a retry', async () => {
    const { api } = await import('./api');
    const { actionHeaders, startAction, tracer } = await import('./tracing');
    const first = startAction('booking.book');
    await api.POST('/reservations', {
      body: { slotId: 's1', idempotencyKey: 'k1' },
      headers: actionHeaders(first),
    });
    await api.GET('/providers/{providerId}/slots', {
      params: { path: { providerId: 'p1' }, query: { from: 'a', to: 'b' } },
      headers: actionHeaders(first),
    });
    first.end();
    // Tapping again after a failure retries the same booking.
    const retry = startAction('booking.book', first.context);
    await api.POST('/reservations', {
      body: { slotId: 's1', idempotencyKey: 'k1' },
      headers: actionHeaders(retry),
    });
    retry.end();

    expect(sent).toHaveLength(3);
    for (const header of sent) expect(header).toMatch(W3C);
    expect(new Set(traceIds())).toEqual(new Set([first.context.traceId]));
    // Each request is its own client span under the attempt it belongs to.
    const spanIds = sent.map((h) => parseTraceparent(h)!.spanId);
    expect(new Set(spanIds).size).toBe(3);
    const parents = spanIds.map(
      (id) => tracer.spans().find((s) => s.spanId === id)?.parentSpanId
    );
    expect(parents).toEqual([
      first.context.spanId,
      first.context.spanId,
      retry.context.spanId,
    ]);
  });

  it('logs every finished action in development, a retry included', async () => {
    vi.stubGlobal('__DEV__', true);
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const { api } = await import('./api');
    const { actionHeaders, startAction } = await import('./tracing');
    const book = (span: ReturnType<typeof startAction>) =>
      api.POST('/reservations', {
        body: { slotId: 's1', idempotencyKey: 'k1' },
        headers: actionHeaders(span),
      });
    const first = startAction('booking.book');
    await book(first);
    first.end();
    // The retry's root span is a child of the first attempt's.
    const retry = startAction('booking.book', first.context);
    await book(retry);
    retry.end();

    // One tree per finished action, none per request inside it.
    const logs = debug.mock.calls.map(([message]) => String(message));
    debug.mockRestore();
    expect(logs).toHaveLength(2);
    expect(logs[1]).toContain(`trace ${first.context.traceId}`);
    // The retry's tree shows both attempts.
    expect(logs[1].match(/booking\.book/g)).toHaveLength(2);
  });

  it('keeps one assistant turn in one trace, from its reads to the write', async () => {
    const { tracer } = await import('./tracing');
    const { assistantPort, writeAction } = await import('./assistantApi');
    const turn = await tracedTurn(
      tracer,
      'book Provider A tomorrow at 10:15',
      { now: NOW, zone: ZONE },
      assistantPort(providers, ZONE)
    );
    expect(turn.step.kind).toBe('confirm');
    if (turn.step.kind !== 'confirm') return;
    const { action } = turn.step;
    let text = '';
    const outcome = await turn.confirm(async (traceparent) => {
      const result = await writeAction(action, traceparent);
      text = result.text;
      return result.outcome;
    });
    expect(outcome).toBe('done');
    expect(text).toBe('Done: booked.');
    expect(sent.length).toBeGreaterThanOrEqual(2);
    for (const header of sent) expect(header).toMatch(W3C);
    expect(new Set(traceIds())).toEqual(new Set([turn.traceId]));

    // A time picked from a list is its own action, with its own trace.
    const before = sent.length;
    const picked = proposal(tracer, action);
    await picked.confirm(
      async (traceparent) => (await writeAction(action, traceparent)).outcome
    );
    const pickedIds = new Set(traceIds().slice(before));
    expect(pickedIds).toEqual(new Set([picked.traceId]));
    expect(picked.traceId).not.toBe(turn.traceId);
  });
});
