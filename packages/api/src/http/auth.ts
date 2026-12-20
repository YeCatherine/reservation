/**
 * Session tokens and the guard that checks them.
 *
 * A token is base64url(JSON {sub, sid, exp}) + "." + base64url(HMAC-SHA256).
 * sid names a row in sessions. The guard verifies the signature and expiry,
 * then loads the user through that session in one query, so a signed-out
 * (revoked) session or a deleted user stops the token at once, on every
 * copy of it.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  type ApiConfig,
  type Clock,
  CLOCK,
  CONFIG,
  POOL,
  type Pool,
  type User,
  USER_COLUMNS,
} from './context';

export const SESSION_HOURS = 12;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const sign = (secret: string, payload: string) =>
  createHmac('sha256', secret).update(payload).digest();

export const sessionExpiry = (now: Date) =>
  new Date(now.getTime() + SESSION_HOURS * 3_600_000);

/** Signs a token for an existing session row (see createSession). */
export function issueToken(
  secret: string,
  userId: string,
  now: Date,
  sessionId: string
) {
  const expiresAt = sessionExpiry(now);
  const payload = b64(
    JSON.stringify({
      sub: userId,
      sid: sessionId,
      exp: Math.floor(expiresAt.getTime() / 1000),
    })
  );
  return { token: `${payload}.${b64(sign(secret, payload))}`, expiresAt };
}

/** Starts a session for the user and returns its token. */
export async function createSession(
  pool: Pool,
  secret: string,
  userId: string,
  now: Date
) {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO sessions (user_id, created_at, expires_at) VALUES ($1, $2, $3) RETURNING id',
    [userId, now, sessionExpiry(now)]
  );
  return issueToken(secret, userId, now, rows[0].id);
}

export type TokenClaims = { userId: string; sessionId: string };

/** The user and session in a valid, unexpired token; otherwise undefined. */
export function verifyToken(
  secret: string,
  token: string,
  now: Date
): TokenClaims | undefined {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return undefined;
  const expected = sign(secret, payload);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return undefined;
  try {
    const { sub, sid, exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
    if (
      typeof sub !== 'string' ||
      typeof sid !== 'string' ||
      typeof exp !== 'number' ||
      !UUID.test(sid)
    )
      return undefined;
    return exp * 1000 > now.getTime()
      ? { userId: sub, sessionId: sid }
      : undefined;
  } catch {
    return undefined;
  }
}

type AuthedRequest = {
  headers: Record<string, string | undefined>;
  user?: User;
  sessionId?: string;
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CONFIG) private readonly config: ApiConfig
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const match = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '');
    const now = this.clock.now();
    const claims = match && verifyToken(this.config.secret, match[1], now);
    if (!claims) throw new UnauthorizedException('Sign in first');
    // One query: the user, through a live session that belongs to them.
    const { rows } = await this.pool.query<User>(
      `SELECT ${USER_COLUMNS.split(', ')
        .map((c) => 'u.' + c)
        .join(', ')}
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2
         AND s.revoked_at IS NULL AND s.expires_at > $3`,
      [claims.sessionId, claims.userId, now]
    );
    if (!rows[0]) throw new UnauthorizedException('Sign in first');
    request.user = rows[0];
    request.sessionId = claims.sessionId;
    return true;
  }
}

/** The session of the request (routes behind AuthGuard only). */
export const CurrentSession = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().sessionId as string
);

/** The signed-in user (routes behind AuthGuard only). */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthedRequest>().user as User
);

export function requireRole(user: User, role: User['role']): void {
  if (user.role !== role) {
    throw new ForbiddenException(
      role === 'client'
        ? 'Only clients can do this'
        : 'Only providers can do this'
    );
  }
}
