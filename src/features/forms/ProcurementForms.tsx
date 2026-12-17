import { useState } from 'react'
import { ChoiceGroup, Field, Stepper, Textarea } from '@/components/ui/controls'
import { useOrbit } from '@/store/useOrbitStore'
import { todayIST } from '@/data/clock'
import { fmtDate, inr, num } from '@/utils/format'
import { EXEC_APPROVAL_LIMIT } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import type { DeliveryStatus, ID, MessageSource, Urgency } from '@/types'
import type { FormProps } from './FormHost'
import { DueChips, FormSheet, offsetDate, useProjectFields, type Errors } from './fields'

/** Common site materials with their usual specs, unit and sensible stepper step */
const MATERIALS: Record<string, { specs: string[]; unit: string; step: number; start: number }> = {
  'Steel': { specs: ['Fe500D, 8 mm', 'Fe500D, 12 mm', 'Fe500D, 16 mm', 'Fe500D, 25 mm'], unit: 'tons', step: 1, start: 12 },
  'Cement': { specs: ['OPC 53', 'PPC', 'White cement'], unit: 'bags', step: 50, start: 500 },
  'Ready concrete': { specs: ['M30', 'M40', 'M50'], unit: 'cubic m', step: 6, start: 42 },
  'Concrete blocks': { specs: ['AAC 600×200×200', 'Solid 400×200×200'], unit: 'pieces', step: 500, start: 2000 },
  'Sand': { specs: ['River sand', 'M-sand'], unit: 'cubic m', step: 10, start: 50 },
  'Waterproofing': { specs: ['APP membrane', 'PU coating'], unit: 'Sq.m', step: 100, start: 400 },
}
const MATERIAL_NAMES = Object.keys(MATERIALS)

export function MaterialRequestForm({ prefill, onClose, onDone }: FormProps) {
  const createMR = useOrbit((s) => s.createMR)
  const { user, db } = useScope()
  const pf = useProjectFields(prefill)
  const prefMaterial = (prefill.material as string) ?? ''
  const [material, setMaterial] = useState(MATERIAL_NAMES.includes(prefMaterial) ? prefMaterial : prefMaterial ? prefMaterial : 'Steel')
  const info = MATERIALS[material]
  const prefSpec = (prefill.spec as string) ?? ''
  const specOptions = [...new Set([...(info?.specs ?? []), ...(prefSpec ? [prefSpec.includes(',') ? prefSpec : info?.specs.find((s) => s.startsWith(prefSpec)) ?? prefSpec] : [])])]
  const [spec, setSpec] = useState(prefSpec ? specOptions.find((s) => s === prefSpec || s.startsWith(prefSpec)) ?? prefSpec : info?.specs[0] ?? 'Standard')
  const [qty, setQty] = useState(prefill.qty ? Number(prefill.qty) : info?.start ?? 10)
  const [requiredBy, setRequiredBy] = useState((prefill.requiredBy as string) ?? offsetDate(prefill.requiredByOffset, 5))
  const [urgency, setUrgency] = useState<Urgency>((prefill.urgency as Urgency) ?? 'normal')
  const [reason, setReason] = useState((prefill.reason as string) ?? '')
  const [errors, setErrors] = useState<Errors<'reason' | 'requiredBy'>>({})
  const source = prefill.source as MessageSource | undefined
  const pm = db.projects.find((p) => p.id === pf.projectId)?.pmId
  const goesToProcurement = user.id === pm || user.role === 'executive'
  const unit = (prefill.unit as string) ?? info?.unit ?? 'pieces'

  const pick = (m: string) => {
    setMaterial(m)
    const next = MATERIALS[m]
    if (next) {
      setSpec(next.specs[0])
      setQty(next.start)
    }
  }

  const submit = () => {
    const e: typeof errors = {}
    if (!requiredBy) e.requiredBy = 'When is it needed?'
    else if (requiredBy < todayIST()) e.requiredBy = 'Pick today or a later day.'
    if (!reason.trim()) e.reason = 'What is it for?'
    setErrors(e)
    if (Object.keys(e).length) return
    const mr = createMR({
      projectId: pf.projectId, towerId: pf.towerId, workPackageId: pf.workPackageId, material, spec,
      qty, unit, requiredBy, urgency, reason: reason.trim(), attachments: [], source,
    })
    onDone(`${mr.code} ${goesToProcurement ? 'sent to purchase team' : 'sent to project manager'}`, { kind: 'material_request', id: mr.id })
  }

  return (
    <FormSheet
      title={source ? 'Material request from message' : 'Ask for material'}
      subtitle={goesToProcurement ? 'Goes to purchase team' : 'Project manager checks it first'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Send request"
    >
      <Field label="Which material?">
        {() => (
          <ChoiceGroup
            value={material}
            onChange={pick}
            options={[...new Set([...MATERIAL_NAMES, ...(MATERIAL_NAMES.includes(material) ? [] : [material])])].map((m) => ({ value: m, label: m }))}
          />
        )}
      </Field>
      <Field label="Which type?">
        {() => <ChoiceGroup value={spec} onChange={setSpec} options={specOptions.map((s) => ({ value: s, label: s }))} />}
      </Field>
      <Field label="How much?">
        {() => <Stepper value={qty} onChange={setQty} step={info?.step ?? 1} min={1} max={99999} unit={unit} />}
      </Field>
      <Field label="When is it needed?" required error={errors.requiredBy}>
        {() => <DueChips value={requiredBy} onChange={setRequiredBy} offsets={[1, 2, 3, 5, 7]} />}
      </Field>
      <Field label="How urgent?">
        {() => (
          <ChoiceGroup
            value={urgency}
            onChange={setUrgency}
            columns={3}
            options={[
              { value: 'normal', label: 'Normal' },
              { value: 'urgent', label: 'Urgent', tone: 'urgent' },
              { value: 'critical', label: 'Very urgent', tone: 'urgent' },
            ]}
          />
        )}
      </Field>
      <Field label="What is it for?" required error={errors.reason}>
        {(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: Tower A Floor 13 columns" />}
      </Field>
      {pf.fields()}
    </FormSheet>
  )
}

export function AssignVendorForm({ prefill, onClose, onDone }: FormProps) {
  const { allowed, db } = useScope()
  const assign = useOrbit((s) => s.assignVendor)
  const mr = allowed.materialRequests.find((m) => m.id === prefill.mrId)
  const vendors = db.orgs.filter((o) => o.type === 'vendor')
  const [vendorId, setVendorId] = useState<ID>(mr?.vendorId ?? '')
  const [expected, setExpected] = useState(mr?.expectedDelivery ?? mr?.requiredBy ?? offsetDate(5))
  const [errors, setErrors] = useState<Errors<'vendor' | 'expected'>>({})

  if (!mr) return null

  const submit = () => {
    const e: typeof errors = {}
    if (!vendorId) e.vendor = 'Which supplier?'
    if (!expected) e.expected = 'When will it come?'
    setErrors(e)
    if (Object.keys(e).length) return
    assign(mr.id, vendorId, expected)
    onDone(`${mr.code} supplier confirmed`, { kind: 'material_request', id: mr.id })
  }

  return (
    <FormSheet title="Supplier and delivery date" subtitle={`${mr.code} · ${mr.material}, ${num(mr.qty)} ${mr.unit}.`} onClose={onClose} onSubmit={submit} submitLabel="Save supplier">
      <Field label="Which supplier?" required error={errors.vendor}>
        {() => <ChoiceGroup value={vendorId} onChange={setVendorId} options={vendors.map((v) => ({ value: v.id, label: v.name, meta: v.discipline }))} />}
      </Field>
      <Field label="When will it come?" required error={errors.expected} hint={`Needed by ${fmtDate(mr.requiredBy)}`}>
        {() => <DueChips value={expected} onChange={setExpected} offsets={[1, 2, 3, 5, 7]} />}
      </Field>
    </FormSheet>
  )
}

export function PurchaseOrderForm({ prefill, onClose, onDone }: FormProps) {
  const { db, allowed, user } = useScope()
  const createPO = useOrbit((s) => s.createPO)
  const pf = useProjectFields(prefill)
  const [vendorId, setVendorId] = useState<ID>((prefill.vendorId as ID) ?? '')
  const [deliveryDate, setDeliveryDate] = useState((prefill.deliveryDate as string) ?? offsetDate(7))
  const mrId = prefill.mrId as ID | undefined
  const fromMR = Boolean(prefill.material)
  const prefMaterial = (prefill.material as string) ?? ''
  const [material, setMaterial] = useState(prefMaterial || 'Cement')
  const info = MATERIALS[material]
  const [spec, setSpec] = useState((prefill.spec as string) || info?.specs[0] || 'Standard')
  const [qty, setQty] = useState(prefill.qty ? Number(prefill.qty) : info?.start ?? 100)
  const unit = (prefill.unit as string) ?? info?.unit ?? 'pieces'
  /** ₹ per unit guesses so the stepper starts somewhere sensible */
  const PRICE_START: Record<string, number> = { tons: 58000, bags: 420, 'cubic m': 5600, pieces: 60, 'Sq.m': 480 }
  const [unitPrice, setUnitPrice] = useState(PRICE_START[unit] ?? 1000)
  const [errors, setErrors] = useState<Errors<'vendor' | 'deliveryDate'>>({})
  const vendors = db.orgs.filter((o) => o.type === 'vendor')
  const total = qty * unitPrice
  const project = allowed.projects.find((p) => p.id === pf.projectId)
  const approver = total > EXEC_APPROVAL_LIMIT ? 'Arvind Rao' : project?.pmId === user.id ? 'you' : db.users.find((u) => u.id === project?.pmId)?.name

  const submit = () => {
    const e: typeof errors = {}
    if (!vendorId) e.vendor = 'Which supplier?'
    if (!deliveryDate) e.deliveryDate = 'When will it come?'
    setErrors(e)
    if (Object.keys(e).length) return
    const po = createPO({
      vendorId, projectId: pf.projectId, towerId: pf.towerId, deliveryDate, mrIds: mrId ? [mrId] : [],
      lines: [{ material, spec, qty, unit, unitPrice }],
    })
    onDone(po.status === 'approved' ? `${po.code} order made and approved` : `${po.code} sent to ${approver} for approval`, { kind: 'purchase_order', id: po.id })
  }

  return (
    <FormSheet title="Make an order" subtitle={mrId ? 'From the material request' : undefined} onClose={onClose} onSubmit={submit} submitLabel="Make order" wide>
      {fromMR ? (
        <div className="rounded-control bg-subtle px-3.5 py-2.5">
          <p className="text-label font-semibold">{material} · {spec}</p>
          <p className="text-meta text-ink-2">From the material request</p>
        </div>
      ) : (
        <>
          <Field label="Which material?">
            {() => (
              <ChoiceGroup
                value={material}
                onChange={(m) => {
                  setMaterial(m)
                  const next = MATERIALS[m]
                  if (next) {
                    setSpec(next.specs[0])
                    setQty(next.start)
                    setUnitPrice(PRICE_START[next.unit] ?? 1000)
                  }
                }}
                options={Object.keys(MATERIALS).map((m) => ({ value: m, label: m }))}
              />
            )}
          </Field>
          <Field label="Which type?">
            {() => <ChoiceGroup value={spec} onChange={setSpec} options={(info?.specs ?? [spec]).map((s) => ({ value: s, label: s }))} />}
          </Field>
        </>
      )}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="How much?">
          {() => <Stepper value={qty} onChange={setQty} step={info?.step ?? 10} min={1} max={99999} unit={unit} />}
        </Field>
        <Field label="Price per unit (₹)">
          {() => <Stepper value={unitPrice} onChange={setUnitPrice} step={unit === 'tons' ? 500 : 10} min={1} max={999999} />}
        </Field>
      </div>
      <Field label="Which supplier?" required error={errors.vendor}>
        {() => <ChoiceGroup value={vendorId} onChange={setVendorId} options={vendors.map((v) => ({ value: v.id, label: v.name }))} />}
      </Field>
      <Field label="When will it come?" required error={errors.deliveryDate}>
        {() => <DueChips value={deliveryDate} onChange={setDeliveryDate} offsets={[2, 3, 5, 7]} />}
      </Field>
      <div className="rounded-control bg-subtle px-3.5 py-2.5 text-right">
        <p className="text-label">
          <span className="text-ink-2">Total </span>
          <span className="text-[16px] font-semibold tnum">{inr(total) || '₹0'}</span>
        </p>
        {total > 0 && <p className="mt-0.5 text-meta text-ink-2">Approval goes to {approver}{total > EXEC_APPROVAL_LIMIT ? ', over ₹10 lakh' : ''}</p>}
      </div>
    </FormSheet>
  )
}

export function DeliveryForm({ prefill, onClose, onDone }: FormProps) {
  const { allowed } = useScope()
  const logDelivery = useOrbit((s) => s.logDelivery)
  const d = allowed.deliveries.find((x) => x.id === prefill.deliveryId)
  const [status, setStatus] = useState<DeliveryStatus>('received')
  const [received, setReceived] = useState(0)
  const [expected, setExpected] = useState(d?.expected ?? todayIST())
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Errors<'received' | 'expected' | 'note'>>({})

  if (!d) return null

  const submit = () => {
    const e: typeof errors = {}
    if (status === 'partial' || status === 'discrepancy') {
      if (!(received > 0)) e.received = 'How much came?'
      else if (status === 'partial' && received >= d.qty) e.received = `Part delivery must be less than ${num(d.qty)} ${d.unit}. Choose All received.`
    }
    if (status === 'delayed' && (!expected || expected <= todayIST())) e.expected = 'Pick a day after today.'
    if (status === 'discrepancy' && !note.trim()) e.note = 'What is wrong?'
    setErrors(e)
    if (Object.keys(e).length) return
    logDelivery(d.id, { status, receivedQty: status === 'partial' || status === 'discrepancy' ? received : undefined, expected, note: note.trim() })
    const msg: Record<string, string> = {
      received: `${d.code} received. Stock updated.`,
      partial: `${d.code} part delivery saved`,
      delayed: `${d.code} is late`,
      discrepancy: `${d.code} has a problem`,
      expected: `${d.code} updated`,
    }
    onDone(msg[status], { kind: 'delivery', id: d.id })
  }

  return (
    <FormSheet title={`Delivery ${d.code}`} subtitle={`${d.material}, ${num(d.qty)} ${d.unit}`} onClose={onClose} onSubmit={submit} submitLabel="Save">
      <Field label="What happened?">
        {() => (
          <ChoiceGroup
            value={status}
            onChange={setStatus}
            columns={2}
            options={[
              { value: 'received', label: 'All received' },
              { value: 'partial', label: 'Some received' },
              { value: 'delayed', label: 'Late', tone: 'urgent' },
              { value: 'discrepancy', label: 'Problem', tone: 'urgent' },
            ]}
          />
        )}
      </Field>
      {(status === 'partial' || status === 'discrepancy') && (
        <Field label={`How much came? (${d.unit})`} required error={errors.received} hint={`Ordered ${num(d.qty)} ${d.unit}. Came so far ${num(d.receivedQty)}`}>
          {() => <Stepper value={received} onChange={setReceived} step={1} min={0} max={d.qty * 2} unit={d.unit} />}
        </Field>
      )}
      {status === 'delayed' && (
        <Field label="New date" required error={errors.expected}>
          {() => <DueChips value={expected} onChange={setExpected} offsets={[1, 2, 3, 5]} />}
        </Field>
      )}
      <Field label={status === 'discrepancy' ? 'What is wrong?' : 'Note'} required={status === 'discrepancy'} error={errors.note}>
        {(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={status === 'received' ? 'e.g. Concrete samples taken from first and last truck' : ''} />}
      </Field>
    </FormSheet>
  )
}
