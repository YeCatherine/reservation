/**
 * Starts the API: DATABASE_URL (required), PORT (5106), HOST (127.0.0.1),
 * API_SECRET (required in production), DEMO_LOGIN=true to allow signing in
 * as a fixture user, CORS_ORIGINS (comma separated), and
 * OTEL_EXPORTER_OTLP_ENDPOINT to send request spans to an OpenTelemetry
 * collector (off when unset).
 */
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { createTracer } from '@reservation/core/trace';
import { createApi } from './http/app';
import { otlpExporter } from './http/otlp';

const production = process.env.NODE_ENV === 'production';
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl)
  throw new Error(
    'Set DATABASE_URL, e.g. postgres://postgres@127.0.0.1:5107/reservation'
  );

let secret = process.env.API_SECRET ?? '';
if (!secret) {
  if (production)
    throw new Error('Set API_SECRET (32+ characters) in production');
  secret = randomBytes(32).toString('hex');
  console.warn(
    'API_SECRET is not set: using a random one, so sessions end when the API restarts.'
  );
}
const demoLogin = process.env.DEMO_LOGIN === 'true';
if (demoLogin && production)
  throw new Error('DEMO_LOGIN is not allowed in production');

const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
const exporter = otlpEndpoint
  ? otlpExporter({ endpoint: otlpEndpoint, service: 'reservation-api' })
  : undefined;
const tracer = createTracer({
  service: 'reservation-api',
  onEnd: exporter?.add,
});
const app = await createApi({
  pool,
  config: { secret, demoLogin },
  corsOrigins: (
    process.env.CORS_ORIGINS ?? 'http://127.0.0.1:5101,http://localhost:5101'
  )
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  logger: true,
  tracer,
});
app.enableShutdownHooks();
const port = Number(process.env.PORT ?? 5106);
const host = process.env.HOST ?? '127.0.0.1';
await app.listen(port, host);
console.log(
  `Reservation API on http://${host}:${port} (OpenAPI at /openapi.json)`
);
