# @reservation/api

The backend for the reservation app. It has the PostgreSQL schema, reversible migrations and synthetic fixtures. The REST API (NestJS) is added in R11.

## Data model

| Table          | Purpose                                                                                                                                                                                                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`        | Providers and clients. `handle` (e.g. `provider1`) is the stable public id. `timezone` must be an IANA zone.                                                                                                                                                                                                                           |
| `availability` | A provider's bookable window, stored as instants (`timestamptz`) plus the zone it was entered in. Windows of one provider cannot overlap (exclusion constraint).                                                                                                                                                                       |
| `slots`        | Fixed-length pieces of a window. Each slot must lie inside its window (trigger) and slots of one provider cannot overlap.                                                                                                                                                                                                              |
| `reservations` | A client's claim on a slot: `held` (it then needs `hold_expires_at`), `confirmed`, `cancelled` or `expired`. A partial unique index allows only one `held` or `confirmed` reservation per slot, so the database settles simultaneous claims. `(client_id, idempotency_key)` is unique, so a retried request can find its first result. |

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
