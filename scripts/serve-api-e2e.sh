#!/usr/bin/env bash
# The Reservation API on a throwaway database, for the browser tests in
# tests-api (playwright.api.config.ts). Runs in the foreground; the
# database is deleted when it stops.
set -euo pipefail
cd "$(dirname "$0")/.."

pg_port="${E2E_PG_PORT:-5109}"
dir="$(mktemp -d)"
api_pid=""
cleanup() {
  if [ -n "$api_pid" ]; then
    pkill -P "$api_pid" 2>/dev/null || true
    kill "$api_pid" 2>/dev/null || true
  fi
  if [ -f "$dir/data/postmaster.pid" ]; then pg_ctl -D "$dir/data" -m fast -w stop >/dev/null || true; fi
  rm -rf "$dir"
}
trap cleanup EXIT
trap 'exit 0' TERM INT

initdb -D "$dir/data" -U postgres -A trust --no-sync -E UTF8 --locale=C >/dev/null
pg_ctl -D "$dir/data" -l "$dir/server.log" -w start \
  -o "-p $pg_port -c listen_addresses=127.0.0.1 -k $dir" >/dev/null
createdb -h 127.0.0.1 -p "$pg_port" -U postgres reservation_test
export DATABASE_URL="postgres://postgres@127.0.0.1:$pg_port/reservation_test"
npm -w @reservation/api run --silent db:reset -- --yes-reset=reservation_test

DEMO_LOGIN=true npm -w @reservation/api run --silent api:dev &
api_pid=$!
wait "$api_pid"
