import { useMemo, useState } from 'react'
import { Plus, Undo2 } from 'lucide-react'
import { Button, Field, Input, Select, Textarea } from '@/components/ui/controls'
import { Empty, Panel, Section, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { act } from '@/store/build'
import { EPS, engineerHoldings, receiveReturn, recordUse, unitBalance, type UnitBalance } from '@/store/flow'
import { fmtQty } from '@/store/stores'
import { toast } from '@/store/ui'
import { cn, fmtDate, timeAgo } from '@/utils/format'
import { useScope } from '@/utils/scope'
import type { DB, ID, MaterialReturn, MaterialUse } from '@/types'
import { openInspection, openUnit } from '@/features/build/model'
import { openStoreForm } from './ui'

const numIn = (v: string) => (v === '' || Number.isNaN(Number(v)) ? 0 : Number(v))
const tidy = (n: number, unit: string) => String(unit === 'MT' ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10)

/* ── Site engineer: say where material at a villa went ── */

type Bucket = 'used' | 'rework' | 'wasted' | 'returned' | 'moved'

const BUCKETS: { k: Bucket; label: string; hint: string }[] = [
  { k: 'used', label: 'Went into the work', hint: 'Fixed, laid or poured' },
  { k: 'rework', label: 'Used for rework', hint: 'Redoing work QC sent back' },
  { k: 'wasted', label: 'Wasted', hint: 'Spilt, broken, offcuts, set hard' },
  { k: 'returned', label: 'Back to the store', hint: 'The store checks it in' },
  { k: 'moved', label: 'Moved to another villa', hint: 'Leftover used on your next villa' },
]

export function UseSheet({ unitId, itemId, onClose }: { unitId: ID; itemId: ID; onClose: () => void }) {
  const { db, user } = useScope()
  const unit = db.units.find((u) => u.id === unitId)
  const item = db.boq.find((b) => b.id === itemId)
  const [vals, setVals] = useState<Record<Bucket, string>>({ used: '', rework: '', wasted: '', returned: '', moved: '' })
  const [moveTo, setMoveTo] = useState<ID>('')
  const reworkInspections = useMemo(() => db.inspections.filter((i) => i.unitId === unitId && (i.status === 'rework' || i.observations.some((o) => o.status !== 'open'))).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)), [db.inspections, unitId])
  const [inspection, setInspection] = useState<ID>(reworkInspections[0]?.id ?? '')
  const [note, setNote] = useState('')
  if (!unit || !item) return null
  const bal = unitBalance(db, unit, item)
  const notes = db.issueNotes.filter((n) => n.unitId === unit.id && n.itemId === item.id)
  const stageId = notes.at(-1)?.stageId ?? notes[0]?.stageId
  const stage = stageId ? db.sequences[unit.projectId]?.find((s) => s.id === stageId) : undefined
  const q = Object.fromEntries(BUCKETS.map((b) => [b.k, numIn(vals[b.k])])) as Record<Bucket, number>
  const total = q.used + q.rework + q.wasted + q.returned + q.moved
  const left = bal.leftover - total
  const over = left < -EPS(item.unit)
  const consumed = q.used + q.rework + q.wasted
  const allow = item.wastagePct ?? 0
  const wastePct = consumed > 0 ? (q.wasted / consumed) * 100 : 0
  const others = db.units.filter((u) => u.projectId === unit.projectId && u.engineerId === unit.engineerId && u.id !== unit.id)
  const needMove = q.moved > 0 && !moveTo
  const fillRest = (k: Bucket) => {
    const rest = bal.leftover - (total - q[k])
    if (rest > 0) setVals({ ...vals, [k]: tidy(rest, item.unit) })
  }

  return (
    <Sheet
      title={`Account for ${item.name.toLowerCase()}`}
      subtitle={`${unit.name}${stage ? ` · ${stage.name}` : ''} · ${fmtQty(bal.leftover, item.unit)} at the villa`}
      onClose={onClose}
      footer={
        <>
          <span className={cn('mr-auto text-label font-semibold tnum', over ? 'text-bad' : left > EPS(item.unit) ? 'text-ink-2' : 'text-ok')}>
            {over ? `${fmtQty(-left, item.unit)} too much` : left > EPS(item.unit) ? `${fmtQty(left, item.unit)} stays at villa` : 'All accounted for'}
          </span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={total <= 0 || over || needMove} onClick={() => {
            const code = act((db, me) => recordUse(db, me, {
              projectId: unit.projectId, unitId: unit.id, itemId: item.id, stageId, ...q,
              movedToUnitId: moveTo || undefined, reworkInspectionId: inspection || undefined, note: note.trim(),
            }))
            toast(q.returned > 0 ? `${code} saved. The store will check in ${fmtQty(q.returned, item.unit)}.` : `${code} saved`)
            onClose()
          }}>Save</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-x-4 gap-y-2 rounded-panel bg-canvas p-3 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <div><dt className="text-meta text-ink-3">Issued here</dt><dd className="text-label font-semibold tnum">{fmtQty(bal.issued + bal.movedIn, item.unit)}</dd></div>
          <div><dt className="text-meta text-ink-3">Accounted before</dt><dd className="text-label font-semibold tnum">{fmtQty(bal.issued + bal.movedIn - bal.leftover, item.unit)}</dd></div>
          <div><dt className="text-meta text-ink-3">At the villa</dt><dd className="text-label font-semibold tnum">{fmtQty(bal.leftover, item.unit)}</dd></div>
        </dl>
        {user.id !== unit.engineerId && <p className="text-meta text-ink-2">This is {db.users.find((u) => u.id === unit.engineerId)?.name}’s villa.</p>}

        <div className="flex flex-col divide-y divide-line rounded-panel shadow-card">
          {BUCKETS.map((b) => (
            <div key={b.k} className="flex flex-col gap-2 px-3 py-2.5">
              <div className="flex items-center gap-3">
                <label htmlFor={`use-${b.k}`} className="min-w-0 flex-1">
                  <span className="block text-label font-medium">{b.label}</span>
                  <span className="block text-meta text-ink-2">{b.hint}</span>
                </label>
                <button type="button" onClick={() => fillRest(b.k)} className="shrink-0 text-meta font-medium text-tint hover:underline max-md:py-2">The rest</button>
                <div className="relative w-[124px] shrink-0">
                  <Input id={`use-${b.k}`} type="number" inputMode="decimal" min={0} step={item.unit === 'MT' ? 0.01 : 1} value={vals[b.k]} onChange={(e) => setVals({ ...vals, [b.k]: e.target.value })} className="pr-12 text-right tnum" placeholder="0" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-meta text-ink-3">{item.unit}</span>
                </div>
              </div>
              {b.k === 'rework' && q.rework > 0 && reworkInspections.length > 0 && (
                <Select aria-label="Which QC inspection" value={inspection} onChange={(e) => setInspection(e.target.value)}>
                  <option value="">Not for a QC fault</option>
                  {reworkInspections.map((i) => <option key={i.id} value={i.id}>{i.code} · {db.sequences[i.projectId]?.find((s) => s.id === i.stageId)?.name} · {i.observations[0]?.text ?? ''}</option>)}
                </Select>
              )}
              {b.k === 'wasted' && q.wasted > 0 && allow > 0 && wastePct > allow && (
                <p className="text-meta font-medium text-accent">{Math.round(wastePct * 10) / 10}% wasted, over the {allow}% the contract allows. Your project manager will see this.</p>
              )}
              {b.k === 'moved' && q.moved > 0 && (
                <Select aria-label="Moved to which villa" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                  <option value="">Choose the villa</option>
                  {others.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </Select>
              )}
            </div>
          ))}
        </div>
        <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 6 bags set hard in the rain" />}</Field>
      </div>
    </Sheet>
  )
}

/** One villa and material with something left to account for */
function HoldingRow({ b, showWho }: { b: UnitBalance; showWho?: boolean }) {
  const { db } = useScope()
  const eng = showWho ? db.users.find((u) => u.id === b.unit.engineerId) : undefined
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-label font-medium">{b.item.name}, {fmtQty(b.leftover, b.item.unit)} left</p>
        <p className="truncate text-meta text-ink-2">
          <button onClick={() => openUnit(b.unit.id)} className="hover:text-tint hover:underline">{b.unit.name}</button>
          {eng ? ` · ${eng.name}` : ''} · issued {fmtQty(b.issued + b.movedIn, b.item.unit)}{b.lastIssuedAt ? ` ${timeAgo(b.lastIssuedAt)}` : ''}
        </p>
      </div>
      {b.workDone && <Status tone="warn" className="max-sm:hidden">Work approved</Status>}
      <Button size="sm" variant={b.workDone ? 'primary' : 'secondary'} onClick={() => openStoreForm({ kind: 'use', unitId: b.unit.id, itemId: b.item.id })}>Account</Button>
    </div>
  )
}

export function AccountForRows({ balances }: { balances: UnitBalance[] }) {
  return <>{balances.map((b) => <HoldingRow key={`${b.unit.id}|${b.item.id}`} b={b} />)}</>
}

function describeUse(db: DB, u: MaterialUse) {
  const it = db.boq.find((b) => b.id === u.itemId)!
  const parts = [
    u.used && `${fmtQty(u.used, it.unit)} in work`,
    u.rework && `${fmtQty(u.rework, it.unit)} rework`,
    u.wasted && `${fmtQty(u.wasted, it.unit)} wasted`,
    u.returned && `${fmtQty(u.returned, it.unit)} back`,
    u.moved && `${fmtQty(u.moved, it.unit)} to ${db.units.find((x) => x.id === u.movedToUnitId)?.name}`,
  ].filter(Boolean)
  return { it, text: parts.join(' · ') }
}

export function UseRow({ u, showWho }: { u: MaterialUse; showWho?: boolean }) {
  const { db } = useScope()
  const { it, text } = describeUse(db, u)
  const unit = db.units.find((x) => x.id === u.unitId)
  const ret = u.returnId ? db.materialReturns.find((r) => r.id === u.returnId) : undefined
  const insp = u.reworkInspectionId ? db.inspections.find((i) => i.id === u.reworkInspectionId) : undefined
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-label font-medium">{it.name} · {unit && <button onClick={() => openUnit(unit.id)} className="hover:text-tint hover:underline">{unit.name}</button>}</p>
        <p className="truncate text-meta text-ink-2 tnum">{u.code} · {text}{insp && <> · <button onClick={() => openInspection(insp.id)} className="hover:text-tint hover:underline">{insp.code}</button></>}{showWho ? ` · ${db.users.find((x) => x.id === u.engineerId)?.name}` : ''}</p>
        {u.note && <p className="truncate text-meta text-ink-2">“{u.note}”</p>}
      </div>
      {ret && <Status tone={ret.status === 'received' ? 'ok' : 'warn'} className="shrink-0">{ret.status === 'received' ? 'Store took back' : 'With store to check'}</Status>}
      <span className="shrink-0 text-meta text-ink-3 max-md:hidden">{fmtDate(u.at)}</span>
    </div>
  )
}

/** Engineer's "With me" tab: what sits at each villa, and what they have accounted for */
export function WithMeView({ projectId }: { projectId: ID }) {
  const { db, user } = useScope()
  const holdings = useMemo(() => engineerHoldings(db, projectId, user.id), [db, projectId, user.id])
  const done = holdings.filter((b) => b.workDone)
  const live = holdings.filter((b) => !b.workDone)
  const mine = db.materialUses.filter((u) => u.projectId === projectId && u.engineerId === user.id).slice(0, 25)
  return (
    <>
      <Section tour="store-withme" title={`Work approved, account for it${done.length ? `, ${done.length}` : ''}`}>
        <Panel>{done.length ? done.map((b) => <HoldingRow key={`${b.unit.id}|${b.item.id}`} b={b} />) : <Empty text="Everything from finished work is accounted for." />}</Panel>
      </Section>
      <Section title={`Work going on, ${live.length}`}>
        <Panel>{live.length ? live.map((b) => <HoldingRow key={`${b.unit.id}|${b.item.id}`} b={b} />) : <Empty text="No material at villas with work going on." />}</Panel>
        <p className="mt-2 text-meta text-ink-2">Account for material as you go, or when QC approves the work. What is not accounted for counts as still at the villa.</p>
      </Section>
      <Section title="Accounted for">
        <Panel>{mine.length ? mine.map((u) => <UseRow key={u.id} u={u} />) : <Empty text="Nothing accounted for yet." />}</Panel>
      </Section>
    </>
  )
}

/* ── Store: check in what site sends back ── */

export function ReturnRow({ r, keeper }: { r: MaterialReturn; keeper: boolean }) {
  const { db } = useScope()
  const it = db.boq.find((b) => b.id === r.itemId)!
  const unit = db.units.find((u) => u.id === r.unitId)
  const task = r.linkedTaskId ? db.tasks.find((t) => t.id === r.linkedTaskId) : undefined
  const issue = r.linkedIssueId ? db.issues.find((i) => i.id === r.linkedIssueId) : undefined
  const by = db.users.find((u) => u.id === r.engineerId)
  const short = r.status === 'received' ? r.qty - (r.receivedQty ?? 0) : 0
  const sourceLabel = unit?.name ?? task?.code ?? issue?.code ?? 'Site'
  return (
    <div className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2 sm:mt-0"><Undo2 size={15} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold leading-snug text-ink">{it.name} · {fmtQty(r.qty, it.unit)}</p>
        <p className="mt-0.5 truncate text-meta text-ink-2">
          {r.code} · from {sourceLabel}
          {task && unit ? ` · ${task.code}` : ''}
          {issue && unit ? ` · ${issue.code}` : ''}
          {by ? ` · ${by.name}` : ''} · {timeAgo(r.at)}
          {short > EPS(it.unit) ? ` · ${fmtQty(short, it.unit)} short` : ''}
        </p>
        {(r.reason || r.conditionNote) && (
          <p className="mt-0.5 truncate text-meta text-ink-3">
            {r.reason}{r.conditionNote ? ` · Check-in: ${r.conditionNote}` : ''}
          </p>
        )}
      </div>
      {r.status === 'pending' && keeper
        ? <Button data-tour="return-take" size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'takeback', returnId: r.id })}>Check in</Button>
        : <Status tone={r.status === 'received' ? (short > EPS(it.unit) ? 'warn' : 'ok') : 'warn'}>{r.status === 'received' ? 'In store' : 'Coming back'}</Status>}
    </div>
  )
}

export function TakeBackSheet({ returnId, onClose }: { returnId: ID; onClose: () => void }) {
  const { db } = useScope()
  const r = db.materialReturns.find((x) => x.id === returnId)
  const it = r && db.boq.find((b) => b.id === r.itemId)
  const [qty, setQty] = useState(r ? String(r.qty) : '')
  const [conditionNote, setConditionNote] = useState('')
  if (!r || !it) return null
  const unit = db.units.find((u) => u.id === r.unitId)
  const q = numIn(qty)
  const short = r.qty - q
  return (
    <Sheet
      title={`Check in ${it.name.toLowerCase()}`}
      subtitle={`${r.code} · from ${unit?.name ?? 'site'} · ${db.users.find((u) => u.id === r.engineerId)?.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={q < 0 || q > r.qty} onClick={() => {
            const code = act((db, me) => receiveReturn(db, me, r.id, q, conditionNote))
            toast(`${code}: ${fmtQty(q, it.unit)} back in warehouse stock`)
            onClose()
          }}>Check in</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {r.reason && <p className="rounded-control bg-subtle px-3 py-2 text-label text-ink-2">{r.reason}</p>}
        <Field label={`Received back, in ${it.unit}`} hint={`Site logged ${fmtQty(r.qty, it.unit)}.`} error={q > r.qty ? 'More than site sent.' : short > EPS(it.unit) ? `${fmtQty(short, it.unit)} less than site sent. It will show as lost on the engineer’s account.` : undefined}>
          {(id) => <Input id={id} type="number" inputMode="decimal" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="max-w-[200px]" />}
        </Field>
        <Field label="Warehouse condition note (optional)">
          {(id) => <Textarea id={id} rows={2} value={conditionNote} onChange={(e) => setConditionNote(e.target.value)} placeholder="e.g. Dry and reusable, stacked in Bay B" />}
        </Field>
      </div>
    </Sheet>
  )
}

export function ReturnsView({ projectId, keeper }: { projectId: ID; keeper: boolean }) {
  const { db } = useScope()
  const all = db.materialReturns.filter((r) => r.projectId === projectId)
  const pending = all.filter((r) => r.status === 'pending')
  return (
    <>
      <Section
        tour="store-returns-list"
        title={`Coming back from site · ${pending.length}`}
        action={keeper ? <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => openStoreForm({ kind: 'return', projectId })}>Log return</Button> : undefined}
      >
        <Panel>{pending.length ? pending.map((r) => <ReturnRow key={r.id} r={r} keeper={keeper} />) : <Empty text="Nothing on its way back." />}</Panel>
      </Section>
      <Section title="Checked in">
        <Panel>{all.filter((r) => r.status === 'received').slice(0, 30).map((r) => <ReturnRow key={r.id} r={r} keeper={false} />)}</Panel>
      </Section>
    </>
  )
}
