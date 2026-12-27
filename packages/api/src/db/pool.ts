/**
 * The API's connection pool. A connection lost while idle or checked out (a
 * database restart, a network drop) emits 'error', and an 'error' nobody
 * listens to ends the process. Here it is reported instead: the pool drops
 * the connection and opens another for the next query.
 */
import pg from 'pg';

export function createPool(
  connectionString: string,
  onLost: (message: string) => void = (message) =>
    console.warn(`Database connection lost: ${message}`)
): pg.Pool {
  const pool = new pg.Pool({ connectionString, max: 10 });
  // Each client for its whole life: the pool listens only while it is idle.
  pool.on('connect', (client) =>
    client.on('error', (error) => onLost(error.message))
  );
  // The pool repeats an idle client's error, already reported above.
  pool.on('error', () => undefined);
  return pool;
}
