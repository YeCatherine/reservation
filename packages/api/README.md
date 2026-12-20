# @reservation/api

The backend for the reservation app: the PostgreSQL schema, reversible migrations, synthetic fixtures, and a NestJS REST API with an OpenAPI 3.1 contract and a typed client.

## Data model

| Table          | Purpose                                                                                                                                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`        | Providers and clients. `handle` (e.g. `provider1`) is the stable public id. `timezone` must be an IANA zone.                                                                                                                                                                                                                           |
| `availability` | A provider's bookable window, stored as instants (`timestamptz`) plus the zone it was entered in. Windows of one provider cannot overlap (exclusion constraint).                                                                                                                                                                       |
| `slots`        | Fixed-length pieces of a window. Each slot must lie inside its window (trigger) and slots of one provider cannot overlap.                                                                                                                                                                                                              |
| `reservations` | A client's claim on a slot: `held` (it then needs `hold_expires_at`), `confirmed`, `cancelled` or `expired`. A partial unique index allows only one `held` or `confirmed` reservation per slot, so the database settles simultaneous claims. `(client_id, idempotency_key)` is unique, so a retried request can find its first result. |

| `team_members` | A provider's team: another provider with `view` (see opening hours and bookings) or `manage` (also publish and withdraw opening hours) on the owner's calendar. One row per pair; never oneself; providers only (composite foreign keys). |

Roles are enforced by the database. A composite foreign key on `(id, role)` means only providers publish availability and only clients reserve.

## Commands

Set `DATABASE_URL` first, for example `postgres://postgres@127.0.0.1:5107/reservation`.

```sh
npm -w @reservation/api run db:status     # applied / pending per migration
npm -w @reservation/api run db:migrate    # apply pending migrations
npm -w @reservation/api run db:rollback -- --yes-reset=reservation       # revert the latest one (or: -- 3 …, -- all …)
npm -w @reservation/api run db:seed -- --yes-reset=reservation           # replace all data with the fixtures
npm -w @reservation/api run db:reset -- --yes-reset=reservation          # revert all, migrate, seed
npm -w @reservation/api test              # integration tests (see below)
```

`db:rollback`, `db:seed` and `db:reset` delete data, so they refuse to run (exit 2, nothing changed) unless:

- `--yes-reset=<database>` names the database `DATABASE_URL` points at;
- the host is `localhost`, `127.0.0.1`, `::1` or a unix socket;
- the database is `reservation`, `reservation_dev` or `reservation_test`;
- `NODE_ENV` is not `production`.

These are checked before connecting, and the database name and server address are checked again on the open connection. A remote server behind an SSH tunnel also answers on `127.0.0.1`, so the database allow-list and the explicit name are the real safeguards.

## Migrations

- Each migration is a pair of files: `migrations/NNNN_name.up.sql` and `NNNN_name.down.sql`.
- Each one is applied in its own transaction.
- `schema_migrations` records each version with a checksum of its up file. If an applied migration has been edited, the runner refuses to run.
- An advisory lock lets only one runner migrate at a time.
- Tests check that up → down → up gives the same schema objects for every migration.

## Fixtures

The fixtures are synthetic data around 2026-06-10, the date the e2e tests freeze the clock at:

- 2 providers, one in Los Angeles and one in New York;
- 2 clients;
- 8 availability windows and 200 fifteen-minute slots;
- 4 reservations: confirmed, held, cancelled and confirmed.

IDs are fixed, so every reset produces identical rows.

## Tests

`npm -w @reservation/api test` needs PostgreSQL 16 binaries (`initdb`, `pg_ctl`, `createdb`) on `PATH`. It works like this:

- It creates a throwaway cluster in the OS temp folder.
- The cluster listens only on `127.0.0.1:${PGTEST_PORT:-5107}`.
- It is deleted afterwards.
- To use an existing database instead, for example a CI service, set `DATABASE_URL`. The tests drop and recreate the schema in that database, so they refuse any database whose name does not contain `test`.

## REST API

```sh
DATABASE_URL=postgres://postgres@127.0.0.1:5107/reservation DEMO_LOGIN=true \
  npm -w @reservation/api run api:dev      # http://127.0.0.1:5106, contract at /openapi.json
```

| Variable       | Default                                       | Meaning                                                                                      |
| -------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | required                                      | PostgreSQL to use.                                                                           |
| `PORT`, `HOST` | `5106`, `127.0.0.1`                           | Where to listen.                                                                             |
| `API_SECRET`   | random per start (required in production)     | HMAC key for session tokens, 32+ characters. Without it, sessions end when the API restarts. |
| `DEMO_LOGIN`   | off                                           | `true` lets anyone sign in as a fixture user by handle. Refused when `NODE_ENV=production`.  |
| `CORS_ORIGINS` | `http://127.0.0.1:5101,http://localhost:5101` | Browser origins allowed to call the API (the web app).                                       |

The contract lives in `src/http/openapi.ts`. Request bodies, path and query values are validated against it (400 lists what is wrong); the tests check every response's status and body against it.

| Operation                                             | Who                      | Notes                                                                                                                                                                          |
| ----------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /auth/demo-login`                               | anyone (demo only)       | `{handle}` → `{token, expiresAt, user}`; send `Authorization: Bearer <token>` after that.                                                                                      |
| `POST /auth/logout`, `POST /auth/logout-all`          | signed in                | 204. Ends this session, or every session of the user; the token is refused (401) from then on, wherever it was copied.                                                         |
| `GET /me`, `GET /providers`                           | signed in                |                                                                                                                                                                                |
| `GET /providers/{id}/slots?from&to`                   | signed in                | `free`, `taken` or `past`; who holds a slot is not shown. At most 31 days.                                                                                                     |
| `GET /reservations`                                   | signed in                | Clients see their own; providers see those on their slots, or with `?providerId` on a calendar shared with them.                                                               |
| `POST /reservations`                                  | clients                  | `{slotId, idempotencyKey}` → 201 held for 30 minutes; same key again → 200 same one; 409 taken.                                                                                |
| `POST /reservations/{id}/confirm`, `cancel`           | the reservation's client | Others get 404. Repeats are safe. 409 when the hold ran out or the slot started.                                                                                               |
| `GET/POST /availability`, `DELETE /availability/{id}` | providers                | Own windows, or with `?providerId` a shared calendar (`manage` to change it, else 403; not shared: 404); 15-minute boundaries, future, ≤16 h; 409 on overlap or when reserved. |
| `GET /team`, `PUT/DELETE /team/{handle}`              | providers                | Your team. `PUT {permission}` (`view` or `manage`) adds or changes a member; 404 unknown provider, 422 yourself. Removing ends access at once.                                 |
| `GET /team/calendars`                                 | providers                | Calendars other providers share with you, with your permission.                                                                                                                |

### Typed client

```ts
import { createReservationClient } from '@reservation/api/client';

const api = createReservationClient('http://127.0.0.1:5106');
const { data } = await api.POST('/auth/demo-login', {
  body: { handle: 'client1' },
});
api.signIn(data!.token);
const held = await api.POST('/reservations', {
  body: { slotId, idempotencyKey: crypto.randomUUID() },
});
```

`src/client/schema.ts` is generated from the contract: run `npm -w @reservation/api run api:types` after changing `openapi.ts` (a test fails while it is stale).

Demo sign-in is not real authentication: it exists for the synthetic fixtures and local demos only.
