import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canDeleteRecord, canManageSafety, generateSafeCode } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'
import { bumpSyncVersion, notifyProjectRoles } from '../lib/syncVersion'

export const safetyRoutes = new Hono<HonoAppEnv>()
safetyRoutes.use('*', requireAuth)

const checklistItemSchema = z.object({
  label: z.string().min(1).max(200),
  result: z.enum(['ok', 'fault', 'na']).optional(),
  note: z.string().max(400).optional(),
})

const createSafetySchema = z.object({
  projectId: z.string().min(1),
  unitId: z.string().nullable().optional(),
  kind: z.enum(['inspection', 'ptw', 'toolbox_talk', 'hazard_audit']).default('inspection'),
  title: z.string().min(2).max(200),
  location: z.string().max(160).default(''),
  status: z.enum(['open', 'active', 'action_required', 'closed', 'revoked']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  permitType: z.string().max(80).nullable().optional(),
  permitValidUntil: z.string().max(40).nullable().optional(),
  attendeesCount: z.number().int().min(0).max(5000).default(0),
  checklist: z.array(checklistItemSchema).default([]),
  notes: z.string().max(2000).default(''),
  photos: z.array(z.record(z.unknown())).default([]),
  assignedToId: z.string().nullable().optional(),
  raiseHazardIssue: z.boolean().default(false),
  resetSafeDays: z.boolean().default(false),
})

const updateSafetySchema = createSafetySchema.partial()

safetyRoutes.get('/dashboard/:projectId', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.param('projectId')
  if (!canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }

  const [project, records, safetyIssues, safetyNcrs] = await Promise.all([
    c.env.DB.prepare(`SELECT id, name, short_name, safe_days FROM projects WHERE id = ? AND deleted_at IS NULL`)
      .bind(projectId)
      .first<{ id: string; name: string; short_name: string; safe_days: number }>(),
    c.env.DB.prepare(
      `SELECT * FROM safety_inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 120`,
    )
      .bind(projectId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT * FROM issues WHERE project_id = ? AND category = 'Safety' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 80`,
    )
      .bind(projectId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL AND (lower(title) LIKE '%safe%' OR lower(description) LIKE '%safe%' OR severity = 'critical') ORDER BY created_at DESC LIMIT 80`,
    )
      .bind(projectId)
      .all<Record<string, unknown>>(),
  ])

  const openHazards = safetyIssues.results.filter((i) => i.status !== 'resolved')
  const activePtws = records.results.filter((r) => r.kind === 'ptw' && r.status === 'active')
  const openActions = records.results.filter((r) => r.status === 'open' || r.status === 'action_required')
  const toolboxTalks = records.results.filter((r) => r.kind === 'toolbox_talk')
  const openNcrs = safetyNcrs.results.filter((n) => n.status !== 'closed' && n.status !== 'void')

  return c.json({
    projectId,
    kpis: {
      safeDays: project?.safe_days ?? 0,
      openHazards: openHazards.length,
      activePtws: activePtws.length,
      openSafetyNcrs: openNcrs.length,
      openActions: openActions.length,
      toolboxTalksCount: toolboxTalks.length,
    },
    records: records.results,
    hazards: openHazards,
    ncrs: openNcrs,
  })
})

safetyRoutes.get('/records', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM safety_inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM safety_inspections WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`,
      ).all<Record<string, unknown>>()

  return c.json({
    records: rows.results.filter((r) => canAccessProject(user, String(r.project_id))),
  })
})

safetyRoutes.post('/records', async (c) => {
  const actor = c.get('auth')
  if (!canManageSafety(actor.role)) {
    return c.json({ error: 'Safety, QC, PM, Project Lead, or Executive role required.', code: 'FORBIDDEN' }, 403)
  }
  const parsed = createSafetySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid safety record', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `saf-${crypto.randomUUID().slice(0, 8)}`
  const prefix = d.kind === 'ptw' ? 'PTW' : d.kind === 'toolbox_talk' ? 'TBT' : 'SAF'
  const code = generateSafeCode(prefix)
  const defaultStatus =
    d.status || (d.kind === 'ptw' ? 'active' : d.kind === 'toolbox_talk' ? 'closed' : d.severity === 'critical' || d.severity === 'high' ? 'action_required' : 'open')
  const now = new Date().toISOString()

  let linkedIssueId: string | null = null
  const stmts: D1PreparedStatement[] = []

  if (d.raiseHazardIssue || d.severity === 'critical') {
    linkedIssueId = `i-${crypto.randomUUID().slice(0, 8)}`
    const issueCode = generateSafeCode('PROB')
    const due = new Date(Date.now() + 86400_000).toISOString().slice(0, 10)
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue)
         VALUES (?, ?, ?, 'Safety', ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`,
      ).bind(
        linkedIssueId,
        issueCode,
        `[${code}] ${d.title.trim()}`,
        d.notes.trim() || `Raised from safety ${d.kind.replace('_', ' ')} ${code}.`,
        d.projectId,
        d.unitId ?? null,
        d.location.trim() || 'Site',
        d.severity === 'critical' ? 'critical' : 'high',
        d.assignedToId || actor.id,
        actor.id,
        due,
      ),
    )
  }

  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO safety_inspections (
        id, code, project_id, unit_id, kind, title, location, status, severity,
        permit_type, permit_valid_until, attendees_count, checklist_json, notes, photos_json,
        conducted_by_id, assigned_to_id, linked_issue_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      code,
      d.projectId,
      d.unitId ?? null,
      d.kind,
      d.title.trim(),
      d.location.trim(),
      defaultStatus,
      d.severity,
      d.permitType ?? null,
      d.permitValidUntil ?? null,
      d.attendeesCount,
      JSON.stringify(d.checklist),
      d.notes.trim(),
      JSON.stringify(d.photos),
      actor.id,
      d.assignedToId ?? null,
      linkedIssueId,
      now,
      now,
    ),
  )

  if (d.resetSafeDays) {
    stmts.push(c.env.DB.prepare(`UPDATE projects SET safe_days = 0 WHERE id = ?`).bind(d.projectId))
  }

  await c.env.DB.batch(stmts)
  await bumpSyncVersion(c.env, actor.companyId)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'safety.create',
    entityKind: 'safety_inspection',
    entityId: id,
    projectId: d.projectId,
    after: { code, kind: d.kind, severity: d.severity, status: defaultStatus },
    ipHash: c.get('ipHash'),
  })

  if (d.severity === 'critical' || d.severity === 'high' || defaultStatus === 'action_required') {
    await notifyProjectRoles(c.env.DB, {
      projectId: d.projectId,
      actorId: actor.id,
      roles: ['project_manager', 'project_lead', 'executive', 'site_engineer'],
      kind: 'escalation',
      title: `Safety alert: ${code}`,
      body: `${d.title.trim()}${d.location ? ` · ${d.location.trim()}` : ''}`,
      entityKind: linkedIssueId ? 'issue' : 'safety_inspection',
      entityId: linkedIssueId ?? id,
    })
  }

  return c.json({ id, code, status: defaultStatus, linkedIssueId, createdAt: now, ...d }, 201)
})

safetyRoutes.patch('/records/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageSafety(actor.role)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM safety_inspections WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Safety record not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateSafetySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `UPDATE safety_inspections
     SET title = ?, location = ?, status = ?, severity = ?, permit_type = ?, permit_valid_until = ?,
         attendees_count = ?, checklist_json = ?, notes = ?, photos_json = ?, assigned_to_id = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.title?.trim() ?? existing.title,
      d.location?.trim() ?? existing.location,
      d.status ?? existing.status,
      d.severity ?? existing.severity,
      d.permitType !== undefined ? d.permitType : existing.permit_type,
      d.permitValidUntil !== undefined ? d.permitValidUntil : existing.permit_valid_until,
      d.attendeesCount ?? existing.attendees_count,
      d.checklist ? JSON.stringify(d.checklist) : existing.checklist_json,
      d.notes?.trim() ?? existing.notes,
      d.photos ? JSON.stringify(d.photos) : existing.photos_json,
      d.assignedToId !== undefined ? d.assignedToId : existing.assigned_to_id,
      now,
      id,
    )
    .run()

  await bumpSyncVersion(c.env, actor.companyId)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'safety.update',
    entityKind: 'safety_inspection',
    entityId: id,
    projectId: String(existing.project_id),
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: d.status ?? existing.status })
})

safetyRoutes.delete('/records/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM safety_inspections WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Safety record not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.conducted_by_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this safety record', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE safety_inspections SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  await bumpSyncVersion(c.env, actor.companyId)
  return c.json({ ok: true, id })
})
