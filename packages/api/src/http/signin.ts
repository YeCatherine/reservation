/**
 * Password sign-in and sign-up against PostgreSQL.
 *
 * Throttling: at most MAX_FAILURES wrong passwords per handle per window.
 * The throttle row is locked before the password is checked, so attempts
 * for one handle run one after another even when sent in parallel; the
 * count cannot be raced past the limit.
 */
import type { Pool, User } from './context';
import { USER_COLUMNS } from './context';
import {
  decoyHash,
  hashPassword,
  needsRehash,
  verifyPassword,
} from './passwords';

export const MAX_FAILURES = 5;
export const WINDOW_MINUTES = 15;

export type SignInResult =
  | { outcome: 'signed-in'; user: User }
  | { outcome: 'wrong' }
  | { outcome: 'throttled'; retryAfterSeconds: number };

export async function signIn(
  pool: Pool,
  handle: string,
  password: string,
  now: Date
): Promise<SignInResult> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    // Forget windows that ended, then make sure this handle has a row to lock.
    await db.query(
      `DELETE FROM sign_in_throttle WHERE window_started_at < $1::timestamptz - make_interval(mins => $2)`,
      [now, WINDOW_MINUTES]
    );
    await db.query(
      `INSERT INTO sign_in_throttle (handle, failures, window_started_at) VALUES ($1, 0, $2)
       ON CONFLICT (handle) DO NOTHING`,
      [handle, now]
    );
    const { rows: throttle } = await db.query<{
      failures: number;
      window_started_at: Date;
    }>(
      'SELECT failures, window_started_at FROM sign_in_throttle WHERE handle = $1 FOR UPDATE',
      [handle]
    );
    const { failures, window_started_at: started } = throttle[0];
    if (failures >= MAX_FAILURES) {
      await db.query('COMMIT');
      const ends = started.getTime() + WINDOW_MINUTES * 60_000;
      return {
        outcome: 'throttled',
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((ends - now.getTime()) / 1000)
        ),
      };
    }

    const { rows } = await db.query<User & { passwordHash: string }>(
      `SELECT ${USER_COLUMNS.split(', ')
        .map((c) => 'u.' + c)
        .join(', ')}, c.password_hash AS "passwordHash"
       FROM users u JOIN credentials c ON c.user_id = u.id WHERE u.handle = $1`,
      [handle]
    );
    const found = rows[0];
    const ok = await verifyPassword(
      password,
      found?.passwordHash ?? (await decoyHash())
    );
    if (!found || !ok) {
      await db.query(
        'UPDATE sign_in_throttle SET failures = failures + 1 WHERE handle = $1',
        [handle]
      );
      await db.query('COMMIT');
      return { outcome: 'wrong' };
    }

    await db.query('DELETE FROM sign_in_throttle WHERE handle = $1', [handle]);
    if (needsRehash(found.passwordHash)) {
      await db.query(
        'UPDATE credentials SET password_hash = $2, updated_at = $3 WHERE user_id = $1',
        [found.id, await hashPassword(password), now]
      );
    }
    await db.query('COMMIT');
    // Only the public user fields: the hash (and any future column) stays here.
    const user: User = {
      id: found.id,
      handle: found.handle,
      displayName: found.displayName,
      role: found.role,
      timezone: found.timezone,
    };
    return { outcome: 'signed-in', user };
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}

export type NewAccount = {
  handle: string;
  displayName: string;
  password: string;
  role: User['role'];
  timezone?: string;
};

export type RegisterResult =
  | { outcome: 'created'; user: User }
  | { outcome: 'handle-taken' }
  | { outcome: 'bad-timezone' };

export async function register(
  pool: Pool,
  account: NewAccount,
  now: Date
): Promise<RegisterResult> {
  const hash = await hashPassword(account.password);
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const { rows } = await db.query<User>(
      `INSERT INTO users (handle, display_name, role, timezone)
       VALUES ($1, $2, $3, $4) RETURNING ${USER_COLUMNS}`,
      [
        account.handle,
        account.displayName.trim(),
        account.role,
        account.timezone ?? 'UTC',
      ]
    );
    await db.query(
      'INSERT INTO credentials (user_id, password_hash, updated_at) VALUES ($1, $2, $3)',
      [rows[0].id, hash, now]
    );
    await db.query('COMMIT');
    return { outcome: 'created', user: rows[0] };
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    const { code, constraint } = error as {
      code?: string;
      constraint?: string;
    };
    if (code === '23505' && constraint === 'users_handle_key')
      return { outcome: 'handle-taken' };
    if (code === '23514' && constraint === 'users_timezone_check')
      return { outcome: 'bad-timezone' };
    throw error;
  } finally {
    db.release();
  }
}
