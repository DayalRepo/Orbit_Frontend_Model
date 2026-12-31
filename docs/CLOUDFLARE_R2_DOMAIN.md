# Orbit — Cloudflare R2, Custom Domain & Secure Gemini Secret Guide

## 1. Set Your Gemini API Key Securely (Zero Exposure)

Never place `GEMINI_API_KEY` inside `cloudflare.config.ts`, `src/`, or any committed `.env` file. Set it directly as an encrypted Cloudflare Worker Secret:

```powershell
cd backend
npx wrangler secret put GEMINI_API_KEY --name orbit-api
# Or simply: npm run secret:gemini
```

### Budget & Security Protections Built In
- **Default Model**: `gemini-3.1-flash-lite` via SSE `streamGenerateContent?alt=sse` with native `thinkingConfig: { thinkingLevel: "MEDIUM" | "LOW" }` (**2.9s–4.7s** live response, ≈ **₹0.025–₹0.035 per uncached query**, ~25,900 queries per ₹900).
- **Tier-0 Greeting Fast-Path**: Short greetings (`hi`, `hello`, `thanks`) return in `< 1s` at **₹0.00** with zero LLM tokens spent.
- **₹900 Balance Protection**:
  - Global hard safety ceiling: `AI_GLOBAL_BUDGET_INR = 850` (auto-pauses before hitting ₹900).
  - Per-organization monthly INR budget cap editable from the **Super-Admin Console**.
  - Per-user throttle: max **10 req/min** & **40 uncached queries/day**.
  - **Cloudflare KV Response Cache** (`15 min`, auto-invalidated by `sync_ver`): repeat questions cost **₹0**.
- **Optional Free Cloudflare AI Gateway**: Create a free AI Gateway in Cloudflare Dashboard → AI → AI Gateway, then set `AI_GATEWAY_URL` in `backend/cloudflare.config.ts` (e.g. `https://gateway.ai.cloudflare.com/v1/<ACCOUNT_ID>/<GATEWAY_NAME>/google-ai-studio`) for free analytics, rate limits, and edge caching.
- **3-Layer Multi-Tenant & Zero-Leak Security**:
  1. SQL queries strictly bind `company_id = auth.companyId` and `project_id IN (assignedProjects)`.
  2. Pre-LLM inspector blocks cross-org questions, unassigned project probes, prompt injections, and secret/IP/code extraction at **₹0 cost**.
  3. Post-LLM redactor strips any key/JWT/IP/SQL/URL pattern before returning responses.

---

## 2. Activate Cloudflare R2 (`orbit-prod-media`)

Until R2 is toggled on in Cloudflare Dashboard, Orbit automatically stores & serves uploaded media via D1 `media_blobs` + Workers Cache API with zero downtime.

1. Open **Cloudflare Dashboard → R2 Object Storage** and click **Activate / Enable R2** (includes **10 GB/month free**, 1M Class A ops, 10M Class B ops, and **\$0 egress fees**).
2. Run the single activation command:
   ```powershell
   cd backend
   npm run r2:activate
   ```
   This creates `orbit-prod-media`, uploads all `public/*` assets, and redeploys `orbit-api` with `ENABLE_R2=true`.

---

## 3. Attach a Custom Domain (`api.orbitos.app`) or Rename `workers.dev` Subdomain

Currently the live Worker is deployed at `https://orbit-api.orbit-hallmark-prod.workers.dev`.

### Option A — Custom Domain (Recommended for Play Store & App Store)
1. Add your domain (e.g. `orbitos.app`) in **Cloudflare Dashboard → Websites → Add a site**.
2. Go to **Workers & Pages → orbit-api → Settings → Domains & Routes → Add → Custom Domain** and enter `api.orbitos.app`.
3. Update `DEFAULT_PROD_API` in [src/services/env.ts](file:///c:/Users/deena/OneDrive/Desktop/orbit-design-main/src/services/env.ts) to `https://api.orbitos.app` (CORS in `backend/src/index.ts` and `backend/cloudflare.config.ts` already allows `https://api.orbitos.app`).
4. Rebuild web + mobile bundles (`npm run build; npx cap sync android; npx cap copy ios`).

### Option B — Rename `workers.dev` Subdomain
1. In **Cloudflare Dashboard → Workers & Pages → Overview → Change subdomain**, rename `orbit-hallmark-prod` → `orbit-prod`.
2. Update `DEFAULT_PROD_API` in [src/services/env.ts](file:///c:/Users/deena/OneDrive/Desktop/orbit-design-main/src/services/env.ts) to `https://orbit-api.orbit-prod.workers.dev`.
