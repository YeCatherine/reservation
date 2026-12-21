#!/usr/bin/env bash
# Everything CI checks, from a fresh checkout. Run locally with:
#   bash scripts/ci.sh
# Needs Node from .nvmrc and either DATABASE_URL (a database whose name
# contains "test", e.g. a CI service) or PostgreSQL 16 binaries on PATH
# (initdb, pg_ctl, createdb) for throwaway clusters.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n=== %s ===\n' "$*"; }

step "install (lockfile only)"
npm ci --no-audit --no-fund
# The native app keeps its own lockfile outside the workspaces.
npm --prefix mobile ci --no-audit --no-fund

step "lint and format"
npm run lint
npx prettier --check .

step "types"
node scripts/typecheck-ratchet.mjs
npm -w @forma/ui run typecheck
npm -w @reservation/api run typecheck
npm -w @reservation/core run typecheck
npm -w @reservation/booking-contract run typecheck
npm -w @reservation/booking-remote run typecheck

step "unit tests"
npm run test:unit
npm -w @forma/ui test
npm -w @reservation/core test
# The host/remote contract of the booking micro-frontend, and the mobile app's
# own units: the root Vitest only covers src/.
npm -w @reservation/booking-contract test
npm --prefix mobile test

step "API: contract, integration and migration tests"
npm -w @reservation/api test

step "migrations and fixture reset through the CLI"
cleanup=""
if [ -z "${DATABASE_URL:-}" ]; then
  port="${CI_PG_PORT:-5108}"
  dir="$(mktemp -d)"
  initdb -D "$dir/data" -U postgres -A trust --no-sync -E UTF8 --locale=C >/dev/null
  pg_ctl -D "$dir/data" -l "$dir/server.log" -w start \
    -o "-p $port -c listen_addresses=127.0.0.1 -k $dir" >/dev/null
  cleanup="pg_ctl -D '$dir/data' -m fast -w stop >/dev/null; rm -rf '$dir'"
  trap 'eval "$cleanup"' EXIT
  createdb -h 127.0.0.1 -p "$port" -U postgres reservation_test
  export DATABASE_URL="postgres://postgres@127.0.0.1:$port/reservation_test"
fi
db="${DATABASE_URL##*/}"
api() { npm -w @reservation/api run --silent "$@"; }
api db:reset -- --yes-reset="$db"
api db:status
api db:rollback -- all --yes-reset="$db"
api db:migrate
api db:seed -- --yes-reset="$db"
api db:status

step "builds"
npx vite build
npm -w @forma/ui run build

step "browser tests (mock API, and production build without a backend)"
npx playwright install ${CI:+--with-deps} chromium
npm test
npm run test:nobackend

step "browser tests on the Reservation API (/book)"
npm run test:api-e2e

step "booking micro-frontend: remote, fallback and rollback in the browser"
npx playwright test -c playwright.remote.config.ts

step "all checks passed"
