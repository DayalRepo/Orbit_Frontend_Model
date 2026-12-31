import { bindings, defineConfig, triggers } from 'cf/config'

const enableR2 = process.env.ENABLE_R2 === 'true'

export default defineConfig({
  worker: {
    name: 'orbit-api',
    compatibilityDate: '2026-12-27',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/index.ts',
    placement: { mode: 'smart' },
    triggers: [
      triggers.scheduled({ schedule: '0 1 * * *' }),
      triggers.scheduled({ schedule: '30 2 * * *' }),
    ],
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 0.15 },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({
        id: process.env.D1_DATABASE_ID || '26b00048-0585-4af9-b07d-6d3f2ddd0e36',
        name: 'orbit-prod-db',
      }),
      KV: bindings.kv({
        id: process.env.KV_NAMESPACE_ID || '5449346e6ea540f088a36b79d84a789b',
      }),
      ...(enableR2
        ? {
            MEDIA: bindings.r2({
              name: process.env.R2_BUCKET_NAME || 'orbit-prod-media',
            }),
          }
        : {}),
      APP_ENV: bindings.text(process.env.APP_ENV || 'production'),
      ALLOWED_ORIGINS: bindings.text(
        process.env.ALLOWED_ORIGINS ||
          'https://orbit-api.orbit-prod.workers.dev,https://orbit-api.orbit-hallmark-prod.workers.dev,https://api.orbitos.app,https://app.orbitos.app,https://orbit-frontend-model.vercel.app',
      ),
      ALLOW_DEMO_OTP: bindings.text(process.env.ALLOW_DEMO_OTP || 'true'),
      DEMO_OTP_CODE: bindings.text('123456'),
      SMS_PROVIDER: bindings.text(process.env.SMS_PROVIDER || 'demo'),
      TURNSTILE_SECRET_KEY: bindings.text(process.env.TURNSTILE_SECRET_KEY || ''),
      // GEMINI_API_KEY is stored ONLY as an encrypted Cloudflare Worker Secret (`npx wrangler secret put GEMINI_API_KEY --name orbit-api`), NEVER here.
      GEMINI_MODEL: bindings.text(process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite'),
      AI_GATEWAY_URL: bindings.text(process.env.AI_GATEWAY_URL || ''),
      AI_GLOBAL_BUDGET_INR: bindings.text(process.env.AI_GLOBAL_BUDGET_INR || '850'),
      AI_USER_DAILY_LIMIT: bindings.text(process.env.AI_USER_DAILY_LIMIT || '40'),
    },
  },
})
