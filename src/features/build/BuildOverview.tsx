import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/utils/format'
import { currentOf, waitText, type BuildIndex, type CellState } from './model'
import { useBuildNumbers } from './ProgressSection'

const attention = new Set<CellState>(['rework', 'ncr', 'waiting', 'qc', 'check_before', 'survey'])

function stateGroup(state?: CellState) {
  if (state === 'rework' || state === 'ncr') return 'rework'
  if (state === 'waiting') return 'waiting'
  if (state === 'qc' || state === 'check_before' || state === 'survey') return 'qc'
  if (state === 'in_progress') return 'going'
  if (!state) return 'done'
  return 'next'
}

const colors = { done: 'bg-ok', going: 'bg-ink-2', qc: 'bg-warn', rework: 'bg-bad', waiting: 'bg-accent', next: 'bg-subtle' }
const labels = { done: 'All stages done', going: 'Going on', qc: 'With QC', rework: 'Rework', waiting: 'Material hold', next: 'Can start' }

export function BuildOverview({ ix, base }: { ix: BuildIndex; base: string }) {
  const n = useBuildNumbers(ix, ix.units)
  const counts = { done: 0, going: 0, qc: 0, rework: 0, waiting: 0, next: 0 }
  for (const unit of ix.units) counts[stateGroup(currentOf(ix, unit)?.state)]++
  const oldest = n.waiting[0]
  const signals = [
    { label: 'With QC', count: n.waiting.length, detail: oldest ? `Oldest ${waitText(oldest.requestedAt)}` : 'Nothing waiting', to: `${base}/quality`, tone: 'text-warn' },
    { label: 'Rework', count: n.rework.length, detail: n.overdue.length ? `${n.overdue.length} late` : 'None late', to: `${base}/quality?tab=rework`, tone: 'text-bad' },
    { label: 'Material holds', count: n.materialWait, detail: 'Stages waiting', to: `${base}/units`, tone: 'text-accent' },
  ]
  return (
    <section aria-label="Site progress" className="rounded-panel bg-surface p-4 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-label font-semibold">Where the villas stand</h2>
          <p className="mt-0.5 text-meta text-ink-2">{ix.units.length} villas · {n.approvedWeek.length} stages approved this week</p>
        </div>
        <Link to={`${base}/progress`} className="shrink-0 text-meta font-medium text-tint hover:underline">Progress</Link>
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-subtle" role="img" aria-label={Object.entries(counts).map(([key, value]) => `${value} ${labels[key as keyof typeof labels].toLowerCase()}`).join(', ')}>
        {(Object.keys(counts) as (keyof typeof counts)[]).map((key) => <span key={key} className={colors[key]} style={{ width: `${counts[key] / ix.units.length * 100}%` }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-micro text-ink-2">
        {(Object.keys(counts) as (keyof typeof counts)[]).filter((key) => counts[key] > 0).map((key) => <span key={key} className="inline-flex items-center gap-1"><i className={cn('size-1.5 rounded-full', colors[key])} />{counts[key]} {labels[key].toLowerCase()}</span>)}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 border-t border-line pt-4 sm:grid-cols-3">
        {signals.map((s) => <Link key={s.label} to={s.to} className="flex items-center gap-3 rounded-control bg-canvas px-3 py-2.5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-tint">
          <span className={cn('text-[22px] font-semibold tnum', s.tone)}>{s.count}</span>
          <span className="min-w-0 flex-1"><span className="block text-meta font-medium">{s.label}</span><span className="block text-micro text-ink-2">{s.detail}</span></span>
          <ArrowRight size={14} className="shrink-0 text-ink-3" />
        </Link>)}
      </div>
    </section>
  )
}

export function UnitOverview({ ix, base }: { ix: BuildIndex; base: string }) {
  const roads = ix.zones.map((zone) => {
    const units = ix.units.filter((u) => u.zoneId === zone.id)
    const flagged = units.filter((u) => attention.has(currentOf(ix, u)?.state ?? 'todo'))
    const progressed = units.reduce((sum, u) => sum + u.doneThrough / ix.stages.length, 0)
    return { zone, units, flagged, pct: Math.round(progressed / (units.length || 1) * 100) }
  }).sort((a, b) => b.flagged.length - a.flagged.length || a.zone.name.localeCompare(b.zone.name, undefined, { numeric: true })).slice(0, 4)
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div><h2 className="text-[18px] font-semibold">Villas by road</h2><p className="text-meta text-ink-2">Roads with the most to resolve</p></div>
        <Link to={`${base}/units`} className="shrink-0 text-label font-medium text-tint hover:underline">All villas <ArrowRight size={14} className="inline" /></Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {roads.map(({ zone, units, flagged, pct }) => <div key={zone.id} className="rounded-panel bg-surface p-3.5 shadow-card">
          <div className="flex items-baseline justify-between gap-2"><h3 className="text-label font-semibold">{zone.name}</h3><span className="text-meta text-ink-2 tnum">{pct}% through</span></div>
          <div className="mt-2 h-1.5 rounded-full bg-subtle"><div className="h-full rounded-full bg-ok" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-meta text-ink-2">{flagged.length} need a look · {units.length} villas</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {flagged.slice(0, 4).map((u) => {
              const state = stateGroup(currentOf(ix, u)?.state)
              return <Link key={u.id} to={`${base}/units/${u.id}`} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-control px-2.5 py-1.5 text-meta font-semibold tnum focus-visible:outline-2 focus-visible:outline-tint', state === 'rework' ? 'bg-bad-soft text-bad' : state === 'waiting' ? 'bg-accent-soft text-accent' : 'bg-warn-soft text-warn')} aria-label={`${u.name}: ${labels[state]}`}><span>{u.code}</span><span className="text-micro font-medium">{state === 'rework' ? 'Fix' : state === 'waiting' ? 'Hold' : 'QC'}</span></Link>
            })}
            {flagged.length === 0 && <span className="text-meta text-ok">No holds here</span>}
            {flagged.length > 4 && <span className="self-center text-meta text-ink-2">+{flagged.length - 4} more</span>}
          </div>
        </div>)}
      </div>
    </section>
  )
}
