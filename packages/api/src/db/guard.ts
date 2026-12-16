/**
 * `db:seed` (TRUNCATE), `db:reset` and `db:rollback` destroy data, so they
 * only run when all of these hold, checked before connecting:
 * - the caller names the database explicitly: `--yes-reset=<database>`;
 * - the server is on this machine (a loopback host or a unix socket);
 * - the database is one of the known local ones (RESETTABLE_DATABASES);
 * - NODE_ENV is not "production".
 * After connecting, assertLiveTarget asks the server itself which database
 * and address it is, in case the URL resolved somewhere unexpected.
 *
 * A remote server reached through an SSH tunnel or port forward also
 * answers on 127.0.0.1; the database allow-list and the explicit name are
 * the real safeguards.
 */
import type pg from 'pg';
import { parse } from 'pg-connection-string';

export const RESETTABLE_DATABASES = [
  'reservation',
  'reservation_dev',
  'reservation_test',
];
export const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '::1'];
export const DESTRUCTIVE_COMMANDS = ['seed', 'reset', 'down'];

type Env = Partial<Record<string, string | undefined>>;

export interface DestructiveTarget {
  url: string;
  /** The value of --yes-reset=<database>, if given. */
  confirm: string | undefined;
  env: Env;
}

/** Host and database the way pg resolves them (URL, then PG* env). */
export function resolveTarget(url: string, env: Env) {
  const parsed = parse(url);
  const host = parsed.host || env.PGHOST || 'localhost';
  const database =
    parsed.database || env.PGDATABASE || parsed.user || env.PGUSER || '';
  return { host, database };
}

const isLocalHost = (host: string) =>
  host.startsWith('/') || LOOPBACK_HOSTS.includes(host);

/** Why a destructive command is refused, or null when it may run. */
export function destructiveRefusal(target: DestructiveTarget): string | null {
  const { host, database } = resolveTarget(target.url, target.env);
  const reasons: string[] = [];
  if (target.confirm === undefined) {
    reasons.push(`it was not confirmed (pass --yes-reset=${database})`);
  } else if (target.confirm !== database) {
    reasons.push(`--yes-reset names "${target.confirm}", not "${database}"`);
  }
  if (!isLocalHost(host)) {
    reasons.push(
      `host "${host}" is not a loopback address (${LOOPBACK_HOSTS.join(', ')}) or a unix socket`
    );
  }
  if (!RESETTABLE_DATABASES.includes(database)) {
    reasons.push(
      `database "${database}" is not one of ${RESETTABLE_DATABASES.join(', ')}`
    );
  }
  if (target.env.NODE_ENV === 'production') {
    reasons.push('NODE_ENV is production');
  }
  return reasons.length ? reasons.join('; ') : null;
}

/** Re-checks the target on the open connection; throws if it differs. */
export async function assertLiveTarget(
  db: Pick<pg.Client, 'query'>,
  confirmed: string
): Promise<void> {
  const { rows } = await db.query<{ db: string; addr: string | null }>(
    'SELECT current_database() AS db, host(inet_server_addr()) AS addr'
  );
  const { db: name, addr } = rows[0];
  const reasons: string[] = [];
  if (name !== confirmed) {
    reasons.push(`connected to "${name}", not "${confirmed}"`);
  }
  if (!RESETTABLE_DATABASES.includes(name)) {
    reasons.push(`database "${name}" is not resettable`);
  }
  // addr is null over a unix socket.
  if (addr !== null && !/^(127\.|::1$)/.test(addr)) {
    reasons.push(`the server address ${addr} is not loopback`);
  }
  if (reasons.length) throw new Error(reasons.join('; '));
}
