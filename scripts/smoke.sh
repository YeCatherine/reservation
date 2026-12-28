#!/usr/bin/env bash
# Smoke test of a checkout: database, API and the built web app, all local.
#   bash scripts/smoke.sh            (after npm ci)
# Uses DATABASE_URL if set (its name must contain "test"); otherwise a
# throwaway PostgreSQL 16 cluster on 127.0.0.1:${SMOKE_PG_PORT:-5108}.
# The API listens on ${SMOKE_API_PORT:-5106}, the web preview on
# ${SMOKE_WEB_PORT:-5104}. Everything started here is stopped on exit.
set -euo pipefail
cd "$(dirname "$0")/.."

pg_port="${SMOKE_PG_PORT:-5108}"
api_port="${SMOKE_API_PORT:-5106}"
web_port="${SMOKE_WEB_PORT:-5104}"
dir="$(mktemp -d)"
pids=()
cleanup() {
  for pid in "${pids[@]:-}"; do
    [ -n "$pid" ] || continue
    pkill -P "$pid" 2>/dev/null || true
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  done
  if [ -f "$dir/data/postmaster.pid" ]; then pg_ctl -D "$dir/data" -m fast -w stop >/dev/null || true; fi
  rm -rf "$dir"
}
trap cleanup EXIT

wait_for() { # url
  for _ in $(seq 1 60); do curl -fsS -o /dev/null "$1" 2>/dev/null && return 0; sleep 0.5; done
  echo "not reachable: $1" >&2
  return 1
}

if [ -z "${DATABASE_URL:-}" ]; then
  initdb -D "$dir/data" -U postgres -A trust --no-sync -E UTF8 --locale=C >/dev/null
  pg_ctl -D "$dir/data" -l "$dir/server.log" -w start \
    -o "-p $pg_port -c listen_addresses=127.0.0.1 -k $dir" >/dev/null
  createdb -h 127.0.0.1 -p "$pg_port" -U postgres reservation_test
  export DATABASE_URL="postgres://postgres@127.0.0.1:$pg_port/reservation_test"
fi
case "${DATABASE_URL##*/}" in *test*) ;; *) echo "DATABASE_URL must name a test database" >&2; exit 2 ;; esac

echo "== database: migrate and load fixtures"
npm -w @reservation/api run --silent db:reset -- --yes-reset="${DATABASE_URL##*/}"

echo "== API on :$api_port"
PORT="$api_port" DEMO_LOGIN=true npm -w @reservation/api run --silent api:dev >"$dir/api.log" 2>&1 &
pids+=($!)
wait_for "http://127.0.0.1:$api_port/health"
API="http://127.0.0.1:$api_port" node scripts/smoke-api.mjs

echo "== web app: production build, served on :$web_port"
VITE_RESERVATION_API_URL="http://127.0.0.1:$api_port" npx vite build --outDir "$dir/web" --emptyOutDir --logLevel error
npx vite preview --outDir "$dir/web" --port "$web_port" --strictPort --host 127.0.0.1 >"$dir/web.log" 2>&1 &
pids+=($!)
wait_for "http://127.0.0.1:$web_port/book"
for path in /book /assistant /schedule /no-such-page; do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$web_port$path")"
  [ "$code" = 200 ] || { echo "FAIL web $path -> $code" >&2; exit 1; }
  echo "ok   web $path"
done
echo "smoke passed"
