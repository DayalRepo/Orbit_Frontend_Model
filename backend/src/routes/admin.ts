import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv, RoleKey } from '../types'
import { normalizePhoneE164 } from '../lib/crypto'
import { canManageTargetRole, canManageUsers } from '../lib/scope'
import { requireAuth } from '../middleware/auth'
import { writeAuditLog } from '../lib/audit'

export const adminRoutes = new Hono<HonoAppEnv>()
adminRoutes.use('*', requireAuth)

const roleEnum = z.enum([
  'executive',
  'project_lead',
  'project_manager',
  'site_engineer',
  'qc',
  'survey',
  'stores',
  'procurement',
  'commercial',
  'package_manager',
  'safety',
  'contractor',
  'consultant',
])

const createUserSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(8).max(20),
  title: z.string().min(2).max(100),
  role: roleEnum,
  department: z.string().min(2).max(80).default('Operations'),
  orgId: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  unitsLabel: z.string().max(120).nullable().optional(),
  responsibility: z.string().max(200).nullable().optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  projectIds: z.array(z.string()).default([]),
  towerIds: z.array(z.string()).optional(),
  isDemoAccount: z.boolean().optional(),
})

const updateUserSchema = createUserSchema.partial().extend({
  isActive: z.boolean().optional(),
})

const orgSchema = z.object({
  type: z.enum(['internal', 'contractor', 'consultant', 'vendor']),
  name: z.string().min(2).max(120),
  discipline: z.string().max(120).default(''),
  contactName: z.string().max(100).default(''),
  phone: z.string().max(24).default(''),
  email: z.string().email().nullable().optional(),
  taxId: z.string().max(40).nullable().optional(),
  address: z.string().max(240).nullable().optional(),
  notes: z.string().max(400).nullable().optional(),
})

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'OR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

async function revokeAllUserSessions(db: D1Database, kv: KVNamespace, userId: string): Promise<void> {
  const activeSessions = await db
    .prepare(`SELECT id FROM sessions WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(userId)
    .all<{ id: string }>()
  await db
    .prepare(
      `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND revoked_at IS NULL`,
    )
    .bind(userId)
    .run()
  await Promise.all(
    activeSessions.results.map((s) => kv.put(`revoked:sid:${s.id}`, '1', { expirationTtl: 3660 })),
  )
}

adminRoutes.get('/users', async (c) => {
  const actor = c.get('auth')
  const isAdmin = canManageUsers(actor.role)

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.company_id, u.org_id, u.name, u.initials, u.title, u.role, u.department,
            u.phone_e164, u.email, u.responsibility, u.units_label, u.avatar_key, u.avatar_url,
            u.is_active, u.is_demo_account, u.last_login_at, u.created_at
     FROM users u
     WHERE u.company_id = ? AND u.deleted_at IS NULL
     ORDER BY u.name ASC`,
  )
    .bind(actor.companyId)
    .all<Record<string, unknown>>()

  const assignments = await c.env.DB.prepare(
    `SELECT upa.user_id, upa.project_id, upa.tower_ids_json
     FROM user_project_assignments upa
     INNER JOIN users u ON u.id = upa.user_id
     INNER JOIN projects p ON p.id = upa.project_id
     WHERE u.company_id = ? AND p.company_id = ?`,
  )
    .bind(actor.companyId, actor.companyId)
    .all<{ user_id: string; project_id: string; tower_ids_json: string | null }>()

  const byUser = new Map<string, { projectIds: string[]; towerIds: string[] }>()
  for (const a of assignments.results) {
    const entry = byUser.get(a.user_id) || { projectIds: [], towerIds: [] }
    entry.projectIds.push(a.project_id)
    if (a.tower_ids_json) {
      try {
        entry.towerIds.push(...(JSON.parse(a.tower_ids_json) as string[]))
      } catch {
        /* ignore */
      }
    }
    byUser.set(a.user_id, entry)
  }

  const users = rows.results.map((r) => {
    const map = byUser.get(String(r.id)) || { projectIds: [], towerIds: [] }
    const base = {
      id: r.id,
      company_id: r.company_id,
      org_id: r.org_id,
      name: r.name,
      initials: r.initials,
      title: r.title,
      role: r.role,
      department: r.department,
      responsibility: r.responsibility,
      units_label: r.units_label,
      avatar_key: r.avatar_key,
      avatar_url: r.avatar_url,
      isActive: r.is_active === 1,
      projectIds: map.projectIds,
      towerIds: map.towerIds,
    }
    if (!isAdmin && String(r.id) !== actor.id) {
      return base
    }
    return {
      ...base,
      phone_e164: r.phone_e164,
      email: r.email,
      isDemoAccount: r.is_demo_account === 1,
      last_login_at: r.last_login_at,
      created_at: r.created_at,
    }
  })

  return c.json({ users })
})

adminRoutes.post('/users', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Only Executives and Project Managers can onboard users.', code: 'FORBIDDEN' }, 403)
  }

  const parsed = createUserSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid user data', code: 'VALIDATION_ERROR' }, 400)
  }

  if (!canManageTargetRole(actor.role, parsed.data.role)) {
    return c.json({ error: 'Only Executives can create Executive accounts.', code: 'FORBIDDEN' }, 403)
  }

  const phoneE164 = normalizePhoneE164(parsed.data.phone)
  if (!phoneE164) {
    return c.json({ error: 'Enter a valid E.164 mobile number.', code: 'INVALID_PHONE' }, 400)
  }

  const existing = await c.env.DB.prepare(`SELECT id FROM users WHERE phone_e164 = ? AND deleted_at IS NULL`)
    .bind(phoneE164)
    .first<{ id: string }>()
  if (existing) {
    return c.json({ error: 'A user with this mobile number already exists.', code: 'PHONE_EXISTS' }, 409)
  }

  // Verify all assigned projects belong to actor's organization
  if (parsed.data.projectIds.length > 0) {
    const allowedSet = new Set(actor.companyProjectIds ?? [])
    if (allowedSet.size > 0 && parsed.data.projectIds.some((pid) => !allowedSet.has(pid))) {
      return c.json({ error: 'Cannot assign user to a project outside your organization.', code: 'FORBIDDEN' }, 403)
    }
  }

  const id = `u-${crypto.randomUUID().slice(0, 8)}`
  const initials = makeInitials(parsed.data.name)
  const isDemo = actor.role === 'executive' && parsed.data.isDemoAccount ? 1 : 0

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO users (id, company_id, org_id, name, initials, title, role, department, phone_e164, email, responsibility, units_label, avatar_url, is_active, is_demo_account)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(
      id,
      actor.companyId,
      parsed.data.orgId ?? null,
      parsed.data.name.trim(),
      initials,
      parsed.data.title.trim(),
      parsed.data.role,
      parsed.data.department.trim(),
      phoneE164,
      parsed.data.email ?? null,
      parsed.data.responsibility ?? null,
      parsed.data.unitsLabel ?? null,
      parsed.data.avatarUrl ?? null,
      isDemo,
    ),
  ]

  const towersJson = parsed.data.towerIds?.length ? JSON.stringify(parsed.data.towerIds) : null
  for (const pid of parsed.data.projectIds) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR REPLACE INTO user_project_assignments (user_id, project_id, tower_ids_json) VALUES (?, ?, ?)`,
      ).bind(id, pid, towersJson),
    )
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'user.create',
    entityKind: 'user',
    entityId: id,
    after: { ...parsed.data, phoneE164 },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, phoneE164, initials, ...parsed.data }, 201)
})

adminRoutes.patch('/users/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }

  const targetId = c.req.param('id')
  const existing = await c.env.DB.prepare(
    `SELECT * FROM users WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
  )
    .bind(targetId, actor.companyId)
    .first<Record<string, unknown>>()
  if (!existing) {
    return c.json({ error: 'User not found', code: 'NOT_FOUND' }, 404)
  }

  if (!canManageTargetRole(actor.role, String(existing.role) as RoleKey)) {
    return c.json({ error: 'Only Executives can modify Executive accounts.', code: 'FORBIDDEN' }, 403)
  }

  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  }

  const data = parsed.data
  if (data.role && !canManageTargetRole(actor.role, data.role)) {
    return c.json({ error: 'Only Executives can assign the Executive role.', code: 'FORBIDDEN' }, 403)
  }

  let phoneE164 = String(existing.phone_e164)
  if (data.phone) {
    const normalized = normalizePhoneE164(data.phone)
    if (!normalized) {
      return c.json({ error: 'Invalid mobile number format.', code: 'INVALID_PHONE' }, 400)
    }
    if (normalized !== phoneE164) {
      const dup = await c.env.DB.prepare(
        `SELECT id FROM users WHERE phone_e164 = ? AND id != ? AND deleted_at IS NULL`,
      )
        .bind(normalized, targetId)
        .first<{ id: string }>()
      if (dup) {
        return c.json({ error: 'Another user already uses this mobile number.', code: 'PHONE_EXISTS' }, 409)
      }
    }
    phoneE164 = normalized
  }

  const name = data.name?.trim() || String(existing.name)
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE users
       SET name = ?, initials = ?, title = ?, role = ?, department = ?, org_id = ?,
           phone_e164 = ?, email = ?, responsibility = ?, units_label = ?, avatar_url = ?, is_active = ?
       WHERE id = ?`,
    ).bind(
      name,
      makeInitials(name),
      data.title?.trim() ?? existing.title,
      data.role ?? existing.role,
      data.department?.trim() ?? existing.department,
      data.orgId !== undefined ? data.orgId : existing.org_id,
      phoneE164,
      data.email !== undefined ? data.email : existing.email,
      data.responsibility !== undefined ? data.responsibility : existing.responsibility,
      data.unitsLabel !== undefined ? data.unitsLabel : existing.units_label,
      data.avatarUrl !== undefined ? data.avatarUrl : existing.avatar_url,
      data.isActive !== undefined ? (data.isActive ? 1 : 0) : existing.is_active,
      targetId,
    ),
  ]

  if (data.projectIds) {
    const allowedSet = new Set(actor.companyProjectIds ?? [])
    if (allowedSet.size > 0 && data.projectIds.some((pid) => !allowedSet.has(pid))) {
      return c.json({ error: 'Cannot assign user to a project outside your organization.', code: 'FORBIDDEN' }, 403)
    }
    stmts.push(c.env.DB.prepare(`DELETE FROM user_project_assignments WHERE user_id = ?`).bind(targetId))
    const towersJson = data.towerIds?.length ? JSON.stringify(data.towerIds) : null
    for (const pid of data.projectIds) {
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO user_project_assignments (user_id, project_id, tower_ids_json) VALUES (?, ?, ?)`,
        ).bind(targetId, pid, towersJson),
      )
    }
  }

  await c.env.DB.batch(stmts)
  if (data.isActive === false) {
    await revokeAllUserSessions(c.env.DB, c.env.KV, targetId)
  }

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'user.update',
    entityKind: 'user',
    entityId: targetId,
    before: existing,
    after: data,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id: targetId, phoneE164 })
})

adminRoutes.delete('/users/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const targetId = c.req.param('id')
  if (targetId === actor.id) {
    return c.json({ error: 'You cannot delete your own account.', code: 'SELF_DELETE' }, 400)
  }

  const existing = await c.env.DB.prepare(
    `SELECT id, role, phone_e164 FROM users WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
  )
    .bind(targetId, actor.companyId)
    .first<{ id: string; role: RoleKey; phone_e164: string }>()
  if (!existing) {
    return c.json({ error: 'User not found', code: 'NOT_FOUND' }, 404)
  }
  if (!canManageTargetRole(actor.role, existing.role)) {
    return c.json({ error: 'Only Executives can delete Executive accounts.', code: 'FORBIDDEN' }, 403)
  }

  // Archive phone_e164 so the real mobile number can be cleanly re-onboarded in future
  const archivedPhone = `deleted:${Date.now()}:${existing.phone_e164}`
  await c.env.DB.prepare(
    `UPDATE users SET is_active = 0, phone_e164 = ?, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(archivedPhone, targetId)
    .run()
  await revokeAllUserSessions(c.env.DB, c.env.KV, targetId)

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'user.delete',
    entityKind: 'user',
    entityId: targetId,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id: targetId })
})

adminRoutes.get('/orgs', async (c) => {
  const actor = c.get('auth')
  const isAdmin = canManageUsers(actor.role) || actor.canSeeFinance
  const rows = await c.env.DB.prepare(
    `SELECT * FROM organizations WHERE company_id = ? AND deleted_at IS NULL ORDER BY type, name ASC`,
  )
    .bind(actor.companyId)
    .all<Record<string, unknown>>()

  const organizations = isAdmin
    ? rows.results
    : rows.results.map((o) => ({
        id: o.id,
        company_id: o.company_id,
        type: o.type,
        name: o.name,
        discipline: o.discipline,
        contact_name: o.contact_name,
        is_active: o.is_active,
      }))

  return c.json({ organizations })
})

adminRoutes.post('/orgs', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const parsed = orgSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid org', code: 'VALIDATION_ERROR' }, 400)
  }

  const normalizedPhone = parsed.data.phone ? normalizePhoneE164(parsed.data.phone) || parsed.data.phone.trim() : ''
  const id = `o-${crypto.randomUUID().slice(0, 8)}`
  await c.env.DB.prepare(
    `INSERT INTO organizations (id, company_id, type, name, discipline, contact_name, phone_e164, email, tax_id, address, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      actor.companyId,
      parsed.data.type,
      parsed.data.name.trim(),
      parsed.data.discipline.trim(),
      parsed.data.contactName.trim(),
      normalizedPhone,
      parsed.data.email ?? null,
      parsed.data.taxId ?? null,
      parsed.data.address ?? null,
      parsed.data.notes ?? null,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'org.create',
    entityKind: 'organization',
    entityId: id,
    after: { ...parsed.data, phone: normalizedPhone },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, ...parsed.data, phone: normalizedPhone }, 201)
})

adminRoutes.patch('/orgs/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(
    `SELECT * FROM organizations WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
  )
    .bind(id, actor.companyId)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Organization not found', code: 'NOT_FOUND' }, 404)

  const parsed = orgSchema.partial().safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Invalid input', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  const normalizedPhone =
    d.phone !== undefined
      ? normalizePhoneE164(d.phone) || d.phone.trim()
      : existing.phone_e164

  await c.env.DB.prepare(
    `UPDATE organizations
     SET type = ?, name = ?, discipline = ?, contact_name = ?, phone_e164 = ?, email = ?, tax_id = ?, address = ?, notes = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(
      d.type ?? existing.type,
      d.name?.trim() ?? existing.name,
      d.discipline?.trim() ?? existing.discipline,
      d.contactName?.trim() ?? existing.contact_name,
      normalizedPhone,
      d.email !== undefined ? d.email : existing.email,
      d.taxId !== undefined ? d.taxId : existing.tax_id,
      d.address !== undefined ? d.address : existing.address,
      d.notes !== undefined ? d.notes : existing.notes,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'org.update',
    entityKind: 'organization',
    entityId: id,
    before: existing,
    after: d,
    ipHash: c.get('ipHash'),
  })
  return c.json({ ok: true, id })
})

adminRoutes.delete('/orgs/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageUsers(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const id = c.req.param('id')
  await c.env.DB.prepare(
    `UPDATE organizations SET is_active = 0, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND company_id = ?`,
  )
    .bind(id, actor.companyId)
    .run()
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'org.delete',
    entityKind: 'organization',
    entityId: id,
    ipHash: c.get('ipHash'),
  })
  return c.json({ ok: true, id })
})
