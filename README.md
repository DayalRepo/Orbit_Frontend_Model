# Orbit — Construction Execution Platform (Android, iOS, Web + Cloudflare)

Orbit is a production construction execution platform built for site engineers, project managers, QC engineers, store keepers, procurement/commercial leads, safety officers, surveyors, contractors, consultants, and executives. It ships for **Android**, **iOS** (Capacitor 9), and **Web** (React 19 + Vite 8 + Tailwind CSS v4 + Three.js), backed 100% by a globally distributed, cost-optimized **Cloudflare Workers + D1 + R2 + KV** backend (zero AWS/EC2 dependencies).

## Architecture Overview

- **Frontend (Android, iOS & Web)**:
  - React 19, strict TypeScript (`tsc -b`), Tailwind CSS v4 with calibrated **Apple HIG (SF Pro)** & **Android Material 3 (Roboto)** typography, WCAG AA light/dark contrast, `44px` iOS / `48dp` Android touch targets, and complete portrait/avatar support for all 41 team members.
  - **Mobile Number + OTP Auth**: Direct database/admin mobile-number onboarding (`phone_e164`) with strict 10-digit mobile + 6-digit OTP inputs, pluggable SMS provider (MSG91 India DLT + Twilio global), plus database-driven test accounts (when `ALLOW_DEMO_OTP=true`) for multi-role QA. Zero local/demo/mock data is bundled into `src/` or the mobile APK/IPA.
  - **Orbit AI (Low-Latency SSE Streaming + Medium Thinking Effort + Sessions)**: Real-time streaming (`POST /v1/ai/ask/stream`) powered by `gemini-3.1-flash-lite` (`2.9s–4.7s`, ≈ ₹0.03/query) with Tier-0 ₹0 greeting fast-path, Tier-1 KV response caching, multi-turn `ai_sessions` + 6-turn sliding context window, `Medium`/`Fast` thinking effort toggle, 3-layer RBAC + cross-org/secret/IP security shield, and a hard ₹850 budget cap.
  - **100% Backend-Driven Orbit Summary Across All 7 Active Roles + Project Overview**: Live KV-cached `GET /v1/summary/daily` + on-demand `POST /v1/summary/ai-brief` mounted across Executive, Project Lead, Project Manager, Site Engineer, QA/QC, Safety Officer, Store In-charge, and Project Overview.
  - **Single-Owner Native Android & iOS Keyboard, Status Bar & Icon Architecture**: Android `MainActivity.java` single-owner `DecorView` edge-to-edge IME handler + `OrbitSystemChromePlugin` (synchronizing Light `#F7F6F3` and Dark `#131312` status/nav bar backgrounds & icon contrast on Android 10–16+), iOS `KeyboardPlugin` `ResizeNative` + `autoBackdropColor: 'dom'` + `contentInsetAdjustmentBehavior = .never`, unified `src/platform/keyboard.ts` leaving 0px dead gap across Auth, Ask AI, Chat, Forms, and Sheets, plus properly scaled Android Adaptive (`108dp` safe zone) & iOS `1024×1024` opaque icons (`scripts/generate-app-icons.ps1`).
  - **12-Role Workflows & Offline-First Sync**: Projects, Organizations & Team Onboarding (`/admin`), Tasks, Issues & Delay Issues (cause, days, linked Need Pass), **NCRs** (CAPA, interactive rework/QC verification rounds, bidirectional inspection sync), **Material / Need / Gate Passes** (create/edit/void/delete, BOQ autocomplete, gate sign-off, PDF/HTML print, auto-clearing linked delay holds), **Invoices / Contractor RA Bills** (finance-gated with GST/retention/material recovery, PO & reconciliation links, rework resubmission), RFIs (edit/delete/attachments), DPRs, BOQ Site Stores & Procurement, Unified R2-backed Image/Video/Document Attachments, and WhatsApp-style Chat (`@mention` picker, camera R2 upload, server-ID reconciliation).
  - **Photorealistic 3D Community, Villa & Unit Views**: 512px procedural PBR textures + bump maps (`asphalt`, `grass`, `plaster`, `paver`, `water`, `timber`, `solar`), gradient Sky Dome + procedural `PMREMGenerator` IBL reflections + `ACESFilmicToneMapping` + exponential Fog + 4 live climate presets (`Day`, `Golden`, `Evening`, `Overcast`) updated in place without recreating WebGL, grounded terrain plinth + curbs + perimeter wall + palm trees + evening streetlamp glow halos, distinct 3BHK/4BHK villas, and an interactive **Per-Villa / Tower-Floor 3D Cutaway Inspector** with two-finger pinch-zoom/pan and WebGL context recovery.
- **Backend (`backend/`) — 100% Cloudflare + Local Docker Stack**:
  - **Live Production API**: `https://orbit-api.orbit-hallmark-prod.workers.dev` (Cloudflare Workers with Smart Placement, sampled Workers Logs & Traces across 330+ edge PoPs for low latency in India, UAE, Saudi Arabia, UK, Europe, Australia, USA, and Canada).
  - **Cloudflare D1** (`orbit-prod-db`, ID `26b00048-0585-4af9-b07d-6d3f2ddd0e36`) with 12 normalized, security-hardened SQL migrations (`backend/migrations/0001..0012`), composite PKs & indexes, `updated_at` triggers, and 55 tables seeded in production.
  - **Cloudflare KV** (`orbit-prod-kv`, ID `5449346e6ea540f088a36b79d84a789b`) for OTP rate limiting, cooldowns, session revocation, and edge cache.
  - **Cloudflare R2 + D1 Blob Fallback**: Zero-egress R2 storage (`ENABLE_R2=true` once enabled in Cloudflare Dashboard) with seamless `media_blobs` D1 fallback and SVG-XSS blocking.
  - **Local Docker Stack (`docker-compose.yml`)**: Runs `orbit-cloudflare-api` (`:8787`, D1 SQLite + persistent R2 volume) and `orbit-redis` (`redis:7.4-alpine` on `:6380`).

## Demo Mobile Numbers (Seed OTP: `123456`)

| Role | Name | Demo Mobile (E.164) |
|---|---|---|
| Super Admin (Multi-Tenant Platform) | Orbit Platform Admin | `+919000000000` |
| Executive Director | Arvind Rao | `+919000000001` |
| Project Lead (All Projects) | Suresh Varma | `+919000000050` |
| Project Manager (Palm Meadows) | Vikram Goud | `+919000000002` |
| Site Engineer (Villas 101–180) | Mahesh Chowdary | `+919000000003` |
| Quality Manager (QA/QC) | Anitha Reddy | `+919000000004` |
| Store In-charge (Palm Meadows) | Naresh Kumar | `+919000000005` |
| Safety Officer | Meena Joshi | `+919000000008` |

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
See [backend/README.md](backend/README.md) for D1 migrations (`0001..0012`), full seed generation, R2 activation, Worker secrets, and `cf deploy`.

### 4. Mobile Builds (Android & iOS)
See [MOBILE.md](MOBILE.md) for Android Gradle 9 builds (`lintDebug`, `testDebugUnitTest`, `assembleDebug`, `assembleRelease`, `bundleRelease`), ADB device installation, iOS Xcode validation, and GitHub Actions CI/CD.
