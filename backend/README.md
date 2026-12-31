# Orbit Cloudflare Backend (`backend/`)

100% Cloudflare serverless production API built on **Cloudflare Workers + Hono + D1 (SQLite) + R2 + KV**, managed via the official Cloudflare CLI (`cf`) and verified locally in Docker. Zero AWS or EC2 dependencies.

## Structure
- `cloudflare.config.ts` — Typed Cloudflare Worker configuration (`DB`, `KV`, conditional `MEDIA` R2 binding when `ENABLE_R2=true`, `placement: { mode: 'smart' }`, sampled Workers Logs & Traces observability, `ALLOWED_ORIGINS` CORS allowlist).
- `migrations/0001..0012_*.sql` — Normalized, security-hardened SQLite schema with `FOREIGN KEY`, `CHECK`, composite PKs (`stage_defs`), indexes, `updated_at` triggers, `safety_inspections`, `ai_sessions`, `ai_turns`, `ai_usage_logs`, and `media_blobs` D1 fallback.
- `seeds/001_seed_data.sql` & `seeds/fixtures/` — Deterministic full relational seed generated exclusively inside `backend/` (`npm run seed:generate`, never bundled into frontend `src/`).
- `src/` — Hono REST & SSE API (`/v1/health`, `/v1/auth/*`, `/v1/admin/*`, `/v1/super-admin/*`, `/v1/bootstrap`, `/v1/summary/*`, `/v1/ai/*`, `/v1/work/*`, `/v1/build/*`, `/v1/stores/*`, `/v1/safety/*`, `/v1/passes/*`, `/v1/invoices/*`, `/v1/media/*`, `/v1/chat/*`, `/v1/notifications/*`, `/v1/sync/mutations`).
- `scripts/docker-server.ts` — Local Docker runtime executing the exact Worker `fetch` handler against migrated local D1 SQLite (transactional `.batch()`), persistent R2 disk volume, and live Redis (`orbit-redis` on `:6380`).

## Live Cloudflare Production Deployment
- **Worker URL**: `https://orbit-api.orbit-hallmark-prod.workers.dev`
- **Account ID**: `71c324a88afd87e933c4a939644b66c2`
- **D1 Database (`orbit-prod-db`)**: `26b00048-0585-4af9-b07d-6d3f2ddd0e36` (APAC, 55 tables migrated through `0012` & seeded)
- **KV Namespace (`orbit-prod-kv`)**: `5449346e6ea540f088a36b79d84a789b`
- **R2 Bucket (`orbit-prod-media`)**: Once R2 is enabled in Cloudflare Dashboard → R2 Object Storage, create `orbit-prod-media` and deploy with `ENABLE_R2=true` to switch seamlessly from the `media_blobs` D1 fallback to global zero-egress R2 storage.

## Cost Optimization (1,000–3,000 DAU Globally)
- **Workers Paid (\$5/mo)**: Includes 10M requests/mo; Smart Placement routes compute near D1 while serving static/cached media from 330+ edge PoPs (IN, UAE, KSA, UK, EU, AU, US, CA).
- **D1 + KV**: SQL-side project-scoped bootstrap queries + `?since=` delta sync minimize rows read; 15% observability log sampling prevents log overages.
- **R2**: \$0 egress fees globally for photos, videos, and site documents.

## Local Testing & Docker
```bash
# Typecheck + Unit + Full SQLite/R2/KV Worker runtime + Zero-Demo-Data Hygiene tests (14/14 tests)
npm ci
npm run typecheck
npm test

# Run inside Docker on http://localhost:8787
cd ..
docker compose up -d --build
curl http://localhost:8787/v1/health
cd backend && DOCKER_API_URL=http://127.0.0.1:8787 npx vitest run tests/docker.integration.test.ts
```

## Deploying to Cloudflare Production
```bash
npx cf auth login
npx cf auth whoami
D1_DATABASE_ID=26b00048-0585-4af9-b07d-6d3f2ddd0e36 npm run db:migrate:remote
D1_DATABASE_ID=26b00048-0585-4af9-b07d-6d3f2ddd0e36 npm run seed:apply:remote
npx cf deploy
```
Set secrets via Wrangler (never committed): `npm run secret:gemini` (`GEMINI_API_KEY`), `JWT_SECRET`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, and optional `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`.
