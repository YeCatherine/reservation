# Rollback

Everything here is local: there is no deployment of this project. The steps are the ones a release would follow.

## Web app

The web app is static files from `vite build`. To go back:

1. Find the last good commit: `git log --oneline`.
2. Undo the bad change with `git revert <sha>` (history is never rewritten), or build the old commit without touching the branch:
   `git archive <good-sha> | tar -x -C /tmp/rollback && cd /tmp/rollback && npm ci && npx vite build`.
3. Serve the rebuilt `dist/` and run `bash scripts/smoke.sh` against the checkout you build from.

The web app needs the API: if the API is the problem, roll that back (next section). There is no build that runs without it.

## API

The API is stateless; roll it back the same way (revert or build an older commit) and restart it. Session tokens stay valid across restarts only when `API_SECRET` is set and unchanged.

## Database

Migrations are reversible pairs in `packages/api/migrations`. Each one runs in its own transaction, is recorded with a checksum, and is tested up → down → up.

1. **Back up first.** Every down migration drops tables, so the data in them is gone:
   `pg_dump "$DATABASE_URL" > backup.sql`.
2. See where you are: `npm -w @reservation/api run db:status`.
3. Revert the newest migration: `npm -w @reservation/api run db:rollback -- --yes-reset=<database>`
   (or `-- 2 --yes-reset=…` for two, `-- all …` for everything).
4. Deploy the matching older API, then `db:status` again.

The rollback command refuses to run unless `--yes-reset` names the database, the host is local, the database name is on the allow-list (`reservation`, `reservation_dev`, `reservation_test`) and `NODE_ENV` is not `production`. These guards are deliberate: a production rollback is a planned operation with a backup, not a script default.

| Migration               | What its down step removes                                                 |
| ----------------------- | -------------------------------------------------------------------------- |
| 0003_reservations       | the `reservations` table (all bookings)                                    |
| 0002_availability_slots | `slots`, `availability` and the slot trigger                               |
| 0001_users              | `users`, the zone check function, and `btree_gist` only if 0001 created it |

## Forma (shared design tokens)

Forma lives in its own repository. The web app and the native app install the same versioned tarball (`mobile/vendor/forma-ui-<version>.tgz`), pinned by the integrity hash in each lockfile. To roll back, point both `package.json` files at the previous tarball, run `npm install` in the repository root and in `mobile/`, and commit both lockfiles; `scripts/workspace.test.mjs` fails if the two apps disagree on the tarball or its checksum.

## Runtime

The move to Node 24 and Playwright 1.66 is one commit (`f77af25`). Revert it as a whole: Playwright 1.66 does not run on Node 18.
