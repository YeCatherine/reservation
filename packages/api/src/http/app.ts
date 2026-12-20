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

export interface ApiDeps {
  pool: Pool;
  config: ApiConfig;
  clock?: Clock;
  /** Origins allowed to call the API from a browser (the web app). */
  corsOrigins?: string[];
  logger?: boolean;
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
  const app = await NestFactory.create(ApiModule.with(deps), {
    logger: deps.logger ? ['error', 'warn', 'log'] : false,
    cors: deps.corsOrigins?.length
      ? {
          origin: deps.corsOrigins,
          // Browsers hide other response headers from cross-origin pages; the
          // sign-in screen reads Retry-After to say when to try again.
          exposedHeaders: ['Retry-After'],
        }
      : false,
  });
  (
    app.getHttpAdapter().getInstance() as { disable(name: string): void }
  ).disable('x-powered-by');
  return app;
}
