/**
 * Builds the HTTP API around a database pool, a clock and a config, so
 * tests can pass a throwaway database and a fixed clock.
 */
import 'reflect-metadata';
import {
  type DynamicModule,
  type INestApplication,
  Module,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  createTracer,
  formatTraceparent,
  parseTraceparent,
  type Tracer,
} from '@reservation/core/trace';
import { AuthGuard } from './auth';
import {
  type ApiConfig,
  type Clock,
  CLOCK,
  CONFIG,
  POOL,
  type Pool,
} from './context';
import {
  AuthController,
  AvailabilityController,
  MetaController,
  ProvidersController,
  ReservationsController,
  TeamController,
} from './controllers';
import { traceQueries, withSpan } from './dbtrace';

export interface ApiDeps {
  pool: Pool;
  config: ApiConfig;
  clock?: Clock;
  /** Origins allowed to call the API from a browser (the web app). */
  corsOrigins?: string[];
  logger?: boolean;
  /** Records one server span per request; defaults to an in-memory tracer. */
  tracer?: Tracer;
}

interface TracedRequest {
  method: string;
  path: string;
  headers: Record<string, string | string[] | undefined>;
  route?: { path?: string };
  baseUrl?: string;
}
interface TracedResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  on(event: 'finish' | 'close', fn: () => void): void;
}

/**
 * One server span per request. It continues the caller's W3C traceparent
 * (or starts a trace), is named by route template so ids never become span
 * names, and is returned in a traceresponse header so a caller can find it.
 */
function traceRequests(tracer: Tracer) {
  return (req: TracedRequest, res: TracedResponse, next: () => void) => {
    const incoming = req.headers.traceparent;
    const parent = parseTraceparent(
      Array.isArray(incoming) ? incoming[0] : incoming
    );
    const span = tracer.start(`${req.method} ${req.path}`, {
      parent,
      kind: 'server',
      attributes: { 'http.request.method': req.method },
    });
    res.setHeader('traceresponse', formatTraceparent(span.context));
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      const route = req.route?.path
        ? `${req.baseUrl ?? ''}${req.route.path}`
        : undefined;
      if (route) {
        span.rename(`${req.method} ${route}`);
        span.set('http.route', route);
      }
      span.set('http.response.status_code', res.statusCode);
      if (res.statusCode >= 500) span.fail();
      span.end();
    };
    res.on('finish', finish);
    res.on('close', finish);
    // Queries run while serving this request become its child spans.
    withSpan(span.context, next);
  };
}

@Module({})
class ApiModule {
  static with({
    pool,
    config,
    clock = { now: () => new Date() },
  }: ApiDeps): DynamicModule {
    return {
      module: ApiModule,
      controllers: [
        MetaController,
        AuthController,
        ProvidersController,
        ReservationsController,
        AvailabilityController,
        TeamController,
      ],
      providers: [
        { provide: POOL, useValue: pool },
        { provide: CLOCK, useValue: clock },
        { provide: CONFIG, useValue: config },
        AuthGuard,
      ],
    };
  }
}

export async function createApi(deps: ApiDeps): Promise<INestApplication> {
  if (deps.config.secret.length < 32)
    throw new Error('The token secret must be at least 32 characters');
  const tracer = deps.tracer ?? createTracer({ service: 'reservation-api' });
  const pool = traceQueries(deps.pool, tracer);
  const app = await NestFactory.create(ApiModule.with({ ...deps, pool }), {
    logger: deps.logger ? ['error', 'warn', 'log'] : false,
    cors: deps.corsOrigins?.length
      ? {
          origin: deps.corsOrigins,
          // Browsers hide other response headers from cross-origin pages; the
          // sign-in screen reads Retry-After to say when to try again.
          exposedHeaders: ['Retry-After', 'traceresponse'],
        }
      : false,
  });
  (
    app.getHttpAdapter().getInstance() as { disable(name: string): void }
  ).disable('x-powered-by');
  app.use(traceRequests(tracer));
  return app;
}
