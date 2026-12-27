import { useMemo, useState } from 'react'
import { CheckCircle2, Pencil, Plus, Receipt, RotateCcw, Trash2 } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty, Panel, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { AttachmentGallery } from '@/components/media/AttachmentGallery'
import { useOrbit } from '@/store/useOrbitStore'
import { todayIST } from '@/data/clock'
import { fmtDate, inr } from '@/utils/format'
import { toast } from '@/store/ui'
import type { Scope } from '@/utils/scope'
import type { ID, Invoice, InvoiceLineItem, InvoiceStatus, InvoiceType } from '@/types'

const STATUS_TONE: Record<InvoiceStatus, 'neutral' | 'warn' | 'tint' | 'ok' | 'bad' | 'accent'> = {
  draft: 'neutral',
  submitted: 'warn',
  pm_verified: 'tint',
  commercial_checked: 'tint',
  approved: 'ok',
  rework_requested: 'accent',
  rejected: 'bad',
  paid: 'ok',
  void: 'bad',
}

export function InvoicesSection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const invoices = useOrbit((s) => s.db.invoices)
  const orgs = useOrbit((s) => s.db.orgs)
  const purchaseOrders = useOrbit((s) => s.db.purchaseOrders)
  const reconciliations = useOrbit((s) => s.db.reconciliations)
  const createInvoice = useOrbit((s) => s.createInvoice)
  const updateInvoice = useOrbit((s) => s.updateInvoice)
  const deleteInvoice = useOrbit((s) => s.deleteInvoice)

  const [editing, setEditing] = useState<Invoice | 'new' | null>(null)
  const [detail, setDetail] = useState<Invoice | null>(null)
  const [deleting, setDeleting] = useState<Invoice | null>(null)

  const projectInvoices = useMemo(
    () => (invoices ?? []).filter((inv) => inv.projectId === projectId),
    [invoices, projectId],
  )

  if (!scope.canSeeFinance) {
    return <Empty text="Invoices and contractor bills are restricted to roles with financial access." />
  }

  const totalNet = projectInvoices.reduce((s, i) => s + i.netPayableInr, 0)
  const pendingCount = projectInvoices.filter((i) => !['paid', 'rejected', 'void'].includes(i.status)).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section font-semibold text-ink">Invoices & Contractor RA Bills</h2>
          <p className="text-meta text-ink-2">
            Track RA bills, vendor tax invoices, GST, retention, and material recovery deductions.
          </p>
        </div>
        <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => setEditing('new')}>
          New invoice
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Panel className="p-3.5">
          <p className="text-meta text-ink-2">Total invoices</p>
          <p className="mt-1 font-code text-title font-semibold text-ink">{projectInvoices.length}</p>
        </Panel>
        <Panel className="p-3.5">
          <p className="text-meta text-ink-2">Awaiting payout</p>
          <p className="mt-1 font-code text-title font-semibold text-accent">{pendingCount}</p>
        </Panel>
        <Panel className="col-span-2 p-3.5 sm:col-span-1">
          <p className="text-meta text-ink-2">Net payable value</p>
          <p className="mt-1 font-code text-title font-semibold text-ink">{inr(totalNet)}</p>
        </Panel>
      </div>

      {projectInvoices.length === 0 ? (
        <Empty text="No invoices or RA bills logged for this project yet." />
      ) : (
        <Panel className="divide-y divide-line">
          {projectInvoices.map((inv) => {
            const org = orgs.find((o) => o.id === inv.orgId)
            return (
              <div key={inv.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-meta font-semibold text-ink">{inv.invoiceCode}</span>
                    <span className="font-code text-meta text-ink-3">{inv.invoiceNumber}</span>
                    <Status tone={STATUS_TONE[inv.status]}>{inv.status.replace('_', ' ')}</Status>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(inv)}
                    className="block text-left text-body font-medium text-ink hover:text-tint"
                  >
                    {inv.title}
                  </button>
                  <p className="text-label text-ink-2">{inv.description}</p>
                  <p className="text-meta text-ink-3">
                    {org?.name ?? 'Vendor'} · Due {fmtDate(inv.dueDate)} · Retention {inr(inv.retentionInr)} · Recovery {inr(inv.recoveryDeductionInr)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-2">
                  <p className="font-code text-section font-semibold text-ink">{inr(inv.netPayableInr)}</p>
                  <div className="flex flex-wrap items-center gap-1">
                    {inv.status === 'submitted' && (
                      <Button
                        size="sm"
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'pm_verified' })
                          toast(`${inv.invoiceCode} PM verified`)
                        }}
                      >
                        Verify
                      </Button>
                    )}
                    {inv.status === 'pm_verified' && (
                      <Button
                        size="sm"
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'commercial_checked' })
                          toast(`${inv.invoiceCode} commercially checked`)
                        }}
                      >
                        Commercial check
                      </Button>
                    )}
                    {(inv.status === 'pm_verified' || inv.status === 'commercial_checked') && (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<CheckCircle2 size={14} />}
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'approved' })
                          toast(`${inv.invoiceCode} approved`)
                        }}
                      >
                        Approve
                      </Button>
                    )}
                    {inv.status === 'rework_requested' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'submitted', decisionNote: undefined })
                          toast(`${inv.invoiceCode} resubmitted for verification`)
                        }}
                      >
                        Resubmit
                      </Button>
                    )}
                    {inv.status === 'approved' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'paid' })
                          toast(`${inv.invoiceCode} marked paid`)
                        }}
                      >
                        Mark paid
                      </Button>
                    )}
                    {(inv.status === 'submitted' || inv.status === 'pm_verified' || inv.status === 'commercial_checked') && (
                      <IconButton
                        label="Request rework"
                        onClick={() => {
                          updateInvoice(inv.id, { status: 'rework_requested', decisionNote: 'Measurement verification needed' })
                          toast(`${inv.invoiceCode} sent back for rework`)
                        }}
                      >
                        <RotateCcw size={14} />
                      </IconButton>
                    )}
                    <IconButton label="Edit invoice" onClick={() => setEditing(inv)}>
                      <Pencil size={15} />
                    </IconButton>
                    <IconButton label="Delete invoice" onClick={() => setDeleting(inv)}>
                      <Trash2 size={15} className="text-bad" />
                    </IconButton>
                  </div>
                </div>
              </div>
            )
          })}
        </Panel>
      )}

      {editing && (
        <InvoiceFormSheet
          initial={editing === 'new' ? undefined : editing}
          projectId={projectId}
          orgs={orgs}
          purchaseOrders={purchaseOrders.filter((p) => p.projectId === projectId)}
          reconciliations={reconciliations.filter((r) => r.projectId === projectId)}
          onClose={() => setEditing(null)}
          onSave={(payload) => {
            if (editing === 'new') {
              const created = createInvoice(payload)
              toast(`Created ${created.invoiceCode}`)
            } else {
              updateInvoice(editing.id, payload)
              toast(`Updated ${editing.invoiceCode}`)
            }
            setEditing(null)
          }}
        />
      )}

      {detail && (
        <Sheet title={`${detail.invoiceCode} · ${detail.invoiceNumber}`} onClose={() => setDetail(null)}>
          <div className="space-y-4">
            <div>
              <h3 className="text-section font-semibold text-ink">{detail.title}</h3>
              <p className="mt-1 text-body text-ink-2">{detail.description}</p>
            </div>
            <div className="divide-y divide-line rounded-panel border border-line bg-surface">
              {detail.lineItems.map((l, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-2 text-label">
                  <div>
                    <p className="font-medium text-ink">{l.description}</p>
                    <p className="text-meta text-ink-3">
                      {l.qty} {l.unit} × {inr(l.rateInr)}
                    </p>
                  </div>
                  <span className="font-code font-medium text-ink">{inr(l.amountInr)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 rounded-panel bg-canvas p-3 text-label">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-code">{inr(detail.subtotalInr)}</span></div>
              <div className="flex justify-between"><span>GST</span><span className="font-code">+ {inr(detail.gstInr)}</span></div>
              <div className="flex justify-between text-ink-2"><span>Retention</span><span className="font-code">- {inr(detail.retentionInr)}</span></div>
              <div className="flex justify-between text-ink-2"><span>Material recovery</span><span className="font-code">- {inr(detail.recoveryDeductionInr)}</span></div>
              <div className="flex justify-between border-t border-line pt-2 text-body font-semibold text-ink">
                <span>Net payable</span>
                <span className="font-code">{inr(detail.netPayableInr)}</span>
              </div>
            </div>
            <AttachmentGallery projectId={projectId} entityKind="invoice" entityId={detail.id} isFinancial />
          </div>
        </Sheet>
      )}

      {deleting && (
        <Sheet
          title={`Delete ${deleting.invoiceCode}?`}
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button onClick={() => setDeleting(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteInvoice(deleting.id)
                  toast(`Deleted ${deleting.invoiceCode}`)
                  setDeleting(null)
                }}
              >
                Delete invoice
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">
            This removes invoice <strong>{deleting.invoiceNumber}</strong> ({inr(deleting.netPayableInr)}).
          </p>
        </Sheet>
      )}
    </div>
  )
}

function InvoiceFormSheet({
  initial,
  projectId,
  orgs,
  purchaseOrders,
  reconciliations,
  onClose,
  onSave,
}: {
  initial?: Invoice
  projectId: ID
  orgs: { id: ID; name: string; type: string }[]
  purchaseOrders: { id: ID; code: string }[]
  reconciliations: { id: ID; code: string; asOf: string }[]
  onClose: () => void
  onSave: (data: Omit<Invoice, 'id' | 'invoiceCode' | 'subtotalInr' | 'netPayableInr' | 'submittedById' | 'createdAt'>) => void
}) {
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(initial?.invoiceType ?? 'ra_bill')
  const [orgId, setOrgId] = useState(initial?.orgId ?? orgs[0]?.id ?? 'o-balaji')
  const [poId, setPoId] = useState(initial?.poId ?? '')
  const [reconciliationId, setReconciliationId] = useState(initial?.reconciliationId ?? '')
  const [invoiceNumber, setInvoiceNumber] = useState(initial?.invoiceNumber ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [invoiceDate, setInvoiceDate] = useState(initial?.invoiceDate ?? todayIST())
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? todayIST())
  const [gstInr, setGstInr] = useState(initial?.gstInr ?? 0)
  const [retentionInr, setRetentionInr] = useState(initial?.retentionInr ?? 0)
  const [recoveryDeductionInr, setRecoveryDeductionInr] = useState(initial?.recoveryDeductionInr ?? 0)
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>(
    initial?.lineItems.length
      ? initial.lineItems
      : [{ description: 'Civil work execution', qty: 1, unit: 'LS', rateInr: 100000, amountInr: 100000 }],
  )
  const [error, setError] = useState<string | null>(null)

  const subtotal = lineItems.reduce((s, l) => s + l.amountInr, 0)
  const net = Math.max(0, subtotal + gstInr - retentionInr - recoveryDeductionInr)

  function updateLine(idx: number, patch: Partial<InvoiceLineItem>) {
    setLineItems((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l
        const next = { ...l, ...patch }
        next.amountInr = Math.round(next.qty * next.rateInr)
        return next
      }),
    )
  }

  function submit() {
    if (invoiceNumber.trim().length < 2) return setError('Enter the invoice / RA bill number.')
    if (title.trim().length < 2) return setError('Enter a clear invoice title.')
    onSave({
      projectId,
      orgId,
      poId: poId || undefined,
      reconciliationId: reconciliationId || undefined,
      invoiceType,
      invoiceNumber: invoiceNumber.trim(),
      title: title.trim(),
      description: description.trim(),
      invoiceDate,
      dueDate,
      lineItems,
      gstInr,
      retentionInr,
      recoveryDeductionInr,
      status: initial?.status ?? 'submitted',
    })
  }

  return (
    <Sheet
      title={initial ? `Edit ${initial.invoiceCode}` : 'Create invoice / RA bill'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {initial ? 'Save invoice' : 'Submit invoice'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Bill type</span>
            <select
              value={invoiceType}
              onChange={(e) => setInvoiceType(e.target.value as InvoiceType)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="ra_bill">Contractor RA Bill</option>
              <option value="vendor_invoice">Vendor Tax Invoice</option>
              <option value="advance">Mobilisation Advance</option>
              <option value="retention_release">Retention Release</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Contractor / Supplier</span>
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-label font-medium text-ink">Invoice / Bill #</span>
            <input
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="e.g. SBS/PLM/RA-15"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body max-md:h-12"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Invoice date</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-label max-md:h-12"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-label max-md:h-12"
            />
          </label>
        </div>

        {(purchaseOrders.length > 0 || reconciliations.length > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-label font-medium text-ink">Linked PO (optional)</span>
              <select
                value={poId}
                onChange={(e) => setPoId(e.target.value)}
                className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label max-md:h-12"
              >
                <option value="">None</option>
                {purchaseOrders.map((po) => (
                  <option key={po.id} value={po.id}>{po.code}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Material reconciliation (optional)</span>
              <select
                value={reconciliationId}
                onChange={(e) => setReconciliationId(e.target.value)}
                className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label max-md:h-12"
              >
                <option value="">None</option>
                {reconciliations.map((rec) => (
                  <option key={rec.id} value={rec.id}>{rec.code} · {fmtDate(rec.asOf)}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        <label className="block">
          <span className="text-label font-medium text-ink">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Road 8 RCC Superstructure RA Bill 15"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        <label className="block">
          <span className="text-label font-medium text-ink">Description</span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-control border border-line-strong bg-surface p-2.5 text-body"
          />
        </label>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-label font-medium text-ink">Line items</span>
            <Button
              size="sm"
              onClick={() =>
                setLineItems((prev) => [...prev, { description: '', qty: 1, unit: 'sqm', rateInr: 0, amountInr: 0 }])
              }
            >
              + Add line
            </Button>
          </div>
          {lineItems.map((l, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <input
                value={l.description}
                onChange={(e) => updateLine(idx, { description: e.target.value })}
                placeholder="Work item"
                className="col-span-5 h-9 rounded-control border border-line-strong bg-surface px-2 text-label"
              />
              <input
                type="number"
                value={l.qty}
                onChange={(e) => updateLine(idx, { qty: Number(e.target.value) || 0 })}
                className="col-span-2 h-9 rounded-control border border-line-strong bg-surface px-2 font-code text-label"
              />
              <input
                value={l.unit}
                onChange={(e) => updateLine(idx, { unit: e.target.value })}
                className="col-span-2 h-9 rounded-control border border-line-strong bg-surface px-2 text-label"
              />
              <input
                type="number"
                value={l.rateInr}
                onChange={(e) => updateLine(idx, { rateInr: Number(e.target.value) || 0 })}
                placeholder="Rate"
                className="col-span-3 h-9 rounded-control border border-line-strong bg-surface px-2 font-code text-label"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="text-meta font-medium text-ink">GST (₹)</span>
            <input
              type="number"
              value={gstInr}
              onChange={(e) => setGstInr(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-control border border-line-strong bg-surface px-2 font-code text-label"
            />
          </label>
          <label className="block">
            <span className="text-meta font-medium text-ink">Retention (₹)</span>
            <input
              type="number"
              value={retentionInr}
              onChange={(e) => setRetentionInr(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-control border border-line-strong bg-surface px-2 font-code text-label"
            />
          </label>
          <label className="block">
            <span className="text-meta font-medium text-ink">Recovery (₹)</span>
            <input
              type="number"
              value={recoveryDeductionInr}
              onChange={(e) => setRecoveryDeductionInr(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-control border border-line-strong bg-surface px-2 font-code text-label"
            />
          </label>
        </div>

        <div className="flex items-center justify-between rounded-control bg-subtle px-3 py-2 text-label font-semibold">
          <span>Net Payable</span>
          <span className="font-code text-body text-ink">{inr(net)}</span>
        </div>

        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export { Receipt }
