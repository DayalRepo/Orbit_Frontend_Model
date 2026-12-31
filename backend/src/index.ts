import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { HonoAppEnv, WorkerEnv } from './types'
import { sha256Hex } from './lib/crypto'
import { healthRoutes } from './routes/health'
import { authRoutes } from './routes/auth'
import { adminRoutes } from './routes/admin'
import { bootstrapRoutes } from './routes/bootstrap'
import { workRoutes } from './routes/work'
import { passesRoutes } from './routes/passes'
import { invoicesRoutes } from './routes/invoices'
import { mediaRoutes } from './routes/media'
import { chatRoutes } from './routes/chat'
import { syncRoutes } from './routes/sync'
import { buildRoutes } from './routes/build'
import { storesRoutes } from './routes/stores'
import { safetyRoutes } from './routes/safety'
import { notificationsRoutes } from './routes/notifications'
import { superAdminRoutes } from './routes/superAdmin'
import { aiRoutes } from './routes/ai'
import { summaryRoutes } from './routes/summary'
import { bumpSyncVersion } from './lib/syncVersion'

const app = new Hono<HonoAppEnv>()

const DEFAULT_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'capacitor://localhost',
  'ionic://localhost',
  'https://orbit-api.orbit-hallmark-prod.workers.dev',
  'https://orbit-api.orbit-prod.workers.dev',
  'https://api.orbitos.app',
  'https://app.orbitos.app',
]

// Security headers & request tracing
app.use('*', async (c, next) => {
  const requestId = c.req.header('cf-ray') || crypto.randomUUID()
  const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || '127.0.0.1'
  c.set('requestId', requestId)
  c.set('ipHash', await sha256Hex(ip))

  await next()

  c.header('X-Request-Id', requestId)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
  if (!c.res.headers.has('Content-Security-Policy')) {
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
  }
  if (c.env.APP_ENV === 'production') {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }

  // Automatically bump company-wide KV sync version after any successful write mutation
  if (
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(c.req.method) &&
    c.res.status >= 200 &&
    c.res.status < 300 &&
    !c.req.path.startsWith('/v1/auth/') &&
    !c.req.path.startsWith('/v1/ai/') &&
    !c.req.path.startsWith('/v1/summary/')
  ) {
    const auth = c.get('auth')
    if (auth?.companyId) {
      await bumpSyncVersion(c.env, auth.companyId)
    }
  }
})

// Strict CORS allowlist for Capacitor Android/iOS WebViews + explicit configured web domains
app.use(
  '*',
  cors({
    origin: (origin, c) => {
      if (!origin) return ''
      const extra = String((c.env as WorkerEnv).ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const allowed = new Set([...DEFAULT_ORIGINS, ...extra])
      return allowed.has(origin) ? origin : ''
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'X-Orbit-Bookmark', 'X-Request-Id', 'Range'],
    exposeHeaders: ['X-Request-Id', 'X-Orbit-Bookmark', 'Content-Range', 'Accept-Ranges', 'ETag'],
    maxAge: 86400,
    credentials: true,
  }),
)

app.get('/', (c) =>
  c.json({
    service: 'orbit-api',
    status: 'ok',
    env: c.env.APP_ENV || 'development',
    version: '1.1.0',
    endpoints: {
      health: '/v1/health',
      demoAccounts: '/v1/auth/demo-accounts',
      requestOtp: 'POST /v1/auth/request-otp',
      verifyOtp: 'POST /v1/auth/verify-otp',
      bootstrap: 'GET /v1/bootstrap',
      tasks: '/v1/tasks',
      issues: '/v1/issues',
      ncrs: '/v1/ncrs',
      build: '/v1/build/*',
      stores: '/v1/stores/*',
      safety: '/v1/safety/*',
      materialPasses: '/v1/passes',
      invoices: '/v1/invoices',
      media: '/v1/media',
      chat: '/v1/chat/conversations',
      notifications: '/v1/notifications/*',
      sync: 'POST /v1/sync/mutations',
      adminUsers: '/v1/admin/users',
      superAdmin: '/v1/super-admin/*',
      aiAsk: 'POST /v1/ai/ask',
      aiStream: 'POST /v1/ai/ask/stream',
      aiSessions: '/v1/ai/sessions',
      summaryDaily: 'GET /v1/summary/daily',
      summaryAiBrief: 'POST /v1/summary/ai-brief',
    },
  }),
)

app.route('/v1/health', healthRoutes)
app.route('/v1/auth', authRoutes)
app.route('/v1/admin', adminRoutes)
app.route('/v1/bootstrap', bootstrapRoutes)
app.route('/v1', workRoutes)
app.route('/v1/build', buildRoutes)
app.route('/v1/stores', storesRoutes)
app.route('/v1/safety', safetyRoutes)
app.route('/v1/passes', passesRoutes)
app.route('/v1/invoices', invoicesRoutes)
app.route('/v1/media', mediaRoutes)
app.route('/v1/chat', chatRoutes)
app.route('/v1/notifications', notificationsRoutes)
app.route('/v1/sync', syncRoutes)
app.route('/v1/super-admin', superAdminRoutes)
app.route('/v1/ai', aiRoutes)
app.route('/v1/summary', summaryRoutes)

app.notFound((c) => c.json({ error: 'Endpoint not found', code: 'NOT_FOUND' }, 404))

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      event: 'unhandled_worker_error',
      requestId: c.get('requestId'),
      path: c.req.path,
      method: c.req.method,
      error: err instanceof Error ? err.message : String(err),
    }),
  )
  return c.json(
    {
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
      requestId: c.get('requestId'),
    },
    500,
  )
})

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: WorkerEnv) {
    // Free Cloudflare Cron Triggers:
    // 1) '0 1 * * *' (01:00 UTC): Prune expired OTP challenges & revoked sessions older than 7 days
    // 2) '30 2 * * *' (02:30 UTC / 08:00 IST): Log daily overdue NCR / rework count for ops observability
    const nowIso = new Date().toISOString()
    if (controller.cron === '0 1 * * *') {
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM otp_challenges WHERE expires_at < ?`).bind(nowIso),
        env.DB.prepare(
          `DELETE FROM sessions WHERE (revoked_at IS NOT NULL OR expires_at < ?) AND updated_at < datetime('now', '-7 days')`,
        ).bind(nowIso),
      ])
    } else {
      const today = nowIso.slice(0, 10)
      const [overdueNcrs, openSafetyHazards] = await Promise.all([
        env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM ncrs WHERE status IN ('open', 'in_rework') AND fix_by < ? AND deleted_at IS NULL`,
        )
          .bind(today)
          .first<{ cnt: number }>(),
        env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM issues WHERE category = 'Safety' AND status != 'resolved' AND deleted_at IS NULL`,
        ).first<{ cnt: number }>(),
      ])
      console.log(
        JSON.stringify({
          event: 'orbit_daily_site_digest',
          cron: controller.cron,
          date: today,
          overdueNcrs: overdueNcrs?.cnt ?? 0,
          openSafetyHazards: openSafetyHazards?.cnt ?? 0,
        }),
      )
    }
  },
} satisfies ExportedHandler<WorkerEnv>
