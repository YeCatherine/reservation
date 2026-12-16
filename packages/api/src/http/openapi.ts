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
          'A client sees their own reservations; a provider sees those on their slots.',
        responses: {
          200: {
            description: 'Newest slot first.',
            content: json({ type: 'array', items: ref('Reservation') }),
          },
          401: error('Missing or invalid token.'),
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
        responses: {
          200: {
            description: 'Your windows, in time order. Providers only.',
            content: json({ type: 'array', items: ref('Availability') }),
          },
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
        },
      },
      post: {
        operationId: 'publishAvailability',
        security: bearer,
        description:
          'Publishes a window, cut into 15-minute slots. Times must be in the future, on 15-minute boundaries, at most 16 hours apart.',
        requestBody: { required: true, content: json(ref('NewAvailability')) },
        responses: {
          201: {
            description: 'Published.',
            content: json(ref('Availability')),
          },
          400: error('Invalid body, zone or times.'),
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
          409: error('Overlaps one of your windows.'),
        },
      },
    },
    '/availability/{availabilityId}': {
      delete: {
        operationId: 'withdrawAvailability',
        security: bearer,
        parameters: [id('availabilityId', 'One of your windows.')],
        responses: {
          204: { description: 'Withdrawn with its slots.' },
          401: error('Missing or invalid token.'),
          403: error('Not a provider.'),
          404: error('Not one of your windows.'),
          409: error('Someone has reserved one of its slots.'),
        },
      },
    },
  },
} as const;
