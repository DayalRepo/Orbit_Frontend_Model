import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { normalizePhoneE164, randomToken, sha256Hex, signJwt } from '../lib/crypto'
import { OtpError, sendOtpChallenge, verifyOtpChallenge } from '../lib/otp'
import { getJwtSecret, loadAuthUser, requireAuth } from '../middleware/auth'
import { writeAuditLog } from '../lib/audit'
import { ACTIVE_SITE_ROLES, isRoleActive } from '../lib/roles'

export const authRoutes = new Hono<HonoAppEnv>()

const requestOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  turnstileToken: z.string().max(2048).optional(),
})

const verifyOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  challengeId: z.string().optional(),
  devicePlatform: z.enum(['android', 'ios', 'web']).optional(),
  deviceName: z.string().max(120).optional(),
})

const refreshSchema = z.object({
  refreshToken: z.string().min(20),
})

const ACCESS_TTL_SECONDS = 3600 // 1 hour
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days

authRoutes.post('/request-otp', async (c) => {
  const parsed = requestOtpSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Enter a valid mobile number with country code.', code: 'INVALID_PHONE' }, 400)
  }

  const phoneE164 = normalizePhoneE164(parsed.data.phone)
  if (!phoneE164) {
    return c.json({ error: 'Use a valid E.164 mobile number (e.g. +919000000001).', code: 'INVALID_PHONE' }, 400)
  }

  // Optional free Cloudflare Turnstile bot protection for web OTP requests when configured
  if (c.env.TURNSTILE_SECRET_KEY && parsed.data.turnstileToken) {
    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: c.env.TURNSTILE_SECRET_KEY,
        response: parsed.data.turnstileToken,
        remoteip: c.req.header('cf-connecting-ip') || '',
      }),
    }).catch(() => null)
    const verifyJson = verifyRes ? ((await verifyRes.json().catch(() => null)) as { success?: boolean } | null) : null
    if (!verifyJson?.success) {
      return c.json({ error: 'Bot verification failed. Please retry.', code: 'TURNSTILE_FAILED' }, 403)
    }
  }

  // Direct DB onboarding: only pre-registered active mobile numbers can sign in
  const user = await c.env.DB.prepare(
    `SELECT id, name, role, is_demo_account FROM users
     WHERE phone_e164 = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`,
  )
    .bind(phoneE164)
    .first<{ id: string; name: string; role: string; is_demo_account: number }>()

  if (!user) {
    return c.json(
      {
        error: 'This mobile number is not onboarded yet. Ask your project admin to add your number.',
        code: 'NUMBER_NOT_REGISTERED',
      },
      403,
    )
  }

  if (!isRoleActive(user.role)) {
    return c.json(
      {
        error: 'This role is scheduled for Phase 2 rollout and is currently paused. Contact your Orbit administrator.',
        code: 'ROLE_DEFERRED',
      },
      403,
    )
  }

  try {
    const dispatch = await sendOtpChallenge(
      c.env,
      phoneE164,
      user.is_demo_account === 1,
      c.get('ipHash'),
    )
    return c.json({
      ok: true,
      phoneE164,
      challengeId: dispatch.challengeId,
      expiresInSeconds: dispatch.expiresInSeconds,
      provider: dispatch.provider,
      isDemoAccount: user.is_demo_account === 1,
    })
  } catch (err) {
    if (err instanceof OtpError) {
      return c.json({ error: err.message, code: err.code }, err.status as 400 | 429 | 502)
    }
    throw err
  }
})

authRoutes.post('/verify-otp', async (c) => {
  const parsed = verifyOtpSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Enter a valid mobile number and 6-digit OTP.', code: 'INVALID_INPUT' }, 400)
  }

  const phoneE164 = normalizePhoneE164(parsed.data.phone)
  if (!phoneE164) {
    return c.json({ error: 'Invalid mobile number format.', code: 'INVALID_PHONE' }, 400)
  }

  const userRow = await c.env.DB.prepare(
    `SELECT id, role, is_demo_account FROM users
     WHERE phone_e164 = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`,
  )
    .bind(phoneE164)
    .first<{ id: string; role: string; is_demo_account: number }>()

  if (!userRow) {
    return c.json({ error: 'Account not found or inactive.', code: 'NUMBER_NOT_REGISTERED' }, 403)
  }

  try {
    const valid = await verifyOtpChallenge(
      c.env,
      phoneE164,
      parsed.data.otp,
      userRow.is_demo_account === 1,
      parsed.data.challengeId,
    )
    if (!valid) {
      return c.json({ error: 'Incorrect OTP. Please check and try again.', code: 'OTP_INVALID' }, 401)
    }
  } catch (err) {
    if (err instanceof OtpError) {
      return c.json({ error: err.message, code: err.code }, err.status as 400 | 429)
    }
    throw err
  }

  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, '')}`
  const refreshToken = randomToken(40)
  const refreshHash = await sha256Hex(refreshToken)
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000).toISOString()

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_platform, device_name, ip_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      sessionId,
      userRow.id,
      refreshHash,
      parsed.data.devicePlatform || 'web',
      parsed.data.deviceName || null,
      c.get('ipHash'),
      expiresAt,
    ),
    c.env.DB.prepare(
      `UPDATE users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
    ).bind(userRow.id),
  ])

  const accessToken = await signJwt(
    { sub: userRow.id, sid: sessionId, role: userRow.role },
    getJwtSecret(c.env),
    ACCESS_TTL_SECONDS,
  )

  const user = await loadAuthUser(c.env.DB, userRow.id)
  await writeAuditLog(c.env.DB, {
    actorId: userRow.id,
    action: 'auth.login',
    entityKind: 'session',
    entityId: sessionId,
    ipHash: c.get('ipHash'),
  })

  return c.json({
    accessToken,
    refreshToken,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    user,
  })
})

authRoutes.post('/refresh', async (c) => {
  const parsed = refreshSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Refresh token is required.', code: 'INVALID_INPUT' }, 400)
  }

  const hash = await sha256Hex(parsed.data.refreshToken)
  const session = await c.env.DB.prepare(
    `SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? LIMIT 1`,
  )
    .bind(hash)
    .first<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>()

  if (!session || session.revoked_at || new Date(session.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' }, 401)
  }

  const user = await loadAuthUser(c.env.DB, session.user_id)
  if (!user) {
    return c.json({ error: 'Account inactive.', code: 'USER_INACTIVE' }, 401)
  }

  // Rotate refresh token on every refresh
  const nextRefresh = randomToken(40)
  const nextHash = await sha256Hex(nextRefresh)
  const nextExpires = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000).toISOString()

  await c.env.DB.prepare(
    `UPDATE sessions SET refresh_token_hash = ?, expires_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(nextHash, nextExpires, session.id)
    .run()

  const accessToken = await signJwt(
    { sub: user.id, sid: session.id, role: user.role },
    getJwtSecret(c.env),
    ACCESS_TTL_SECONDS,
  )

  return c.json({
    accessToken,
    refreshToken: nextRefresh,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    user,
  })
})

authRoutes.post('/logout', requireAuth, async (c) => {
  const user = c.get('auth')
  const currentSid = c.get('sessionId')
  const body = (await c.req.json().catch(() => ({}))) as { refreshToken?: string }

  // Always revoke the active JWT session ID even when refreshToken is omitted
  if (currentSid) {
    await c.env.DB.prepare(
      `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND user_id = ?`,
    )
      .bind(currentSid, user.id)
      .run()
    await c.env.KV.put(`revoked:sid:${currentSid}`, '1', { expirationTtl: ACCESS_TTL_SECONDS + 60 })
  }

  if (body.refreshToken) {
    const hash = await sha256Hex(body.refreshToken)
    const row = await c.env.DB.prepare(`SELECT id FROM sessions WHERE refresh_token_hash = ? AND user_id = ?`)
      .bind(hash, user.id)
      .first<{ id: string }>()
    if (row && row.id !== currentSid) {
      await c.env.DB.prepare(
        `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
      )
        .bind(row.id)
        .run()
      await c.env.KV.put(`revoked:sid:${row.id}`, '1', { expirationTtl: ACCESS_TTL_SECONDS + 60 })
    }
  }

  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: 'auth.logout',
    entityKind: 'user',
    entityId: user.id,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true })
})

authRoutes.get('/me', requireAuth, (c) => {
  return c.json({ user: c.get('auth') })
})

// Public endpoint listing active Phase 1 demo test accounts ONLY when ALLOW_DEMO_OTP is enabled (never exposes real users)
authRoutes.get('/demo-accounts', async (c) => {
  if (c.env.ALLOW_DEMO_OTP === 'false') {
    return c.json({ enabled: false, accounts: [] })
  }
  const cfCache =
    typeof caches !== 'undefined' && 'default' in caches
      ? (caches as unknown as { default: Cache }).default
      : null
  const cacheReq = new Request(c.req.url, { method: 'GET' })
  if (cfCache) {
    const cached = await cfCache.match(cacheReq)
    if (cached) return cached
  }

  const placeholders = ACTIVE_SITE_ROLES.map(() => '?').join(', ')
  const rows = await c.env.DB.prepare(
    `SELECT id, name, title, role, department, phone_e164, units_label
     FROM users
     WHERE is_demo_account = 1 AND is_active = 1 AND deleted_at IS NULL
       AND role IN (${placeholders})
     ORDER BY phone_e164 ASC`,
  )
    .bind(...ACTIVE_SITE_ROLES)
    .all()

  const payload = {
    enabled: true,
    seedOtpHint: c.env.DEMO_OTP_CODE || '123456',
    activeRoles: ACTIVE_SITE_ROLES,
    accounts: rows.results,
  }
  const resp = c.json(payload)
  resp.headers.set('Cache-Control', 'public, max-age=60')
  if (cfCache) {
    c.executionCtx?.waitUntil(cfCache.put(cacheReq, resp.clone()))
  }
  return resp
})
