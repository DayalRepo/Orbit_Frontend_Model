import { lazy, Suspense, useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Chip, Empty, Panel, Status } from '@/components/ui/display'
import { InlineSelect, Segmented } from '@/components/ui/controls'
import { cn } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { Project, Unit } from '@/types'
import { CELL, currentOf, isTowerSite, latestInspection, wordsOf, type BuildIndex, type CellState } from './model'
import { SiteMap } from './SiteMap'

// three.js loads only when someone opens the 3D view
const SiteModelCard = lazy(() => import('@/components/viz/SiteModel').then((m) => ({ default: m.SiteModelCard })))

type Filter = 'all' | 'attention' | 'qc' | 'going' | 'start' | 'done'

const IN: Record<Filter, (s?: CellState) => boolean> = {
  all: () => true,
  attention: (s) => s === 'rework' || s === 'ncr' || s === 'waiting',
  qc: (s) => s === 'qc' || s === 'check_before' || s === 'survey',
  going: (s) => s === 'in_progress',
  start: (s) => s === 'next',
  done: (s) => s === undefined,
}

/** One line per unit: where it is, what it is waiting on, and how far it has come */
function UnitRow({ ix, unit, scope, onOpen }: { ix: BuildIndex; unit: Unit; scope: Scope; onOpen: () => void }) {
  const cur = currentOf(ix, unit)
  const stage = cur ? ix.stages[cur.index] : undefined
  const insp = latestInspection(ix, cur?.record)
  const faults = insp?.status === 'rework' ? insp.observations.filter((o) => o.status === 'open').length : 0
  const asked = scope.db.storeRequests.filter((r) => r.unitId === unit.id && (r.status === 'open' || r.status === 'part_issued')).length
  const pct = (unit.doneThrough / ix.stages.length) * 100
  return (
    <button onClick={onOpen} className="grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-4 py-2.5 text-left last:border-b-0 hover:bg-hover md:grid-cols-[72px_minmax(0,1.4fr)_minmax(0,1fr)_auto]">
      <span>
        <span className="block text-label font-semibold tnum">{unit.floor ? `Floor ${unit.floor}` : unit.code}</span>
        <span className="block text-micro text-ink-3">{unit.typology}</span>
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate text-label">{stage ? stage.name : 'All stages done'}</span>
          {cur && <Status tone={CELL[cur.state].tone}>{CELL[cur.state].label}</Status>}
        </span>
        <span className="block truncate text-meta text-ink-2">
          {[
            cur?.record?.waitingFor && `Waiting for ${cur.record.waitingFor.toLowerCase()}`,
            faults && `${faults} ${faults === 1 ? 'fault' : 'faults'} to fix`,
            asked && `${asked} material ${asked === 1 ? 'request' : 'requests'} open`,
            unit.change && 'Layout change',
          ].filter(Boolean).join(' · ') || ' '}
        </span>
      </span>
      <span className="hidden min-w-0 md:block">
        <span className="flex h-[6px] overflow-hidden rounded-full bg-subtle"><span className="h-full rounded-full bg-ok/75" style={{ width: `${pct}%` }} /></span>
        <span className="mt-1 block text-meta text-ink-2 tnum">{unit.doneThrough} of {ix.stages.length} stages</span>
      </span>
      <ChevronRight size={15} className="text-ink-3" />
    </button>
  )
}

export function UnitsSection({ project, ix, scope }: { project: Project; ix: BuildIndex; scope: Scope }) {
  const { user, db } = scope
  const nav = useNavigate()
  const w = wordsOf(ix)
  const towers = isTowerSite(ix)
  const isEngineer = ix.units.some((u) => u.engineerId === user.id)
  const [who, setWho] = useState<string>(isEngineer ? user.id : 'all')
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<'map' | '3d' | 'list'>('map')
  const [q, setQ] = useState('')
  const engineers = project.siteManagerIds.map((id) => db.users.find((u) => u.id === id)!).filter((e) => e && ix.units.some((u) => u.engineerId === e.id))

  const base = useMemo(() => (who === 'all' ? ix.units : ix.units.filter((u) => u.engineerId === who)), [ix, who])
  const states = useMemo(() => new Map(base.map((u) => [u.id, currentOf(ix, u)?.state])), [ix, base])
  const counts = useMemo(() => Object.fromEntries((Object.keys(IN) as Filter[]).map((f) => [f, base.filter((u) => IN[f](states.get(u.id))).length])) as Record<Filter, number>, [base, states])
  const term = q.trim().toLowerCase()
  const matches = (u: Unit) => !term || u.code.toLowerCase().replace('-0', '-').includes(term) || u.code.toLowerCase().includes(term) || u.name.toLowerCase().includes(term)
  const list = base.filter((u) => IN[filter](states.get(u.id)) && matches(u))
  const zones = ix.zones.filter((z) => list.some((u) => u.zoneId === z.id))
  // On the map a search rings the first match instead of hiding the rest
  const focus = term ? base.find(matches)?.id : undefined
  const open = (u: Unit) => nav(`/projects/${project.id}/units/${u.id}`)

  const chips: { v: Filter; label: string }[] = [
    { v: 'all', label: 'All' },
    { v: 'attention', label: 'Rework or waiting' },
    { v: 'qc', label: 'With QC' },
    { v: 'going', label: 'Going on' },
    { v: 'start', label: 'Can start' },
    { v: 'done', label: 'All stages done' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div data-tour="units-tools" className="flex flex-wrap items-center gap-2">
        <InlineSelect value={who} onChange={(e) => setWho(e.target.value)} aria-label={`Whose ${w.many}`}>
          {isEngineer && <option value={user.id}>My {ix.units.filter((u) => u.engineerId === user.id).length} {w.many}</option>}
          <option value="all">All {ix.units.length} {w.many}</option>
          {engineers.filter((e) => e.id !== user.id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </InlineSelect>
        <label className="relative flex h-8 items-center max-md:h-10">
          <Search size={14} className="pointer-events-none absolute left-2.5 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} inputMode={towers ? 'text' : 'numeric'} placeholder={towers ? 'Floor, e.g. A-12' : 'Villa number'} aria-label={`Find a ${w.one}`}
            className="h-full w-40 rounded-control bg-surface pl-8 pr-2 text-label shadow-[0_0_0_1px_var(--color-line-strong)] outline-none focus:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)]" />
        </label>
        {view === 'map' && focus && (
          <button onClick={() => open(base.find((u) => u.id === focus)!)} className="text-label font-semibold text-tint">Open {base.find((u) => u.id === focus)?.name}</button>
        )}
        <Segmented
          className="ml-auto !w-[240px] max-md:!w-full"
          value={view}
          onChange={setView}
          options={[{ value: 'map', label: towers ? 'Elevation' : 'Site plan' }, { value: '3d', label: '3D' }, { value: 'list', label: 'List' }]}
        />
      </div>
      {view === '3d' ? (
        <Suspense fallback={<div className="h-[520px] animate-pulse rounded-panel bg-subtle" />}>
          <SiteModelCard
            project={project}
            ix={ix}
            height={520}
            onUnit={(id) => nav(`/projects/${project.id}/units/${id}`)}
            highlight={who === 'all' ? undefined : ix.units.filter((u) => u.engineerId === who).map((u) => u.id)}
          />
        </Suspense>
      ) : view === 'map' ? (
        <div data-tour="units-map"><SiteMap ix={ix} mine={who === 'all' ? undefined : who} focus={focus} onOpen={open} dense={towers ? false : undefined} /></div>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
            {chips.map((c) => <Chip key={c.v} active={filter === c.v} onClick={() => setFilter(c.v)} count={counts[c.v]}>{c.label}</Chip>)}
          </div>
          {list.length === 0 ? (
            <Panel><Empty text={`No ${w.many} match.`} /></Panel>
          ) : (
            zones.map((z) => (
              <section key={z.id}>
                <h2 className={cn('mb-2 text-[15px] font-semibold')}>{z.name} <span className="text-meta font-medium text-ink-3">{list.filter((u) => u.zoneId === z.id).length}</span></h2>
                <Panel>
                  {list.filter((u) => u.zoneId === z.id).sort((a, b) => (b.floor ?? 0) - (a.floor ?? 0) || a.code.localeCompare(b.code, undefined, { numeric: true })).map((u) => (
                    <UnitRow key={u.id} ix={ix} unit={u} scope={scope} onOpen={() => open(u)} />
                  ))}
                </Panel>
              </section>
            ))
          )}
        </>
      )}
    </div>
  )
}
