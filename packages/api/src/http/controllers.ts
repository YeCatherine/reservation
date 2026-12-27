import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Res,
  UnprocessableEntityException,
  UseGuards,
  Body,
  Header,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { claimSlot } from '../reservations/claim';
import {
  cancelReservation,
  confirmHold,
  rescheduleReservation,
} from '../reservations/lifecycle';
import {
  AuthGuard,
  createSession,
  CurrentSession,
  CurrentUser,
  requireRole,
} from './auth';
import { register, signIn, type NewAccount } from './signin';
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
import { document } from './openapi';
import { INSTANT, parseBody, parseParam, UUID } from './validation';

export const SLOT_MINUTES = 15;
const DAY = 86_400_000;

const pgCode = (error: unknown) => (error as { code?: string })?.code;

const HANDLE = { type: 'string', pattern: '^[a-z0-9_-]{3,32}$' } as const;

/**
 * The calendar a provider works on: their own, or another provider's that
 * is shared with them (team_members). A calendar not shared with them
 * answers 404, as if it did not exist; a shared one they may only view
 * answers 403 to changes.
 */
async function calendarOf(
  pool: Pool,
  user: User,
  providerParam: unknown,
  need: 'view' | 'manage'
): Promise<string> {
  requireRole(user, 'provider');
  if (providerParam === undefined) return user.id;
  const providerId = parseParam('providerId', providerParam, UUID);
  if (providerId === user.id) return user.id;
  const { rows } = await pool.query<{ permission: 'view' | 'manage' }>(
    'SELECT permission FROM team_members WHERE provider_id = $1 AND member_id = $2',
    [providerId, user.id]
  );
  const permission = rows[0]?.permission;
  if (!permission) throw new NotFoundException('No such calendar');
  if (need === 'manage' && permission !== 'manage') {
    throw new ForbiddenException(
      'You can view this calendar but not change it'
    );
  }
  return providerId;
}

/** A users row as the User schema, for json_build_object columns. */
const userJson = (alias: string) =>
  `json_build_object('id', ${alias}.id, 'handle', ${alias}.handle, 'displayName', ${alias}.display_name, 'role', ${alias}.role, 'timezone', ${alias}.timezone)`;

@Controller()
export class MetaController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  @Get('health')
  async health() {
    await this.pool.query('SELECT 1');
    return { status: 'ok' };
  }

  @Get('openapi.json')
  @Header('Cache-Control', 'no-store')
  openapi() {
    return document;
  }
}

@Controller()
export class AuthController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(CONFIG) private readonly config: ApiConfig
  ) {}

  @Post('auth/demo-login')
  @HttpCode(200)
  async demoLogin(@Body() body: unknown) {
    const { handle } = parseBody<{ handle: string }>('DemoLogin', body);
    if (!this.config.demoLogin)
      throw new NotFoundException('Demo sign-in is off');
    const { rows } = await this.pool.query<User>(
      `SELECT ${USER_COLUMNS} FROM users WHERE handle = $1`,
      [handle]
    );
    if (!rows[0]) throw new NotFoundException('No such demo user');
    return this.session(rows[0]);
  }

  @Post('auth/register')
  @HttpCode(201)
  async register(@Body() body: unknown) {
    const account = parseBody<NewAccount>('Register', body);
    const result = await register(this.pool, account, this.clock.now());
    if (result.outcome === 'handle-taken')
      throw new ConflictException('That handle is taken');
    if (result.outcome === 'bad-timezone')
      throw new BadRequestException('Unknown time zone');
    return this.session(result.user);
  }

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): unknown }
  ) {
    const { handle, password } = parseBody<{
      handle: string;
      password: string;
    }>('Login', body);
    const result = await signIn(this.pool, handle, password, this.clock.now());
    if (result.outcome === 'throttled') {
      response.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new HttpException(
        'Too many wrong passwords. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS
      );
    }
    if (result.outcome === 'wrong')
      throw new UnauthorizedException('Wrong handle or password');
    return this.session(result.user);
  }

  private async session(user: User) {
    const { token, expiresAt } = await createSession(
      this.pool,
      this.config.secret,
      user.id,
      this.clock.now()
    );
    return { token, expiresAt, user };
  }

  /** Ends this session: the token stops working on every copy of it. */
  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logout(@CurrentSession() sessionId: string) {
    await this.pool.query(
      'UPDATE sessions SET revoked_at = $2 WHERE id = $1 AND revoked_at IS NULL',
      [sessionId, this.clock.now()]
    );
  }

  /** Ends every session of the signed-in user, on every device. */
  @Post('auth/logout-all')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logoutAll(@CurrentUser() user: User) {
    await this.pool.query(
      'UPDATE sessions SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL',
      [user.id, this.clock.now()]
    );
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: User) {
    return user;
  }
}

@Controller('providers')
@UseGuards(AuthGuard)
export class ProvidersController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock
  ) {}

  @Get()
  async list() {
    const { rows } = await this.pool.query(
      `SELECT ${USER_COLUMNS} FROM users WHERE role = 'provider' ORDER BY display_name`
    );
    return rows;
  }

  @Get(':providerId/slots')
  async slots(
    @Param('providerId') providerParam: string,
    @Query('from') fromParam: unknown,
    @Query('to') toParam: unknown
  ) {
    const providerId = parseParam('providerId', providerParam, UUID);
    const from = new Date(parseParam('from', fromParam, INSTANT));
    const to = new Date(parseParam('to', toParam, INSTANT));
    if (!(to > from)) throw new BadRequestException(['to must be after from']);
    if (to.getTime() - from.getTime() > 31 * DAY) {
      throw new BadRequestException(['the range must be at most 31 days']);
    }
    const provider = await this.pool.query(
      `SELECT 1 FROM users WHERE id = $1 AND role = 'provider'`,
      [providerId]
    );
    if (provider.rowCount === 0)
      throw new NotFoundException('No such provider');
    const { rows } = await this.pool.query(
      `SELECT s.id, s.provider_id AS "providerId", s.starts_at AS "startsAt", s.ends_at AS "endsAt",
              CASE
                WHEN s.starts_at <= $4 THEN 'past'
                WHEN EXISTS (
                  SELECT 1 FROM reservations r
                  WHERE r.slot_id = s.id
                    AND (r.status = 'confirmed' OR (r.status = 'held' AND r.hold_expires_at > $4))
                ) THEN 'taken'
                ELSE 'free'
              END AS status
       FROM slots s
       WHERE s.provider_id = $1 AND s.starts_at >= $2 AND s.starts_at < $3
         AND s.withdrawn_at IS NULL
       ORDER BY s.starts_at`,
      [providerId, from, to, this.clock.now()]
    );
    return rows;
  }
}

/** A reservation with its slot, as the API shows it; a hold past its time reads as expired. */
const RESERVATION_VIEW = `
  SELECT r.id, r.slot_id AS "slotId", s.provider_id AS "providerId", r.client_id AS "clientId",
         CASE WHEN r.status = 'held' AND r.hold_expires_at <= $1 THEN 'expired' ELSE r.status END AS status,
         r.hold_expires_at AS "holdExpiresAt", s.starts_at AS "startsAt", s.ends_at AS "endsAt"
  FROM reservations r JOIN slots s ON s.id = r.slot_id`;

@Controller('reservations')
@UseGuards(AuthGuard)
export class ReservationsController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock
  ) {}

  private async view(id: string) {
    const { rows } = await this.pool.query(
      `${RESERVATION_VIEW} WHERE r.id = $2`,
      [this.clock.now(), id]
    );
    return rows[0];
  }

  @Get()
  async list(
    @CurrentUser() user: User,
    @Query('providerId') providerParam: unknown
  ) {
    const [owner, ownerId] =
      user.role === 'client' && providerParam === undefined
        ? ['r.client_id', user.id]
        : [
            's.provider_id',
            await calendarOf(this.pool, user, providerParam, 'view'),
          ];
    const { rows } = await this.pool.query(
      `${RESERVATION_VIEW} WHERE ${owner} = $2 ORDER BY s.starts_at DESC`,
      [this.clock.now(), ownerId]
    );
    return rows;
  }

  @Post()
  async hold(
    @CurrentUser() user: User,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: { status(code: number): unknown }
  ) {
    requireRole(user, 'client');
    const input = parseBody<{ slotId: string; idempotencyKey: string }>(
      'NewReservation',
      body
    );
    const db = await this.pool.connect();
    let result;
    try {
      result = await claimSlot(
        db,
        { clientId: user.id, ...input },
        { now: this.clock.now() }
      );
    } finally {
      db.release();
    }
    switch (result.outcome) {
      case 'held':
      case 'replayed':
        response.status(result.outcome === 'held' ? 201 : 200);
        return this.view(result.reservation.id);
      case 'taken':
        throw new ConflictException('This slot is taken');
      case 'past':
        throw new UnprocessableEntityException('This slot has started');
      case 'key-reused':
        throw new UnprocessableEntityException(
          'This idempotency key was used for another slot'
        );
      case 'not-found':
        throw new NotFoundException('No such slot');
    }
  }

  @Post(':reservationId/confirm')
  @HttpCode(200)
  async confirm(
    @CurrentUser() user: User,
    @Param('reservationId') idParam: string
  ) {
    const reservationId = parseParam('reservationId', idParam, UUID);
    const db = await this.pool.connect();
    let result;
    try {
      result = await confirmHold(
        db,
        { reservationId, clientId: user.id },
        { now: this.clock.now() }
      );
    } finally {
      db.release();
    }
    switch (result.outcome) {
      case 'confirmed':
      case 'already-confirmed':
        return this.view(reservationId);
      case 'expired':
        throw new ConflictException('The hold ran out; choose the slot again');
      case 'cancelled':
        throw new ConflictException('This reservation was cancelled');
      case 'not-found':
        throw new NotFoundException('No such reservation');
    }
  }

  @Post(':reservationId/cancel')
  @HttpCode(200)
  async cancel(
    @CurrentUser() user: User,
    @Param('reservationId') idParam: string
  ) {
    const reservationId = parseParam('reservationId', idParam, UUID);
    const db = await this.pool.connect();
    let result;
    try {
      result = await cancelReservation(
        db,
        { reservationId, clientId: user.id },
        { now: this.clock.now() }
      );
    } finally {
      db.release();
    }
    switch (result.outcome) {
      case 'cancelled':
      case 'already-cancelled':
        return this.view(reservationId);
      case 'started':
        throw new ConflictException('This slot has started');
      case 'expired':
        throw new ConflictException('The hold already ran out');
      case 'not-found':
        throw new NotFoundException('No such reservation');
    }
  }

  @Post(':reservationId/reschedule')
  @HttpCode(200)
  async reschedule(
    @CurrentUser() user: User,
    @Param('reservationId') idParam: string,
    @Body() body: unknown
  ) {
    const reservationId = parseParam('reservationId', idParam, UUID);
    const { slotId } = parseBody<{ slotId: string }>('RescheduleRequest', body);
    const db = await this.pool.connect();
    let result;
    try {
      result = await rescheduleReservation(
        db,
        { reservationId, clientId: user.id, toSlotId: slotId },
        { now: this.clock.now() }
      );
    } finally {
      db.release();
    }
    switch (result.outcome) {
      case 'moved':
      case 'already-there':
        return this.view(reservationId);
      case 'past':
        throw new UnprocessableEntityException('This slot has started');
      case 'not-found':
        throw new NotFoundException('No such reservation or slot');
      default:
        throw new ConflictException(RESCHEDULE_REFUSALS[result.outcome]);
    }
  }
}

const RESCHEDULE_REFUSALS = {
  taken: 'This slot is taken',
  started: 'This booking has started',
  'not-confirmed': 'Only a confirmed booking can be moved',
  'other-provider': "This slot is another provider's",
} as const;

const AVAILABILITY_VIEW = `
  SELECT a.id, a.provider_id AS "providerId", a.starts_at AS "startsAt", a.ends_at AS "endsAt",
         a.timezone, (SELECT count(*)::int FROM slots s WHERE s.availability_id = a.id) AS "slotCount"
  FROM availability a`;

const isZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone.includes('/') || zone === 'UTC';
  } catch {
    return false;
  }
};

@Controller('availability')
@UseGuards(AuthGuard)
export class AvailabilityController {
  constructor(
    @Inject(POOL) private readonly pool: Pool,
    @Inject(CLOCK) private readonly clock: Clock
  ) {}

  @Get()
  async list(
    @CurrentUser() user: User,
    @Query('providerId') providerParam: unknown
  ) {
    const providerId = await calendarOf(this.pool, user, providerParam, 'view');
    const { rows } = await this.pool.query(
      `${AVAILABILITY_VIEW} WHERE a.provider_id = $1 AND a.withdrawn_at IS NULL ORDER BY a.starts_at`,
      [providerId]
    );
    return rows;
  }

  @Post()
  async publish(
    @CurrentUser() user: User,
    @Body() body: unknown,
    @Query('providerId') providerParam: unknown
  ) {
    const providerId = await calendarOf(
      this.pool,
      user,
      providerParam,
      'manage'
    );
    const input = parseBody<{
      startsAt: string;
      endsAt: string;
      timezone: string;
    }>('NewAvailability', body);
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    const problems: string[] = [];
    if (!isZone(input.timezone))
      problems.push(
        'timezone must be an IANA zone such as America/Los_Angeles'
      );
    if (!(endsAt > startsAt)) problems.push('endsAt must be after startsAt');
    if (endsAt.getTime() - startsAt.getTime() > 16 * 3_600_000)
      problems.push('a window is at most 16 hours');
    if (startsAt <= this.clock.now())
      problems.push('startsAt must be in the future');
    const step = SLOT_MINUTES * 60_000;
    if (startsAt.getTime() % step || endsAt.getTime() % step) {
      problems.push(`times must be on ${SLOT_MINUTES}-minute boundaries`);
    }
    if (problems.length) throw new BadRequestException(problems);

    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const { rows } = await db.query<{ id: string }>(
        `INSERT INTO availability (provider_id, starts_at, ends_at, timezone) VALUES ($1, $2, $3, $4) RETURNING id`,
        [providerId, startsAt, endsAt, input.timezone]
      );
      await db.query(
        `INSERT INTO slots (availability_id, provider_id, starts_at, ends_at)
         SELECT $1, $2, g, g + make_interval(mins => $5)
         FROM generate_series($3::timestamptz, $4::timestamptz - make_interval(mins => $5), make_interval(mins => $5)) AS g`,
        [rows[0].id, providerId, startsAt, endsAt, SLOT_MINUTES]
      );
      await db.query('COMMIT');
      return (
        await this.pool.query(`${AVAILABILITY_VIEW} WHERE a.id = $1`, [
          rows[0].id,
        ])
      ).rows[0];
    } catch (error) {
      await db.query('ROLLBACK');
      if (pgCode(error) === '23P01')
        throw new ConflictException('This overlaps one of your windows');
      throw error;
    } finally {
      db.release();
    }
  }

  @Delete(':availabilityId')
  @HttpCode(204)
  async withdraw(
    @CurrentUser() user: User,
    @Param('availabilityId') idParam: string,
    @Query('providerId') providerParam: unknown
  ) {
    const providerId = await calendarOf(
      this.pool,
      user,
      providerParam,
      'manage'
    );
    const availabilityId = parseParam('availabilityId', idParam, UUID);
    const now = this.clock.now();
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      const window = await db.query(
        `SELECT id FROM availability
          WHERE id = $1 AND provider_id = $2 AND withdrawn_at IS NULL
          FOR UPDATE`,
        [availabilityId, providerId]
      );
      if (window.rowCount === 0) throw new NotFoundException('No such window');
      // Lock its slots first. A claim or move that already has one commits
      // before this goes on, and is seen below; a later one waits for this
      // withdrawal and finds the slot gone.
      await db.query(
        'SELECT id FROM slots WHERE availability_id = $1 ORDER BY id FOR UPDATE',
        [availabilityId]
      );
      const held = await db.query<{ live: boolean }>(
        `SELECT (r.status = 'confirmed' OR (r.status = 'held' AND r.hold_expires_at > $2)) AS live
           FROM reservations r JOIN slots s ON s.id = r.slot_id
          WHERE s.availability_id = $1
          FOR UPDATE OF r`,
        [availabilityId, now]
      );
      if (held.rows.some((r) => r.live))
        throw new ConflictException('Someone has reserved one of its slots');
      if (held.rowCount === 0) {
        await db.query('DELETE FROM availability WHERE id = $1', [
          availabilityId,
        ]);
      } else {
        // Only history points at these slots: keep it, hide the hours.
        await db.query(
          `UPDATE reservations r SET status = 'expired', updated_at = $2
             FROM slots s
            WHERE s.id = r.slot_id AND s.availability_id = $1
              AND r.status = 'held' AND r.hold_expires_at <= $2`,
          [availabilityId, now]
        );
        await db.query(
          'UPDATE slots SET withdrawn_at = $2 WHERE availability_id = $1',
          [availabilityId, now]
        );
        await db.query(
          'UPDATE availability SET withdrawn_at = $2 WHERE id = $1',
          [availabilityId, now]
        );
      }
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }
}

const TEAM_VIEW = `
  SELECT ${userJson('u')} AS member, t.permission
  FROM team_members t JOIN users u ON u.id = t.member_id`;

@Controller('team')
@UseGuards(AuthGuard)
export class TeamController {
  constructor(@Inject(POOL) private readonly pool: Pool) {}

  @Get()
  async list(@CurrentUser() user: User) {
    requireRole(user, 'provider');
    const { rows } = await this.pool.query(
      `${TEAM_VIEW} WHERE t.provider_id = $1 ORDER BY u.display_name`,
      [user.id]
    );
    return rows;
  }

  @Get('calendars')
  async calendars(@CurrentUser() user: User) {
    requireRole(user, 'provider');
    const { rows } = await this.pool.query(
      `SELECT ${userJson('u')} AS provider, t.permission
         FROM team_members t JOIN users u ON u.id = t.provider_id
        WHERE t.member_id = $1 ORDER BY u.display_name`,
      [user.id]
    );
    return rows;
  }

  @Put(':handle')
  async set(
    @CurrentUser() user: User,
    @Param('handle') handleParam: string,
    @Body() body: unknown
  ) {
    requireRole(user, 'provider');
    const handle = parseParam('handle', handleParam, HANDLE);
    const { permission } = parseBody<{ permission: 'view' | 'manage' }>(
      'TeamGrant',
      body
    );
    const member = await this.pool.query<{ id: string }>(
      `SELECT id FROM users WHERE handle = $1 AND role = 'provider'`,
      [handle]
    );
    const memberId = member.rows[0]?.id;
    if (!memberId) throw new NotFoundException('No provider with that handle');
    if (memberId === user.id) {
      throw new UnprocessableEntityException('This is your own calendar');
    }
    await this.pool.query(
      `INSERT INTO team_members (provider_id, member_id, permission) VALUES ($1, $2, $3)
       ON CONFLICT (provider_id, member_id) DO UPDATE SET permission = EXCLUDED.permission`,
      [user.id, memberId, permission]
    );
    const { rows } = await this.pool.query(
      `${TEAM_VIEW} WHERE t.provider_id = $1 AND t.member_id = $2`,
      [user.id, memberId]
    );
    return rows[0];
  }

  @Delete(':handle')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: User,
    @Param('handle') handleParam: string
  ) {
    requireRole(user, 'provider');
    const handle = parseParam('handle', handleParam, HANDLE);
    const { rowCount } = await this.pool.query(
      `DELETE FROM team_members t USING users u
        WHERE u.id = t.member_id AND t.provider_id = $1 AND u.handle = $2`,
      [user.id, handle]
    );
    if (rowCount === 0) throw new NotFoundException('Not on your team');
  }
}
