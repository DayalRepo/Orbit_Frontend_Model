import { useMemo, useState } from 'react'
import { CheckCircle2, ClipboardList, Pencil, Plus, Printer, ShieldCheck, Trash2, Truck } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty, Panel, Status, Tabs } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { AttachmentGallery } from '@/components/media/AttachmentGallery'
import { useOrbit } from '@/store/useOrbitStore'
import { printOrShareHtml } from '@/platform/files'
import { fmtDate } from '@/utils/format'
import { todayIST } from '@/data/clock'
import { toast } from '@/store/ui'
import type { Scope } from '@/utils/scope'
import type { ID, MaterialPass, MaterialPassItem, MaterialPassStatus, MaterialPassType, Urgency } from '@/types'

const PASS_TYPE_LABEL: Record<MaterialPassType, string> = {
  need_pass: 'Need Pass',
  material_issue: 'Material Issue Pass',
  gate_out: 'Gate Out Pass',
  gate_in: 'Gate In Pass',
  transfer: 'Inter-Villa Transfer',
  return: 'Return Pass',
}

const PASS_STATUS_TONE: Record<MaterialPassStatus, 'neutral' | 'tint' | 'ok' | 'warn' | 'bad' | 'accent'> = {
  draft: 'neutral',
  pending_approval: 'warn',
  approved: 'tint',
  issued: 'ok',
  gate_verified: 'ok',
  completed: 'ok',
  void: 'bad',
}

export function PassesSection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const passes = useOrbit((s) => s.db.materialPasses)
  const units = useOrbit((s) => s.db.units)
  const issues = useOrbit((s) => s.db.issues)
  const boq = useOrbit((s) => s.db.boq)
  const users = useOrbit((s) => s.db.users)
  const createPass = useOrbit((s) => s.createMaterialPass)
  const updatePass = useOrbit((s) => s.updateMaterialPass)
  const voidPass = useOrbit((s) => s.voidMaterialPass)
  const deletePass = useOrbit((s) => s.deleteMaterialPass)

  const [filter, setFilter] = useState<'all' | 'need_pass' | 'gate' | 'issued'>('all')
  const [editing, setEditing] = useState<MaterialPass | 'new' | null>(null)
  const [detail, setDetail] = useState<MaterialPass | null>(null)
  const [deleting, setDeleting] = useState<MaterialPass | null>(null)
  const [voidReason, setVoidReason] = useState('')

  const projectPasses = useMemo(
    () => (passes ?? []).filter((p) => p.projectId === projectId),
    [passes, projectId],
  )
  const projectUnits = useMemo(() => units.filter((u) => u.projectId === projectId), [units, projectId])
  const projectDelays = useMemo(
    () => issues.filter((i) => i.projectId === projectId && (i.isDelayIssue || i.category === 'Delay') && i.status !== 'resolved'),
    [issues, projectId],
  )
  const projectBOQ = useMemo(() => boq.filter((b) => b.projectId === projectId), [boq, projectId])

  const filtered = useMemo(() => {
    return projectPasses.filter((p) => {
      if (filter === 'need_pass') return p.passType === 'need_pass'
      if (filter === 'gate') return p.passType === 'gate_out' || p.passType === 'gate_in' || p.passType === 'transfer'
      if (filter === 'issued') return p.status === 'issued' || p.status === 'gate_verified' || p.status === 'completed'
      return true
    })
  }, [projectPasses, filter])

  const canApprove = ['executive', 'project_lead', 'project_manager', 'stores', 'procurement'].includes(scope.user.role)
  const canEditPass = (pass: MaterialPass) => {
    const locked = pass.status === 'issued' || pass.status === 'gate_verified' || pass.status === 'completed'
    if (locked) return ['executive', 'project_lead', 'project_manager', 'stores'].includes(scope.user.role)
    return canApprove || pass.requestedById === scope.user.id
  }

  function printPass(pass: MaterialPass) {
    const unit = projectUnits.find((u) => u.id === pass.unitId)?.name ?? 'Site-wide'
    const reqBy = users.find((u) => u.id === pass.requestedById)?.name ?? 'Site staff'
    const rows = pass.items
      .map(
        (it, idx) =>
          `<tr><td>${idx + 1}</td><td>${it.name}${it.spec ? ` (${it.spec})` : ''}</td><td>${it.qty} ${it.unit}</td><td>${it.issuedQty ?? '-'}</td></tr>`,
      )
      .join('')
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${pass.passCode}</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#1b1a18}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #d6d2ca;padding:8px;text-align:left;font-size:13px}th{background:#f0eeea}</style></head><body><h1>Orbit · ${PASS_TYPE_LABEL[pass.passType]} (${pass.passCode})</h1><p><strong>${pass.title}</strong></p><p>${pass.description}</p><p>Location / Unit: ${unit} · Requested by: ${reqBy} · Needed by: ${fmtDate(pass.neededBy)}</p><p>Receiver: ${pass.takenByName || '—'} ${pass.takenByPhone ? `(${pass.takenByPhone})` : ''} · Vehicle: ${pass.vehicleNumber || '—'}</p><table><thead><tr><th>#</th><th>Material</th><th>Requested</th><th>Issued</th></tr></thead><tbody>${rows}</tbody></table><p style="margin-top:20px">Gate Note: ${pass.securityGateNote || '—'}</p></body></html>`
    void printOrShareHtml(`${pass.passCode}.html`, `${pass.passCode} — ${pass.title}`, html)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section font-semibold text-ink">Material, Need & Gate Passes</h2>
          <p className="text-meta text-ink-2">
            Issue urgent Need Passes for stalled villas, edit quantities or vehicle details, verify at security gate, or delete/void passes cleanly.
          </p>
        </div>
        <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => setEditing('new')}>
          New pass
        </Button>
      </div>

      <Tabs
        tabs={[
          { value: 'all', label: 'All passes', count: projectPasses.length },
          { value: 'need_pass', label: 'Need passes', count: projectPasses.filter((p) => p.passType === 'need_pass').length },
          { value: 'gate', label: 'Gate & transfer' },
          { value: 'issued', label: 'Issued / verified' },
        ]}
        value={filter}
        onChange={(v) => setFilter(v as typeof filter)}
      />

      {filtered.length === 0 ? (
        <Empty
          text="No material passes recorded for this filter yet."
          action={<Button onClick={() => setEditing('new')}>Create material pass</Button>}
        />
      ) : (
        <Panel className="divide-y divide-line">
          {filtered.map((pass) => {
            const unit = projectUnits.find((u) => u.id === pass.unitId)
            const linkedDelay = issues.find((i) => i.id === pass.linkedDelayIssueId)
            return (
              <div key={pass.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-meta font-semibold text-ink">{pass.passCode}</span>
                    <Status tone={PASS_STATUS_TONE[pass.status]}>{pass.status.replace('_', ' ')}</Status>
                    <Status tone={pass.urgency === 'critical' ? 'accent' : pass.urgency === 'urgent' ? 'warn' : 'neutral'}>
                      {PASS_TYPE_LABEL[pass.passType]}
                    </Status>
                    {linkedDelay && <Status tone="bad">Delay: {linkedDelay.code}</Status>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(pass)}
                    className="block text-left text-body font-medium text-ink hover:text-tint"
                  >
                    {pass.title}
                  </button>
                  <p className="text-label text-ink-2">{pass.description}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-meta text-ink-3">
                    <span>{pass.items.map((it) => `${it.name} (${it.qty} ${it.unit})`).join(' · ')}</span>
                    {unit && <span>· {unit.name}</span>}
                    {pass.vehicleNumber && (
                      <span className="inline-flex items-center gap-1 font-code text-ink-2">
                        <Truck size={12} /> {pass.vehicleNumber}
                      </span>
                    )}
                    <span>· Needed {fmtDate(pass.neededBy)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {canApprove && pass.status === 'pending_approval' && (
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<CheckCircle2 size={14} />}
                      onClick={() => {
                        updatePass(pass.id, { status: 'approved' })
                        toast(`${pass.passCode} approved`)
                      }}
                    >
                      Approve
                    </Button>
                  )}
                  {canApprove && (pass.status === 'approved' || pass.status === 'pending_approval') && (
                    <Button
                      size="sm"
                      onClick={() => {
                        updatePass(pass.id, {
                          status: 'issued',
                          items: pass.items.map((it) => ({ ...it, issuedQty: it.issuedQty ?? it.qty })),
                        })
                        toast(
                          pass.linkedDelayIssueId
                            ? `${pass.passCode} issued & linked delay cleared`
                            : `${pass.passCode} issued`,
                        )
                      }}
                    >
                      Issue material
                    </Button>
                  )}
                  {canApprove && pass.status === 'issued' && (
                    <Button
                      size="sm"
                      icon={<ShieldCheck size={14} />}
                      onClick={() => {
                        updatePass(pass.id, { status: 'gate_verified' })
                        toast(`${pass.passCode} gate verified`)
                      }}
                    >
                      Gate sign-off
                    </Button>
                  )}
                  <IconButton label="Print pass" onClick={() => printPass(pass)}>
                    <Printer size={15} />
                  </IconButton>
                  {canEditPass(pass) && (
                    <>
                      <IconButton label="Edit pass" onClick={() => setEditing(pass)}>
                        <Pencil size={15} />
                      </IconButton>
                      <IconButton
                        label="Void or delete pass"
                        onClick={() => {
                          setDeleting(pass)
                          setVoidReason('')
                        }}
                      >
                        <Trash2 size={15} className="text-bad" />
                      </IconButton>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </Panel>
      )}

      {editing && (
        <PassFormSheet
          initial={editing === 'new' ? undefined : editing}
          projectId={projectId}
          units={projectUnits}
          delays={projectDelays}
          boq={projectBOQ}
          onClose={() => setEditing(null)}
          onSave={(payload) => {
            if (editing === 'new') {
              const created = createPass(payload)
              toast(`Created ${created.passCode}`)
            } else {
              updatePass(editing.id, payload)
              toast(`Updated ${editing.passCode}`)
            }
            setEditing(null)
          }}
        />
      )}

      {detail && (
        <Sheet
          title={`${detail.passCode} · ${PASS_TYPE_LABEL[detail.passType]}`}
          onClose={() => setDetail(null)}
          footer={
            <>
              <Button icon={<Printer size={14} />} onClick={() => printPass(detail)}>
                Print / Share PDF
              </Button>
              {canEditPass(detail) && (
                <>
                  <Button
                    icon={<Pencil size={14} />}
                    onClick={() => {
                      const target = detail
                      setDetail(null)
                      setEditing(target)
                    }}
                  >
                    Edit pass
                  </Button>
                  <Button
                    variant="danger"
                    icon={<Trash2 size={14} />}
                    onClick={() => {
                      const target = detail
                      setDetail(null)
                      setDeleting(target)
                      setVoidReason('')
                    }}
                  >
                    Void / Delete
                  </Button>
                </>
              )}
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <h3 className="text-section font-semibold text-ink">{detail.title}</h3>
              <p className="mt-1 text-body text-ink-2">{detail.description}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-panel bg-canvas p-3 text-label">
              <div>
                <p className="text-meta text-ink-3">Status</p>
                <p className="font-medium capitalize text-ink">{detail.status.replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-meta text-ink-3">Needed by</p>
                <p className="font-code font-medium text-ink">{fmtDate(detail.neededBy)}</p>
              </div>
              <div>
                <p className="text-meta text-ink-3">Receiver / Driver</p>
                <p className="font-medium text-ink">{detail.takenByName || '—'}</p>
              </div>
              <div>
                <p className="text-meta text-ink-3">Vehicle</p>
                <p className="font-code font-medium text-ink">{detail.vehicleNumber || '—'}</p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-label font-medium text-ink">Materials</p>
              <div className="divide-y divide-line rounded-panel border border-line bg-surface">
                {detail.items.map((it, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2 text-label">
                    <div>
                      <p className="font-medium text-ink">{it.name}</p>
                      {it.spec && <p className="text-meta text-ink-3">{it.spec}</p>}
                    </div>
                    <span className="font-code font-medium text-ink">
                      {it.qty} {it.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <AttachmentGallery projectId={projectId} entityKind="material_pass" entityId={detail.id} />
          </div>
        </Sheet>
      )}

      {deleting && (
        <Sheet
          title={`Void or delete ${deleting.passCode}?`}
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button onClick={() => setDeleting(null)}>Cancel</Button>
              {deleting.status !== 'void' && (
                <Button
                  onClick={() => {
                    voidPass(deleting.id, voidReason.trim() || 'Voided from project passes')
                    toast(`Marked ${deleting.passCode} as void`)
                    setDeleting(null)
                  }}
                >
                  Mark Void (keep record)
                </Button>
              )}
              <Button
                variant="danger"
                onClick={() => {
                  deletePass(deleting.id, voidReason.trim() || 'Deleted from project passes')
                  toast(`Deleted ${deleting.passCode}`)
                  setDeleting(null)
                }}
              >
                Delete permanently
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <p className="text-body text-ink-2">
              You can mark <strong>{deleting.title}</strong> as <strong>Void</strong> to keep the audit trail, or permanently delete it.
            </p>
            <label className="block">
              <span className="text-label font-medium text-ink">Reason for voiding / deleting</span>
              <input
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Duplicate pass or quantity merged into new indent"
                className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body max-md:h-12"
              />
            </label>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function PassFormSheet({
  initial,
  projectId,
  units,
  delays,
  boq,
  onClose,
  onSave,
}: {
  initial?: MaterialPass
  projectId: ID
  units: { id: ID; name: string }[]
  delays: { id: ID; code: string; title: string }[]
  boq: { id: ID; name: string; unit: string }[]
  onClose: () => void
  onSave: (data: Omit<MaterialPass, 'id' | 'passCode' | 'status' | 'requestedById' | 'createdAt'>) => void
}) {
  const [passType, setPassType] = useState<MaterialPassType>(initial?.passType ?? 'need_pass')
  const [urgency, setUrgency] = useState<Urgency>(initial?.urgency ?? 'urgent')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [unitId, setUnitId] = useState(initial?.unitId ?? '')
  const [linkedDelayIssueId, setLinkedDelayIssueId] = useState(initial?.linkedDelayIssueId ?? '')
  const [neededBy, setNeededBy] = useState(initial?.neededBy ?? todayIST())
  const [takenByName, setTakenByName] = useState(initial?.takenByName ?? '')
  const [takenByPhone, setTakenByPhone] = useState(initial?.takenByPhone ?? '')
  const [vehicleNumber, setVehicleNumber] = useState(initial?.vehicleNumber ?? '')
  const [securityGateNote, setSecurityGateNote] = useState(initial?.securityGateNote ?? '')
  const [items, setItems] = useState<MaterialPassItem[]>(
    initial?.items.length ? initial.items : [{ name: boq[0]?.name ?? 'TMT Steel 12mm Fe500D', qty: 1, unit: boq[0]?.unit ?? 'MT' }],
  )
  const [error, setError] = useState<string | null>(null)

  function updateItem(idx: number, patch: Partial<MaterialPassItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  }

  function submit() {
    if (title.trim().length < 2) return setError('Enter a clear pass title.')
    const cleanItems = items.filter((i) => i.name.trim() && i.qty > 0)
    if (!cleanItems.length) return setError('Add at least one material line item with quantity > 0.')
    onSave({
      projectId,
      unitId: unitId || undefined,
      passType,
      title: title.trim(),
      description: description.trim(),
      urgency,
      linkedDelayIssueId: linkedDelayIssueId || undefined,
      items: cleanItems,
      neededBy,
      takenByName: takenByName.trim(),
      takenByPhone: takenByPhone.trim() || undefined,
      vehicleNumber: vehicleNumber.trim() || undefined,
      securityGateNote: securityGateNote.trim() || undefined,
    })
  }

  return (
    <Sheet
      title={initial ? `Edit ${initial.passCode}` : 'Create material / need pass'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {initial ? 'Save changes' : 'Create pass'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(PASS_TYPE_LABEL) as MaterialPassType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setPassType(t)}
              className={
                passType === t
                  ? 'rounded-full bg-tint px-3 py-1 text-label font-medium text-on-tint'
                  : 'rounded-full border border-line-strong bg-surface px-3 py-1 text-label text-ink-2'
              }
            >
              {PASS_TYPE_LABEL[t]}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-label font-medium text-ink">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Urgent 12mm steel release for Villa 120 slab"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        <label className="block">
          <span className="text-label font-medium text-ink">Description & usage notes</span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain where this material goes and any gate handling notes"
            className="mt-1 w-full rounded-control border border-line-strong bg-surface p-2.5 text-body"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-label font-medium text-ink">Urgency</span>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as Urgency)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
              <option value="critical">Very urgent</option>
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Needed by</span>
            <input
              type="date"
              value={neededBy}
              onChange={(e) => setNeededBy(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 font-code text-label"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Villa / Unit</span>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="">Site-wide</option>
              {units.slice(0, 120).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {delays.length > 0 && (
          <label className="block">
            <span className="text-label font-medium text-ink">Linked Delay Issue (auto-clears when issued)</span>
            <select
              value={linkedDelayIssueId}
              onChange={(e) => setLinkedDelayIssueId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="">None</option>
              {delays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-label font-medium text-ink">Material items</span>
            <Button
              size="sm"
              onClick={() => setItems((prev) => [...prev, { name: '', qty: 1, unit: 'nos' }])}
            >
              + Add item
            </Button>
          </div>
          <datalist id="pass-boq-items">
            {boq.map((b) => (
              <option key={b.id} value={b.name} />
            ))}
          </datalist>
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <input
                list="pass-boq-items"
                value={it.name}
                onChange={(e) => {
                  const val = e.target.value
                  const match = boq.find((b) => b.name.toLowerCase() === val.trim().toLowerCase())
                  updateItem(idx, match ? { name: val, unit: match.unit } : { name: val })
                }}
                placeholder="Material name (type or pick BOQ)"
                className="col-span-6 h-10 rounded-control border border-line-strong bg-surface px-2.5 text-label max-md:h-12"
              />
              <input
                type="number"
                min={0.1}
                step="any"
                value={it.qty}
                onChange={(e) => updateItem(idx, { qty: Number(e.target.value) || 0 })}
                className="col-span-2 h-10 rounded-control border border-line-strong bg-surface px-2 font-code text-label max-md:h-12"
              />
              <input
                value={it.unit}
                onChange={(e) => updateItem(idx, { unit: e.target.value })}
                placeholder="Unit"
                className="col-span-3 h-10 rounded-control border border-line-strong bg-surface px-2 text-label max-md:h-12"
              />
              <button
                type="button"
                aria-label="Remove item"
                disabled={items.length <= 1}
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 flex items-center justify-center text-bad disabled:opacity-30"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-label font-medium text-ink">Taken by / Driver</span>
            <input
              value={takenByName}
              onChange={(e) => setTakenByName(e.target.value)}
              placeholder="Name"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Driver phone</span>
            <input
              type="tel"
              value={takenByPhone}
              onChange={(e) => setTakenByPhone(e.target.value)}
              placeholder="+91"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Vehicle number</span>
            <input
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value)}
              placeholder="TS-07-XX-0000"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-body"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-label font-medium text-ink">Security gate note</span>
          <input
            value={securityGateNote}
            onChange={(e) => setSecurityGateNote(e.target.value)}
            placeholder="Gate instructions or challan ref"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export { ClipboardList }
