/**
 * Database spans. The request middleware puts the server span's context in
 * AsyncLocalStorage; traceQueries wraps the pg pool so every query run while
 * serving that request (on the pool or on a checked-out client) becomes a
 * client span under it. Spans name the SQL operation and first table only:
 * statement text and parameters are never recorded.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { SpanContext, Tracer } from '@reservation/core/trace';
import type pg from 'pg';

const active = new AsyncLocalStorage<SpanContext>();

/** Runs fn with parent as the span that queries attach to. */
export function withSpan<T>(parent: SpanContext, fn: () => T): T {
  return active.run(parent, fn);
}

const TABLE = /\b(?:from|into|update|join)\s+"?([a-z_][a-z0-9_]*)"?/i;

export function summarizeSql(sql: string): {
  operation: string;
  table?: string;
} {
  const operation = sql.trim().split(/\s+/, 1)[0].toUpperCase();
  const table = TABLE.exec(sql)?.[1]?.toLowerCase();
  return table ? { operation, table } : { operation };
}

type Query = (...args: unknown[]) => unknown;

function traced(query: Query, tracer: Tracer): Query {
  return function (this: unknown, ...args: unknown[]) {
    const parent = active.getStore();
    const sql =
      typeof args[0] === 'string'
        ? args[0]
        : (args[0] as { text?: string } | undefined)?.text;
    // Callback-style calls and queries outside a request pass straight through.
    if (!parent || !sql || typeof args.at(-1) === 'function')
      return query.apply(this, args);
    const { operation, table } = summarizeSql(sql);
    const span = tracer.start(
      table ? `db ${operation} ${table}` : `db ${operation}`,
      {
        parent,
        kind: 'client',
        attributes: {
          'db.system': 'postgresql',
          'db.operation': operation,
          ...(table ? { 'db.sql.table': table } : {}),
        },
      }
    );
    return (query.apply(this, args) as Promise<pg.QueryResult>).then(
      (result) => {
        if (typeof result?.rowCount === 'number')
          span.set('db.response.rows', result.rowCount);
        span.end();
        return result;
      },
      (error: { code?: string }) => {
        if (error?.code) span.set('db.response.status_code', error.code);
        span.fail();
        span.end();
        throw error;
      }
    );
  };
}

/** The pool, with query() and checked-out clients' query() traced. */
export function traceQueries(pool: pg.Pool, tracer: Tracer): pg.Pool {
  const query = traced(pool.query.bind(pool) as Query, tracer);
  return new Proxy(pool, {
    get(target, prop, receiver) {
      if (prop === 'query') return query;
      if (prop === 'connect')
        return async () => {
          const client = await target.connect();
          const original = client.query.bind(client) as Query;
          return new Proxy(client, {
            get(c, p, r) {
              return p === 'query'
                ? traced(original, tracer)
                : Reflect.get(c, p, r);
            },
          });
        };
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
