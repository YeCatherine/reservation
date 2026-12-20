/**
 * The API contract. Requests are validated against these schemas at
 * runtime (validation.ts), the contract tests validate every response
 * against them, and the typed client (src/client) is generated from
 * this document (npm run api:types). Change the contract here first.
 */

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ 'application/json': { schema } });
const error = (description: string) => ({
  description,
  content: json(ref('Error')),
});
const bearer = [{ bearer: [] as string[] }];
const id = (name: string, description: string) => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string', format: 'uuid' },
});

const Instant = { type: 'string', format: 'date-time' } as const;
const Handle = {
  type: 'string',
  pattern: '^[a-z0-9_-]{3,32}$',
} as const;
const Permission = {
  type: 'string',
  enum: ['view', 'manage'],
  description:
    'view: see opening hours and bookings. manage: also publish and withdraw opening hours.',
} as const;
/** Lets a team member work on a calendar shared with them. */
const calendar = {
  name: 'providerId',
  in: 'query',
  required: false,
  description:
    'A provider whose calendar is shared with you (GET /team/calendars). Default: your own.',
  schema: { type: 'string', format: 'uuid' },
} as const;
const handle = {
  name: 'handle',
  in: 'path',
  required: true,
  description: "The member's handle, e.g. provider2.",
  schema: Handle,
} as const;

export const schemas = {
  Error: {
    type: 'object',
    required: ['statusCode', 'message'],
    properties: {
      statusCode: { type: 'integer' },
      message: {
        oneOf: [
          { type: 'string' },
          { type: 'array', items: { type: 'string' } },
        ],
      },
      error: { type: 'string' },
    },
  },
  User: {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'handle', 'displayName', 'role', 'timezone'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      handle: { type: 'string' },
      displayName: { type: 'string' },
      role: { type: 'string', enum: ['provider', 'client'] },
      timezone: {
        type: 'string',
        description: 'IANA zone, e.g. America/Los_Angeles',
      },
    },
  },
  DemoLogin: {
    type: 'object',
    additionalProperties: false,
    required: ['handle'],
    properties: { handle: { type: 'string', minLength: 1, maxLength: 64 } },
  },
  Login: {
    type: 'object',
    additionalProperties: false,
    required: ['handle', 'password'],
    properties: {
      handle: { type: 'string', pattern: '^[a-z0-9_-]{3,32}$' },
      password: { type: 'string', minLength: 1, maxLength: 128 },
    },
  },
  Register: {
    type: 'object',
    additionalProperties: false,
    required: ['handle', 'displayName', 'password', 'role'],
    properties: {
      handle: {
        type: 'string',
        pattern: '^[a-z0-9_-]{3,32}$',
        description: 'Lowercase letters, digits, - and _, 3 to 32 characters.',
      },
      displayName: {
        type: 'string',
        minLength: 1,
        maxLength: 80,
        pattern: '\\S',
      },
      password: {
        type: 'string',
        minLength: 12,
        maxLength: 128,
        description: 'At least 12 characters. Stored as a scrypt hash.',
      },
      role: { type: 'string', enum: ['provider', 'client'] },
      timezone: {
        type: 'string',
        description: 'IANA zone, e.g. Europe/Berlin. Defaults to UTC.',
      },
    },
  },
  Session: {
    type: 'object',
    additionalProperties: false,
    required: ['token', 'expiresAt', 'user'],
    properties: {
      token: { type: 'string' },
      expiresAt: Instant,
      user: ref('User'),
    },
  },
  Slot: {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'providerId', 'startsAt', 'endsAt', 'status'],
    properties: {
      id: { type: 'string', format: 'uuid' },
      providerId: { type: 'string', format: 'uuid' },
      startsAt: Instant,
      endsAt: Instant,
      status: {
        type: 'string',
        enum: ['free', 'taken', 'past'],
        description: 'Who holds a taken slot is not disclosed.',
      },
    },
  },
  RescheduleRequest: {
    type: 'object',
    additionalProperties: false,
    required: ['slotId'],
    properties: {
      slotId: {
        type: 'string',
        format: 'uuid',
        description: 'A free slot of the same provider.',
      },
    },
  },
  NewReservation: {
    type: 'object',
    additionalProperties: false,
    required: ['slotId', 'idempotencyKey'],
    properties: {
      slotId: { type: 'string', format: 'uuid' },
      idempotencyKey: {
        type: 'string',
        minLength: 8,
        maxLength: 128,
        description:
          'Chosen by the client per booking attempt; a retry with the same key returns the same reservation.',
      },
    },
  },
  Reservation: {
    type: 'object',
    additionalProperties: false,
    required: [
      'id',
      'slotId',
      'providerId',
      'clientId',
      'status',
      'holdExpiresAt',
      'startsAt',
      'endsAt',
    ],
    properties: {
      id: { type: 'string', format: 'uuid' },
      slotId: { type: 'string', format: 'uuid' },
      providerId: { type: 'string', format: 'uuid' },
      clientId: { type: 'string', format: 'uuid' },
      status: {
        type: 'string',
        enum: ['held', 'confirmed', 'cancelled', 'expired'],
      },
      holdExpiresAt: { oneOf: [Instant, { type: 'null' }] },
      startsAt: Instant,
      endsAt: Instant,
    },
  },
  NewAvailability: {
    type: 'object',
    additionalProperties: false,
    required: ['startsAt', 'endsAt', 'timezone'],
    properties: {
      startsAt: Instant,
      endsAt: Instant,
      timezone: { type: 'string', minLength: 1, maxLength: 64 },
    },
  },
  Availability: {
    type: 'object',
    additionalProperties: false,
    required: [
      'id',
      'providerId',
      'startsAt',
      'endsAt',
      'timezone',
      'slotCount',
    ],
    properties: {
      id: { type: 'string', format: 'uuid' },
      providerId: { type: 'string', format: 'uuid' },
      startsAt: Instant,
      endsAt: Instant,
      timezone: { type: 'string' },
      slotCount: { type: 'integer', minimum: 1 },
    },
  },
  TeamGrant: {
    type: 'object',
    additionalProperties: false,
    required: ['permission'],
    properties: { permission: Permission },
  },
  TeamMember: {
    type: 'object',
    additionalProperties: false,
    required: ['member', 'permission'],
    properties: { member: ref('User'), permission: Permission },
  },
  SharedCalendar: {
    type: 'object',
    additionalProperties: false,
    required: ['provider', 'permission'],
    properties: { provider: ref('User'), permission: Permission },
  },
} as const;

export const document = {
  openapi: '3.1.0',
  info: {
    title: 'Reservation API',
    version: '1.0.0',
    description:
      'Providers publish availability as 15-minute slots; clients hold a slot for 30 minutes, then confirm or cancel it.',
  },
  servers: [{ url: 'http://127.0.0.1:5106' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
    schemas,
  },
  paths: {
    '/health': {
      get: {
        operationId: 'health',
        responses: {
          200: {
            description: 'The API and its database answer.',
            content: json({
              type: 'object',
              required: ['status'],
              properties: { status: { const: 'ok' } },
            }),
          },
        },
      },
    },
    '/auth/demo-login': {
      post: {
        operationId: 'demoLogin',
        description:
          'Signs in as a synthetic fixture user. Only enabled when DEMO_LOGIN=true; never in production.',
        requestBody: { required: true, content: json(ref('DemoLogin')) },
        responses: {
          200: { description: 'Signed in.', content: json(ref('Session')) },
          400: error('Invalid body.'),
          404: error('No such demo user, or demo sign-in is off.'),
        },
      },
    },
    '/auth/register': {
      post: {
        operationId: 'register',
        description:
          'Creates an account with a password and signs it in. The password is stored as a scrypt hash, never in clear.',
        requestBody: { required: true, content: json(ref('Register')) },
        responses: {
          201: {
            description: 'Account created and signed in.',
            content: json(ref('Session')),
          },
          400: error('Invalid body or unknown time zone.'),
          409: error('That handle is taken.'),
        },
      },
    },
    '/auth/login': {
      post: {
        operationId: 'login',
        description:
          'Signs in with handle and password. After 5 wrong passwords for one handle in 15 minutes, answers 429 with Retry-After until the window ends. The same answer for an unknown handle and a wrong password.',
        requestBody: { required: true, content: json(ref('Login')) },
        responses: {
          200: { description: 'Signed in.', content: json(ref('Session')) },
          400: error('Invalid body.'),
          401: error('Wrong handle or password.'),
          429: {
            description: 'Too many wrong passwords for this handle.',
            headers: {
              'Retry-After': {
                description: 'Seconds until sign-in is allowed again.',
                schema: { type: 'integer', minimum: 1 },
              },
            },
            content: json(ref('Error')),
          },
        },
      },
    },
    '/auth/logout': {
      post: {
        operationId: 'logout',
        description:
          'Ends this session. The token stops working everywhere it was copied, not only on this device.',
        security: bearer,
        responses: {
          204: { description: 'Signed out.' },
          401: error('Missing, invalid, expired or already ended session.'),
        },
      },
    },
    '/auth/logout-all': {
      post: {
        operationId: 'logoutAll',
        description:
          "Ends every session of the signed-in user (for example after a lost phone). Other users' sessions are untouched.",
        security: bearer,
        responses: {
          204: { description: 'Signed out everywhere.' },
          401: error('Missing, invalid, expired or already ended session.'),
        },
      },
    },
    '/me': {
      get: {
        operationId: 'me',
        security: bearer,
        responses: {
          200: {
            description: 'The signed-in user.',
            content: json(ref('User')),
          },
          401: error('Missing or invalid token.'),
        },
      },
    },
    '/providers': {
      get: {
        operationId: 'listProviders',
        security: bearer,
        responses: {
          200: {
            description: 'All providers.',
            content: json({ type: 'array', items: ref('User') }),
          },
          401: error('Missing or invalid token.'),
        },
      },
    },
    '/providers/{providerId}/slots': {
      get: {
        operationId: 'listSlots',
        security: bearer,
        parameters: [
          id('providerId', 'The provider.'),
          { name: 'from', in: 'query', required: true, schema: Instant },
          {
            name: 'to',
            in: 'query',
            required: true,
            schema: Instant,
            description: 'At most 31 days after from.',
          },
        ],
        responses: {
          200: {
            description: 'Slots starting in [from, to), in time order.',
            content: json({ type: 'array', items: ref('Slot') }),
          },
          400: error('Invalid range.'),
          401: error('Missing or invalid token.'),
          404: error('No such provider.'),
        },
      },
    },
    '/reservations': {
      get: {
        operationId: 'listReservations',
        security: bearer,
        description:
          'A client sees their own reservations; a provider sees those on their slots, or on a calendar shared with them.',
        parameters: [calendar],
        responses: {
          200: {
            description: 'Newest slot first.',
            content: json({ type: 'array', items: ref('Reservation') }),
          },
          400: error('Invalid providerId.'),
          401: error('Missing or invalid token.'),
          403: error('A client asked for a calendar.'),
          404: error('That calendar is not shared with you.'),
        },
      },
      post: {
        operationId: 'holdSlot',
        security: bearer,
        description: 'Holds a slot for 30 minutes. Clients only.',
        requestBody: { required: true, content: json(ref('NewReservation')) },
        responses: {
          200: {
            description: 'A retry: the reservation the first request made.',
            content: json(ref('Reservation')),
          },
          201: { description: 'Held.', content: json(ref('Reservation')) },
          400: error('Invalid body.'),
          401: error('Missing or invalid token.'),
          403: error('Not a client.'),
          404: error('No such slot.'),
          409: error('The slot is taken.'),
          422: error(
            'The slot has started, or the key was used for another slot.'
          ),
        },
      },
    },
    '/reservations/{reservationId}/confirm': {
      post: {
        operationId: 'confirmReservation',
        security: bearer,
        parameters: [id('reservationId', 'One of your reservations.')],
        responses: {
          200: {
            description: 'Confirmed (also when it already was).',
            content: json(ref('Reservation')),
          },
          401: error('Missing or invalid token.'),
          404: error('Not one of your reservations.'),
          409: error('The hold ran out, or it was cancelled.'),
        },
      },
    },
    '/reservations/{reservationId}/cancel': {
      post: {
        operationId: 'cancelReservation',
        security: bearer,
        parameters: [id('reservationId', 'One of your reservations.')],
        responses: {
          200: {
            description: 'Cancelled (also when it already was).',
            content: json(ref('Reservation')),
          },
          401: error('Missing or invalid token.'),
          404: error('Not one of your reservations.'),
          409: error('The slot has started, or the hold already ran out.'),
        },
      },
    },
    '/reservations/{reservationId}/reschedule': {
      post: {
        operationId: 'rescheduleReservation',
        security: bearer,
        parameters: [id('reservationId', 'One of your confirmed bookings.')],
        requestBody: {
          required: true,
          content: json(ref('RescheduleRequest')),
        },
        responses: {
          200: {
            description: 'Moved (also when it already was on that slot).',
            content: json(ref('Reservation')),
          },
          400: error('The body does not match RescheduleRequest.'),
          401: error('Missing or invalid token.'),
          404: error('Not one of your reservations, or no such slot.'),
          409: error(
            "The slot is taken, or the booking is not confirmed, has started, or the slot is another provider's."
          ),
          422: error('The new slot has started.'),
        },
      },
    },
    '/availability': {
      get: {
        operationId: 'listAvailability',
        security: bearer,
        parameters: [calendar],
        responses: {
          200: {
            description:
              "The calendar's windows, in time order. Providers only.",
            content: json({ type: 'array', items: ref('Availability') }),
          },
          400: error('Invalid providerId.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
          404: error('That calendar is not shared with you.'),
        },
      },
      post: {
        operationId: 'publishAvailability',
        security: bearer,
        description:
          'Publishes a window, cut into 15-minute slots. Times must be in the future, on 15-minute boundaries, at most 16 hours apart.',
        parameters: [calendar],
        requestBody: { required: true, content: json(ref('NewAvailability')) },
        responses: {
          201: {
            description: 'Published.',
            content: json(ref('Availability')),
          },
          400: error('Invalid body, zone, times or providerId.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider, or view-only access to the calendar.'),
          404: error('That calendar is not shared with you.'),
          409: error('Overlaps one of the calendar windows.'),
        },
      },
    },
    '/availability/{availabilityId}': {
      delete: {
        operationId: 'withdrawAvailability',
        security: bearer,
        parameters: [
          id('availabilityId', 'A window on the calendar.'),
          calendar,
        ],
        responses: {
          204: { description: 'Withdrawn with its slots.' },
          400: error('Invalid id or providerId.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider, or view-only access to the calendar.'),
          404: error('Not a window on the calendar, or not shared with you.'),
          409: error('Someone has reserved one of its slots.'),
        },
      },
    },
    '/team': {
      get: {
        operationId: 'listTeam',
        security: bearer,
        description: 'Providers who may work on your calendar. Providers only.',
        responses: {
          200: {
            description: 'By name.',
            content: json({ type: 'array', items: ref('TeamMember') }),
          },
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
        },
      },
    },
    '/team/calendars': {
      get: {
        operationId: 'listSharedCalendars',
        security: bearer,
        description: 'Calendars other providers share with you.',
        responses: {
          200: {
            description: 'By name.',
            content: json({ type: 'array', items: ref('SharedCalendar') }),
          },
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
        },
      },
    },
    '/team/{handle}': {
      put: {
        operationId: 'setTeamMember',
        security: bearer,
        description:
          'Adds a provider to your team, or changes their permission.',
        parameters: [handle],
        requestBody: { required: true, content: json(ref('TeamGrant')) },
        responses: {
          200: { description: 'Saved.', content: json(ref('TeamMember')) },
          400: error('Invalid handle or body.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
          404: error('No provider with that handle.'),
          422: error('That is you.'),
        },
      },
      delete: {
        operationId: 'removeTeamMember',
        security: bearer,
        parameters: [handle],
        responses: {
          204: { description: 'Removed; their access ends at once.' },
          400: error('Invalid handle.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
          404: error('Not on your team.'),
        },
      },
    },
  },
} as const;
