#!/usr/bin/env bash
# The Reservation API for `npm run dev`: a throwaway PostgreSQL with the demo
# accounts and bookable times in the next two weeks. Ctrl+C stops it and
# deletes the database. Needs the PostgreSQL 16 binaries on PATH.
#   npm run dev:api      API on :5106, PostgreSQL on :5105
set -euo pipefail
cd "$(dirname "$0")/.."

export PORT="${PORT:-5106}"
export E2E_PG_PORT="${E2E_PG_PORT:-5105}"
export CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:5173,http://127.0.0.1:5173}"

API="http://127.0.0.1:$PORT" node scripts/seed-demo.mjs &
exec bash scripts/serve-api-e2e.sh
