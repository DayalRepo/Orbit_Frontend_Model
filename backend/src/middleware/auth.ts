import type { Context, Next } from 'hono'
import type { AuthUser, HonoAppEnv, RoleKey } from '../types'
import { verifyJwt } from '../lib/crypto'
import { canSeeFinance } from '../lib/scope'

export function getJwtSecret(env: HonoAppEnv['Bindings']): string {
  if (env.JWT_SECRET && env.JWT_SECRET.length >= 16) {
    return env.JWT_SECRET
  }
  if (env.APP_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured as a Cloudflare Worker secret in production')
  }
  return 'orbit-local-docker-dev-jwt-secret-change-in-prod'
}

export async function loadAuthUser(db: D1Database, userId: string): Promise<AuthUser | null> {
  const row = await db
    .prepare(
      `SELECT id, company_id, org_id, name, initials, title, role, department,
              phone_e164, email, units_label, avatar_key, avatar_url, is_demo_account
       FROM users
       WHERE id = ? AND is_active = 1 AND deleted_at IS NULL
       LIMIT 1`,
    )
    .bind(userId)
    .first<{
      id: string
      company_id: string
      org_id: string | null
      name: string
      initials: string
      title: string
      role: RoleKey
      department: string
      phone_e164: string
      email: string | null
      units_label: string | null
      avatar_key: string | null
      avatar_url: string | null
      is_demo_account: number
    }>()

  if (!row) return null

  const [companyRow, companyProjects, assignments] = await Promise.all([
    db.prepare(`SELECT name FROM companies WHERE id = ? LIMIT 1`).bind(row.company_id).first<{ name: string }>(),
    db
      .prepare(`SELECT id FROM projects WHERE company_id = ? AND deleted_at IS NULL`)
      .bind(row.company_id)
      .all<{ id: string }>(),
    db
      .prepare(`SELECT project_id, tower_ids_json FROM user_project_assignments WHERE user_id = ?`)
      .bind(userId)
      .all<{ project_id: string; tower_ids_json: string | null }>(),
  ])

  const companyProjectIds = companyProjects.results.map((p) => p.id)
  const companyProjectSet = new Set(companyProjectIds)
  const projectIds: string[] = []
  const towerIds: string[] = []
  for (const a of assignments.results) {
    // Only honor assignments to projects owned by the user's own organization
    if (!companyProjectSet.has(a.project_id)) continue
    projectIds.push(a.project_id)
    if (a.tower_ids_json) {
      try {
        const parsed = JSON.parse(a.tower_ids_json) as string[]
        for (const t of parsed) towerIds.push(t)
      } catch {
        /* ignore malformed tower list */
      }
    }
  }

  return {
    id: row.id,
    companyId: row.company_id,
    companyName: companyRow?.name,
    orgId: row.org_id,
    name: row.name,
    initials: row.initials,
    title: row.title,
    role: row.role,
    department: row.department,
    phoneE164: row.phone_e164,
    email: row.email,
    unitsLabel: row.units_label,
    avatarKey: row.avatar_key,
    avatarUrl: row.avatar_url ?? null,
    isDemoAccount: row.is_demo_account === 1,
    projectIds,
    companyProjectIds,
    towerIds,
    canSeeFinance: canSeeFinance(row.role),
  }
}

export async function requireAuth(c: Context<HonoAppEnv>, next: Next): Promise<Response | void> {
  const header = c.req.header('Authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) {
    return c.json({ error: 'Authentication required', code: 'UNAUTHORIZED' }, 401)
  }

  const secret = getJwtSecret(c.env)
  const payload = await verifyJwt(token, secret)
  if (!payload) {
    return c.json({ error: 'Invalid or expired access token', code: 'TOKEN_INVALID' }, 401)
  }

  const revoked = await c.env.KV.get(`revoked:sid:${payload.sid}`)
  if (revoked) {
    return c.json({ error: 'Session has been revoked', code: 'SESSION_REVOKED' }, 401)
  }

  const user = await loadAuthUser(c.env.DB, payload.sub)
  if (!user) {
    return c.json({ error: 'User account is inactive or removed', code: 'USER_INACTIVE' }, 401)
  }

  c.set('auth', user)
  c.set('sessionId', payload.sid)
  await next()
}
