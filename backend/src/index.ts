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

const app = new Hono<HonoAppEnv>()

const DEFAULT_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'capacitor://localhost',
  'ionic://localhost',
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
  if (c.env.APP_ENV === 'production') {
    c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }
})

// Dynamic CORS allowing Capacitor Android/iOS WebViews + configured web domains
app.use(
  '*',
  cors({
    origin: (origin, c) => {
      if (!origin) return '*'
      const extra = String((c.env as WorkerEnv).ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const allowed = new Set([...DEFAULT_ORIGINS, ...extra])
      if (allowed.has(origin) || origin.endsWith('.workers.dev') || origin.endsWith('.pages.dev')) {
        return origin
      }
      return DEFAULT_ORIGINS[0]
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type', 'X-Orbit-Bookmark', 'X-Request-Id', 'Range'],
    exposeHeaders: ['X-Request-Id', 'X-Orbit-Bookmark', 'Content-Range', 'Accept-Ranges'],
    maxAge: 86400,
    credentials: true,
  }),
)

app.get('/', (c) =>
  c.json({
    service: 'orbit-api',
    status: 'ok',
    env: c.env.APP_ENV || 'development',
    version: '1.0.0',
    endpoints: {
      health: '/v1/health',
      demoAccounts: '/v1/auth/demo-accounts',
      requestOtp: 'POST /v1/auth/request-otp',
      verifyOtp: 'POST /v1/auth/verify-otp',
      bootstrap: 'GET /v1/bootstrap',
      tasks: '/v1/tasks',
      issues: '/v1/issues',
      ncrs: '/v1/ncrs',
      materialPasses: '/v1/passes',
      invoices: '/v1/invoices',
      media: '/v1/media',
      chat: '/v1/chat/conversations',
      adminUsers: '/v1/admin/users',
    },
  }),
)

app.route('/v1/health', healthRoutes)
app.route('/v1/auth', authRoutes)
app.route('/v1/admin', adminRoutes)
app.route('/v1/bootstrap', bootstrapRoutes)
app.route('/v1', workRoutes)
app.route('/v1/passes', passesRoutes)
app.route('/v1/invoices', invoicesRoutes)
app.route('/v1/media', mediaRoutes)
app.route('/v1/chat', chatRoutes)
app.route('/v1/sync', syncRoutes)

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
} satisfies ExportedHandler<WorkerEnv>
