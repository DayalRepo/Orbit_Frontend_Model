# Orbit — Construction Execution Platform (Android, iOS, Web + Cloudflare)

Orbit is a production construction execution platform built for site engineers, project managers, QC engineers, store keepers, procurement/commercial leads, safety officers, surveyors, contractors, consultants, and executives. It ships for **Android**, **iOS** (Capacitor 9), and **Web** (React 19 + Vite 8 + Tailwind CSS v4 + Three.js), backed 100% by a globally distributed, cost-optimized **Cloudflare Workers + D1 + R2 + KV** backend (zero AWS/EC2 dependencies).

## Architecture Overview

- **Frontend (Android, iOS & Web)**:
  - React 19, strict TypeScript (`tsc -b`), Tailwind CSS v4 with calibrated **Apple HIG (SF Pro)** & **Android Material 3 (Roboto)** typography, WCAG AA light/dark contrast, `44px` iOS / `48dp` Android touch targets, and complete portrait/avatar support for all 41 team members.
  - **Mobile Number + OTP Auth**: Direct database/admin mobile-number onboarding (`phone_e164`), pluggable SMS provider (MSG91 India DLT + Twilio global), plus seeded demo mobile numbers (`+919000000001`–`+919000000012`) accepting seed OTP `123456` for single-device multi-role QA and Play Store / App Store review.
  - **12-Role Workflows & Offline-First Sync**: Projects, Organizations & Team Onboarding (`/admin`), Tasks, Issues & Delay Issues (cause, days, linked Need Pass), **NCRs** (CAPA, interactive rework/QC verification rounds, bidirectional inspection sync), **Material / Need / Gate Passes** (create/edit/void/delete, BOQ autocomplete, gate sign-off, PDF/HTML print, auto-clearing linked delay holds), **Invoices / Contractor RA Bills** (finance-gated with GST/retention/material recovery, PO & reconciliation links, rework resubmission), RFIs (edit/delete/attachments), DPRs, BOQ Site Stores & Procurement, Unified R2-backed Image/Video/Document Attachments, and WhatsApp-style Chat (`@mention` picker, camera R2 upload, server-ID reconciliation).
  - **Photorealistic 3D Community, Villa & Unit Views**: 512px procedural PBR textures + bump maps (`asphalt`, `grass`, `plaster`, `paver`, `water`, `timber`, `solar`), gradient Sky Dome + procedural `PMREMGenerator` IBL reflections + `ACESFilmicToneMapping` + exponential Fog + 4 live climate presets (`Day`, `Golden`, `Evening`, `Overcast`) updated in place without recreating WebGL, grounded terrain plinth + curbs + perimeter wall + palm trees + evening streetlamp glow halos, distinct 3BHK/4BHK villas, and an interactive **Per-Villa / Tower-Floor 3D Cutaway Inspector** with two-finger pinch-zoom/pan and WebGL context recovery.
- **Backend (`backend/`) — 100% Cloudflare + Local Docker Stack**:
  - **Live Production API**: `https://orbit-api.orbit-hallmark-prod.workers.dev` (Cloudflare Workers with Smart Placement, sampled Workers Logs & Traces across 330+ edge PoPs for low latency in India, UAE, Saudi Arabia, UK, Europe, Australia, USA, and Canada).
  - **Cloudflare D1** (`orbit-prod-db`, ID `26b00048-0585-4af9-b07d-6d3f2ddd0e36`) with 8 normalized, security-hardened SQL migrations (`backend/migrations/0001..0008`), composite indexes, `updated_at` triggers, and 50 tables seeded in production.
  - **Cloudflare KV** (`orbit-prod-kv`, ID `5449346e6ea540f088a36b79d84a789b`) for OTP rate limiting, cooldowns, session revocation, and edge cache.
  - **Cloudflare R2 + D1 Blob Fallback**: Zero-egress R2 storage (`ENABLE_R2=true` once enabled in Cloudflare Dashboard) with seamless `media_blobs` D1 fallback and SVG-XSS blocking.
  - **Local Docker Stack (`docker-compose.yml`)**: Runs `orbit-cloudflare-api` (`:8787`, D1 SQLite + persistent R2 volume) and `orbit-redis` (`redis:7.4-alpine` on `:6380`).

## Demo Mobile Numbers (Seed OTP: `123456`)

| Role | Name | Demo Mobile (E.164) |
|---|---|---|
| Executive Director | Arvind Rao | `+919000000001` |
| Project Manager (Palm Meadows) | Vikram Goud | `+919000000002` |
| Site Engineer (Villas 101–180) | Mahesh Chowdary | `+919000000003` |
| QC Engineer (Palm Meadows) | Anitha Reddy | `+919000000004` |
| Stores In-charge (Palm Meadows) | Naresh Kumar | `+919000000005` |
| Head of Purchase (Procurement) | Sneha Iyer | `+919000000006` |
| Commercial / Bills Manager | Priya Menon | `+919000000007` |
| Safety Officer | Meena Joshi | `+919000000008` |
| Contractor (Sri Balaji) | Venkat Naidu | `+919000000009` |
| Package Manager | Karthik Rao | `+919000000010` |
| Consultant | Ravi Shankar | `+919000000011` |
| Surveyor | Farida Begum | `+919000000012` |

## Quick Start

### 1. Run Backend in Docker (Verify Locally First)
```bash
docker compose up -d --build
curl http://localhost:8787/v1/health
cd backend && DOCKER_API_URL=http://127.0.0.1:8787 npx vitest run tests/docker.integration.test.ts
```

### 2. Run Frontend Locally
```bash
npm ci
npx tsc -b && npm test && npm run dev
# Preview iOS or Android styling in desktop Chrome:
# http://localhost:5173/?platform=ios
# http://localhost:5173/?platform=android
```

### 3. Deploy Backend to Cloudflare Production
See [backend/README.md](backend/README.md) for D1 migrations (`0001..0008`), full seed generation, R2 activation, Worker secrets, and `cf deploy`.

### 4. Mobile Builds (Android & iOS)
See [MOBILE.md](MOBILE.md) for Android Gradle 9 builds (`lintDebug`, `testDebugUnitTest`, `assembleDebug`, `assembleRelease`, `bundleRelease`), ADB device installation, iOS Xcode validation, and GitHub Actions CI/CD.
