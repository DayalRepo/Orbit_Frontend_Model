import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, canApproveInvoices, canDeleteRecord, generateSafeCode } from '../lib/scope'
import { writeAuditLog } from '../lib/audit'

export const invoicesRoutes = new Hono<HonoAppEnv>()
invoicesRoutes.use('*', requireAuth)

const invoiceLineSchema = z.object({
  description: z.string().min(1).max(200),
  qty: z.number().positive(),
  unit: z.string().min(1).max(32),
  rateInr: z.number().min(0),
  amountInr: z.number().min(0),
})

const createInvoiceSchema = z.object({
  projectId: z.string().min(1),
  orgId: z.string().min(1),
  poId: z.string().nullable().optional(),
  reconciliationId: z.string().nullable().optional(),
  invoiceType: z.enum(['ra_bill', 'vendor_invoice', 'advance', 'retention_release']).default('ra_bill'),
  invoiceNumber: z.string().min(2).max(80),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(''),
  invoiceDate: z.string().min(8),
  dueDate: z.string().min(8),
  lineItems: z.array(invoiceLineSchema).min(1),
  gstInr: z.number().int().min(0).default(0),
  retentionInr: z.number().int().min(0).default(0),
  recoveryDeductionInr: z.number().int().min(0).default(0),
  status: z
    .enum([
      'draft',
      'submitted',
      'pm_verified',
      'commercial_checked',
      'approved',
      'rework_requested',
      'rejected',
      'paid',
      'void',
    ])
    .default('submitted'),
})

const updateInvoiceSchema = createInvoiceSchema.partial().extend({
  decisionNote: z.string().max(500).nullable().optional(),
})

invoicesRoutes.get('/', async (c) => {
  const user = c.get('auth')
  if (!user.canSeeFinance) {
    return c.json({ error: 'Financial records are restricted for your role.', code: 'FINANCE_FORBIDDEN' }, 403)
  }

  const projectId = c.req.query('projectId')
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: 'Forbidden', code: 'FORBIDDEN' }, 403)
  }
  const rows = projectId
    ? await c.env.DB.prepare(
        `SELECT * FROM invoices WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
      )
        .bind(projectId)
        .all<Record<string, unknown>>()
    : await c.env.DB.prepare(
        `SELECT * FROM invoices WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`,
      ).all<Record<string, unknown>>()

  return c.json({
    invoices: rows.results
      .filter((r) => canAccessProject(user, String(r.project_id)))
      .map((r) => ({
        ...r,
        lineItems: typeof r.line_items_json === 'string' ? JSON.parse(r.line_items_json) : [],
      })),
  })
})

invoicesRoutes.post('/', async (c) => {
  const actor = c.get('auth')
  if (!actor.canSeeFinance) {
    return c.json({ error: 'Financial access required.', code: 'FINANCE_FORBIDDEN' }, 403)
  }
  const parsed = createInvoiceSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid invoice', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: 'Forbidden' }, 403)

  const subtotalInr = Math.round(d.lineItems.reduce((sum, l) => sum + l.amountInr, 0))
  const netPayableInr = Math.max(0, subtotalInr + d.gstInr - d.retentionInr - d.recoveryDeductionInr)
  const id = `inv-${crypto.randomUUID().slice(0, 8)}`
  const invoiceCode = generateSafeCode('INV')

  await c.env.DB.prepare(
    `INSERT INTO invoices (
      id, invoice_code, project_id, org_id, po_id, reconciliation_id, invoice_type, invoice_number,
      title, description, invoice_date, due_date, line_items_json, subtotal_inr, gst_inr,
      retention_inr, recovery_deduction_inr, net_payable_inr, status, submitted_by_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      invoiceCode,
      d.projectId,
      d.orgId,
      d.poId ?? null,
      d.reconciliationId ?? null,
      d.invoiceType,
      d.invoiceNumber.trim(),
      d.title.trim(),
      d.description.trim(),
      d.invoiceDate,
      d.dueDate,
      JSON.stringify(d.lineItems),
      subtotalInr,
      d.gstInr,
      d.retentionInr,
      d.recoveryDeductionInr,
      netPayableInr,
      d.status,
      actor.id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'invoice.create',
    entityKind: 'invoice',
    entityId: id,
    projectId: d.projectId,
    after: { invoiceCode, subtotalInr, netPayableInr, ...d },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, invoiceCode, subtotalInr, netPayableInr, ...d }, 201)
})

invoicesRoutes.patch('/:id', async (c) => {
  const actor = c.get('auth')
  if (!actor.canSeeFinance) {
    return c.json({ error: 'Financial access required.', code: 'FINANCE_FORBIDDEN' }, 403)
  }
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, 404)
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: 'Forbidden' }, 403)

  const parsed = updateInvoiceSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return c.json({ error: 'Invalid invoice update', code: 'VALIDATION_ERROR' }, 400)
  const d = parsed.data

  const nextStatus = d.status ?? String(existing.status)
  if (
    (nextStatus === 'approved' || nextStatus === 'paid' || nextStatus === 'rejected') &&
    nextStatus !== existing.status &&
    !canApproveInvoices(actor.role)
  ) {
    return c.json({ error: 'Only Executive, PM, or Commercial can approve/pay invoices.', code: 'FORBIDDEN' }, 403)
  }

  const lineItems = d.lineItems ?? (JSON.parse(String(existing.line_items_json || '[]')) as Array<{ amountInr: number }>)
  const subtotalInr = Math.round(lineItems.reduce((sum, l) => sum + l.amountInr, 0))
  const gstInr = d.gstInr ?? Number(existing.gst_inr || 0)
  const retentionInr = d.retentionInr ?? Number(existing.retention_inr || 0)
  const recoveryInr = d.recoveryDeductionInr ?? Number(existing.recovery_deduction_inr || 0)
  const netPayableInr = Math.max(0, subtotalInr + gstInr - retentionInr - recoveryInr)

  const now = new Date().toISOString()
  const verifiedBy =
    nextStatus === 'pm_verified' || nextStatus === 'commercial_checked'
      ? actor.id
      : (existing.verified_by_id as string | null)
  const approvedBy =
    nextStatus === 'approved'
      ? (existing.approved_by_id as string | null) || actor.id
      : (existing.approved_by_id as string | null)
  const paidAt =
    nextStatus === 'paid'
      ? (existing.paid_at as string | null) || now
      : (existing.paid_at as string | null)

  await c.env.DB.prepare(
    `UPDATE invoices
     SET org_id = ?, po_id = ?, reconciliation_id = ?, invoice_type = ?, invoice_number = ?, title = ?, description = ?,
         invoice_date = ?, due_date = ?, line_items_json = ?, subtotal_inr = ?, gst_inr = ?, retention_inr = ?,
         recovery_deduction_inr = ?, net_payable_inr = ?, status = ?, verified_by_id = ?, approved_by_id = ?,
         decision_note = ?, paid_at = ?
     WHERE id = ?`,
  )
    .bind(
      d.orgId ?? existing.org_id,
      d.poId !== undefined ? d.poId : existing.po_id,
      d.reconciliationId !== undefined ? d.reconciliationId : existing.reconciliation_id,
      d.invoiceType ?? existing.invoice_type,
      d.invoiceNumber?.trim() ?? existing.invoice_number,
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.invoiceDate ?? existing.invoice_date,
      d.dueDate ?? existing.due_date,
      JSON.stringify(lineItems),
      subtotalInr,
      gstInr,
      retentionInr,
      recoveryInr,
      netPayableInr,
      nextStatus,
      verifiedBy,
      approvedBy,
      d.decisionNote !== undefined ? d.decisionNote : existing.decision_note,
      paidAt,
      id,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'invoice.update',
    entityKind: 'invoice',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, subtotalInr, netPayableInr, status: nextStatus },
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id, status: nextStatus, netPayableInr })
})

invoicesRoutes.delete('/:id', async (c) => {
  const actor = c.get('auth')
  if (!actor.canSeeFinance) return c.json({ error: 'Financial access required.' }, 403)

  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL`)
    .bind(id)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Invoice not found', code: 'NOT_FOUND' }, 404)
  if (!canDeleteRecord(actor, String(existing.submitted_by_id), String(existing.project_id))) {
    return c.json({ error: 'Not allowed to delete this invoice', code: 'FORBIDDEN' }, 403)
  }

  await c.env.DB.prepare(
    `UPDATE invoices SET status = 'void', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(id)
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'invoice.delete',
    entityKind: 'invoice',
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get('ipHash'),
  })

  return c.json({ ok: true, id })
})
