import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'orbit-api',
    compatibilityDate: '2026-12-23',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/index.ts',
    placement: { mode: 'smart' },
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1 },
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
      APP_ENV: bindings.text(process.env.APP_ENV || 'production'),
      ALLOW_DEMO_OTP: bindings.text(process.env.ALLOW_DEMO_OTP || 'true'),
      DEMO_OTP_CODE: bindings.text('123456'),
      SMS_PROVIDER: bindings.text('demo'),
    },
  },
})
