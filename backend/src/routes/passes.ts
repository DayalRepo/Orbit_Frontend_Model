import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canApprovePasses, canDeleteRecord, generateSafeCode } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const passesRoutes = new Hono<HonoAppEnv>()
passesRoutes.use('*', requireAuth)

const passItemSchema = z.object({
  itemId: z.string().optional(),
  name: z.string().min(1).max(160),
  spec: z.string().max(160).optional(),
  qty: z.number().positive(),
  unit: z.string().min(1).max(32),
  issuedQty: z.number().min(0).optional(),
})

const createPassSchema = z.object({
  projectId: z.string().min(1),
  unitId: z.string().nullable().optional(),
  zoneId: z.string().nullable().optional(),
  passType: z.enum(['need_pass', 'material_issue', 'gate_out', 'gate_in', 'transfer', 'return']),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(''),
  urgency: z.enum(['normal', 'urgent', 'critical']).default('normal'),
  linkedDelayIssueId: z.string().nullable().optional(),
  linkedStoreRequestId: z.string().nullable().optional(),
  items: z.array(passItemSchema).min(1),
  neededBy: z.string().min(8),
  takenByName: z.string().max(120).default(''),
  takenByPhone: z.string().max(24).nullable().optional(),
  vehicleNumber: z.string().max(32).nullable().optional(),
  securityGateNote: z.string().max(500).nullable().optional(),
})

const updatePassSchema = createPassSchema.partial().extend({
  status: z
    .enum(['draft', 'pending_approval', 'approved', 'issued', 'gate_verified', 'completed', 'void'])
    .optional(),
  voidReason: z.string().max(400).nullable().optional(),
})

passesRoutes.get('/', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM material_passes WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM material_passes WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`,
      ).all<Record<string, unknown>>()

  return c.json({
    passes: rows.results
      .filter((r) => canAccessProject(user, String(r.project_id)))
      .map((r) => ({
        ...r,
        items: safeParseJson(r.items_json, []),
      })),
  })
})

passesRoutes.post('/', async (c) => {
  const actor = c.get('auth')
  const parsed = createPassSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid material pass', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `pass-${crypto.randomUUID().slice(0, 8)}`
  const prefix = d.passType === 'need_pass' ? 'NEED' : d.passType.startsWith('gate') ? 'GATE' : 'PASS'
  const passCode = generateSafeCode(prefix)
  const boqIds = d.items.map((it) => it.itemId).filter(Boolean)

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO material_passes (
        id, pass_code, project_id, unit_id, zone_id, pass_type, title, description, urgency, status,
        linked_delay_issue_id, linked_store_request_id, items_json, boq_item_ids_json, requested_by_id, needed_by,
        taken_by_name, taken_by_phone, vehicle_number, security_gate_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      passCode,
      d.projectId,
      d.unitId ?? null,
      d.zoneId ?? null,
      d.passType,
      d.title.trim(),
      d.description.trim(),
      d.urgency,
      d.linkedDelayIssueId ?? null,
      d.linkedStoreRequestId ?? null,
      JSON.stringify(d.items),
      boqIds.length ? JSON.stringify(boqIds) : null,
      actor.id,
      d.neededBy,
      d.takenByName.trim(),
      d.takenByPhone ?? null,
      d.vehicleNumber ?? null,
      d.securityGateNote ?? null,
    ),
  ]

  if (d.linkedDelayIssueId) {
    stmts.push(
      c.env.DB.prepare(`UPDATE issues SET linked_pass_id = ? WHERE id = ?`).bind(id, d.linkedDelayIssueId),
    )
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'pass.create',
    entityKind: 'material_pass',
    entityId: id,
    projectId: d.projectId,
    after: { passCode, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, passCode, status: 'pending_approval', ...d }, 201)
})

passesRoutes.patch('/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM material_passes WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Material pass not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updatePassSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)

  // Prevent non-approvers from editing already issued/gate-verified passes
  const lockedStates = new Set(['issued', 'gate_verified', 'completed'])
  if (lockedStates.has(String(existing.status)) && !canApprovePasses(actor.role)) {
    return c.json({ error: 'Only Stores, PM, Purchase, or Executive can modify an issued pass.', code: 'FORBIDDEN' }, 403)
  }

  if (
    (nextStatus === 'approved' || nextStatus === 'issued' || nextStatus === 'gate_verified') &&
    nextStatus !== existing.status &&
    !canApprovePasses(actor.role)
  ) {
    return c.json({ error: 'Only Stores, PM, Purchase, or Executive can approve/issue passes.', code: 'FORBIDDEN' }, 403)
  }

  const now = new Date().toISOString()
  const approvedBy =
    nextStatus === 'approved' && !existing.approved_by_id ? actor.id : (existing.approved_by_id as string | null)
  const issuedBy =
    nextStatus === 'issued' && !existing.issued_by_id ? actor.id : (existing.issued_by_id as string | null)
  const issuedAt = nextStatus === 'issued' && !existing.issued_at ? now : (existing.issued_at as string | null)
  const gateVerifiedAt =
    nextStatus === 'gate_verified' && !existing.gate_verified_at
      ? now
      : (existing.gate_verified_at as string | null)

  const effectiveItems = d.items ?? safeParseJson<Array<{ itemId?: string; qty: number }>>(existing.items_json, [])
  const boqIds = effectiveItems.map((it) => it.itemId).filter(Boolean)

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE material_passes
       SET pass_type = ?, title = ?, description = ?, urgency = ?, status = ?, unit_id = ?, zone_id = ?,
           linked_delay_issue_id = ?, items_json = ?, boq_item_ids_json = ?, needed_by = ?, taken_by_name = ?,
           taken_by_phone = ?, vehicle_number = ?, security_gate_note = ?, void_reason = ?, approved_by_id = ?,
           issued_by_id = ?, issued_at = ?, gate_verified_at = ?
       WHERE id = ?`,
    ).bind(
      d.passType ?? existing.pass_type,
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.urgency ?? existing.urgency,
      nextStatus,
      d.unitId !== undefined ? d.unitId : existing.unit_id,
      d.zoneId !== undefined ? d.zoneId : existing.zone_id,
      d.linkedDelayIssueId !== undefined ? d.linkedDelayIssueId : existing.linked_delay_issue_id,
      d.items ? JSON.stringify(d.items) : existing.items_json,
      boqIds.length ? JSON.stringify(boqIds) : existing.boq_item_ids_json,
      d.neededBy ?? existing.needed_by,
      d.takenByName !== undefined ? d.takenByName.trim() : existing.taken_by_name,
      d.takenByPhone !== undefined ? d.takenByPhone : existing.taken_by_phone,
      d.vehicleNumber !== undefined ? d.vehicleNumber : existing.vehicle_number,
      d.securityGateNote !== undefined ? d.securityGateNote : existing.security_gate_note,
      d.voidReason !== undefined ? d.voidReason : existing.void_reason,
      approvedBy,
      issuedBy,
      issuedAt,
      gateVerifiedAt,
      id,
    ),
  ]

  // Auto-resolve linked Delay Issue & clear unit waiting hold when Need Pass is issued/completed
  const linkedDelayId = (d.linkedDelayIssueId ?? existing.linked_delay_issue_id) as string | null
  const linkedUnitId = (d.unitId ?? existing.unit_id) as string | null
  if (nextStatus === 'issued' || nextStatus === 'completed') {
    if (linkedDelayId) {
      stmts.push(
        c.env.DB.prepare(
          `UPDATE issues SET status = 'resolved', resolved_at = COALESCE(resolved_at, ?) WHERE id = ? AND status != 'resolved'`,
        ).bind(now, linkedDelayId),
      )
    }
    if (linkedUnitId) {
      stmts.push(
        c.env.DB.prepare(
          `UPDATE unit_stages SET status = 'in_progress', waiting_for = NULL, updated_at = ?
           WHERE unit_id = ? AND status = 'waiting'`,
        ).bind(now, linkedUnitId),
      )
    }
    // Create an audit issue_note for each BOQ-linked material item on first issue
    if (existing.status !== 'issued' && existing.status !== 'completed') {
      for (const item of effectiveItems) {
        if (item.itemId) {
          stmts.push(
            c.env.DB.prepare(
              `INSERT OR IGNORE INTO issue_notes (id, code, project_id, pass_id, item_id, qty, unit_id, engineer_id, issued_by_id, taken_by, at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              `min-${crypto.randomUUID().slice(0, 8)}`,
              generateSafeCode('MIN'),
              String(existing.project_id),
              id,
              item.itemId,
              item.qty,
              linkedUnitId,
              String(existing.requested_by_id),
              actor.id,
              String(d.takenByName ?? existing.taken_by_name ?? actor.name),
              now,
            ),
          )
        }
      }
    }
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: nextStatus === 'void' ? 'pass.void' : 'pass.update',
    entityKind: 'material_pass',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, status: nextStatus },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: nextStatus })
})

passesRoutes.delete('/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM material_passes WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Material pass not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  if (
    !canDeleteRecord(actor, String(existing.requested_by_id), String(existing.project_id)) &&
    !canApprovePasses(actor.role)
  ) {
    return c.json({ error: 'Not allowed to delete this material pass', code: 'FORBIDDEN' }, 403)
  }

  const body = (await c.req.json().catch(() => ({}))) as { voidReason?: string }
  await c.env.DB.prepare(
    `UPDATE material_passes
     SET status = 'void', void_reason = ?, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(body.voidReason || 'Deleted by user', id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'pass.delete',
    entityKind: 'material_pass',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { voidReason: body.voidReason || 'Deleted by user' },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}
