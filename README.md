# Orbit — Construction Execution Platform (Android, iOS, Web + Cloudflare)

Orbit is a production construction execution platform built for site teams, project managers, QC engineers, store keepers, procurement/commercial leads, and executives. It ships for **Android**, **iOS** (Capacitor 9), and **Web** (React 19 + Vite 8 + Tailwind CSS v4 + Three.js), backed by a globally distributed, cost-optimized **Cloudflare Workers + D1 + R2 + KV** backend.

## Architecture Overview

- **Frontend (Android, iOS & Web)**:
  - React 19, TypeScript (strict), Tailwind CSS v4 with calibrated **Apple HIG (SF Pro)** & **Android Material 3 (Roboto)** typography, icon stroke, and Avatar size tokens.
  - **Mobile Number + OTP Auth**: Direct database/admin mobile-number onboarding (`phone_e164`), pluggable SMS provider (MSG91 India DLT + Twilio global), plus seeded demo mobile numbers (`+919000000001`–`+919000000012`) accepting seed OTP `123456` for single-device multi-role QA and Play Store / App Store review.
  - **Core Site Workflows**: Projects, Organizations & Team Onboarding (`/admin`), Tasks, Issues & Delay Issues, First-Class **NCRs** (CAPA, rework rounds, QC verification), **Material / Need / Gate Passes** (full create/edit/delete/void, gate sign-off, PDF print, auto-clearing linked delay holds), **Invoices / Contractor RA Bills** (finance-gated with GST/retention/material recovery), BOQ Site Stores & Procurement, Unified Image/Video/Document Attachments, and WhatsApp-style Chat.
  - **Upgraded 3D Community & Villa Views**: Procedural PBR textures, Community Clubhouse, Swimming Pool, Central Park, Grand Gatehouse, Store Yard, Streetlamps, Day/Golden/Evening lighting, status filters, in-3D villa search with camera fly-to, and an interactive **Per-Villa Floor-by-Floor 3D Cutaway Inspector** on `UnitPage`.
- **Backend (`backend/`) — 100% Cloudflare + Full Local Docker Stack**:
  - **Live Production API**: `https://orbit-api.orbit-hallmark-prod.workers.dev` (Cloudflare Workers with Smart Placement, Workers Logs & Traces across 330+ edge PoPs for low latency in India, UAE, Saudi Arabia, UK, Europe, Australia, USA, and Canada).
  - **Cloudflare D1** (`orbit-prod-db`, ID `26b00048-0585-4af9-b07d-6d3f2ddd0e36`) with 7 normalized, constraint-hardened SQL migrations (`backend/migrations/0001..0007`) and 50 tables seeded in production.
  - **Cloudflare KV** (`orbit-prod-kv`, ID `5449346e6ea540f088a36b79d84a789b`) for OTP rate limiting, cooldowns, and edge cache.
  - **Cloudflare R2 + D1 Blob Fallback**: Ready for Cloudflare R2 (\$0 egress globally); seamlessly falls back to `media_blobs` in D1 until R2 is toggled on in the Cloudflare Dashboard.
  - **Local Docker Stack (`docker-compose.yml`)**: Runs `orbit-cloudflare-api` (`:8787`, D1 SQLite + persistent R2 volume), `orbit-redis` (`redis:7.4-alpine` on `:6380` backing live KV/rate-limiting), and `orbit-postgres` (`pgvector/pg18` on `:5433`).

## Demo Mobile Numbers (Seed OTP: `123456`)

| Role | Name | Demo Mobile (E.164) |
|---|---|---|
| Executive Director | Arvind Rao | `+919000000001` |
| Project Manager (Palm Meadows) | Vikram Goud | `+919000000002` |
| Site Engineer (Villas 101–180) | Mahesh Chowdary | `+919000000003` |
| QC Engineer (Palm Meadows) | Anitha Reddy | `+919000000004` |
| Stores In-charge (Palm Meadows) | Naresh Kumar | `+919000000005` |
| Head of Purchase | Sneha Iyer | `+919000000006` |
| Commercial / Bills Manager | Priya Menon | `+919000000007` |
| Safety Officer | Meena Joshi | `+919000000008` |
| Contractor (Sri Balaji) | Venkat Naidu | `+919000000009` |

## Quick Start

### 1. Run Backend in Docker (Recommended First)
```bash
docker compose up -d --build
# Verify health & endpoint index:
curl http://localhost:8787/
curl http://localhost:8787/v1/health
```

Run live integration tests against the running Docker container:
```bash
cd backend
DOCKER_API_URL=http://127.0.0.1:8787 npx vitest run tests/docker.integration.test.ts
```

### 2. Run Frontend Locally
```bash
npm ci
npm test
npm run dev
# Preview iOS or Android typography & chrome in desktop browser:
# http://localhost:5173/?platform=ios
# http://localhost:5173/?platform=android
```

### 3. Deploy Backend to Cloudflare Production
See [backend/README.md](backend/README.md) for `cf auth login`, D1 remote migrations, R2 media upload, Worker secrets (`JWT_SECRET`, MSG91/Twilio keys), and `cf deploy`.

### 4. Mobile Builds (Android & iOS)
See [MOBILE.md](MOBILE.md) for local Android Gradle builds, ADB device installation, and automated GitHub Actions CI/CD for Android APK/AAB and iOS Simulator/IPA.
