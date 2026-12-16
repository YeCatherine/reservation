/**
 * Session tokens and the guard that checks them.
 *
 * A token is base64url(JSON {sub, exp}) + "." + base64url(HMAC-SHA256).
 * The guard verifies the signature and expiry, then loads the user, so a
 * deleted user's token stops working at once.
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

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const sign = (secret: string, payload: string) =>
  createHmac('sha256', secret).update(payload).digest();

export function issueToken(secret: string, userId: string, now: Date) {
  const expiresAt = new Date(now.getTime() + SESSION_HOURS * 3_600_000);
  const payload = b64(
    JSON.stringify({ sub: userId, exp: Math.floor(expiresAt.getTime() / 1000) })
  );
  return { token: `${payload}.${b64(sign(secret, payload))}`, expiresAt };
}

/** The user id in a valid, unexpired token; otherwise undefined. */
export function verifyToken(
  secret: string,
  token: string,
  now: Date
): string | undefined {
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return undefined;
  const expected = sign(secret, payload);
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return undefined;
  try {
    const { sub, exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );
    if (typeof sub !== 'string' || typeof exp !== 'number') return undefined;
    return exp * 1000 > now.getTime() ? sub : undefined;
  } catch {
    return undefined;
  }
}

type AuthedRequest = {
  headers: Record<string, string | undefined>;
  user?: User;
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
    const userId =
      match && verifyToken(this.config.secret, match[1], this.clock.now());
    if (!userId) throw new UnauthorizedException('Sign in first');
    const { rows } = await this.pool.query<User>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [userId]
    );
    if (!rows[0]) throw new UnauthorizedException('Sign in first');
    request.user = rows[0];
    return true;
  }
}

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
