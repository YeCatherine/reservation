/**
 * The native app's tracer, the same dependency-free one the web app and the
 * API use (packages/core/src/trace). One trace per user action: an action's
 * root span is started here, and every request sent with actionHeaders(span)
 * becomes a client span in that trace (see src/api.ts). Spans stay in
 * memory; in development each finished action is logged as a tree.
 */
import {
  createTracer,
  formatTraceparent,
  renderTree,
  type Span,
  type SpanContext,
} from '@reservation/core/trace';

declare const __DEV__: boolean | undefined;

export const tracer = createTracer({
  service: 'reservation-mobile',
  onEnd: (span) => {
    if (typeof __DEV__ === 'undefined' || !__DEV__ || span.parentSpanId) return;
    const trace = tracer.spans().filter((s) => s.traceId === span.traceId);
    console.debug(`trace ${span.traceId}\n${renderTree(trace)}`);
  },
});

/**
 * Starts a user action's root span. A retry of the same action passes the
 * first attempt's context, so every attempt stays in one trace.
 */
export const startAction = (name: string, retryOf?: SpanContext): Span =>
  tracer.start(name, retryOf ? { parent: retryOf } : {});

/** The header that puts a request into an action's trace. */
export const actionHeaders = (span: Span) => ({
  traceparent: formatTraceparent(span.context),
});
