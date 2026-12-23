# Orbit Cloudflare Backend (`backend/`)

Production serverless API built on **Cloudflare Workers + Hono + D1 (SQLite) + R2 + KV**, managed with the official Cloudflare CLI (`cf`).

## Structure
- `cloudflare.config.ts` — Typed Cloudflare Worker configuration (`DB`, `MEDIA`, `KV`, `placement: { mode: 'smart' }`, Workers Logs & Traces observability).
- `migrations/0001..0007_*.sql` — Normalized, security-hardened SQLite schema with `FOREIGN KEY`, `CHECK`, `media_blobs` D1 fallback, composite indexes, soft-delete columns, and `updated_at` triggers.
- `seeds/001_seed_data.sql` — Deterministic 1,130-statement seed generated from `src/data/*` and `public/*` media assets (`npm run seed:generate`).
- `src/` — Hono REST API (`/v1/health`, `/v1/auth/*`, `/v1/admin/*`, `/v1/bootstrap`, `/v1/tasks`, `/v1/issues`, `/v1/ncrs`, `/v1/passes`, `/v1/invoices`, `/v1/media`, `/v1/chat`, `/v1/sync/mutations`).
- `scripts/docker-server.ts` — Local Docker runtime executing our exact Worker `fetch` handler against migrated local D1 SQLite, persistent R2 volume, and live Redis (`orbit-redis` on `:6380`).

## Live Cloudflare Production Deployment
- **Worker URL**: `https://orbit-api.orbit-hallmark-prod.workers.dev`
- **Account ID**: `71c324a88afd87e933c4a939644b66c2`
- **D1 Database (`orbit-prod-db`)**: `26b00048-0585-4af9-b07d-6d3f2ddd0e36` (APAC, 50 tables migrated & seeded)
- **KV Namespace (`orbit-prod-kv`)**: `5449346e6ea540f088a36b79d84a789b`
- **R2 Bucket (`orbit-prod-media`)**: Once R2 is toggled on in Cloudflare Dashboard -> R2 Object Storage, bind `MEDIA` to switch automatically from `media_blobs` D1 fallback to R2 (\$0 egress, up to 50 MB uploads).

## Local Testing & Docker
```bash
# Typecheck + Unit + Full SQLite/R2/KV Worker runtime tests
npm install
npm run typecheck
npm test

# Run inside Docker on http://localhost:8787
cd ..
docker compose up -d --build
curl http://localhost:8787/v1/health
```

## Deploying to Cloudflare Production
1. Authenticate Cloudflare CLI:
   ```bash
   npx cf auth login
   npx cf auth whoami
   ```
2. Provision production resources (first time):
   ```bash
   npx cf d1 create --name orbit-prod-db
   npx cf r2 bucket create --name orbit-prod-media
   npx cf kv namespaces create --title orbit-prod-kv
   ```
   Update the resulting IDs in `cloudflare.config.ts` (or set `D1_DATABASE_ID`).
3. Apply SQL migrations, seed initial data, and upload media assets to R2:
   ```bash
   D1_DATABASE_ID=<YOUR_D1_ID> npx cf d1 migrations apply <YOUR_D1_ID> --dir ./migrations
   D1_DATABASE_ID=<YOUR_D1_ID> npm run seed:apply:remote
   npm run media:upload:remote
   ```
4. Set production secrets (never commit secrets):
   ```bash
   npx wrangler secret put JWT_SECRET --name orbit-api
   npx wrangler secret put MSG91_AUTH_KEY --name orbit-api
   npx wrangler secret put MSG91_TEMPLATE_ID --name orbit-api
   # Optional global SMS fallback:
   npx wrangler secret put TWILIO_ACCOUNT_SID --name orbit-api
   npx wrangler secret put TWILIO_AUTH_TOKEN --name orbit-api
   npx wrangler secret put TWILIO_FROM_NUMBER --name orbit-api
   ```
5. Deploy to Cloudflare edge (`*.workers.dev`):
   ```bash
   npx cf deploy
   ```
