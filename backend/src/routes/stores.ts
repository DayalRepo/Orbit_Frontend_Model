import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import {
  canAccessProject,
  canDeleteRecord,
  canManageProcurement,
  canManageStores,
  generateSafeCode,
  stripPurchaseOrderFinancials,
} from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const storesRoutes = new Hono<HonoAppEnv>()
storesRoutes.use('*', requireAuth)

/* ── STORE REQUESTS (MRQ) ── */

const storeReqCreateSchema = z.object({
  projectId: z.string().min(1),
  itemId: z.string().min(1),
  qty: z.number().positive(),
  unitId: z.string().nullable().optional(),
  stageId: z.string().nullable().optional(),
  zoneId: z.string().nullable().optional(),
  neededBy: z.string().min(8),
  note: z.string().max(1000).nullable().optional(),
})

const storeReqUpdateSchema = storeReqCreateSchema.partial().extend({
  status: z.enum(['open', 'part_issued', 'issued', 'rejected', 'cancelled']).optional(),
  issuedQty: z.number().min(0).optional(),
  rejectNote: z.string().max(400).nullable().optional(),
})

storesRoutes.get('/requests', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM store_requests WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM store_requests WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 200`,
      ).all<Record<string, unknown>>()
  return c.json({ requests: rows.results.filter((r) => canAccessProject(user, String(r.project_id))) })
})

storesRoutes.post('/requests', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = storeReqCreateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid store request', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const itemExists = await c.env.DB.prepare(`SELECT id FROM boq_items WHERE id = ? AND project_id = ? AND deleted_at IS NULL`)
    .bind(d.itemId, d.projectId)
    .first<{ id: string }>()
  if (!itemExists) {
    return c.json({ error: 'BOQ item not found in this project', code: 'INVALID_BOQ_ITEM' }, 400)
  }

  const id = `sr-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('MRQ')
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO store_requests (id, code, project_id, item_id, qty, unit_id, stage_id, zone_id, requested_by_id, requested_at, needed_by, note, status, issued_qty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`,
  )
    .bind(
      id,
      code,
      d.projectId,
      d.itemId,
      d.qty,
      d.unitId ?? null,
      d.stageId ?? null,
      d.zoneId ?? null,
      actor.id,
      now,
      d.neededBy,
      d.note ?? null,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'store_request.create',
    entityKind: 'store_request',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, status: 'open', ...d }, 201)
})

storesRoutes.patch('/requests/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM store_requests WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Store request not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = storeReqUpdateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE store_requests
     SET qty = ?, needed_by = ?, note = ?, status = ?, issued_qty = ?, reject_note = ?
     WHERE id = ?`,
  )
    .bind(
      d.qty ?? existing.qty,
      d.neededBy ?? existing.needed_by,
      d.note !== undefined ? d.note : existing.note,
      d.status ?? existing.status,
      d.issuedQty ?? existing.issued_qty,
      d.rejectNote !== undefined ? d.rejectNote : existing.reject_note,
      id,
    )
    .run()

  return c.json({ ok: true, id })
})

storesRoutes.delete('/requests/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM store_requests WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Store request not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.requested_by_id), String(existing.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE store_requests SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true, id })
})

/* ── INDENTS ── */

const indentSchema = z.object({
  projectId: z.string().min(1),
  itemId: z.string().min(1),
  qty: z.number().positive(),
  neededBy: z.string().min(8),
  reason: z.string().max(1000).default(''),
  status: z.enum(['pending', 'ordered', 'rejected', 'cancelled']).optional(),
  poId: z.string().nullable().optional(),
})

storesRoutes.post('/indents', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = indentSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid indent', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const itemExists = await c.env.DB.prepare(`SELECT id FROM boq_items WHERE id = ? AND project_id = ? AND deleted_at IS NULL`)
    .bind(d.itemId, d.projectId)
    .first<{ id: string }>()
  if (!itemExists) {
    return c.json({ error: 'BOQ item not found in this project', code: 'INVALID_BOQ_ITEM' }, 400)
  }

  const id = `ind-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('IND')
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO indents (id, code, project_id, item_id, qty, raised_by_id, raised_at, needed_by, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
  )
    .bind(id, code, d.projectId, d.itemId, d.qty, actor.id, now, d.neededBy, d.reason.trim())
    .run()

  return c.json({ id, code, status: 'pending', ...d }, 201)
})

storesRoutes.patch('/indents/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM indents WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Indent not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = indentSchema.partial().safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid indent update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE indents SET qty = ?, needed_by = ?, reason = ?, status = ?, po_id = ? WHERE id = ?`,
  )
    .bind(
      d.qty ?? existing.qty,
      d.neededBy ?? existing.needed_by,
      d.reason?.trim() ?? existing.reason,
      d.status ?? existing.status,
      d.poId !== undefined ? d.poId : existing.po_id,
      id,
    )
    .run()

  return c.json({ ok: true, id })
})

storesRoutes.delete('/indents/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM indents WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Indent not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE indents SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true, id })
})

/* ── MATERIAL REQUESTS (Classic Procurement) ── */

const mrSchema = z.object({
  projectId: z.string().min(1),
  towerId: z.string().nullable().optional(),
  workPackageId: z.string().nullable().optional(),
  material: z.string().min(2).max(160),
  spec: z.string().max(160).default(''),
  qty: z.number().positive(),
  unit: z.string().min(1).max(32),
  requiredBy: z.string().min(8),
  urgency: z.enum(['normal', 'urgent', 'critical']).default('normal'),
  reason: z.string().max(1000).default(''),
  procurementId: z.string().min(1).default('u-sneha'),
  vendorId: z.string().nullable().optional(),
  stage: z
    .enum([
      'pm_review',
      'procurement',
      'vendor_confirmed',
      'po_created',
      'delivery',
      'fulfilled',
      'changes_requested',
      'rejected',
    ])
    .optional(),
})

storesRoutes.post('/material-requests', async (c) => {
  const actor = c.get('auth')
  const parsed = mrSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid material request', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `mr-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('REQ')

  await c.env.DB.prepare(
    `INSERT INTO material_requests (id, code, project_id, tower_id, work_package_id, material, spec, qty, unit, required_by, urgency, reason, stage, created_by_id, procurement_id, vendor_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.projectId,
      d.towerId ?? null,
      d.workPackageId ?? null,
      d.material.trim(),
      d.spec.trim(),
      d.qty,
      d.unit.trim(),
      d.requiredBy,
      d.urgency,
      d.reason.trim(),
      d.stage ?? 'pm_review',
      actor.id,
      d.procurementId,
      d.vendorId ?? null,
    )
    .run()

  return c.json({ id, code, stage: d.stage ?? 'pm_review', ...d }, 201)
})

storesRoutes.patch('/material-requests/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM material_requests WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Material request not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = mrSchema.partial().safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE material_requests
     SET material = ?, spec = ?, qty = ?, unit = ?, required_by = ?, urgency = ?, reason = ?, stage = ?, vendor_id = ?
     WHERE id = ?`,
  )
    .bind(
      d.material?.trim() ?? existing.material,
      d.spec?.trim() ?? existing.spec,
      d.qty ?? existing.qty,
      d.unit?.trim() ?? existing.unit,
      d.requiredBy ?? existing.required_by,
      d.urgency ?? existing.urgency,
      d.reason?.trim() ?? existing.reason,
      d.stage ?? existing.stage,
      d.vendorId !== undefined ? d.vendorId : existing.vendor_id,
      id,
    )
    .run()
  return c.json({ ok: true, id })
})

storesRoutes.delete('/material-requests/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM material_requests WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Material request not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE material_requests SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true, id })
})

/* ── PURCHASE ORDERS (Project & Store) ── */

const poSchema = z.object({
  projectId: z.string().min(1),
  vendorId: z.string().min(1),
  poScope: z.enum(['project', 'store']).default('project'),
  towerId: z.string().nullable().optional(),
  description: z.string().max(1000).default(''),
  lines: z.array(z.record(z.unknown())).min(1),
  totalInr: z.number().int().min(0).default(0),
  deliveryDate: z.string().min(8),
  mrIds: z.array(z.string()).default([]),
  indentIds: z.array(z.string()).default([]),
  status: z
    .enum(['pending', 'approved', 'rejected', 'changes_requested', 'part_received', 'received', 'cancelled'])
    .optional(),
})

storesRoutes.get('/purchase-orders', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId')
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM purchase_orders WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM purchase_orders WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`,
      ).all<Record<string, unknown>>()

  return c.json({
    purchaseOrders: rows.results
      .filter((r) => canAccessProject(user, String(r.project_id)))
      .map((r) => stripPurchaseOrderFinancials(r, user.canSeeFinance)),
  })
})

storesRoutes.post('/purchase-orders', async (c) => {
  const actor = c.get('auth')
  if (!canManageProcurement(actor.role)) return c.json({ error: 'Procurement access required', code: 'FORBIDDEN' }, 403)
  const parsed = poSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid purchase order', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `po-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode(d.poScope === 'store' ? 'SPO' : 'PO')

  await c.env.DB.prepare(
    `INSERT INTO purchase_orders (id, code, po_scope, vendor_id, project_id, tower_id, description, lines_json, total_inr, status, delivery_date, mr_ids_json, indent_ids_json, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.poScope,
      d.vendorId,
      d.projectId,
      d.towerId ?? null,
      d.description.trim(),
      JSON.stringify(d.lines),
      d.totalInr,
      d.status ?? 'pending',
      d.deliveryDate,
      JSON.stringify(d.mrIds),
      JSON.stringify(d.indentIds),
      actor.id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'po.create',
    entityKind: 'purchase_order',
    entityId: id,
    projectId: d.projectId,
    after: { code, totalInr: d.totalInr, vendorId: d.vendorId },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, status: d.status ?? 'pending', ...d }, 201)
})

storesRoutes.patch('/purchase-orders/:id', async (c) => {
  const actor = c.get('auth')
  if (!canManageProcurement(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Purchase order not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = poSchema.partial().safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid PO update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  const nextStatus = d.status ?? String(existing.status)
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `UPDATE purchase_orders
     SET vendor_id = ?, description = ?, lines_json = ?, total_inr = ?, status = ?, delivery_date = ?,
         decided_by_id = COALESCE(decided_by_id, ?), decided_at = COALESCE(decided_at, ?)
     WHERE id = ?`,
  )
    .bind(
      d.vendorId ?? existing.vendor_id,
      d.description?.trim() ?? existing.description,
      d.lines ? JSON.stringify(d.lines) : existing.lines_json,
      d.totalInr ?? existing.total_inr,
      nextStatus,
      d.deliveryDate ?? existing.delivery_date,
      nextStatus === 'approved' || nextStatus === 'rejected' ? actor.id : null,
      nextStatus === 'approved' || nextStatus === 'rejected' ? now : null,
      id,
    )
    .run()

  return c.json({ ok: true, id, status: nextStatus })
})

storesRoutes.delete('/purchase-orders/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Purchase order not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE purchase_orders SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()
  return c.json({ ok: true, id })
})

/* ── DELIVERIES, GRNs & MATERIAL USES ── */

const grnSchema = z.object({
  projectId: z.string().min(1),
  poId: z.string().min(1),
  lines: z.array(z.record(z.unknown())).min(1),
  challan: z.string().min(1).max(120),
  vehicle: z.string().max(40).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
})

storesRoutes.post('/grns', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = grnSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid GRN', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `grn-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('GRN')
  const now = new Date().toISOString()

  const poRow = await c.env.DB.prepare(`SELECT lines_json FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`)
    .bind(d.poId)
    .first<{ lines_json: string }>()

  const prevGrns = await c.env.DB.prepare(
    `SELECT lines_json FROM goods_receipts WHERE po_id = ? AND deleted_at IS NULL`,
  )
    .bind(d.poId)
    .all<{ lines_json: string }>()

  let nextPoStatus: 'part_received' | 'received' = 'part_received'
  if (poRow) {
    try {
      const poLines = JSON.parse(poRow.lines_json) as Array<{ itemId?: string; qty?: number }>
      const acceptedByItem = new Map<string, number>()
      const addLines = (arr: Array<Record<string, unknown>>) => {
        for (const l of arr) {
          const itemId = String(l.itemId || '')
          const acc = Number(l.accepted ?? l.received ?? 0)
          if (itemId) acceptedByItem.set(itemId, (acceptedByItem.get(itemId) || 0) + acc)
        }
      }
      for (const g of prevGrns.results) {
        addLines(JSON.parse(g.lines_json) as Array<Record<string, unknown>>)
      }
      addLines(d.lines)
      const fullyReceived =
        poLines.length > 0 &&
        poLines.every((pl) => pl.itemId && (acceptedByItem.get(pl.itemId) || 0) >= Number(pl.qty || 0))
      nextPoStatus = fullyReceived ? 'received' : 'part_received'
    } catch {
      /* fallback to part_received */
    }
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO goods_receipts (id, code, project_id, po_id, lines_json, challan, vehicle, note, received_by_id, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      code,
      d.projectId,
      d.poId,
      JSON.stringify(d.lines),
      d.challan.trim(),
      d.vehicle ?? null,
      d.note ?? null,
      actor.id,
      now,
    ),
    c.env.DB.prepare(`UPDATE purchase_orders SET status = ? WHERE id = ?`).bind(nextPoStatus, d.poId),
  ])

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'grn.create',
    entityKind: 'grn',
    entityId: id,
    projectId: d.projectId,
    after: { code, poId: d.poId, nextPoStatus, challan: d.challan },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, at: now, poStatus: nextPoStatus, ...d }, 201)
})

/* ── STORE DASHBOARD KPI SUMMARY ── */

storesRoutes.get('/dashboard/:projectId', async (c) => {
  const actor = c.get('auth')
  const projectId = c.req.param('projectId')
  if (!canAccessProject(actor, projectId)) return c.json({ error: 'Forbidden' }, 403)

  const [boqRes, reqRes, retRes, indRes, poRes, noteRes, grnRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM boq_items WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM store_requests WHERE project_id = ? AND status IN ('open','part_issued') AND deleted_at IS NULL ORDER BY needed_by ASC`).bind(projectId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM material_returns WHERE project_id = ? AND status = 'pending' AND deleted_at IS NULL ORDER BY at DESC`).bind(projectId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM indents WHERE project_id = ? AND status = 'pending' AND deleted_at IS NULL ORDER BY needed_by ASC`).bind(projectId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE project_id = ? AND po_scope = 'store' AND status IN ('approved','part_received') AND deleted_at IS NULL ORDER BY delivery_date ASC`).bind(projectId).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT item_id, qty, at FROM issue_notes WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all<{ item_id: string; qty: number; at: string }>(),
    c.env.DB.prepare(`SELECT lines_json FROM goods_receipts WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all<{ lines_json: string }>(),
  ])

  const receivedByItem = new Map<string, number>()
  for (const g of grnRes.results) {
    try {
      for (const l of JSON.parse(g.lines_json) as Array<{ itemId?: string; accepted?: number }>) {
        if (l.itemId) receivedByItem.set(l.itemId, (receivedByItem.get(l.itemId) || 0) + Number(l.accepted || 0))
      }
    } catch { /* ignore */ }
  }
  const issuedByItem = new Map<string, number>()
  const recentBurnByItem = new Map<string, number>()
  const weekAgo = Date.now() - 7 * 86400_000
  for (const n of noteRes.results) {
    issuedByItem.set(n.item_id, (issuedByItem.get(n.item_id) || 0) + Number(n.qty || 0))
    if (new Date(n.at).getTime() >= weekAgo) {
      recentBurnByItem.set(n.item_id, (recentBurnByItem.get(n.item_id) || 0) + Number(n.qty || 0))
    }
  }

  let lowStockCount = 0
  for (const b of boqRes.results) {
    const id = String(b.id)
    let carried = { received: 0, issued: 0 }
    try { carried = JSON.parse(String(b.carried_json || '{}')) } catch { /* ignore */ }
    const inStore = (carried.received || 0) + (receivedByItem.get(id) || 0) - ((carried.issued || 0) + (issuedByItem.get(id) || 0))
    const dailyRate = (recentBurnByItem.get(id) || 0) / 7
    const daysLeft = dailyRate > 0 ? Math.floor(Math.max(0, inStore) / dailyRate) : inStore <= 0 ? 0 : 999
    if (inStore <= 0 || daysLeft <= 7) lowStockCount++
  }

  return c.json({
    projectId,
    kpis: {
      toIssue: reqRes.results.length,
      lowStock: lowStockCount,
      comingIn: poRes.results.length,
      pendingReturns: retRes.results.length,
      pendingIndents: indRes.results.length,
    },
    openRequests: reqRes.results,
    pendingReturns: retRes.results,
    incomingOrders: poRes.results.map((po) => stripPurchaseOrderFinancials(po, actor.canSeeFinance)),
  })
})

/* ── ISSUE NOTES (Warehouse issues material against a site request) ── */

const issueNoteSchema = z.object({
  projectId: z.string().min(1),
  requestId: z.string().nullable().optional(),
  passId: z.string().nullable().optional(),
  itemId: z.string().min(1),
  qty: z.number().positive(),
  unitId: z.string().nullable().optional(),
  stageId: z.string().nullable().optional(),
  contractorId: z.string().nullable().optional(),
  engineerId: z.string().nullable().optional(),
  takenBy: z.string().min(1).max(120),
})

storesRoutes.post('/issue-notes', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = issueNoteSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid issue note', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `iss-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('MIN')
  const now = new Date().toISOString()

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO issue_notes (id, code, project_id, request_id, pass_id, item_id, qty, unit_id, stage_id, contractor_id, engineer_id, issued_by_id, taken_by, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      code,
      d.projectId,
      d.requestId ?? null,
      d.passId ?? null,
      d.itemId,
      d.qty,
      d.unitId ?? null,
      d.stageId ?? null,
      d.contractorId ?? null,
      d.engineerId ?? null,
      actor.id,
      d.takenBy.trim(),
      now,
    ),
  ]

  let reqStatus: string | undefined
  if (d.requestId) {
    const req = await c.env.DB.prepare(
      `SELECT qty, issued_qty, requested_by_id FROM store_requests WHERE id = ? AND deleted_at IS NULL`,
    )
      .bind(d.requestId)
      .first<{ qty: number; issued_qty: number; requested_by_id: string }>()
    if (req) {
      const nextIssued = Number(req.issued_qty || 0) + d.qty
      reqStatus = nextIssued >= Number(req.qty) ? 'issued' : 'part_issued'
      stmts.push(
        c.env.DB.prepare(`UPDATE store_requests SET issued_qty = ?, status = ? WHERE id = ?`).bind(
          nextIssued,
          reqStatus,
          d.requestId,
        ),
      )
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO notifications (id, user_id, kind, title, body, entity_kind, entity_id, project_id)
           VALUES (?, ?, 'material', ?, ?, 'store_request', ?, ?)`,
        ).bind(
          `n-${crypto.randomUUID().slice(0, 8)}`,
          req.requested_by_id,
          `Material issued (${code})`,
          `${d.qty} issued to ${d.takenBy.trim()} from site store.`,
          d.requestId,
          d.projectId,
        ),
      )
    }
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'issue_note.create',
    entityKind: 'issue_note',
    entityId: id,
    projectId: d.projectId,
    after: { code, requestId: d.requestId, itemId: d.itemId, qty: d.qty, takenBy: d.takenBy },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, at: now, requestStatus: reqStatus, ...d }, 201)
})

/* ── MATERIAL RETURNS (Extra site materials returned from tasks/issues/units back to warehouse) ── */

const returnCreateSchema = z.object({
  projectId: z.string().min(1),
  itemId: z.string().min(1),
  unitId: z.string().nullable().optional(),
  linkedTaskId: z.string().nullable().optional(),
  linkedIssueId: z.string().nullable().optional(),
  engineerId: z.string().optional(),
  qty: z.number().positive(),
  reason: z.string().max(600).default(''),
})

const returnReceiveSchema = z.object({
  receivedQty: z.number().min(0),
  conditionNote: z.string().max(600).nullable().optional(),
})

storesRoutes.post('/returns', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = returnCreateSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid return', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `ret-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('RET')
  const now = new Date().toISOString()

  await c.env.DB.prepare(
    `INSERT INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
  )
    .bind(
      id,
      code,
      d.projectId,
      d.itemId,
      d.unitId ?? null,
      d.linkedTaskId ?? null,
      d.linkedIssueId ?? null,
      d.engineerId || actor.id,
      d.qty,
      d.reason.trim(),
      now,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'material_return.create',
    entityKind: 'material_return',
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, code, status: 'pending', at: now, ...d }, 201)
})

storesRoutes.patch('/returns/:id/receive', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(
    `SELECT * FROM material_returns WHERE id = ? AND deleted_at IS NULL`,
  )
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Return note not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = returnReceiveSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid received quantity', code: 'VALIDATION_ERROR' }, 400)

  const now = new Date().toISOString()
  await c.env.DB.prepare(
    `UPDATE material_returns
     SET status = 'received', received_qty = ?, condition_note = ?, received_by_id = ?, received_at = ?
     WHERE id = ?`,
  )
    .bind(parsed.data.receivedQty, parsed.data.conditionNote ?? null, actor.id, now, id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'material_return.receive',
    entityKind: 'material_return',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { receivedQty: parsed.data.receivedQty, conditionNote: parsed.data.conditionNote },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: 'received', receivedQty: parsed.data.receivedQty, receivedAt: now })
})

/* ── MATERIAL USES (Site engineer accounts for issued materials & triggers returns) ── */

const materialUseSchema = z.object({
  projectId: z.string().min(1),
  itemId: z.string().min(1),
  unitId: z.string().min(1),
  stageId: z.string().nullable().optional(),
  used: z.number().min(0).default(0),
  rework: z.number().min(0).default(0),
  wasted: z.number().min(0).default(0),
  returned: z.number().min(0).default(0),
  moved: z.number().min(0).default(0),
  movedToUnitId: z.string().nullable().optional(),
  reworkInspectionId: z.string().nullable().optional(),
  linkedTaskId: z.string().nullable().optional(),
  linkedIssueId: z.string().nullable().optional(),
  note: z.string().max(600).nullable().optional(),
})

storesRoutes.post('/material-uses', async (c) => {
  const actor = c.get('auth')
  if (!canManageStores(actor.role)) return c.json({ error: 'Forbidden' }, 403)
  const parsed = materialUseSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid material use log', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `use-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('USE')
  const now = new Date().toISOString()
  let returnId: string | null = null
  let returnCode: string | null = null
  const stmts: D1PreparedStatement[] = []

  if (d.returned > 0) {
    returnId = `ret-${crypto.randomUUID().slice(0, 8)}`
    returnCode = generateSafeCode('RET')
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      ).bind(
        returnId,
        returnCode,
        d.projectId,
        d.itemId,
        d.unitId,
        d.linkedTaskId ?? null,
        d.linkedIssueId ?? null,
        actor.id,
        d.returned,
        d.note?.trim() || 'Extra material returned from site work',
        now,
      ),
    )
  }

  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO material_uses (id, code, project_id, item_id, unit_id, stage_id, engineer_id, used_qty, rework_qty, wasted_qty, returned_qty, moved_qty, moved_to_unit_id, rework_inspection_id, return_id, note, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      code,
      d.projectId,
      d.itemId,
      d.unitId,
      d.stageId ?? null,
      actor.id,
      d.used,
      d.rework,
      d.wasted,
      d.returned,
      d.moved,
      d.movedToUnitId ?? null,
      d.reworkInspectionId ?? null,
      returnId,
      d.note ?? null,
      now,
    ),
  )

  await c.env.DB.batch(stmts)
  return c.json({ id, code, returnId, returnCode, at: now, ...d }, 201)
})

/* ── STORE PO DECISION (Executive / Project Lead / PM) ── */

const poDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().max(600).optional(),
})

storesRoutes.patch('/purchase-orders/:id/decide', async (c) => {
  const actor = c.get('auth')
  if (!['executive', 'project_lead', 'project_manager'].includes(actor.role)) {
    return c.json({ error: 'Approval role required', code: 'FORBIDDEN' }, 403)
  }
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Purchase order not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = poDecisionSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid decision', code: 'VALIDATION_ERROR' }, 400)

  const now = new Date().toISOString()
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `UPDATE purchase_orders SET status = ?, decided_by_id = ?, decided_at = ? WHERE id = ?`,
    ).bind(parsed.data.decision, actor.id, now, id),
  ]

  if (existing.approval_id) {
    stmts.push(
      c.env.DB.prepare(
        `UPDATE approvals SET status = ?, decided_by_id = ?, decided_at = ?, decision_note = COALESCE(?, decision_note) WHERE id = ?`,
      ).bind(parsed.data.decision, actor.id, now, parsed.data.note ?? null, String(existing.approval_id)),
    )
  }

  // If rejected, release linked indents back to pending so store can re-order
  if (parsed.data.decision === 'rejected' && existing.indent_ids_json) {
    try {
      const indentIds = JSON.parse(String(existing.indent_ids_json)) as string[]
      for (const indId of indentIds) {
        stmts.push(
          c.env.DB.prepare(`UPDATE indents SET status = 'pending', po_id = NULL WHERE id = ?`).bind(indId),
        )
      }
    } catch { /* ignore */ }
  }

  await c.env.DB.batch(stmts)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: `po.${parsed.data.decision}`,
    entityKind: 'purchase_order',
    entityId: id,
    projectId: String(existing.project_id),
    after: parsed.data,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: parsed.data.decision, decidedAt: now })
})

/* ── CONTRACTOR MATERIAL RECONCILIATIONS ── */

const reconSchema = z.object({
  projectId: z.string().min(1),
  contractorId: z.string().min(1),
  asOf: z.string().min(8),
  lines: z.array(z.record(z.unknown())).default([]),
  status: z.enum(['draft', 'shared', 'agreed', 'disputed', 'to_billing']).default('draft'),
  note: z.string().max(600).nullable().optional(),
})

storesRoutes.post('/reconciliations', async (c) => {
  const actor = c.get('auth')
  if (!actor.canSeeFinance) return c.json({ error: 'Finance role required', code: 'FORBIDDEN' }, 403)
  const parsed = reconSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid reconciliation', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const id = `rec-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode('REC')
  const now = new Date().toISOString()
  const history = [{ at: now, byId: actor.id, text: d.note?.trim() || 'Prepared reconciliation' }]

  await c.env.DB.prepare(
    `INSERT INTO reconciliations (id, code, project_id, contractor_id, as_of, prepared_by_id, prepared_at, lines_json, status, note, history_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      code,
      d.projectId,
      d.contractorId,
      d.asOf,
      actor.id,
      now,
      JSON.stringify(d.lines),
      d.status,
      d.note ?? null,
      JSON.stringify(history),
    )
    .run()

  return c.json({ id, code, preparedAt: now, ...d }, 201)
})

storesRoutes.patch('/reconciliations/:id', async (c) => {
  const actor = c.get('auth')
  if (!actor.canSeeFinance) return c.json({ error: 'Finance role required', code: 'FORBIDDEN' }, 403)
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM reconciliations WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Reconciliation not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const body = (await c.req.json().catch(() => ({}))) as { status?: string; note?: string }
  const now = new Date().toISOString()
  let history: Array<{ at: string; byId: string; text: string }> = []
  try {
    history = JSON.parse(String(existing.history_json || '[]'))
  } catch { /* ignore */ }
  history.push({ at: now, byId: actor.id, text: body.note?.trim() || `Moved to ${body.status || existing.status}` })

  await c.env.DB.prepare(
    `UPDATE reconciliations SET status = ?, note = ?, history_json = ? WHERE id = ?`,
  )
    .bind(body.status || existing.status, body.note !== undefined ? body.note : existing.note, JSON.stringify(history), id)
    .run()

  return c.json({ ok: true, id, status: body.status || existing.status })
})
