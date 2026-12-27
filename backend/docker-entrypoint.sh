#!/bin/sh
set -e

export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-/app/.cloudflare/xdg}"
mkdir -p "${XDG_CONFIG_HOME}"
DB_ID="${D1_DATABASE_ID:-11111111-1111-4111-8111-111111111111}"

echo "[orbit-backend] Applying D1 local migrations (${DB_ID})..."
npx cf d1 migrations apply "${DB_ID}" --local --dir ./migrations

if [ -f "/app/seeds/001_seed_data.sql" ]; then
  echo "[orbit-backend] Ensuring production seed SQL is loaded into local D1..."
  npx tsx scripts/apply-seed.ts
fi

echo "[orbit-backend] Starting Orbit Cloudflare Worker API server on 0.0.0.0:${PORT:-8787}..."
exec npx tsx scripts/docker-server.ts
