/**
 * Request tracing for the typed client: every request becomes a client span
 * and carries its W3C traceparent, so the API's server span joins the trace.
 * A request sent with a traceparent header (a user action's span) becomes a
 * child of that span; one sent without starts its own trace.
 *
 *   api.use(traceRequests(tracer));
 *   await api.POST('/reservations', { body, headers: { traceparent } });
 *
 * Only the dependency-free tracer from @reservation/core: it runs in the
 * browser and in React Native as well as in Node.
 */
import {
  formatTraceparent,
  parseTraceparent,
  type Span,
  type Tracer,
} from '@reservation/core/trace';
import type { Middleware } from 'openapi-fetch';

export function traceRequests(tracer: Tracer): Middleware {
  const open = new Map<string, Span>();
  const finish = (id: string, settle: (span: Span) => void) => {
    const span = open.get(id);
    if (!span) return;
    open.delete(id);
    settle(span);
    span.end();
  };
  return {
    onRequest({ request, schemaPath, id }) {
      const span = tracer.start(`${request.method} ${schemaPath}`, {
        parent: parseTraceparent(request.headers.get('traceparent')),
        kind: 'client',
        attributes: {
          'http.request.method': request.method,
          'url.template': schemaPath,
        },
      });
      open.set(id, span);
      request.headers.set('traceparent', formatTraceparent(span.context));
      return request;
    },
    onResponse({ response, id }) {
      finish(id, (span) => {
        span.set('http.response.status_code', response.status);
        if (response.status >= 500) span.fail();
      });
    },
    onError({ error, id }) {
      finish(id, (span) => span.fail(error));
    },
  };
}
