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

/**
 * Spans started by startAction. A retry's root span has the first attempt as
 * its parent, so "has no parent" alone would never log a retried action.
 */
const actions = new Set<string>();

export const tracer = createTracer({
  service: 'reservation-mobile',
  onEnd: (span) => {
    const action = actions.delete(span.spanId);
    if (typeof __DEV__ === 'undefined' || !__DEV__) return;
    if (span.parentSpanId && !action) return;
    const trace = tracer.spans().filter((s) => s.traceId === span.traceId);
    console.debug(`trace ${span.traceId}\n${renderTree(trace)}`);
  },
});

/**
 * Starts a user action's root span. A retry of the same action passes the
 * first attempt's context, so every attempt stays in one trace.
 */
export function startAction(name: string, retryOf?: SpanContext): Span {
  const span = tracer.start(name, retryOf ? { parent: retryOf } : {});
  actions.add(span.context.spanId);
  return span;
}

/** The header that puts a request into an action's trace. */
export const actionHeaders = (span: Span) => ({
  traceparent: formatTraceparent(span.context),
});
