/**
 * The OTLP exporter against a local HTTP server standing in for a collector:
 * batches spans, posts OTLP/JSON to /v1/traces, and never throws into the API.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTracer } from '@reservation/core/trace';
import { afterEach, expect, it } from 'vitest';
import { otlpExporter } from '../src/http/otlp';

let server: Server | undefined;
afterEach(
  () =>
    new Promise<void>((done) => (server ? server.close(() => done()) : done()))
);

function collector(status = 200) {
  const bodies: { url: string; type: string; body: unknown }[] = [];
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      bodies.push({
        url: req.url ?? '',
        type: req.headers['content-type'] ?? '',
        body: JSON.parse(raw),
      });
      res.writeHead(status).end();
    });
  });
  return new Promise<{ endpoint: string; bodies: typeof bodies }>((ready) =>
    server!.listen(0, '127.0.0.1', () =>
      ready({
        endpoint: `http://127.0.0.1:${(server!.address() as AddressInfo).port}`,
        bodies,
      })
    )
  );
}

it('batches finished spans into one OTLP/JSON request on flush', async () => {
  const { endpoint, bodies } = await collector();
  const exporter = otlpExporter({
    endpoint,
    service: 'reservation-api',
    intervalMs: 60_000,
  });
  const tracer = createTracer({
    service: 'reservation-api',
    onEnd: exporter.add,
  });
  tracer.start('a').end();
  tracer.start('b').end();
  await exporter.flush();
  expect(bodies).toHaveLength(1);
  expect(bodies[0].url).toBe('/v1/traces');
  expect(bodies[0].type).toContain('application/json');
  const spans = (
    bodies[0].body as {
      resourceSpans: { scopeSpans: { spans: { name: string }[] }[] }[];
    }
  ).resourceSpans[0].scopeSpans[0].spans;
  expect(spans.map((s) => s.name)).toEqual(['a', 'b']);
  await exporter.flush();
  expect(bodies).toHaveLength(1);
  await exporter.shutdown();
});

it('drops a batch the collector refuses or cannot take, without throwing', async () => {
  const { endpoint, bodies } = await collector(503);
  const errors: string[] = [];
  const exporter = otlpExporter({
    endpoint,
    service: 's',
    intervalMs: 60_000,
    onError: (m) => errors.push(m),
  });
  const tracer = createTracer({ service: 's', onEnd: exporter.add });
  tracer.start('a').end();
  await expect(exporter.flush()).resolves.toBeUndefined();
  expect(bodies).toHaveLength(1);
  expect(errors[0]).toMatch(/503/);
  const down = otlpExporter({
    endpoint: 'http://127.0.0.1:1',
    service: 's',
    intervalMs: 60_000,
    onError: (m) => errors.push(m),
  });
  down.add(tracer.spans()[0]);
  await expect(down.flush()).resolves.toBeUndefined();
  expect(errors).toHaveLength(2);
  await exporter.shutdown();
  await down.shutdown();
});

it('keeps at most maxQueue spans while the collector is slow', async () => {
  const { endpoint, bodies } = await collector();
  const exporter = otlpExporter({
    endpoint,
    service: 's',
    intervalMs: 60_000,
    maxQueue: 2,
  });
  const tracer = createTracer({ service: 's', onEnd: exporter.add });
  for (const n of ['a', 'b', 'c']) tracer.start(n).end();
  await exporter.flush();
  const names = (
    bodies[0].body as {
      resourceSpans: { scopeSpans: { spans: { name: string }[] }[] }[];
    }
  ).resourceSpans[0].scopeSpans[0].spans.map((s) => s.name);
  expect(names).toEqual(['b', 'c']);
  await exporter.shutdown();
});
