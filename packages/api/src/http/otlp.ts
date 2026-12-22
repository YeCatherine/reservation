/**
 * Sends finished spans to an OpenTelemetry collector as OTLP/JSON
 * (POST {endpoint}/v1/traces), in batches. Export is best effort: a refused or
 * failed batch is dropped and reported, never thrown into a request.
 */
import { toOtlp, type SpanRecord } from '@reservation/core/trace';

export interface OtlpExporterOptions {
  /** Collector base URL, as in OTEL_EXPORTER_OTLP_ENDPOINT. */
  endpoint: string;
  service: string;
  intervalMs?: number;
  /** Oldest spans are dropped beyond this many waiting. */
  maxQueue?: number;
  onError?: (message: string) => void;
}

export function otlpExporter({
  endpoint,
  service,
  intervalMs = 2_000,
  maxQueue = 2_048,
  onError = (message) => console.warn(message),
}: OtlpExporterOptions) {
  const url = `${endpoint.replace(/\/+$/, '')}/v1/traces`;
  let queue: SpanRecord[] = [];
  const flush = async () => {
    if (!queue.length) return;
    const batch = queue;
    queue = [];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(toOtlp(batch, service)),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok)
        onError(
          `OTLP export: collector answered ${res.status}; ${batch.length} spans dropped`
        );
    } catch (error) {
      onError(
        `OTLP export failed (${(error as Error).message}); ${batch.length} spans dropped`
      );
    }
  };
  const timer = setInterval(() => void flush(), intervalMs);
  timer.unref?.();
  return {
    add(span: SpanRecord) {
      queue.push(span);
      if (queue.length > maxQueue) queue.splice(0, queue.length - maxQueue);
    },
    flush,
    async shutdown() {
      clearInterval(timer);
      await flush();
    },
  };
}
