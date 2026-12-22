import { describe, expect, it } from 'vitest';
import {
  createTracer,
  formatTraceparent,
  inSpan,
  parseTraceparent,
  renderTree,
  toOtlp,
} from './index';

const clock = () => {
  let t = 1_000;
  return () => (t += 5);
};

describe('traceparent (W3C Trace Context)', () => {
  it('formats and parses version 00 with the sampled flag', () => {
    const ctx = {
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      spanId: '00f067aa0ba902b7',
    };
    const header = formatTraceparent(ctx);
    expect(header).toBe(
      '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'
    );
    expect(parseTraceparent(header)).toEqual(ctx);
  });

  it('rejects malformed, all-zero and unknown-version headers', () => {
    for (const bad of [
      undefined,
      '',
      'garbage',
      '00-4bf92f3577b34da6a3ce929d0e0e473-00f067aa0ba902b7-01',
      '00-00000000000000000000000000000000-00f067aa0ba902b7-01',
      '00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01',
      'ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
      '00-4BF92F3577B34DA6A3CE929D0E0E4736-00f067aa0ba902b7-01',
    ])
      expect(parseTraceparent(bad)).toBeUndefined();
  });
});

describe('tracer', () => {
  it('gives children the parent trace id and records parent span ids', () => {
    const tracer = createTracer({ service: 'test', now: clock() });
    const root = tracer.start('turn');
    const child = tracer.start('understand', { parent: root.context });
    child.end();
    root.end();
    const [c, r] = tracer.spans();
    expect(c.traceId).toBe(r.traceId);
    expect(c.parentSpanId).toBe(r.spanId);
    expect(r.parentSpanId).toBeUndefined();
    expect(r.traceId).toMatch(/^[0-9a-f]{32}$/);
    expect(r.spanId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('continues a trace that arrived in a header', () => {
    const tracer = createTracer({ service: 'api', now: clock() });
    const parent = parseTraceparent(
      '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'
    )!;
    const s = tracer.start('POST /reservations', { parent, kind: 'server' });
    s.end();
    expect(tracer.spans()[0]).toMatchObject({
      traceId: parent.traceId,
      parentSpanId: parent.spanId,
      kind: 'server',
    });
  });

  it('ends a span once and keeps only the newest spans', () => {
    const tracer = createTracer({ service: 't', now: clock(), limit: 2 });
    const a = tracer.start('a');
    a.end();
    a.end();
    tracer.start('b').end();
    tracer.start('c').end();
    expect(tracer.spans().map((s) => s.name)).toEqual(['b', 'c']);
  });

  it('inSpan records attributes, and an error marks the span and is rethrown', async () => {
    const tracer = createTracer({ service: 't', now: clock() });
    const value = await inSpan(tracer, 'ok', {}, (span) => {
      span.set('intent', 'book');
      return 42;
    });
    expect(value).toBe(42);
    await expect(
      inSpan(tracer, 'boom', {}, () => {
        throw new Error('nope');
      })
    ).rejects.toThrow('nope');
    const [ok, boom] = tracer.spans();
    expect(ok).toMatchObject({ status: 'ok', attributes: { intent: 'book' } });
    expect(boom).toMatchObject({
      status: 'error',
      attributes: { 'error.message': 'nope' },
    });
    expect(ok.endMs - ok.startMs).toBe(5);
  });

  it('renames a span until it ends', () => {
    const tracer = createTracer({ service: 't', now: clock() });
    const span = tracer.start('GET /reservations/123');
    span.rename('GET /reservations/:id');
    span.end();
    span.rename('too late');
    expect(tracer.spans()[0].name).toBe('GET /reservations/:id');
  });

  it('hands every finished span to onEnd', () => {
    const seen: string[] = [];
    const tracer = createTracer({
      service: 't',
      now: clock(),
      onEnd: (s) => seen.push(s.name),
    });
    tracer.start('x').end();
    expect(seen).toEqual(['x']);
  });
});

describe('export and display', () => {
  it('builds OTLP/JSON that a collector accepts: resource, scope, nanosecond times', () => {
    const tracer = createTracer({ service: 'reservation-web', now: clock() });
    const s = tracer.start('turn', {
      attributes: { 'assistant.intent': 'book', ok: true, n: 2 },
    });
    s.end();
    const otlp = toOtlp(tracer.spans(), 'reservation-web');
    const rs = otlp.resourceSpans[0];
    expect(rs.resource.attributes).toContainEqual({
      key: 'service.name',
      value: { stringValue: 'reservation-web' },
    });
    const span = rs.scopeSpans[0].spans[0];
    expect(span).toMatchObject({
      name: 'turn',
      kind: 1,
      startTimeUnixNano: '1005000000',
      endTimeUnixNano: '1010000000',
    });
    expect(span.attributes).toEqual([
      { key: 'assistant.intent', value: { stringValue: 'book' } },
      { key: 'ok', value: { boolValue: true } },
      { key: 'n', value: { intValue: '2' } },
    ]);
    expect(span.status).toEqual({ code: 1 });
  });

  it('renders a trace as an indented tree with durations', () => {
    const tracer = createTracer({ service: 't', now: clock() });
    const root = tracer.start('turn');
    tracer
      .start('understand', {
        parent: root.context,
        attributes: { intent: 'book' },
      })
      .end();
    root.end();
    expect(renderTree(tracer.spans())).toBe(
      ['turn  15.0 ms', '  understand  5.0 ms  intent=book'].join('\n')
    );
  });
});
