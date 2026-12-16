/** Injection tokens and the shapes behind them. */
import type pg from 'pg';

export const POOL = Symbol('pg pool');
export const CLOCK = Symbol('clock');
export const CONFIG = Symbol('api config');

export type Pool = pg.Pool;

export interface Clock {
  now(): Date;
}

export interface ApiConfig {
  /** HMAC key for session tokens: at least 32 characters. */
  secret: string;
  /** Lets anyone sign in as a fixture user by handle. Never in production. */
  demoLogin: boolean;
}

export interface User {
  id: string;
  handle: string;
  displayName: string;
  role: 'provider' | 'client';
  timezone: string;
}

export const USER_COLUMNS = `id, handle, display_name AS "displayName", role, timezone`;
