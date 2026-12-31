import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canDeleteRecord, canVerifyQC, generateSafeCode, isUserInCompany } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const workRoutes = new Hono<HonoAppEnv>()
workRoutes.use('*', requireAuth)

const priorityEnum = z.enum(['critical', 'high', 'medium', 'low'])

const taskCreateSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(''),
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  unitId: z.string().nullable().optional(),
  workPackageId: z.string().nullable().optional(),
  assigneeId: z.string().min(1),
  dueDate: z.string().min(8),
  priority: priorityEnum.default('medium'),
  status: z.enum(['todo', 'in_progress', 'blocked', 'done']).default('todo'),
})

const taskUpdateSchema = taskCreateSchema.partial().extend({
  blockedReason: z.string().max(400).nullable().optional(),
})

const issueCreateSchema = z.object({
  title: z.string().min(2).max(200),
  category: z.enum(['Safety', 'Quality', 'Contractor', 'Design', 'Material', 'Money', 'Delay']),
  description: z.string().max(2000).default(''),
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  unitId: z.string().nullable().optional(),
  workPackageId: z.string().nullable().optional(),
  location: z.string().max(160).default(''),
  priority: priorityEnum.default('medium'),
  ownerId: z.string().min(1),
  dueDate: z.string().min(8),
  status: z.enum(['open', 'in_progress', 'blocked', 'resolved']).default('open'),
  isDelayIssue: z.boolean().default(false),
  delayCause: z
    .enum(['Material', 'Labour', 'Design', 'Approval', 'Equipment', 'Weather', 'Contractor'])
    .nullable()
    .optional(),
  delayDays: z.number().int().min(0).max(3650).default(0),
  linkedPassId: z.string().nullable().optional(),
  financialImpact: z.number().int().min(0).nullable().optional(),
})

const issueUpdateSchema = issueCreateSchema.partial()

const ncrCreateSchema = z.object({
  projectId: z.string().min(1),
  unitId: z.string().nullable().optional(),
  stageId: z.string().nullable().optional(),
  inspectionId: z.string().nullable().optional(),
  linkedIssueId: z.string().nullable().optional(),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(''),
  severity: z.enum(['minor', 'major', 'critical']).default('major'),
  location: z.string().max(160).default(''),
  rootCause: z.string().max(1000).default(''),
  capaAction: z.string().max(1000).default(''),
  assignedToId: z.string().min(1),
  fixBy: z.string().min(8),
})

const ncrUpdateSchema = ncrCreateSchema.partial().extend({
  status: z.enum(['open', 'in_rework', 'awaiting_qc', 'closed', 'void']).optional(),
  reworkNote: z.string().max(1000).nullable().optional(),
  verificationNote: z.string().max(1000).nullable().optional(),
  voidReason: z.string().max(400).nullable().optional(),
})

/* ── TASKS ── */

workRoutes.get('/tasks', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM tasks WHERE project_id = ? AND deleted_at IS NULL ORDER BY due_date ASC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(`SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY due_date ASC LIMIT 300`).all<
        Record<string, unknown>
      >()

  return c.json({
    tasks: rows.results.filter((r) => canAccessProject(user, String(r.project_id))),
  })
})

workRoutes.post('/tasks', async (c) => {
  const actor = c.get('auth')
  const parsed = taskCreateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid task', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) {
    return c.json({ error: 'No access to project', code: 'FORBIDDEN' }, 403)
  }
  if (actor.role !== 'super_admin' && !(await isUserInCompany(c.env.DB, actor.companyId, d.assigneeId))) {
    return c.json({ error: 'Assignee must belong to your organization.', code: 'INVALID_ASSIGNEE' }, 400)
  }

  const id = `t-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('TASK')
  const completedAt = d.status === 'done' ? new Date().toISOString() : null
  await c.env.DB.prepare(
    `INSERT INTO tasks (id, code, title, description, project_id, tower_id, unit_id, work_package_id, assignee_id, creator_id, due_date, priority, status, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.title.trim(),
      d.description.trim(),
      d.projectId,
      d.towerId ?? null,
      d.unitId ?? null,
      d.workPackageId ?? null,
      d.assigneeId,
      actor.id,
      d.dueDate,
      d.priority,
      d.status,
      completedAt,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'task.create',
    entityKind: 'task',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, ...d, creatorId: actor.id }, 201)
})

workRoutes.patch('/tasks/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Task not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = taskUpdateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid task update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)
  const completedAt =
    nextStatus === 'done'
      ? (existing.completed_at as string | null) || new Date().toISOString()
      : null

  await c.env.DB.prepare(
    `UPDATE tasks
     SET title = ?, description = ?, tower_id = ?, unit_id = ?, work_package_id = ?,
         assignee_id = ?, due_date = ?, priority = ?, status = ?, blocked_reason = ?, completed_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.towerId !== undefined ? d.towerId : existing.tower_id,
      d.unitId !== undefined ? d.unitId : existing.unit_id,
      d.workPackageId !== undefined ? d.workPackageId : existing.work_package_id,
      d.assigneeId ?? existing.assignee_id,
      d.dueDate ?? existing.due_date,
      d.priority ?? existing.priority,
      nextStatus,
      d.blockedReason !== undefined ? d.blockedReason : existing.blocked_reason,
      completedAt,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'task.update',
    entityKind: 'task',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

workRoutes.delete('/tasks/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Task not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.creator_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this task', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE tasks SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'task.delete',
    entityKind: 'task',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

/* ── ISSUES & DELAY ISSUES ── */

workRoutes.get('/issues', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const onlyDelays = c.req.query('delayOnly') === 'true'
  const sql = projectId
    ? `SELECT * FROM issues WHERE project_id = ? AND deleted_at IS NULL ${onlyDelays ? 'AND is_delay_issue = 1' : ''} ORDER BY created_at DESC`
    : `SELECT * FROM issues WHERE deleted_at IS NULL ${onlyDelays ? 'AND is_delay_issue = 1' : ''} ORDER BY created_at DESC LIMIT 250`

  const rows = projectId
    ? await c.env.DB.prepare(sql).bind(projectId).all<Record<string, unknown>>()
    : await c.env.DB.prepare(sql).all<Record<string, unknown>>()

  const scoped = rows.results
    .filter((r) => canAccessProject(user, String(r.project_id)))
    .map((r) => {
      if (user.canSeeFinance) return r
      const copy = { ...r }
      delete copy.financial_impact
      return copy
    })

  return c.json({ issues: scoped })
})

workRoutes.post('/issues', async (c) => {
  const actor = c.get('auth')
  const parsed = issueCreateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid issue', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)
  if (actor.role !== 'super_admin' && !(await isUserInCompany(c.env.DB, actor.companyId, d.ownerId))) {
    return c.json({ error: 'Issue owner must belong to your organization.', code: 'INVALID_OWNER' }, 400)
  }

  const id = `i-${crypto.randomUUID().slice(0, 8)}`
  const isDelay = d.isDelayIssue || d.category === 'Delay'
  const code = generateSafeCode(isDelay ? 'DLY' : 'PROB')

  await c.env.DB.prepare(
    `INSERT INTO issues (id, code, title, category, description, project_id, tower_id, unit_id, work_package_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days, linked_pass_id, financial_impact)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.title.trim(),
      d.category,
      d.description.trim(),
      d.projectId,
      d.towerId ?? null,
      d.unitId ?? null,
      d.workPackageId ?? null,
      d.location.trim(),
      d.priority,
      d.ownerId,
      actor.id,
      d.dueDate,
      d.status,
      isDelay ? 1 : 0,
      d.delayCause ?? null,
      d.delayDays,
      d.linkedPassId ?? null,
      actor.canSeeFinance ? (d.financialImpact ?? null) : null,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'issue.create',
    entityKind: 'issue',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, ...d, isDelayIssue: isDelay }, 201)
})

workRoutes.patch('/issues/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM issues WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Issue not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = issueUpdateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid issue update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)
  const resolvedAt =
    nextStatus === 'resolved'
      ? (existing.resolved_at as string | null) || new Date().toISOString()
      : null

  await c.env.DB.prepare(
    `UPDATE issues
     SET title = ?, category = ?, description = ?, unit_id = ?, location = ?, priority = ?, owner_id = ?,
         due_date = ?, status = ?, is_delay_issue = ?, delay_cause = ?, delay_days = ?,
         linked_pass_id = ?, financial_impact = ?, resolved_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.title?.trim() ?? existing.title,
      d.category ?? existing.category,
      d.description?.trim() ?? existing.description,
      d.unitId !== undefined ? d.unitId : existing.unit_id,
      d.location?.trim() ?? existing.location,
      d.priority ?? existing.priority,
      d.ownerId ?? existing.owner_id,
      d.dueDate ?? existing.due_date,
      nextStatus,
      d.isDelayIssue !== undefined ? (d.isDelayIssue ? 1 : 0) : existing.is_delay_issue,
      d.delayCause !== undefined ? d.delayCause : existing.delay_cause,
      d.delayDays !== undefined ? d.delayDays : existing.delay_days,
      d.linkedPassId !== undefined ? d.linkedPassId : existing.linked_pass_id,
      actor.canSeeFinance && d.financialImpact !== undefined ? d.financialImpact : existing.financial_impact,
      resolvedAt,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'issue.update',
    entityKind: 'issue',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

workRoutes.delete('/issues/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM issues WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Issue not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.creator_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this issue', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE issues SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'issue.delete',
    entityKind: 'issue',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

/* ── FIRST-CLASS NCRs (Non-Conformance Reports) ── */

workRoutes.get('/ncrs', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(`SELECT * FROM ncrs WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`).all<
        Record<string, unknown>
      >()

  return c.json({
    ncrs: rows.results.filter((r) => canAccessProject(user, String(r.project_id))),
  })
})

workRoutes.post('/ncrs', async (c) => {
  const actor = c.get('auth')
  const parsed = ncrCreateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid NCR', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)
  if (actor.role !== 'super_admin' && !(await isUserInCompany(c.env.DB, actor.companyId, d.assignedToId))) {
    return c.json({ error: 'NCR assignee must belong to your organization.', code: 'INVALID_ASSIGNEE' }, 400)
  }

  const id = `ncr-${crypto.randomUUID().slice(0, 8)}`
  const ncrCode = generateSafeCode('NCR')

  await c.env.DB.prepare(
    `INSERT INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, linked_issue_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, fix_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?, ?, ?)`,
  )
    .bind(
      id,
      ncrCode,
      d.projectId,
      d.unitId ?? null,
      d.stageId ?? null,
      d.inspectionId ?? null,
      d.linkedIssueId ?? null,
      d.title.trim(),
      d.description.trim(),
      d.severity,
      d.location.trim(),
      d.rootCause.trim(),
      d.capaAction.trim(),
      actor.id,
      d.assignedToId,
      d.fixBy,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'ncr.create',
    entityKind: 'ncr',
    entityId: id,
    projectId: d.projectId,
    after: { ncrCode, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, ncrCode, status: 'open', reworkRound: 1, ...d }, 201)
})

workRoutes.patch('/ncrs/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM ncrs WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'NCR not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = ncrUpdateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid NCR update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  const nextStatus = d.status ?? String(existing.status)
  if (nextStatus === 'closed' && existing.status !== 'closed' && !canVerifyQC(actor.role)) {
    return c.json({ error: 'Only QC, Survey, PM, or Executive can verify and close an NCR.', code: 'FORBIDDEN' }, 403)
  }

  let nextRound = Number(existing.rework_round || 1)
  if (nextStatus === 'in_rework' && existing.status === 'awaiting_qc') {
    nextRound += 1
  }
  const verifiedBy =
    nextStatus === 'closed'
      ? (existing.verified_by_id as string | null) || actor.id
      : (existing.verified_by_id as string | null)
  const closedAt =
    nextStatus === 'closed'
      ? (existing.closed_at as string | null) || new Date().toISOString()
      : null

  await c.env.DB.prepare(
    `UPDATE ncrs
     SET title = ?, description = ?, severity = ?, location = ?, root_cause = ?, capa_action = ?,
         assigned_to_id = ?, fix_by = ?, status = ?, rework_round = ?, rework_note = ?,
         verification_note = ?, void_reason = ?, verified_by_id = ?, closed_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.severity ?? existing.severity,
      d.location?.trim() ?? existing.location,
      d.rootCause?.trim() ?? existing.root_cause,
      d.capaAction?.trim() ?? existing.capa_action,
      d.assignedToId ?? existing.assigned_to_id,
      d.fixBy ?? existing.fix_by,
      nextStatus,
      nextRound,
      d.reworkNote !== undefined ? d.reworkNote : existing.rework_note,
      d.verificationNote !== undefined ? d.verificationNote : existing.verification_note,
      d.voidReason !== undefined ? d.voidReason : existing.void_reason,
      verifiedBy,
      closedAt,
      id,
    )
    .run()

  // Sync back to linked inspection observation if present
  if (existing.inspection_id && existing.observation_id) {
    const ins = await c.env.DB.prepare(`SELECT observations_json FROM inspections WHERE id = ?`)
      .bind(String(existing.inspection_id))
      .first<{ observations_json: string }>()
    if (ins) {
      try {
        const obsList = JSON.parse(ins.observations_json) as Array<Record<string, unknown>>
        const nextObsStatus =
          nextStatus === 'closed' ? 'closed' : nextStatus === 'awaiting_qc' ? 'fixed' : 'open'
        const updated = obsList.map((o) =>
          o.id === existing.observation_id
            ? {
                ...o,
                status: nextObsStatus,
                fixedNote: d.reworkNote ?? o.fixedNote,
                closedAt: nextStatus === 'closed' ? closedAt : undefined,
              }
            : o,
        )
        await c.env.DB.prepare(`UPDATE inspections SET observations_json = ? WHERE id = ?`)
          .bind(JSON.stringify(updated), String(existing.inspection_id))
          .run()
      } catch {
        /* ignore malformed observations JSON */
      }
    }
  }

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'ncr.update',
    entityKind: 'ncr',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, reworkRound: nextRound },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: nextStatus, reworkRound: nextRound })
})

workRoutes.delete('/ncrs/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM ncrs WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'NCR not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this NCR', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE ncrs SET status = 'void', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'ncr.delete',
    entityKind: 'ncr',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})
