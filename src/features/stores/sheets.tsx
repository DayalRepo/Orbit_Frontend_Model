import { useMemo, useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { Button, Field, Input, Select, Textarea } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlays'
import { DueChips } from '@/features/forms/fields'
import { act } from '@/store/build'
import { createReturn } from '@/store/flow'
import { createStorePO, fmtQty, importRealX, issueAgainst, itemStats, raiseIndent, raiseRequest, receiveGoods, receivedAgainst, unitUse, type RealXRow } from '@/store/stores'
import { toast } from '@/store/ui'
import { addDays, todayIST } from '@/data/clock'
import { vendorFor } from '@/utils/siteHelpers'
import { cn, inr, num } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { useOrbit } from '@/store/useOrbitStore'
import type { ID, MessageSource } from '@/types'
import { openStoreForm } from './ui'

function Facts({ rows }: { rows: [string, React.ReactNode, string?][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-panel bg-canvas p-3 shadow-[inset_0_0_0_1px_var(--color-line)] sm:grid-cols-3">
      {rows.map(([k, v, tone]) => (
        <div key={k} className="min-w-0">
          <dt className="text-meta text-ink-3">{k}</dt>
          <dd className={cn('text-label font-semibold tnum', tone)}>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const numIn = (v: string) => (v === '' ? 0 : Number(v))

/* ── Site engineer: ask the site store for material ── */

export function MaterialRequestSheet({ projectId, unitId, stageId, itemId, note: initialNote, source, onClose }: { projectId: ID; unitId?: ID; stageId?: ID; itemId?: ID; note?: string; source?: MessageSource; onClose: () => void }) {
  const { db } = useScope()
  const unit = db.units.find((u) => u.id === unitId)
  const stage = stageId ? db.sequences[projectId]?.find((s) => s.id === stageId) : undefined
  const items = db.boq.filter((b) => b.projectId === projectId)
  const forStage = stageId ? items.filter((b) => b.stageIds?.includes(stageId)) : []
  const [item, setItem] = useState<ID>(itemId ?? forStage[0]?.id ?? items[0]?.id ?? '')
  const it = items.find((b) => b.id === item)
  const use = it && unit ? unitUse(db, it, unit) : undefined
  // Default: what is left of this unit's BOQ share for this stage
  const share = it && unit && use ? Math.max(0, use.norm / Math.max(1, it.stageIds?.length ?? 1)) : 0
  const [qty, setQty] = useState(share ? String(it?.unit === 'MT' ? Math.round(share * 10) / 10 : Math.round(share)) : '')
  const [neededBy, setNeededBy] = useState(addDays(todayIST(), 1))
  const [note, setNote] = useState(initialNote ?? '')
  if (!it) return null
  const s = itemStats(db, it)
  const q = numIn(qty)
  const over = use && use.norm > 0 ? use.issued + use.asked + q - use.norm * 1.03 : 0

  return (
    <Sheet
      title="Ask store for material"
      subtitle={unit ? `${unit.name}${stage ? ` · ${stage.name}` : ''}` : 'Site store'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={q <= 0} onClick={() => {
            const code = act((db, me) => raiseRequest(db, me, { projectId, itemId: it.id, qty: q, unitId, stageId, neededBy, note }))
            if (source && code) {
              const request = useOrbit.getState().db.storeRequests.find((r) => r.code === code)
              if (request) useOrbit.getState().sendMessage({ conversationId: source.conversationId, replyToId: source.messageId, body: 'Asked store for material', links: [{ kind: 'store_request', id: request.id }] })
            }
            toast(`${code} sent to the store`)
            onClose()
          }}>Send to store</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Material">
          {(id) => (
            <Select id={id} value={item} onChange={(e) => { setItem(e.target.value); setQty('') }}>
              {forStage.length > 0 && <optgroup label={`For ${stage?.name}`}>{forStage.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>}
              <optgroup label="All BOQ items">{items.filter((b) => !forStage.includes(b)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup>
            </Select>
          )}
        </Field>
        <Field label={`Quantity, in ${it.unit}`} error={over > 0 ? `${fmtQty(over, it.unit)} over this villa's BOQ share. The store and your PM will see this.` : undefined}>
          {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step={it.unit === 'MT' ? 0.1 : 1} value={qty} onChange={(e) => setQty(e.target.value)} className="max-w-[200px]" />}
        </Field>
        <Facts rows={[
          ['In store now', fmtQty(s.stock, it.unit), s.stock < q ? 'text-accent' : undefined],
          ...(use ? [[`${unit!.name} BOQ share`, fmtQty(use.norm, it.unit)], ['Already issued here', fmtQty(use.issued + use.asked, it.unit)]] as [string, string][] : [['Waiting to be issued', fmtQty(s.wanted, it.unit)] as [string, string]]),
        ]} />
        {s.stock < q && <p className="-mt-3 text-meta text-ink-2">The store has less than this. They can issue part now and the rest when the next lot comes.</p>}
        <Field label="Needed by">{() => <DueChips value={neededBy} onChange={setNeededBy} offsets={[0, 1, 2, 3]} />}</Field>
        <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Bar bending starts the day it comes" />}</Field>
      </div>
    </Sheet>
  )
}

/* ── Store: issue against a request ── */

export function IssueSheet({ requestId, onClose }: { requestId: ID; onClose: () => void }) {
  const { db } = useScope()
  const r = db.storeRequests.find((x) => x.id === requestId)
  const it = r && db.boq.find((b) => b.id === r.itemId)
  const s = it ? itemStats(db, it) : undefined
  const left = r ? r.qty - r.issuedQty : 0
  const stage = r?.stageId ? db.sequences[r.projectId]?.find((x) => x.id === r.stageId) : undefined
  const contractor = stage?.contractorId ? db.orgs.find((o) => o.id === stage.contractorId) : undefined
  const [qty, setQty] = useState(String(s ? Math.max(0, Math.min(left, s.stock)) : 0))
  const [takenBy, setTakenBy] = useState(contractor?.contactName ?? '')
  if (!r || !it || !s) return null
  const unit = db.units.find((u) => u.id === r.unitId)
  const by = db.users.find((u) => u.id === r.requestedById)
  const q = numIn(qty)
  const tooMuch = q > left ? 'More than was asked for.' : q > s.stock ? `Only ${fmtQty(s.stock, it.unit)} in store.` : undefined

  return (
    <Sheet
      title={`Issue ${it.name}`}
      subtitle={`${r.code} · ${unit?.name ?? 'Site'}${stage ? `, ${stage.name}` : ''} · asked by ${by?.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={q <= 0 || !!tooMuch || !takenBy.trim()} onClick={() => {
            const code = act((db, me) => issueAgainst(db, me, r.id, q, takenBy.trim()))
            toast(`${code} made: ${fmtQty(q, it.unit)} issued`)
            onClose()
          }}>Issue</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Facts rows={[['Asked for', fmtQty(r.qty, it.unit)], ['Issued so far', fmtQty(r.issuedQty, it.unit)], ['In store now', fmtQty(s.stock, it.unit), s.stock < left ? 'text-accent' : undefined]]} />
        {r.note && <p className="text-label">“{r.note}”</p>}
        <Field label={`Issue now, in ${it.unit}`} error={tooMuch}>
          {(id) => <Input id={id} type="number" inputMode="decimal" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="max-w-[200px]" />}
        </Field>
        <Field label="Taken by" hint={contractor ? `${contractor.name} does this stage` : undefined}>
          {(id) => <Input id={id} value={takenBy} onChange={(e) => setTakenBy(e.target.value)} placeholder="Name of the person collecting" />}
        </Field>
        {s.stock < left && (
          <p className="text-meta text-ink-2">
            Not enough in store for all of it.{' '}
            <button className="font-semibold text-tint" onClick={() => { onClose(); openStoreForm({ kind: 'indent', projectId: r.projectId, itemId: it.id }) }}>Raise an indent</button>
          </p>
        )}
      </div>
    </Sheet>
  )
}

/* ── Store: indent to head office, held to the BOQ balance ── */

export function IndentSheet({ projectId, itemId, onClose }: { projectId: ID; itemId?: ID; onClose: () => void }) {
  const { db } = useScope()
  const items = db.boq.filter((b) => b.projectId === projectId)
  const [item, setItem] = useState<ID>(itemId ?? items[0]?.id ?? '')
  const it = items.find((b) => b.id === item)
  const s = it ? itemStats(db, it) : undefined
  const suggest = s ? Math.min(s.balance, Math.max(s.short, 0)) : 0
  const [qty, setQty] = useState(suggest ? String(it?.unit === 'MT' ? Math.ceil(suggest) : Math.ceil(suggest)) : '')
  const [neededBy, setNeededBy] = useState(addDays(todayIST(), 3))
  const [reason, setReason] = useState(s && s.short ? `Site has asked for ${fmtQty(s.wanted, it!.unit)}; store has ${fmtQty(s.stock, it!.unit)}.` : '')
  if (!it || !s) return null
  const q = numIn(qty)
  const err = q > s.balance ? `Only ${fmtQty(Math.max(0, s.balance), it.unit)} left in the BOQ. More needs a BOQ revision from head office.` : undefined
  const pmName = db.users.find((u) => u.id === db.projects.find((p) => p.id === projectId)?.pmId)?.name ?? 'The project manager'

  return (
    <Sheet
      title="Indent to project manager"
      subtitle={`${pmName} makes the purchase order. Head office approves it.`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={q <= 0 || !!err || !reason.trim()} onClick={() => {
            const code = act((db, me) => raiseIndent(db, me, { projectId, itemId: it.id, qty: q, neededBy, reason: reason.trim() }))
            toast(`${code} sent to ${pmName}`)
            onClose()
          }}>Send indent</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Material">
          {(id) => (
            <Select id={id} value={item} onChange={(e) => { setItem(e.target.value); setQty('') }}>
              {items.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
            </Select>
          )}
        </Field>
        <Facts rows={[
          ['BOQ', fmtQty(it.boqQty, it.unit)],
          ['Ordered so far', fmtQty(s.ordered, it.unit)],
          ['Left to order', fmtQty(Math.max(0, s.balance), it.unit), s.balance <= 0 ? 'text-bad' : undefined],
          ['In store', fmtQty(s.stock, it.unit)],
          ['Site waiting for', fmtQty(s.wanted, it.unit), s.short ? 'text-accent' : undefined],
          ['Indents not ordered', fmtQty(s.indented, it.unit)],
        ]} />
        <Field label={`Quantity, in ${it.unit}`} error={err}>
          {(id) => <Input id={id} type="number" inputMode="decimal" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="max-w-[200px]" />}
        </Field>
        <Field label="Needed by">{() => <DueChips value={neededBy} onChange={setNeededBy} offsets={[1, 2, 3, 7]} />}</Field>
        <Field label="Why" required>{(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Slabs on villas 171 and 172 are held" />}</Field>
      </div>
    </Sheet>
  )
}

/* ── Head office: purchase order from indents ── */

export function POSheet({ projectId, indentIds, onClose }: { projectId: ID; indentIds: ID[]; onClose: () => void }) {
  const { db } = useScope()
  const indents = db.indents.filter((i) => indentIds.includes(i.id))
  const lines = useMemo(() => {
    const m = new Map<ID, number>()
    indents.forEach((i) => m.set(i.itemId, (m.get(i.itemId) ?? 0) + i.qty))
    return [...m.entries()].map(([itemId, qty]) => ({ item: db.boq.find((b) => b.id === itemId)!, qty }))
  }, [indents, db.boq])
  const vendors = db.orgs.filter((o) => o.type === 'vendor')
  const [vendor, setVendor] = useState<ID>((lines[0] && vendorFor(lines[0].item, vendors)) ?? vendors[0]?.id)
  const [rates, setRates] = useState<Record<ID, string>>(() => Object.fromEntries(lines.map((l) => [l.item.id, String(l.item.rate)])))
  const [deliveryBy, setDeliveryBy] = useState(indents[0]?.neededBy ?? addDays(todayIST(), 3))
  if (!lines.length) return null
  const total = lines.reduce((s, l) => s + l.qty * numIn(rates[l.item.id] ?? '0'), 0)
  const boqTotal = lines.reduce((s, l) => s + l.qty * l.item.rate, 0)

  return (
    <Sheet
      title="Make purchase order"
      subtitle={`From the store’s ${indents.map((i) => i.code).join(', ')}. Head office approves it.`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => {
            const code = act((db, me) => createStorePO(db, me, { projectId, vendorId: vendor, deliveryBy, indentIds, lines: lines.map((l) => ({ itemId: l.item.id, qty: l.qty, rate: numIn(rates[l.item.id]) })) }))
            toast(`${code} made and sent to head office for approval`)
            onClose()
          }}>Send for approval</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Supplier">
          {(id) => <Select id={id} value={vendor} onChange={(e) => setVendor(e.target.value)}>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.discipline}</option>)}</Select>}
        </Field>
        {lines.map((l) => {
          const r = numIn(rates[l.item.id] ?? '0')
          return (
            <div key={l.item.id} className="rounded-panel p-3 shadow-card">
              <p className="text-label font-semibold">{l.item.name}</p>
              <p className="text-meta text-ink-2">{fmtQty(l.qty, l.item.unit)} · BOQ rate {inr(l.item.rate)} a {l.item.unit === 'nos' ? 'piece' : l.item.unit.replace(/s$/, '')}</p>
              <Field label="Rate" className="mt-2" error={r > l.item.rate ? `${inr(r - l.item.rate)} over the BOQ rate. Finance will see this.` : undefined}>
                {(id) => <Input id={id} type="number" min={0} value={rates[l.item.id]} onChange={(e) => setRates({ ...rates, [l.item.id]: e.target.value })} className="max-w-[200px]" />}
              </Field>
            </div>
          )
        })}
        <Field label="Delivery by">{(id) => <Input id={id} type="date" value={deliveryBy} min={todayIST()} onChange={(e) => setDeliveryBy(e.target.value)} className="max-w-[200px]" />}</Field>
        <Facts rows={[['Order value', inr(total)], ['At BOQ rates', inr(boqTotal)], ['Difference', `${total >= boqTotal ? '+' : '−'}${inr(Math.abs(total - boqTotal))}`, total > boqTotal ? 'text-accent' : 'text-ok']]} />
      </div>
    </Sheet>
  )
}

/* ── Store: goods receipt against an order ── */

export function GRNSheet({ poId, onClose }: { poId: ID; onClose: () => void }) {
  const { db } = useScope()
  const po = db.storePOs.find((p) => p.id === poId)
  const [vals, setVals] = useState<Record<ID, { received: string; accepted: string }>>(() =>
    Object.fromEntries((po?.lines ?? []).map((l) => {
      const left = l.qty - receivedAgainst(db, poId, l.itemId)
      return [l.itemId, { received: String(left), accepted: String(left) }]
    })),
  )
  const [challan, setChallan] = useState('')
  const [vehicle, setVehicle] = useState('')
  const [note, setNote] = useState('')
  if (!po) return null
  const vendor = db.orgs.find((o) => o.id === po.vendorId)
  const any = Object.values(vals).some((v) => numIn(v.received) > 0)

  return (
    <Sheet
      title="Goods received"
      subtitle={`${po.code} · ${vendor?.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!any || !challan.trim()} onClick={() => {
            const code = act((db, me) => receiveGoods(db, me, { poId, challan: challan.trim(), vehicle, note, lines: po.lines.map((l) => ({ itemId: l.itemId, received: numIn(vals[l.itemId]?.received ?? '0'), accepted: numIn(vals[l.itemId]?.accepted ?? '0') })) }))
            toast(`${code} saved. Stock updated.`)
            onClose()
          }}>Save receipt</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {po.lines.map((l) => {
          const it = db.boq.find((b) => b.id === l.itemId)!
          const got = receivedAgainst(db, po.id, l.itemId)
          const v = vals[l.itemId]
          const rejected = numIn(v.received) - numIn(v.accepted)
          return (
            <div key={l.itemId} className="rounded-panel p-3 shadow-card">
              <p className="text-label font-semibold">{it.name}</p>
              <p className="text-meta text-ink-2">Ordered {fmtQty(l.qty, it.unit)} · received before {fmtQty(got, it.unit)}</p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Field label="Came in">{(id) => <Input id={id} type="number" min={0} value={v.received} onChange={(e) => setVals({ ...vals, [l.itemId]: { received: e.target.value, accepted: e.target.value } })} />}</Field>
                <Field label="Accepted" error={rejected > 0 ? `${fmtQty(rejected, it.unit)} sent back` : undefined}>{(id) => <Input id={id} type="number" min={0} value={v.accepted} onChange={(e) => setVals({ ...vals, [l.itemId]: { ...v, accepted: e.target.value } })} />}</Field>
              </div>
            </div>
          )
        })}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Challan number" required>{(id) => <Input id={id} value={challan} onChange={(e) => setChallan(e.target.value)} placeholder="e.g. DST/4471" />}</Field>
          <Field label="Vehicle">{(id) => <Input id={id} value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder="e.g. TS 07 UB 4412" />}</Field>
        </div>
        <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 40 bags set hard, sent back" />}</Field>
      </div>
    </Sheet>
  )
}

/* ── Extra site material return back to warehouse ── */

export function ReturnMaterialSheet({
  projectId,
  itemId,
  unitId: initialUnitId,
  linkedTaskId: initialTaskId,
  linkedIssueId: initialIssueId,
  onClose,
}: {
  projectId: ID
  itemId?: ID
  unitId?: ID
  linkedTaskId?: ID
  linkedIssueId?: ID
  onClose: () => void
}) {
  const { db } = useScope()
  const items = db.boq.filter((b) => b.projectId === projectId)
  const units = db.units.filter((u) => u.projectId === projectId)
  const tasks = db.tasks.filter((t) => t.projectId === projectId && t.status !== 'done')
  const issues = db.issues.filter((i) => i.projectId === projectId && i.status !== 'resolved')
  const engineers = db.users.filter((u) => u.projectIds.includes(projectId) && (u.role === 'site_engineer' || u.role === 'project_manager' || u.role === 'stores'))

  const [item, setItem] = useState<ID>(itemId ?? items[0]?.id ?? '')
  const [qty, setQty] = useState('')
  const [unitId, setUnitId] = useState<ID>(initialUnitId ?? '')
  const [linkedTaskId, setLinkedTaskId] = useState<ID>(initialTaskId ?? '')
  const [linkedIssueId, setLinkedIssueId] = useState<ID>(initialIssueId ?? '')
  const [engineerId, setEngineerId] = useState<ID>(engineers[0]?.id ?? '')
  const [reason, setReason] = useState('')
  const it = items.find((b) => b.id === item)
  if (!it) return null
  const q = numIn(qty)

  return (
    <Sheet
      title="Log material returning from site"
      subtitle="Record extra materials from tasks, issues, or villas coming back to the warehouse"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={q <= 0}
            onClick={() => {
              const code = act((draft, me) =>
                createReturn(draft, me, {
                  projectId,
                  itemId: it.id,
                  qty: q,
                  unitId: unitId || undefined,
                  linkedTaskId: linkedTaskId || undefined,
                  linkedIssueId: linkedIssueId || undefined,
                  engineerId: engineerId || me,
                  reason: reason.trim() || 'Extra material returned from site',
                }),
              )
              toast(`${code} logged — ready for warehouse check-in`)
              onClose()
            }}
          >
            Log return
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Material">
          {(id) => (
            <Select id={id} value={item} onChange={(e) => setItem(e.target.value)}>
              {items.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name} ({b.unit})
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Quantity (${it.unit})`}>
            {(id) => <Input id={id} type="number" inputMode="decimal" min={0} step={it.unit === 'MT' ? 0.1 : 1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />}
          </Field>
          <Field label="Sent back by">
            {(id) => (
              <Select id={id} value={engineerId} onChange={(e) => setEngineerId(e.target.value)}>
                {engineers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {units.length > 0 && (
          <Field label="Villa / Unit (optional)">
            {(id) => (
              <Select id={id} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                <option value="">Site-wide / General</option>
                {units.slice(0, 120).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tasks.length > 0 && (
            <Field label="Linked task (optional)">
              {(id) => (
                <Select id={id} value={linkedTaskId} onChange={(e) => setLinkedTaskId(e.target.value)}>
                  <option value="">None</option>
                  {tasks.slice(0, 40).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {issues.length > 0 && (
            <Field label="Linked issue (optional)">
              {(id) => (
                <Select id={id} value={linkedIssueId} onChange={(e) => setLinkedIssueId(e.target.value)}>
                  <option value="">None</option>
                  {issues.slice(0, 40).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.code} · {i.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
        <Field label="Reason / condition">
          {(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unused cement bags after slab pour, sealed and dry" />}
        </Field>
      </div>
    </Sheet>
  )
}

/* ── RealX import: BOQ and stock ledger as CSV ── */

const HEADERS = ['Item Code', 'Item Description', 'Group', 'UOM', 'BOQ Qty', 'BOQ Rate', 'PO Qty', 'Received Qty', 'Issued Qty']

function splitCsv(line: string) {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++ } else q = !q
    } else if (c === ',' && !q) { out.push(cur); cur = '' } else cur += c
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

export function parseRealX(text: string): { rows: RealXRow[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { rows: [], errors: ['The file is empty.'] }
  const head = splitCsv(lines[0]).map((h) => h.toLowerCase())
  const col = (name: string) => head.findIndex((h) => h === name.toLowerCase())
  const missing = HEADERS.filter((h) => col(h) < 0)
  if (missing.length) return { rows: [], errors: [`Columns not found: ${missing.join(', ')}. Export the Stock Ledger with BOQ from RealX.`] }
  const rows: RealXRow[] = []
  const errors: string[] = []
  lines.slice(1).forEach((l, n) => {
    const c = splitCsv(l)
    const g = (h: string) => c[col(h)] ?? ''
    const nums = ['BOQ Qty', 'BOQ Rate', 'PO Qty', 'Received Qty', 'Issued Qty'].map((h) => Number(g(h).replace(/,/g, '')))
    if (!g('Item Code') || nums.some((x) => Number.isNaN(x))) { errors.push(`Row ${n + 2} skipped: code or numbers missing.`); return }
    const [boqQty, rate, ordered, received, issued] = nums
    rows.push({ code: g('Item Code'), name: g('Item Description'), group: g('Group') || 'Other', unit: g('UOM'), boqQty, rate, ordered, received, issued })
  })
  return { rows, errors }
}

/** What a RealX stock ledger export looks like, built from today's BOQ plus two lines Orbit has not seen */
function sampleExport(db: ReturnType<typeof useScope>['db'], projectId: ID) {
  const q = (s: string) => (s.includes(',') ? `"${s}"` : s)
  // RealX's own totals: what it knew before Orbit's live receipts and issues
  const rows = db.boq.filter((b) => b.projectId === projectId).map((b) => [b.code, b.name, b.group, b.unit, b.boqQty, b.rate, b.carried.ordered, b.carried.received, b.carried.issued])
  rows.push(['06-GRL-01', 'MS window grills', 'Finishes', 'kg', 168_000, 92, 41_000, 41_000, 38_500])
  rows.push(['05-WIR-15', 'FR wire, 1.5 sq mm', 'Services', 'm', 1_224_000, 14, 300_000, 300_000, 262_000])
  return [HEADERS.join(','), ...rows.map((r) => r.map((x) => q(String(x))).join(','))].join('\n')
}

export function ImportSheet({ projectId, onClose }: { projectId: ID; onClose: () => void }) {
  const { db } = useScope()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState('')
  const [parsed, setParsed] = useState<ReturnType<typeof parseRealX> | null>(null)
  const existing = new Set(db.boq.filter((b) => b.projectId === projectId).map((b) => b.code))
  const added = parsed?.rows.filter((r) => !existing.has(r.code)).length ?? 0

  const load = (name: string, text: string) => { setFile(name); setParsed(parseRealX(text)) }

  return (
    <Sheet
      wide
      title="Import from RealX"
      subtitle="BOQ lines with their ordered, received and issued totals"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!parsed?.rows.length} onClick={() => {
            const r = act((db, me) => importRealX(db, me, projectId, file, parsed!.rows))
            toast(`Imported: ${r.added} new, ${r.updated} updated`)
            onClose()
          }}>Import {parsed?.rows.length ? `${parsed.rows.length} lines` : ''}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          if (f) load(f.name, await f.text())
          e.target.value = ''
        }} />
        <button onClick={() => input.current?.click()} className="flex flex-col items-center gap-2 rounded-panel border-2 border-dashed border-line px-4 py-6 text-center hover:bg-tint-soft">
          <FileUp size={22} className="text-tint" />
          <span className="text-label font-semibold text-tint">{file || 'Choose the RealX export (.csv)'}</span>
          <span className="text-meta text-ink-2">In RealX: Inventory, Stock Ledger with BOQ, Export to CSV</span>
        </button>
        <button onClick={() => load('RealX_PalmMeadows_StockLedger_sample.csv', sampleExport(db, projectId))} className="self-start text-meta font-semibold text-tint">
          Use a sample export
        </button>
        {parsed && (
          <>
            {parsed.errors.map((e) => <p key={e} className="text-meta font-medium text-bad">{e}</p>)}
            {parsed.rows.length > 0 && (
              <>
                <p className="text-label"><span className="font-semibold">{parsed.rows.length} lines.</span> {added} new, {parsed.rows.length - added} will update what Orbit has. Live Orbit receipts and issues stay on top.</p>
                <div className="overflow-x-auto rounded-panel shadow-card">
                  <table className="w-full min-w-[560px] text-left text-meta">
                    <thead className="bg-canvas text-ink-3"><tr>{['Code', 'Item', 'UOM', 'BOQ', 'Received', 'Issued'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
                    <tbody>
                      {parsed.rows.slice(0, 8).map((r) => (
                        <tr key={r.code} className="border-t border-line">
                          <td className="px-3 py-1.5 tnum">{r.code}{!existing.has(r.code) && <span className="ml-1.5 rounded-[4px] bg-tint-soft px-1 text-micro font-semibold text-tint">New</span>}</td>
                          <td className="px-3 py-1.5">{r.name}</td>
                          <td className="px-3 py-1.5">{r.unit}</td>
                          <td className="px-3 py-1.5 tnum">{num(r.boqQty)}</td>
                          <td className="px-3 py-1.5 tnum">{num(r.received)}</td>
                          <td className="px-3 py-1.5 tnum">{num(r.issued)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsed.rows.length > 8 && <p className="text-meta text-ink-2">and {parsed.rows.length - 8} more</p>}
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}
