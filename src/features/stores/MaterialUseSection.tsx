import { useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, PackageSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, Chip, Empty, Panel, Section } from '@/components/ui/display'
import { addFlow, engineerHoldings, overAllowance, projectFlow, wastePct, type Flow, type ItemFlow } from '@/store/flow'
import { fmtQty } from '@/store/stores'
import { cn, fmtDate, inr } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { DB, ID } from '@/types'
import { openInspection } from '@/features/build/model'
import { UseRow } from './MaterialUse'

/** The parts of a flow, in the order material travels, each with its colour */
const PARTS: { k: keyof Flow; label: string; cls: string }[] = [
  { k: 'used', label: 'Into the work', cls: 'bg-ok/70' },
  { k: 'rework', label: 'Rework', cls: 'bg-bad/70' },
  { k: 'wasted', label: 'Wasted', cls: 'bg-accent/80' },
  { k: 'lost', label: 'Lost on return', cls: 'bg-accent/45' },
  { k: 'returned', label: 'Back in store', cls: 'bg-tint/55' },
  { k: 'returning', label: 'Coming back', cls: 'bg-tint/25' },
  { k: 'atSite', label: 'Left at villas', cls: 'bg-ink-3/40' },
]

const valueFlow = (f: Flow, rate: number): Flow => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v * rate])) as unknown as Flow

function FlowBar({ f, thick = 10 }: { f: Flow; thick?: number }) {
  const total = Math.max(f.issued, 1e-9)
  return (
    <span className="flex overflow-hidden rounded-[3px] bg-subtle" style={{ height: thick }} role="img" aria-label={PARTS.map((p) => `${p.label} ${Math.round((Math.max(0, f[p.k]) / total) * 100)}%`).join(', ')}>
      {PARTS.map((p) => <span key={p.k} className={cn('h-full', p.cls)} style={{ width: `${(Math.max(0, f[p.k]) / total) * 100}%` }} />)}
    </span>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-ink-2">
      {PARTS.map((p) => <span key={p.k} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-[2px]', p.cls)} />{p.label}</span>)}
    </div>
  )
}

function Num({ v, unit, tone, sub }: { v: number; unit: string; tone?: string; sub?: string }) {
  return (
    <span className="text-right">
      <span className={cn('block text-label tnum', tone)}>{Math.abs(v) < (unit === 'MT' ? 0.005 : 0.5) ? <span className="text-ink-3">–</span> : fmtQty(v, unit)}</span>
      {sub && <span className={cn('block text-micro tnum', tone ?? 'text-ink-3')}>{sub}</span>}
    </span>
  )
}

const COLS = 'grid-cols-[minmax(180px,1.6fr)_repeat(6,minmax(72px,1fr))]'
const COLS_MD = 'md:grid-cols-[minmax(180px,1.6fr)_repeat(6,minmax(72px,1fr))]'

function ItemRow({ f, flows, db, open, onToggle, engineer }: { f: Flow; flows: ItemFlow; db: DB; open: boolean; onToggle: () => void; engineer?: ID }) {
  const item = flows.item
  const w = wastePct(f)
  const allow = item.wastagePct ?? 0
  const over = overAllowance(f, item)
  return (
    <div className="border-b border-line last:border-b-0">
      <button type="button" onClick={onToggle} aria-expanded={open} className={cn('grid w-full items-center gap-x-3 gap-y-1.5 px-4 py-3 text-left transition-colors hover:bg-hover max-md:grid-cols-[minmax(0,1fr)_auto]', COLS_MD)}>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5">
            <ChevronDown size={14} className={cn('shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
            <span className="truncate text-label font-semibold">{item.name}</span>
          </span>
          <span className="mt-1.5 block pl-5"><FlowBar f={f} thick={6} /></span>
        </span>
        <span className="text-right md:hidden">
          <span className="block text-label font-semibold tnum">{fmtQty(f.issued, item.unit)}</span>
          <span className={cn('block text-meta tnum', over ? 'font-semibold text-accent' : 'text-ink-2')}>{Math.round(w * 10) / 10}% wasted</span>
        </span>
        <span className="hidden md:contents">
          <Num v={f.issued} unit={item.unit} />
          <Num v={f.used} unit={item.unit} />
          <Num v={f.rework} unit={item.unit} tone={f.rework > 0 ? 'text-bad' : undefined} />
          <Num v={f.wasted + f.lost} unit={item.unit} tone={over ? 'font-semibold text-accent' : undefined} sub={f.wasted + f.lost > 0 ? `${Math.round(w * 10) / 10}% of ${allow}%` : undefined} />
          <Num v={f.returned + f.returning} unit={item.unit} sub={f.returning > 0 ? `${fmtQty(f.returning, item.unit)} coming` : undefined} />
          <Num v={f.atSite} unit={item.unit} />
        </span>
      </button>
      {open && (
        <div className="bg-canvas/50 px-4 pb-3 pt-1 md:pl-9">
          <p className="mb-1.5 text-meta font-semibold text-ink-2">Split by site engineer</p>
          <div className="flex flex-col divide-y divide-line rounded-control bg-surface shadow-card">
            {[...flows.byEngineer.entries()].filter(([id]) => !engineer || id === engineer).sort((a, b) => b[1].issued - a[1].issued).map(([id, ef]) => {
              const u = db.users.find((x) => x.id === id)
              const ew = wastePct(ef)
              return (
                <div key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2 md:grid-cols-[minmax(140px,1fr)_minmax(120px,1.2fr)_auto]">
                  <span className="flex min-w-0 items-center gap-2"><Avatar user={u} size={22} /><span className="truncate text-label font-medium">{u?.name ?? 'Site, no villa'}</span></span>
                  <span className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto"><FlowBar f={ef} thick={6} /></span>
                  <span className="text-right text-meta text-ink-2 tnum">
                    {fmtQty(ef.issued, item.unit)} issued · <span className={overAllowance(ef, item) ? 'font-semibold text-accent' : ''}>{Math.round(ew * 10) / 10}% wasted</span>{ef.rework > 0 ? ` · ${fmtQty(ef.rework, item.unit)} rework` : ''} · {fmtQty(Math.max(0, ef.atSite), item.unit)} at villas
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * For the project manager and the executive: everything the store issued since the
 * move from RealX, and where it went: into the work, rework, waste, back to the store,
 * or still at villas. Split by material and by site engineer.
 */
export function MaterialUseSection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const { db, canSeeFinance } = scope
  const [engineer, setEngineer] = useState<ID | ''>('')
  const [open, setOpen] = useState<ID | null>(null)
  const flows = useMemo(() => projectFlow(db, projectId), [db, projectId])
  const pick = (x: ItemFlow) => (engineer ? x.byEngineer.get(engineer) : x.total)
  const rows = flows.map((x) => ({ x, f: pick(x) })).filter((r): r is { x: ItemFlow; f: Flow } => !!r.f && r.f.issued > 0).sort((a, b) => b.f.issued * b.x.item.rate - a.f.issued * a.x.item.rate)
  const zero: Flow = { issued: 0, used: 0, rework: 0, wasted: 0, returned: 0, returning: 0, lost: 0, atSite: 0 }
  const money = rows.reduce((s, r) => addFlow(s, valueFlow(r.f, r.x.item.rate)), zero)
  const project = db.projects.find((p) => p.id === projectId)
  const engineers = (project?.siteManagerIds ?? []).map((id) => db.users.find((u) => u.id === id)!).filter(Boolean)
  const since = db.realxImports.find((i) => i.projectId === projectId)?.at
  const overAllow = rows.filter((r) => overAllowance(r.f, r.x.item))

  // Per engineer: value issued, waste, rework, and how much finished work is not accounted for
  const byEng = engineers.map((e) => {
    const f = flows.reduce((s, x) => { const ef = x.byEngineer.get(e.id); return ef ? addFlow(s, valueFlow(ef, x.item.rate)) : s }, zero)
    const pending = engineerHoldings(db, projectId, e.id).filter((b) => b.workDone)
    return { e, f, pending }
  }).filter((r) => r.f.issued > 0)

  const reworkUses = db.materialUses.filter((u) => u.projectId === projectId && u.rework > 0 && (!engineer || db.units.find((x) => x.id === u.unitId)?.engineerId === engineer))
  const reworkValue = (u: (typeof reworkUses)[number]) => u.rework * (db.boq.find((b) => b.id === u.itemId)?.rate ?? 0)
  const pct = (v: number) => (money.issued > 0 ? Math.round((v / money.issued) * 1000) / 10 : 0)

  return (
    <div className="flex flex-col gap-6">
      <div data-tour="usage-engineers" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Chip active={!engineer} onClick={() => setEngineer('')}>All engineers</Chip>
        {engineers.map((e) => <Chip key={e.id} active={engineer === e.id} onClick={() => setEngineer(e.id)}>{e.name}</Chip>)}
      </div>

      <Panel tour="usage-split">
        <div className="flex flex-col gap-4 p-4 md:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold">Where issued material went</h2>
              <p className="mt-0.5 text-meta text-ink-2">{rows.length} materials issued{since ? ` since the move from RealX on ${fmtDate(since)}` : ''}{engineer ? `, to ${engineers.find((e) => e.id === engineer)?.name}’s villas` : ''}. Engineers account for it; the store checks returns in.</p>
            </div>
            {canSeeFinance && <p className="text-right"><span className="block text-[22px] font-semibold leading-7 tracking-[-0.02em] tnum">{inr(money.issued)}</span><span className="text-meta text-ink-2">issued at BOQ rates</span></p>}
          </div>
          <FlowBar f={money} thick={14} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {([['used', 'Into the work'], ['rework', 'Rework'], ['wasted', 'Wasted'], ['atSite', 'Left at villas']] as const).map(([k, label]) => {
              const v = k === 'wasted' ? money.wasted + money.lost : money[k]
              return (
                <div key={k}>
                  <dt className="text-meta text-ink-2">{label}</dt>
                  <dd className={cn('text-body font-semibold tnum', k === 'rework' && v > 0 && 'text-bad', k === 'wasted' && overAllow.length > 0 && 'text-accent')}>{canSeeFinance ? inr(v) : `${pct(v)}%`}</dd>
                  {canSeeFinance && <dd className="text-meta text-ink-3 tnum">{pct(v)}% of issued</dd>}
                </div>
              )
            })}
          </dl>
          <Legend />
        </div>
      </Panel>

      {overAllow.length > 0 && (
        <Section title="Over the wastage allowance">
          <Panel>
            {overAllow.map(({ x, f }) => (
              <div key={x.item.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium">{x.item.name}</p>
                  <p className="truncate text-meta text-ink-2 tnum">{fmtQty(f.wasted + f.lost, x.item.unit)} wasted of {fmtQty(f.used + f.rework + f.wasted + f.lost, x.item.unit)} put in{canSeeFinance ? ` · ${inr((f.wasted + f.lost) * x.item.rate)}` : ''}</p>
                </div>
                <span className="shrink-0 text-right">
                  <span className="block text-label font-semibold text-accent tnum">{Math.round(wastePct(f) * 10) / 10}%</span>
                  <span className="block text-meta text-ink-3">allowed {x.item.wastagePct}%</span>
                </span>
              </div>
            ))}
          </Panel>
          <p className="mt-2 text-meta text-ink-2">Waste over the allowance is recovered from the contractor in the store’s reconciliation.</p>
        </Section>
      )}

      {!engineer && byEng.length > 0 && (
        <Section title="By site engineer">
          <Panel>
            {byEng.map(({ e, f, pending }) => (
              <button key={e.id} type="button" onClick={() => setEngineer(e.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-hover md:grid-cols-[minmax(160px,1fr)_minmax(160px,1.3fr)_auto]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Avatar user={e} size={28} />
                  <span className="min-w-0">
                    <span className="block truncate text-label font-medium">{e.name}</span>
                    <span className={cn('block truncate text-meta', pending.length ? 'font-medium text-accent' : 'text-ink-2')}>{pending.length ? `${pending.length} finished ${pending.length === 1 ? 'job' : 'jobs'} not accounted for` : 'All finished work accounted for'}</span>
                  </span>
                </span>
                <span className="col-span-2 row-start-2 md:col-span-1 md:row-start-auto"><FlowBar f={f} thick={8} /></span>
                <span className="text-right text-meta text-ink-2 tnum">
                  {canSeeFinance && <span className="block text-label font-semibold text-ink">{inr(f.issued)}</span>}
                  <span className={wastePct(f) > 4 ? 'font-semibold text-accent' : ''}>{Math.round(wastePct(f) * 10) / 10}% wasted</span>{f.rework > 0 ? ` · ${canSeeFinance ? inr(f.rework) : ''} rework` : ''}
                </span>
              </button>
            ))}
          </Panel>
        </Section>
      )}

      <Section title="By material">
        <Panel>
          <div className={cn('hidden items-center gap-3 border-b border-line bg-canvas/60 px-4 py-2 text-meta font-medium text-ink-2 md:grid', COLS)}>
            <span className="pl-5">Material</span><span className="text-right">Issued</span><span className="text-right">In work</span><span className="text-right">Rework</span><span className="text-right">Wasted</span><span className="text-right">Returned</span><span className="text-right">At villas</span>
          </div>
          {rows.length ? rows.map(({ x, f }) => <ItemRow key={x.item.id} f={f} flows={x} db={db} engineer={engineer || undefined} open={open === x.item.id} onToggle={() => setOpen(open === x.item.id ? null : x.item.id)} />) : <Empty text="Nothing issued yet." />}
        </Panel>
        <p className="mt-2 text-meta text-ink-2">Open a material to see how it split across site engineers. Wasted includes what was sent back but did not reach the store.</p>
      </Section>

      {reworkUses.length > 0 && (
        <Section title={`Material spent on rework${canSeeFinance ? `, ${inr(reworkUses.reduce((s, u) => s + reworkValue(u), 0))}` : ''}`}>
          <Panel>
            {reworkUses.sort((a, b) => reworkValue(b) - reworkValue(a)).slice(0, 8).map((u) => {
              const it = db.boq.find((b) => b.id === u.itemId)!
              const unit = db.units.find((x) => x.id === u.unitId)
              const insp = u.reworkInspectionId ? db.inspections.find((i) => i.id === u.reworkInspectionId) : undefined
              const stage = insp ? db.sequences[insp.projectId]?.find((s) => s.id === insp.stageId) : undefined
              const contractor = stage?.contractorId ? db.orgs.find((o) => o.id === stage.contractorId) : undefined
              return (
                <div key={u.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-label font-medium">{unit?.name}, {it.name.toLowerCase()} {fmtQty(u.rework, it.unit)}</p>
                    <p className="truncate text-meta text-ink-2">
                      {insp ? <button onClick={() => openInspection(insp.id)} className="hover:text-tint hover:underline">{insp.code}: {insp.observations[0]?.text ?? stage?.name}</button> : 'Not tied to a QC fault'}
                      {contractor ? ` · ${contractor.name}` : ''}
                    </p>
                  </div>
                  {canSeeFinance && <span className="shrink-0 text-label font-semibold text-bad tnum">{inr(reworkValue(u))}</span>}
                </div>
              )
            })}
          </Panel>
        </Section>
      )}

      <Section title="Latest from site">
        <Panel>
          {db.materialUses.filter((u) => u.projectId === projectId && (!engineer || u.engineerId === engineer)).slice(0, 10).map((u) => <UseRow key={u.id} u={u} showWho={!engineer} />)}
        </Panel>
      </Section>
    </div>
  )
}

/** Project manager's home: one line on waste, rework and unaccounted material, into the full view */
export function MaterialUseCard({ db, projectId, money }: { db: DB; projectId: ID; money: boolean }) {
  const flows = useMemo(() => projectFlow(db, projectId), [db, projectId])
  const zero: Flow = { issued: 0, used: 0, rework: 0, wasted: 0, returned: 0, returning: 0, lost: 0, atSite: 0 }
  const v = flows.reduce((s, x) => addFlow(s, valueFlow(x.total, x.item.rate)), zero)
  const over = flows.filter((x) => overAllowance(x.total, x.item))
  const pending = engineerHoldings(db, projectId).filter((b) => b.workDone).length
  const waste = v.issued ? Math.round(((v.wasted + v.lost) / v.issued) * 1000) / 10 : 0
  return (
    <Panel>
      <Link to={`/projects/${projectId}/usage`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2"><PackageSearch size={18} strokeWidth={1.75} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Material use</span>
          <span className="block truncate text-meta text-ink-2 tnum">
            {money ? `${inr(v.wasted + v.lost)} wasted (${waste}%)${v.rework > 0 ? ` · ${inr(v.rework)} on rework` : ''}` : `${waste}% wasted`}
            {pending ? ` · ${pending} finished jobs not accounted for` : ''}
          </span>
          {over.length > 0 && <span className="block truncate text-meta font-medium text-accent">Over the wastage allowance: {over.map((x) => x.item.name).join(', ')}</span>}
        </span>
        <ArrowRight size={15} className="shrink-0 text-tint" />
      </Link>
    </Panel>
  )
}
