import { Hono } from 'hono'
import type { HonoAppEnv } from '../types'

export const healthRoutes = new Hono<HonoAppEnv>()

healthRoutes.get('/', async (c) => {
  const checks: Record<string, string> = {
    d1: 'error',
    kv: 'error',
    r2: 'fallback_d1_blobs',
    redis: c.env.REDIS_URL || c.env.REDIS_REST_URL ? 'configured' : 'edge_kv',
  }

  let tableCount = 0
  try {
    const res = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
    ).first<{ cnt: number }>()
    if (res && Number(res.cnt) > 0) {
      checks.d1 = 'ok'
      tableCount = Number(res.cnt)
    }
  } catch {
    checks.d1 = 'error'
  }

  if (c.env.MEDIA) {
    try {
      await c.env.MEDIA.list({ limit: 1 })
      checks.r2 = 'ok'
    } catch {
      checks.r2 = 'error'
    }
  } else if (checks.d1 === 'ok') {
    checks.r2 = 'd1_blob_fallback'
  }

  try {
    await c.env.KV.get('__health__')
    checks.kv = 'ok'
    if (c.env.REDIS_URL) checks.redis = 'ok'
  } catch {
    checks.kv = 'error'
  }

  const healthy = checks.d1 === 'ok' && checks.kv === 'ok' && checks.r2 !== 'error'
  return c.json(
    {
      status: healthy ? 'ok' : 'degraded',
      service: 'orbit-api',
      env: c.env.APP_ENV || 'development',
      timestamp: new Date().toISOString(),
      tables: tableCount,
      storageBackend: c.env.STORAGE_BACKEND || (c.env.MEDIA ? 'cloudflare-r2' : 'cloudflare-d1-blobs'),
      checks,
    },
    healthy ? 200 : 503,
  )
})
