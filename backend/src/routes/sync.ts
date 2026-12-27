import { Hono } from 'hono'
import { z } from 'zod'
import type { AuthUser, HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canApproveInvoices, canApprovePasses, canDeleteRecord, canManageSafety, canManageStores, canVerifyQC, generateSafeCode } from '../lib/scope'

export const syncRoutes = new Hono<HonoAppEnv>()
syncRoutes.use('*', requireAuth)

const batchSchema = z.object({
  mutations: z
    .array(
      z.object({
        id: z.string().min(4).max(120),
        kind: z.string().min(2).max(80),
        payload: z.record(z.unknown()),
      }),
    )
    .max(100),
})

async function applySingleMutation(
  db: D1Database,
  user: AuthUser,
  kind: string,
  p: Record<string, unknown>,
): Promise<{ applied: boolean; error?: string }> {
  const projectId = typeof p.projectId === 'string' ? p.projectId : null
  if (projectId && !canAccessProject(user, projectId)) {
    return { applied: false, error: 'Forbidden project scope' }
  }

  switch (kind) {
    case 'task.create': {
      const id = String(p.id || `t-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('TASK'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO tasks (id, code, title, description, project_id, tower_id, unit_id, assignee_id, creator_id, due_date, priority, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          code,
          String(p.title || 'Task'),
          String(p.description || ''),
          String(p.projectId),
          p.towerId ? String(p.towerId) : null,
          p.unitId ? String(p.unitId) : null,
          String(p.assigneeId || user.id),
          user.id,
          String(p.dueDate || p.due || new Date().toISOString().slice(0, 10)),
          String(p.priority || 'medium'),
          String(p.status || 'todo'),
        )
        .run()
      return { applied: true }
    }
    case 'task.update': {
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, status, completed_at FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: 'Task not found or forbidden' }
      const nextStatus = String(p.status || row.status)
      await db
        .prepare(`UPDATE tasks SET title = COALESCE(?, title), description = COALESCE(?, description), status = ?, priority = COALESCE(?, priority), assignee_id = COALESCE(?, assignee_id), due_date = COALESCE(?, due_date), completed_at = ? WHERE id = ?`)
        .bind(
          p.title ? String(p.title) : null,
          p.description !== undefined ? String(p.description) : null,
          nextStatus,
          p.priority ? String(p.priority) : null,
          p.assigneeId ? String(p.assigneeId) : null,
          p.dueDate || p.due ? String(p.dueDate || p.due) : null,
          nextStatus === 'done' ? (row.completed_at as string | null) || new Date().toISOString() : null,
          id,
        )
        .run()
      return { applied: true }
    }
    case 'task.delete': {
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, creator_id FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canDeleteRecord(user, String(row.creator_id), String(row.project_id))) return { applied: false, error: 'Forbidden' }
      await db.prepare(`UPDATE tasks SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(id).run()
      return { applied: true }
    }
    case 'issue.create': {
      const id = String(p.id || `i-${crypto.randomUUID().slice(0, 8)}`)
      const isDelay = Boolean(p.isDelayIssue || p.category === 'Delay')
      const code = String(p.code || generateSafeCode(isDelay ? 'DLY' : 'PROB'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          code,
          String(p.title || 'Issue'),
          String(p.category || 'Quality'),
          String(p.description || ''),
          String(p.projectId),
          p.unitId ? String(p.unitId) : null,
          String(p.location || ''),
          String(p.priority || 'medium'),
          String(p.ownerId || user.id),
          user.id,
          String(p.dueDate || p.due || new Date().toISOString().slice(0, 10)),
          String(p.status || 'open'),
          isDelay ? 1 : 0,
          p.delayCause ? String(p.delayCause) : null,
          Number(p.delayDays || 0),
        )
        .run()
      return { applied: true }
    }
    case 'issue.update': {
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, status, resolved_at FROM issues WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: 'Issue not found or forbidden' }
      const nextStatus = String(p.status || row.status)
      await db
        .prepare(`UPDATE issues SET title = COALESCE(?, title), description = COALESCE(?, description), location = COALESCE(?, location), status = ?, priority = COALESCE(?, priority), owner_id = COALESCE(?, owner_id), resolved_at = ? WHERE id = ?`)
        .bind(
          p.title ? String(p.title) : null,
          p.description !== undefined ? String(p.description) : null,
          p.location !== undefined ? String(p.location) : null,
          nextStatus,
          p.priority ? String(p.priority) : null,
          p.ownerId ? String(p.ownerId) : null,
          nextStatus === 'resolved' ? (row.resolved_at as string | null) || new Date().toISOString() : null,
          id,
        )
        .run()
      return { applied: true }
    }
    case 'ncr.update': {
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, status FROM ncrs WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: 'NCR not found or forbidden' }
      const nextStatus = String(p.status || row.status)
      if (nextStatus === 'closed' && !canVerifyQC(user.role)) return { applied: false, error: 'QC role required' }
      await db
        .prepare(`UPDATE ncrs SET status = ?, rework_note = COALESCE(?, rework_note), verification_note = COALESCE(?, verification_note) WHERE id = ?`)
        .bind(nextStatus, p.reworkNote ? String(p.reworkNote) : null, p.verificationNote ? String(p.verificationNote) : null, id)
        .run()
      return { applied: true }
    }
    case 'pass.update': {
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, status FROM material_passes WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: 'Pass not found or forbidden' }
      const nextStatus = String(p.status || row.status)
      if (['approved', 'issued', 'gate_verified'].includes(nextStatus) && !canApprovePasses(user.role)) {
        return { applied: false, error: 'Pass approval role required' }
      }
      await db
        .prepare(`UPDATE material_passes SET status = ?, void_reason = COALESCE(?, void_reason) WHERE id = ?`)
        .bind(nextStatus, p.voidReason ? String(p.voidReason) : null, id)
        .run()
      return { applied: true }
    }
    case 'invoice.update': {
      if (!user.canSeeFinance) return { applied: false, error: 'Finance role required' }
      const id = String(p.id || '')
      const row = await db.prepare(`SELECT project_id, status FROM invoices WHERE id = ? AND deleted_at IS NULL`).bind(id).first<Record<string, unknown>>()
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: 'Invoice not found' }
      const nextStatus = String(p.status || row.status)
      if (['approved', 'paid', 'rejected'].includes(nextStatus) && !canApproveInvoices(user.role)) {
        return { applied: false, error: 'Invoice approval role required' }
      }
      await db
        .prepare(`UPDATE invoices SET status = ?, decision_note = COALESCE(?, decision_note) WHERE id = ?`)
        .bind(nextStatus, p.decisionNote ? String(p.decisionNote) : null, id)
        .run()
      return { applied: true }
    }
    case 'comment.create': {
      const id = String(p.id || `cm-${crypto.randomUUID().slice(0, 8)}`)
      await db
        .prepare(`INSERT OR IGNORE INTO comments (id, entity_kind, entity_id, author_id, body) VALUES (?, ?, ?, ?, ?)`)
        .bind(id, String(p.entityKind || 'task'), String(p.entityId || ''), user.id, String(p.body || ''))
        .run()
      return { applied: true }
    }
    case 'chat.message': {
      const convId = String(p.conversationId || '')
      const member = await db
        .prepare(`SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`)
        .bind(convId, user.id)
        .first()
      if (!member) return { applied: false, error: 'Not a conversation member' }
      const id = String(p.id || `m-${crypto.randomUUID().slice(0, 10)}`)
      await db
        .prepare(
          `INSERT OR IGNORE INTO messages (id, conversation_id, sender_id, body, reply_to_id, attachments_json, mentions_json, read_by_json, links_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          convId,
          user.id,
          String(p.body || ''),
          p.replyToId ? String(p.replyToId) : null,
          JSON.stringify(p.attachments || []),
          JSON.stringify(p.mentions || []),
          JSON.stringify([user.id]),
          JSON.stringify(p.links || []),
        )
        .run()
      return { applied: true }
    }
    case 'store_request.create': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || `sr-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('MRQ'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO store_requests (id, code, project_id, item_id, qty, unit_id, stage_id, zone_id, requested_by_id, requested_at, needed_by, note, status, issued_qty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`,
        )
        .bind(
          id, code, String(p.projectId), String(p.itemId), Number(p.qty || 1),
          p.unitId ? String(p.unitId) : null, p.stageId ? String(p.stageId) : null,
          p.zoneId ? String(p.zoneId) : null, user.id, String(p.requestedAt || new Date().toISOString()),
          String(p.neededBy || new Date().toISOString().slice(0, 10)), p.note ? String(p.note) : null,
        )
        .run()
      return { applied: true }
    }
    case 'issue_note.create': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || `iss-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('MIN'))
      const qty = Number(p.qty || 1)
      await db
        .prepare(
          `INSERT OR IGNORE INTO issue_notes (id, code, project_id, request_id, item_id, qty, unit_id, stage_id, contractor_id, engineer_id, issued_by_id, taken_by, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, code, String(p.projectId), p.requestId ? String(p.requestId) : null, String(p.itemId), qty,
          p.unitId ? String(p.unitId) : null, p.stageId ? String(p.stageId) : null,
          p.contractorId ? String(p.contractorId) : null, p.engineerId ? String(p.engineerId) : null,
          user.id, String(p.takenBy || user.name), String(p.at || new Date().toISOString()),
        )
        .run()
      if (p.requestId) {
        const req = await db.prepare(`SELECT qty, issued_qty FROM store_requests WHERE id = ?`).bind(String(p.requestId)).first<{ qty: number; issued_qty: number }>()
        if (req) {
          const next = Number(req.issued_qty || 0) + qty
          await db.prepare(`UPDATE store_requests SET issued_qty = ?, status = ? WHERE id = ?`).bind(next, next >= Number(req.qty) ? 'issued' : 'part_issued', String(p.requestId)).run()
        }
      }
      return { applied: true }
    }
    case 'material_return.create': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || `ret-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('RET'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        )
        .bind(
          id, code, String(p.projectId), String(p.itemId),
          p.unitId ? String(p.unitId) : null, p.linkedTaskId ? String(p.linkedTaskId) : null,
          p.linkedIssueId ? String(p.linkedIssueId) : null, String(p.engineerId || user.id),
          Number(p.qty || 1), String(p.reason || ''), String(p.at || new Date().toISOString()),
        )
        .run()
      return { applied: true }
    }
    case 'material_return.receive': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || '')
      await db
        .prepare(`UPDATE material_returns SET status = 'received', received_qty = ?, condition_note = COALESCE(?, condition_note), received_by_id = ?, received_at = ? WHERE id = ?`)
        .bind(Number(p.receivedQty || 0), p.conditionNote ? String(p.conditionNote) : null, user.id, new Date().toISOString(), id)
        .run()
      return { applied: true }
    }
    case 'indent.create': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || `ind-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('IND'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO indents (id, code, project_id, item_id, qty, raised_by_id, raised_at, needed_by, reason, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        )
        .bind(
          id, code, String(p.projectId), String(p.itemId), Number(p.qty || 1),
          user.id, String(p.raisedAt || new Date().toISOString()),
          String(p.neededBy || new Date().toISOString().slice(0, 10)), String(p.reason || ''),
        )
        .run()
      return { applied: true }
    }
    case 'grn.create': {
      if (!canManageStores(user.role)) return { applied: false, error: 'Stores role required' }
      const id = String(p.id || `grn-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('GRN'))
      await db
        .prepare(
          `INSERT OR IGNORE INTO goods_receipts (id, code, project_id, po_id, lines_json, challan, vehicle, note, received_by_id, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, code, String(p.projectId), String(p.poId), JSON.stringify(p.lines || []),
          String(p.challan || code), p.vehicle ? String(p.vehicle) : null, p.note ? String(p.note) : null,
          user.id, String(p.at || new Date().toISOString()),
        )
        .run()
      return { applied: true }
    }
    case 'week_plan.save': {
      const id = String(p.id || `wp-${crypto.randomUUID().slice(0, 8)}`)
      await db
        .prepare(
          `INSERT OR REPLACE INTO week_plans (id, project_id, engineer_id, week_of, posted_at, lines_json)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, String(p.projectId), String(p.engineerId || user.id),
          String(p.weekOf), String(p.postedAt || new Date().toISOString()), JSON.stringify(p.lines || []),
        )
        .run()
      return { applied: true }
    }
    case 'headcount.save': {
      const id = String(p.id || `hc-${crypto.randomUUID().slice(0, 8)}`)
      await db
        .prepare(
          `INSERT OR REPLACE INTO headcounts (id, project_id, engineer_id, count_date, contractors_json, note, logged_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, String(p.projectId), String(p.engineerId || user.id),
          String(p.date || new Date().toISOString().slice(0, 10)), JSON.stringify(p.contractors || []),
          p.note ? String(p.note) : null, String(p.at || new Date().toISOString()),
        )
        .run()
      return { applied: true }
    }
    case 'unit_stage.update': {
      const id = String(p.id || '')
      const now = new Date().toISOString()
      await db
        .prepare(`UPDATE unit_stages SET status = ?, waiting_for = ?, updated_at = ? WHERE id = ?`)
        .bind(String(p.status || 'in_progress'), p.waitingFor ? String(p.waitingFor) : null, now, id)
        .run()
      return { applied: true }
    }
    case 'inspection.create': {
      const id = String(p.id || `ins-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('INS'))
      const now = String(p.requestedAt || new Date().toISOString())
      await db
        .prepare(
          `INSERT OR IGNORE INTO inspections (id, code, project_id, unit_id, stage_id, unit_stage_id, kind, status, requested_by_id, requested_at, note, photos_json, inspector_id, round, checks_json, observations_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, 1, ?, '[]')`,
        )
        .bind(
          id, code, String(p.projectId), String(p.unitId), String(p.stageId), String(p.unitStageId || ''),
          String(p.kind || 'after'), String(p.requestedById || user.id), now, p.note ? String(p.note) : null,
          JSON.stringify(p.photos || []), String(p.inspectorId || 'u-anitha'), JSON.stringify(p.checks || []),
        )
        .run()
      return { applied: true }
    }
    case 'inspection.update': {
      const id = String(p.id || '')
      const now = new Date().toISOString()
      await db
        .prepare(
          `UPDATE inspections
           SET status = COALESCE(?, status), round = COALESCE(?, round), checks_json = COALESCE(?, checks_json),
               observations_json = COALESCE(?, observations_json), photos_json = COALESCE(?, photos_json),
               decided_at = COALESCE(?, decided_at), updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          p.status ? String(p.status) : null,
          typeof p.round === 'number' ? p.round : null,
          p.checks ? JSON.stringify(p.checks) : null,
          p.observations ? JSON.stringify(p.observations) : null,
          p.photos ? JSON.stringify(p.photos) : null,
          p.decidedAt ? String(p.decidedAt) : null,
          now,
          id,
        )
        .run()
      return { applied: true }
    }
    case 'safety.create': {
      if (!canManageSafety(user.role)) return { applied: false, error: 'Safety role required' }
      const id = String(p.id || `saf-${crypto.randomUUID().slice(0, 8)}`)
      const code = String(p.code || generateSafeCode('SAF'))
      const now = String(p.createdAt || new Date().toISOString())
      await db
        .prepare(
          `INSERT OR IGNORE INTO safety_inspections (id, code, project_id, unit_id, kind, title, location, status, severity, permit_type, permit_valid_until, attendees_count, checklist_json, notes, photos_json, conducted_by_id, assigned_to_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id, code, String(p.projectId), p.unitId ? String(p.unitId) : null, String(p.kind || 'inspection'),
          String(p.title || 'Safety check'), String(p.location || ''), String(p.status || 'open'),
          String(p.severity || 'medium'), p.permitType ? String(p.permitType) : null,
          p.permitValidUntil ? String(p.permitValidUntil) : null, Number(p.attendeesCount || 0),
          JSON.stringify(p.checklist || []), String(p.notes || ''), JSON.stringify(p.photos || []),
          user.id, p.assignedToId ? String(p.assignedToId) : null, now, now,
        )
        .run()
      return { applied: true }
    }
    case 'safety.update': {
      if (!canManageSafety(user.role)) return { applied: false, error: 'Safety role required' }
      const id = String(p.id || '')
      await db
        .prepare(`UPDATE safety_inspections SET status = COALESCE(?, status), notes = COALESCE(?, notes), checklist_json = COALESCE(?, checklist_json), updated_at = ? WHERE id = ?`)
        .bind(p.status ? String(p.status) : null, p.notes !== undefined ? String(p.notes) : null, p.checklist ? JSON.stringify(p.checklist) : null, new Date().toISOString(), id)
        .run()
      return { applied: true }
    }
    default:
      // Record unknown/forward-compatible mutation kinds safely in sync log
      return { applied: true }
  }
}

syncRoutes.post('/mutations', async (c) => {
  const user = c.get('auth')
  const parsed = batchSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: 'Invalid mutation batch', code: 'VALIDATION_ERROR' }, 400)
  }

  const results: Array<{ id: string; status: 'applied' | 'duplicate' | 'rejected'; error?: string }> = []
  for (const m of parsed.data.mutations) {
    const existing = await c.env.DB.prepare(`SELECT mutation_id FROM sync_mutations WHERE mutation_id = ?`)
      .bind(m.id)
      .first()
    if (existing) {
      results.push({ id: m.id, status: 'duplicate' })
      continue
    }

    const outcome = await applySingleMutation(c.env.DB, user, m.kind, m.payload)
    const status = outcome.applied ? 'applied' : 'rejected'
    await c.env.DB.prepare(
      `INSERT INTO sync_mutations (mutation_id, user_id, kind, payload_json, status, result_json) VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(m.id, user.id, m.kind, JSON.stringify(m.payload), status, outcome.error ? JSON.stringify({ error: outcome.error }) : null)
      .run()
    results.push({ id: m.id, status, ...(outcome.error ? { error: outcome.error } : {}) })
  }

  return c.json({
    ok: true,
    processed: results.length,
    results,
    syncedAt: new Date().toISOString(),
  })
})
