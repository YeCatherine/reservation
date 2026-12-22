/**
 * The assistant's tracer. Spans stay in memory; in development each finished
 * turn is printed to the console as a tree, so a trace is one look away.
 */
import { createTracer, renderTree } from '@reservation/core/trace';

export const tracer = createTracer({
  service: 'reservation-web',
  onEnd: (span) => {
    if (!import.meta.env.DEV || span.parentSpanId) return;
    const trace = tracer.spans().filter((s) => s.traceId === span.traceId);
    console.debug(`trace ${span.traceId}\n${renderTree(trace)}`);
  },
});
