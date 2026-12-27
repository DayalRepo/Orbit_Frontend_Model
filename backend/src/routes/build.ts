import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canDeleteRecord, canVerifyQC, generateSafeCode } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'
import { notifyProjectRoles } from '../lib/syncVersion'

export const buildRoutes = new Hono<HonoAppEnv>()
buildRoutes.use('*', requireAuth)

/* ── UNITS & UNIT STAGES ── */

const updateUnitSchema = z.object({
  doneThrough: z.number().int().min(0).max(50).optional(),
  changeNote: z.string().max(400).nullable().optional(),
  description: z.string().max(2000).optional(),
  engineerId: z.string().min(1).optional(),
  modelMeta: z.record(z.unknown()).nullable().optional(),
})

buildRoutes.patch('/units/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM units WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Unit not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateUnitSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid unit update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE units
     SET done_through = ?, change_note = ?, description = ?, engineer_id = ?, model_meta_json = ?
     WHERE id = ?`,
  )
    .bind(
      d.doneThrough ?? existing.done_through,
      d.changeNote !== undefined ? d.changeNote : existing.change_note,
      d.description?.trim() ?? existing.description,
      d.engineerId ?? existing.engineer_id,
      d.modelMeta !== undefined ? (d.modelMeta ? JSON.stringify(d.modelMeta) : null) : existing.model_meta_json,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'unit.update',
    entityKind: 'unit',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

const updateUnitStageSchema = z.object({
  status: z.enum(['waiting', 'survey', 'check_before', 'in_progress', 'qc', 'rework', 'approved']),
  waitingFor: z.string().max(200).nullable().optional(),
  inspectionId: z.string().nullable().optional(),
})

buildRoutes.patch('/unit-stages/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM unit_stages WHERE id = ?`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Unit stage not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateUnitStageSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid unit stage update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  if (d.status === 'approved' && !canVerifyQC(actor.role)) {
    return c.json({ error: 'Only QC, Survey, PM, or Executive can approve unit stages.', code: 'FORBIDDEN' }, 403)
  }

  const now = new Date().toISOString()
  const approvedAt = d.status === 'approved' ? (existing.approved_at as string | null) || now : null

  await c.env.DB.prepare(
    `UPDATE unit_stages
     SET status = ?, waiting_for = ?, approved_at = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.status,
      d.waitingFor !== undefined ? d.waitingFor : d.status === 'waiting' ? existing.waiting_for : null,
      approvedAt,
      now,
      id,
    )
    .run()

  return c.json({ ok: true, id, status: d.status })
})

/* ── INSPECTIONS (Bidirectionally synced with NCRs & Unit Stages) ── */

const createInspectionSchema = z.object({
  projectId: z.string().min(1),
  unitId: z.string().min(1),
  stageId: z.string().min(1),
  unitStageId: z.string().min(1),
  kind: z.enum(['before', 'after', 'survey']).default('after'),
  inspectorId: z.string().min(1),
  note: z.string().max(1000).nullable().optional(),
  photos: z.array(z.record(z.unknown())).default([]),
  checks: z.array(z.record(z.unknown())).default([]),
})

const updateInspectionSchema = z.object({
  status: z.enum(['requested', 'rework', 'approved']).optional(),
  note: z.string().max(1000).nullable().optional(),
  round: z.number().int().min(1).optional(),
  photos: z.array(z.record(z.unknown())).optional(),
  checks: z.array(z.record(z.unknown())).optional(),
  observations: z
    .array(
      z.object({
        id: z.string(),
        text: z.string().min(1),
        severity: z.enum(['minor', 'major', 'critical']).default('minor'),
        status: z.enum(['open', 'fixed', 'closed']).default('open'),
        ncrCode: z.string().optional(),
        fixBy: z.string().optional(),
        fixedNote: z.string().optional(),
        raisedAt: z.string().optional(),
        closedAt: z.string().optional(),
      }).passthrough(),
    )
    .optional(),
})

buildRoutes.get('/inspections', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC LIMIT 300`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM inspections WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 300`,
      ).all<Record<string, unknown>>()

  return c.json({
    inspections: rows.results.filter((r) => canAccessProject(user, String(r.project_id))),
  })
})

buildRoutes.post('/inspections', async (c) => {
  const actor = c.get('auth')
  const parsed = createInspectionSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid inspection payload', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `ins-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('INS')
  const now = new Date().toISOString()

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO inspections (id, code, project_id, unit_id, stage_id, unit_stage_id, kind, status, requested_by_id, requested_at, note, photos_json, inspector_id, round, checks_json, observations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, 1, ?, '[]')`,
    ).bind(
      id,
      code,
      d.projectId,
      d.unitId,
      d.stageId,
      d.unitStageId,
      d.kind,
      actor.id,
      now,
      d.note ?? null,
      JSON.stringify(d.photos),
      d.inspectorId,
      JSON.stringify(d.checks),
    ),
    c.env.DB.prepare(
      `UPDATE unit_stages SET status = ?, updated_at = ? WHERE id = ?`,
    ).bind(d.kind === 'survey' ? 'survey' : d.kind === 'before' ? 'check_before' : 'qc', now, d.unitStageId),
  ])

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'inspection.create',
    entityKind: 'inspection',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  await notifyProjectRoles(c.env.DB, {
    projectId: d.projectId,
    actorId: actor.id,
    roles: ['qc'],
    kind: 'rfi',
    title: `Inspection requested: ${code}`,
    body: `${d.kind === 'before' ? 'Check before start' : 'Stage inspection'} ready for QC`,
    entityKind: 'inspection',
    entityId: id,
  })

  return c.json({ id, code, status: 'requested', round: 1, ...d }, 201)
})

/* ── QC MANAGER DASHBOARD & INSPECTOR REASSIGNMENT ── */

buildRoutes.get('/qc-dashboard/:projectId', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.param('projectId')
  if (!canAccessProject(user, projectId)) return c.json({ error: 'Forbidden' }, 403)

  const [inspectionsRes, ncrsRes, qcUsersRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC LIMIT 350`)
      .bind(projectId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`)
      .bind(projectId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT u.id, u.name, u.title FROM users u
       INNER JOIN user_project_assignments upa ON upa.user_id = u.id
       WHERE upa.project_id = ? AND u.role = 'qc' AND u.is_active = 1 AND u.deleted_at IS NULL`,
    )
      .bind(projectId)
      .all<{ id: string; name: string; title: string }>(),
  ])

  const now = Date.now()
  const today = new Date().toISOString().slice(0, 10)
  const list = inspectionsRes.results
  const waiting = list.filter((i) => i.status === 'requested')
  const slaBreached = waiting.filter((i) => now - Date.parse(String(i.requested_at)) >= 24 * 3600_000)
  const rework = list.filter((i) => i.status === 'rework')
  const decided = list.filter((i) => i.status === 'approved' || i.status === 'rework')
  const firstPassApproved = list.filter((i) => i.status === 'approved' && Number(i.round || 1) === 1)
  const passRatePct = decided.length > 0 ? Math.round((firstPassApproved.length / decided.length) * 100) : 100
  const openNcrs = ncrsRes.results.filter((n) => n.status !== 'closed' && n.status !== 'void')
  const overdueNcrs = openNcrs.filter((n) => String(n.fix_by || '') < today)

  return c.json({
    projectId,
    kpis: {
      waitingCount: waiting.length,
      slaBreachedCount: slaBreached.length,
      reworkCount: rework.length,
      openNcrsCount: openNcrs.length,
      overdueNcrsCount: overdueNcrs.length,
      passRatePct,
    },
    workload: qcUsersRes.results.map((u) => ({
      inspectorId: u.id,
      name: u.name,
      title: u.title,
      waiting: waiting.filter((i) => i.inspector_id === u.id).length,
      rework: rework.filter((i) => i.inspector_id === u.id).length,
    })),
  })
})

buildRoutes.patch('/inspections/:id/reassign', async (c) => {
  const actor = c.get('auth')
  if (!canVerifyQC(actor.role)) return c.json({ error: 'QC Manager, PM, Lead, or Executive required' }, 403)
  const id = c.req.param('id')
  const body = (await c.req.json().catch(() => null)) as { inspectorId?: string } | null
  if (!body?.inspectorId) return c.json({ error: 'inspectorId is required' }, 400)

  const existing = await c.env.DB.prepare(`SELECT project_id, code FROM inspections WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<{ project_id: string; code: string }>()
  if (!existing) return c.json({ error: 'Inspection not found' }, 404)
  if (!canAccessProject(actor, existing.project_id)) return c.json({ error: 'Forbidden' }, 403)

  await c.env.DB.prepare(`UPDATE inspections SET inspector_id = ?, updated_at = ? WHERE id = ?`)
    .bind(body.inspectorId, new Date().toISOString(), id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'inspection.reassign',
    entityKind: 'inspection',
    entityId: id,
    projectId: existing.project_id,
    after: { inspectorId: body.inspectorId },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, inspectorId: body.inspectorId })
})

buildRoutes.post('/report-snapshots', async (c) => {
  const actor = c.get('auth')
  const body = (await c.req.json().catch(() => null)) as { projectId?: string; metrics?: Record<string, unknown> } | null
  if (!body?.projectId || !body.metrics) return c.json({ error: 'projectId and metrics required' }, 400)
  if (!canAccessProject(actor, body.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `snap-${crypto.randomUUID().slice(0, 8)}`
  const now = new Date().toISOString()
  await c.env.DB.prepare(
    `INSERT INTO report_snapshots (id, project_id, by_id, metrics_json, created_at) VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, body.projectId, actor.id, JSON.stringify(body.metrics), now)
    .run()
  return c.json({ id, projectId: body.projectId, at: now }, 201)
})

buildRoutes.patch('/inspections/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM inspections WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Inspection not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateInspectionSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid inspection update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)

  if (nextStatus === 'approved' && existing.status !== 'approved' && !canVerifyQC(actor.role)) {
    return c.json({ error: 'Only QC, Survey, PM, or Executive can approve inspections.', code: 'FORBIDDEN' }, 403)
  }

  const now = new Date().toISOString()
  const decidedAt =
    nextStatus === 'approved' || nextStatus === 'rework'
      ? (existing.decided_at as string | null) || now
      : null

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE inspections
       SET status = ?, note = ?, round = ?, photos_json = ?, checks_json = ?, observations_json = ?, decided_at = ?, updated_at = ?
       WHERE id = ?`,
    ).bind(
      nextStatus,
      d.note !== undefined ? d.note : existing.note,
      d.round ?? existing.round,
      d.photos ? JSON.stringify(d.photos) : existing.photos_json,
      d.checks ? JSON.stringify(d.checks) : existing.checks_json,
      d.observations ? JSON.stringify(d.observations) : existing.observations_json,
      decidedAt,
      now,
      id,
    ),
  ]

  // Keep unit_stage in sync with inspection decision
  if (d.status) {
    const nextStageStatus =
      nextStatus === 'approved' ? 'approved' : nextStatus === 'rework' ? 'rework' : 'qc'
    stmts.push(
      c.env.DB.prepare(
        `UPDATE unit_stages SET status = ?, approved_at = COALESCE(approved_at, ?), updated_at = ? WHERE id = ?`,
      ).bind(nextStageStatus, nextStatus === 'approved' ? now : null, now, String(existing.unit_stage_id)),
    )
  }

  // Bidirectional sync: major/critical inspection observations automatically upsert first-class NCR rows
  if (d.observations) {
    for (const obs of d.observations) {
      if (obs.severity === 'major' || obs.severity === 'critical') {
        const ncrId = `ncr-${obs.id}`
        const ncrCode = obs.ncrCode || generateSafeCode('NCR')
        const ncrStatus =
          obs.status === 'closed' ? 'closed' : obs.status === 'fixed' ? 'awaiting_qc' : 'open'
        const fixBy = obs.fixBy || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10)
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, observation_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, fix_by, rework_note, closed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               severity = excluded.severity,
               status = excluded.status,
               rework_round = excluded.rework_round,
               rework_note = COALESCE(excluded.rework_note, ncrs.rework_note),
               closed_at = COALESCE(excluded.closed_at, ncrs.closed_at)`,
          ).bind(
            ncrId,
            ncrCode,
            String(existing.project_id),
            String(existing.unit_id),
            String(existing.stage_id),
            id,
            obs.id,
            obs.text,
            `Synced from QC inspection ${String(existing.code)}.`,
            obs.severity,
            String(existing.unit_id),
            ncrStatus,
            d.round ?? Number(existing.round || 1),
            String(existing.inspector_id),
            String(existing.requested_by_id),
            fixBy,
            obs.fixedNote ?? null,
            obs.closedAt ?? (ncrStatus === 'closed' ? now : null),
          ),
        )
      }
    }
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'inspection.update',
    entityKind: 'inspection',
    entityId: id,
    projectId: String(existing.project_id),
    after: { status: nextStatus, round: d.round },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: nextStatus })
})

/* ── RFIs (Full CRUD) ── */

const createRfiSchema = z.object({
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  workPackageId: z.string().nullable().optional(),
  subject: z.string().min(2).max(200),
  question: z.string().min(2).max(2000),
  drawingRef: z.string().max(120).default(''),
  sentToId: z.string().min(1),
  ownerId: z.string().min(1).optional(),
  responseBy: z.string().min(8),
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
})

const updateRfiSchema = createRfiSchema.partial().extend({
  status: z.enum(['open', 'answered', 'closed']).optional(),
  response: z.record(z.unknown()).nullable().optional(),
})

buildRoutes.get('/rfis', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  const rows = projectId
    ? await c.env.DB.prepare(`SELECT * FROM rfis WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`)
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(`SELECT * FROM rfis WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`).all<
        Record<string, unknown>
      >()
  return c.json({ rfis: rows.results.filter((r) => canAccessProject(user, String(r.project_id))) })
})

buildRoutes.post('/rfis', async (c) => {
  const actor = c.get('auth')
  const parsed = createRfiSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid RFI payload', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `rfi-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('RFI')
  const today = new Date().toISOString().slice(0, 10)

  await c.env.DB.prepare(
    `INSERT INTO rfis (id, code, subject, question, project_id, tower_id, work_package_id, drawing_ref, raised_by_id, owner_id, sent_to_id, raised_on, response_by, status, priority)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
  )
    .bind(
      id,
      code,
      d.subject.trim(),
      d.question.trim(),
      d.projectId,
      d.towerId ?? null,
      d.workPackageId ?? null,
      d.drawingRef.trim(),
      actor.id,
      d.ownerId ?? actor.id,
      d.sentToId,
      today,
      d.responseBy,
      d.priority,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'rfi.create',
    entityKind: 'rfi',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, status: 'open', ...d }, 201)
})

buildRoutes.patch('/rfis/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM rfis WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'RFI not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateRfiSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid RFI update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE rfis
     SET subject = ?, question = ?, drawing_ref = ?, sent_to_id = ?, owner_id = ?, response_by = ?,
         priority = ?, status = ?, response_json = ?
     WHERE id = ?`,
  )
    .bind(
      d.subject?.trim() ?? existing.subject,
      d.question?.trim() ?? existing.question,
      d.drawingRef?.trim() ?? existing.drawing_ref,
      d.sentToId ?? existing.sent_to_id,
      d.ownerId ?? existing.owner_id,
      d.responseBy ?? existing.response_by,
      d.priority ?? existing.priority,
      d.status ?? existing.status,
      d.response !== undefined ? (d.response ? JSON.stringify(d.response) : null) : existing.response_json,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'rfi.update',
    entityKind: 'rfi',
    entityId: id,
    projectId: String(existing.project_id),
    after: d,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

buildRoutes.delete('/rfis/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM rfis WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'RFI not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this RFI', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(`UPDATE rfis SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
    .bind(id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'rfi.delete',
    entityKind: 'rfi',
    entityId: id,
    projectId: String(existing.project_id),
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

/* ── DAILY PROGRESS REPORTS (DPRs) ── */

const dprSchema = z.object({
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  location: z.string().min(1).max(160),
  reportDate: z.string().min(8),
  workCompleted: z.string().max(4000).default(''),
  quantities: z.string().max(2000).default(''),
  workforce: z.number().int().min(0).default(0),
  equipment: z.string().max(1000).default(''),
  blockers: z.string().max(1000).default(''),
  safety: z.string().max(1000).default(''),
  photos: z.array(z.record(z.unknown())).default([]),
  crews: z.array(z.record(z.unknown())).nullable().optional(),
  status: z.enum(['draft', 'submitted', 'reviewed']).default('draft'),
  reviewNote: z.string().max(1000).nullable().optional(),
})

buildRoutes.post('/dprs', async (c) => {
  const actor = c.get('auth')
  const parsed = dprSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid DPR payload', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `dpr-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('DPR')
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO daily_reports (id, code, project_id, tower_id, location, report_date, work_completed, quantities, workforce, equipment, blockers, safety, photos_json, crews_json, status, created_by_id, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.projectId,
      d.towerId ?? null,
      d.location.trim(),
      d.reportDate,
      d.workCompleted.trim(),
      d.quantities.trim(),
      d.workforce,
      d.equipment.trim(),
      d.blockers.trim(),
      d.safety.trim(),
      JSON.stringify(d.photos),
      d.crews ? JSON.stringify(d.crews) : null,
      d.status,
      actor.id,
      d.status === 'submitted' ? now : null,
    )
    .run()

  return c.json({ id, code, ...d }, 201)
})

buildRoutes.patch('/dprs/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM daily_reports WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'DPR not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = dprSchema.partial().safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid DPR update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `UPDATE daily_reports
     SET location = ?, work_completed = ?, quantities = ?, workforce = ?, equipment = ?, blockers = ?, safety = ?,
         photos_json = ?, crews_json = ?, status = ?, submitted_at = COALESCE(submitted_at, ?),
         reviewed_by_id = COALESCE(reviewed_by_id, ?), reviewed_at = COALESCE(reviewed_at, ?), review_note = ?
     WHERE id = ?`,
  )
    .bind(
      d.location?.trim() ?? existing.location,
      d.workCompleted?.trim() ?? existing.work_completed,
      d.quantities?.trim() ?? existing.quantities,
      d.workforce ?? existing.workforce,
      d.equipment?.trim() ?? existing.equipment,
      d.blockers?.trim() ?? existing.blockers,
      d.safety?.trim() ?? existing.safety,
      d.photos ? JSON.stringify(d.photos) : existing.photos_json,
      d.crews !== undefined ? (d.crews ? JSON.stringify(d.crews) : null) : existing.crews_json,
      nextStatus,
      nextStatus === 'submitted' ? now : null,
      nextStatus === 'reviewed' ? actor.id : null,
      nextStatus === 'reviewed' ? now : null,
      d.reviewNote !== undefined ? d.reviewNote : existing.review_note,
      id,
    )
    .run()

  return c.json({ ok: true, id, status: nextStatus })
})

buildRoutes.delete('/dprs/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM daily_reports WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'DPR not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this DPR', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(`UPDATE daily_reports SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
    .bind(id)
    .run()
  return c.json({ ok: true, id })
})

/* ── COMMENTS, SITE UPDATES, WEEK PLANS & HEADCOUNTS ── */

const commentSchema = z.object({
  entityKind: z.string().min(2).max(40),
  entityId: z.string().min(1).max(80),
  body: z.string().min(1).max(2000),
})

buildRoutes.post('/comments', async (c) => {
  const actor = c.get('auth')
  const parsed = commentSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid comment', code: 'VALIDATION_ERROR' }, 400)
  const id = `cm-${crypto.randomUUID().slice(0, 8)}`
  await c.env.DB.prepare(
    `INSERT INTO comments (id, entity_kind, entity_id, author_id, body) VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, parsed.data.entityKind, parsed.data.entityId, actor.id, parsed.data.body.trim())
    .run()
  return c.json({ id, ...parsed.data, authorId: actor.id }, 201)
})

const siteUpdateSchema = z.object({
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  workPackageId: z.string().nullable().optional(),
  type: z.enum(['progress', 'workforce', 'photos']).default('progress'),
  title: z.string().min(2).max(200),
  note: z.string().max(2000).default(''),
  payload: z.record(z.unknown()).nullable().optional(),
})

buildRoutes.post('/site-updates', async (c) => {
  const actor = c.get('auth')
  const parsed = siteUpdateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid site update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `su-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('UPD')
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO site_updates (id, code, type, title, note, project_id, tower_id, work_package_id, by_id, at, payload_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.type,
      d.title.trim(),
      d.note.trim(),
      d.projectId,
      d.towerId ?? null,
      d.workPackageId ?? null,
      actor.id,
      now,
      d.payload ? JSON.stringify(d.payload) : null,
    )
    .run()

  return c.json({ id, code, at: now, ...d }, 201)
})

const headcountSchema = z.object({
  projectId: z.string().min(1),
  countDate: z.string().min(8),
  contractors: z.array(z.record(z.unknown())).default([]),
  note: z.string().max(500).nullable().optional(),
})

buildRoutes.post('/headcounts', async (c) => {
  const actor = c.get('auth')
  const parsed = headcountSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid headcount', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `hc-${d.projectId}-${d.countDate}`
  const now = new Date().toISOString()
  await c.env.DB.prepare(
    `INSERT OR REPLACE INTO headcounts (id, project_id, engineer_id, count_date, contractors_json, note, logged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, d.projectId, actor.id, d.countDate, JSON.stringify(d.contractors), d.note ?? null, now)
    .run()
  return c.json({ id, ...d }, 201)
})
