/**
 * A small tracer that follows the OpenTelemetry data model and the W3C Trace
 * Context header, with no dependencies, so the web app, the API and the native
 * app share one implementation. Spans can be exported as OTLP/JSON to any
 * OpenTelemetry collector (see toOtlp).
 */

export interface SpanContext {
  traceId: string;
  spanId: string;
}

export type SpanKind = 'internal' | 'server' | 'client';
export type AttributeValue = string | number | boolean;

export interface SpanRecord extends SpanContext {
  parentSpanId?: string;
  name: string;
  kind: SpanKind;
  /** Milliseconds since the Unix epoch (fractions allowed). */
  startMs: number;
  endMs: number;
  attributes: Record<string, AttributeValue>;
  status: 'ok' | 'error';
}

export interface Span {
  readonly context: SpanContext;
  set(key: string, value: AttributeValue): void;
  /** For names known only at the end, such as an HTTP route template. */
  rename(name: string): void;
  fail(error?: unknown): void;
  end(): void;
}

export interface StartOptions {
  parent?: SpanContext;
  kind?: SpanKind;
  attributes?: Record<string, AttributeValue>;
}

export interface Tracer {
  readonly service: string;
  start(name: string, options?: StartOptions): Span;
  /** Finished spans, oldest first. */
  spans(): SpanRecord[];
}

export interface TracerOptions {
  service: string;
  now?: () => number;
  /** How many finished spans to keep in memory. */
  limit?: number;
  onEnd?: (span: SpanRecord) => void;
}

const HEX = /^[0-9a-f]+$/;

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  const c = (
    globalThis as { crypto?: { getRandomValues?(a: Uint8Array): Uint8Array } }
  ).crypto;
  if (c?.getRandomValues) c.getRandomValues(buf);
  else for (let i = 0; i < bytes; i++) buf[i] = Math.floor(Math.random() * 256);
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
}

const nonZero = (hex: string) => /[^0]/.test(hex);

export const newTraceId = () => randomHex(16);
export const newSpanId = () => randomHex(8);

export function formatTraceparent({ traceId, spanId }: SpanContext): string {
  return `00-${traceId}-${spanId}-01`;
}

export function parseTraceparent(
  header: string | null | undefined
): SpanContext | undefined {
  const parts = header?.trim().split('-');
  if (!parts || parts.length !== 4) return undefined;
  const [version, traceId, spanId, flags] = parts;
  if (version !== '00' || flags.length !== 2 || !HEX.test(flags))
    return undefined;
  if (traceId.length !== 32 || !HEX.test(traceId) || !nonZero(traceId))
    return undefined;
  if (spanId.length !== 16 || !HEX.test(spanId) || !nonZero(spanId))
    return undefined;
  return { traceId, spanId };
}

const defaultNow = () => {
  const p = (
    globalThis as { performance?: { timeOrigin?: number; now(): number } }
  ).performance;
  return p?.timeOrigin ? p.timeOrigin + p.now() : Date.now();
};

export function createTracer({
  service,
  now = defaultNow,
  limit = 500,
  onEnd,
}: TracerOptions): Tracer {
  const done: SpanRecord[] = [];
  return {
    service,
    spans: () => [...done],
    start(name, { parent, kind = 'internal', attributes = {} } = {}) {
      const context = {
        traceId: parent?.traceId ?? newTraceId(),
        spanId: newSpanId(),
      };
      const record: SpanRecord = {
        ...context,
        ...(parent ? { parentSpanId: parent.spanId } : {}),
        name,
        kind,
        startMs: now(),
        endMs: 0,
        attributes: { ...attributes },
        status: 'ok',
      };
      let ended = false;
      return {
        context,
        set: (key, value) => {
          record.attributes[key] = value;
        },
        rename: (next) => {
          if (!ended) record.name = next;
        },
        fail: (error) => {
          record.status = 'error';
          if (error instanceof Error)
            record.attributes['error.message'] = error.message;
        },
        end: () => {
          if (ended) return;
          ended = true;
          record.endMs = now();
          done.push(record);
          if (done.length > limit) done.splice(0, done.length - limit);
          onEnd?.(record);
        },
      };
    },
  };
}

/** Runs fn inside a span; a thrown error marks the span failed and is rethrown. */
export async function inSpan<T>(
  tracer: Tracer,
  name: string,
  options: StartOptions,
  fn: (span: Span) => T | Promise<T>
): Promise<T> {
  const span = tracer.start(name, options);
  try {
    return await fn(span);
  } catch (error) {
    span.fail(error);
    throw error;
  } finally {
    span.end();
  }
}

const KIND = { internal: 1, server: 2, client: 3 } as const;

function otlpValue(v: AttributeValue) {
  if (typeof v === 'boolean') return { boolValue: v };
  if (typeof v === 'number')
    return Number.isInteger(v) ? { intValue: String(v) } : { doubleValue: v };
  return { stringValue: v };
}

const nanos = (ms: number) =>
  (BigInt(Math.round(ms * 1000)) * 1000n).toString();

/** OTLP/JSON (the body of POST /v1/traces) for any OpenTelemetry collector. */
export function toOtlp(spans: SpanRecord[], service: string) {
  return {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: service } },
          ],
        },
        scopeSpans: [
          {
            scope: { name: '@reservation/core/trace' },
            spans: spans.map((s) => ({
              traceId: s.traceId,
              spanId: s.spanId,
              ...(s.parentSpanId ? { parentSpanId: s.parentSpanId } : {}),
              name: s.name,
              kind: KIND[s.kind],
              startTimeUnixNano: nanos(s.startMs),
              endTimeUnixNano: nanos(s.endMs),
              attributes: Object.entries(s.attributes).map(([key, value]) => ({
                key,
                value: otlpValue(value),
              })),
              status: { code: s.status === 'ok' ? 1 : 2 },
            })),
          },
        ],
      },
    ],
  };
}

/** One trace as an indented tree, children in start order, with durations. */
export function renderTree(spans: SpanRecord[]): string {
  const ids = new Set(spans.map((s) => s.spanId));
  const children = new Map<string | undefined, SpanRecord[]>();
  for (const s of [...spans].sort((a, b) => a.startMs - b.startMs)) {
    const key =
      s.parentSpanId && ids.has(s.parentSpanId) ? s.parentSpanId : undefined;
    children.set(key, [...(children.get(key) ?? []), s]);
  }
  const lines: string[] = [];
  const walk = (parent: string | undefined, depth: number) => {
    for (const s of children.get(parent) ?? []) {
      const attrs = Object.entries(s.attributes)
        .map(([k, v]) => `${k}=${v}`)
        .join(' ');
      lines.push(
        `${'  '.repeat(depth)}${s.name}  ${(s.endMs - s.startMs).toFixed(1)} ms${attrs ? '  ' + attrs : ''}${s.status === 'error' ? '  ERROR' : ''}`
      );
      walk(s.spanId, depth + 1);
    }
  };
  walk(undefined, 0);
  return lines.join('\n');
}
