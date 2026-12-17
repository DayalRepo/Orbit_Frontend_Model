import { memo, useMemo, useState } from 'react'
import { Panel, Section } from '@/components/ui/display'
import { InlineSelect } from '@/components/ui/controls'
import { StatStrip } from '@/components/viz/charts'
import { cn, num } from '@/utils/format'
import { todayIST } from '@/data/clock'
import type { Scope } from '@/utils/scope'
import type { Project, Unit } from '@/types'
import { CELL, LEGEND, cellOf, currentOf, hoursSince, openUnit, waitText, wordsOf, type BuildIndex, type CellState } from './model'
import { SiteMap } from './SiteMap'

/** Monday 08:00 to now, in hours: what "this week" means for approvals */
function hoursThisWeek() {
  const now = new Date()
  const ist = new Date(now.getTime() + 5.5 * 3_600_000)
  const day = (ist.getUTCDay() + 6) % 7
  return day * 24 + ist.getUTCHours() - 8
}

export function useBuildNumbers(ix: BuildIndex, units: Unit[]) {
  return useMemo(() => {
    const ids = new Set(units.map((u) => u.id))
    const insp = ix.inspections.filter((i) => ids.has(i.unitId))
    const week = hoursThisWeek()
    const waiting = insp.filter((i) => i.status === 'requested').sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
    const rework = insp.filter((i) => i.status === 'rework')
    const today = todayIST()
    const overdue = rework.filter((i) => i.observations.some((o) => o.status === 'open' && o.fixBy < today))
    const ncrs = insp.flatMap((i) => i.observations.filter((o) => o.ncrCode && o.status !== 'closed'))
    const approvedWeek = insp.filter((i) => i.status === 'approved' && i.kind !== 'before' && i.decidedAt && hoursSince(i.decidedAt) <= week)
    let materialWait = 0
    for (const u of units) for (const r of ix.byUnit.get(u.id)?.values() ?? []) if (r.status === 'waiting') materialWait++
    const handedOver = units.filter((u) => u.doneThrough >= ix.stages.length).length
    return { waiting, rework, overdue, ncrs, approvedWeek, materialWait, handedOver }
  }, [ix, units])
}

export function BuildStats({ ix, units, base }: { ix: BuildIndex; units: Unit[]; base: string }) {
  const n = useBuildNumbers(ix, units)
  const oldest = n.waiting[0]
  return (
    <StatStrip
      items={[
        { label: 'Approved', value: num(n.approvedWeek.length), note: 'stages this week', tone: 'ok', to: `${base}/progress` },
        { label: 'With QC', value: num(n.waiting.length), note: oldest ? `oldest ${waitText(oldest.requestedAt)}` : 'none waiting', tone: oldest && hoursSince(oldest.requestedAt) >= 24 ? 'accent' : 'neutral', to: `${base}/quality` },
        { label: 'Rework', value: num(n.rework.length), note: n.overdue.length ? `${n.overdue.length} late` : 'none late', tone: n.overdue.length ? 'accent' : 'ok', to: `${base}/quality?tab=rework` },
        { label: 'Waiting', value: num(n.materialWait), note: n.ncrs.length ? `${n.ncrs.length} NCRs` : 'for material', tone: n.ncrs.length ? 'accent' : 'neutral', to: `${base}/units` },
      ]}
    />
  )
}

/* ── Site at a glance: every villa, shaded by how far it has come ── */

function shade(done: number, total: number) {
  if (done <= 0) return 'var(--color-subtle)'
  const pct = Math.round(18 + (done / total) * 72)
  return `color-mix(in oklab, var(--color-ok) ${pct}%, var(--color-surface))`
}

const FLAG: Partial<Record<CellState, string>> = { qc: 'bg-warn', check_before: 'bg-warn', survey: 'bg-warn', rework: 'bg-bad', ncr: 'bg-bad', waiting: 'bg-accent' }

export function SiteGlance({ ix, mine }: { ix: BuildIndex; mine?: string }) {
  const total = ix.stages.length
  return (
    <Panel className="p-3 md:p-4">
      <div className="flex max-w-[820px] flex-col gap-1.5">
        {ix.zones.map((z) => {
          const row = ix.units.filter((u) => u.zoneId === z.id)
          return (
            <div key={z.id} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-micro font-medium text-ink-2 tnum md:w-14 md:text-meta">{z.name}</span>
              <div className="grid min-w-0 flex-1 gap-[3px]" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
                {row.map((u) => {
                  const cur = currentOf(ix, u)
                  const flag = cur && FLAG[cur.state]
                  const stage = cur ? ix.stages[cur.index] : undefined
                  return (
                    <button
                      key={u.id}
                      onClick={() => openUnit(u.id)}
                      title={`${u.name}: ${u.doneThrough} of ${total} stages approved${stage && cur ? `. ${stage.name}, ${CELL[cur.state].label.toLowerCase()}` : ''}`}
                      className={cn('relative aspect-square min-w-0 rounded-[3px] transition-transform hover:z-10 hover:scale-125 hover:shadow-float', mine && u.engineerId !== mine && 'opacity-35')}
                      style={{ background: shade(u.doneThrough, total) }}
                    >
                      {flag && <span className={cn('absolute right-[2px] top-[2px] size-[5px] rounded-full ring-1 ring-surface', flag)} />}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-meta text-ink-2">
        <span className="flex items-center gap-1.5">
          Stages approved
          <span className="flex h-2.5 w-20 overflow-hidden rounded-[3px]">
            {[0, 4, 8, 12, 16, 20].map((d) => <span key={d} className="h-full flex-1" style={{ background: shade(d || 0.01, total) }} />)}
          </span>
          {total}
        </span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-warn" />With QC</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-bad" />Rework</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-accent" />Waiting for material</span>
      </div>
    </Panel>
  )
}

/* ── Stage by stage: how many villas have passed each step ── */

function StageLine({ ix, units }: { ix: BuildIndex; units: Unit[] }) {
  const rows = useMemo(
    () =>
      ix.stages.map((s, k) => {
        let done = 0
        let live = 0
        let held = 0
        for (const u of units) {
          const { state } = cellOf(ix, u, k)
          if (state === 'done') done++
          else if (state === 'in_progress') live++
          else if (state === 'qc' || state === 'check_before' || state === 'survey' || state === 'rework' || state === 'ncr' || state === 'waiting') held++
        }
        return { s, done, live, held }
      }),
    [ix, units],
  )
  const total = units.length || 1
  return (
    <Panel className="p-4">
      <div className="grid grid-flow-row grid-cols-1 gap-x-10 gap-y-[7px] md:grid-flow-col md:grid-cols-2" style={{ gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }}>
        {rows.map(({ s, done, live, held }) => (
          <div key={s.id} className="grid grid-cols-[minmax(0,148px)_minmax(0,1fr)_44px] items-center gap-3 max-md:grid-cols-[minmax(0,104px)_minmax(0,1fr)_38px]">
            <span className="truncate text-meta text-ink-2" title={s.name}>{s.name}</span>
            <span className="flex h-[10px] overflow-hidden rounded-[3px] bg-subtle" role="img" aria-label={`${s.name}: ${done} approved, ${live} going on, ${held} with QC, rework or waiting`}>
              <span className="h-full bg-ok/75" style={{ width: `${(done / total) * 100}%` }} />
              <span className="h-full bg-ink-3/55" style={{ width: `${(live / total) * 100}%` }} />
              <span className="h-full bg-warn/70" style={{ width: `${(held / total) * 100}%` }} />
            </span>
            <span className="text-right text-meta font-medium tnum">{done}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-meta text-ink-2">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ok/75" />Approved</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ink-3/55" />Going on</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-warn/70" />With QC, rework or waiting</span>
      </div>
    </Panel>
  )
}

/* ── Villa by stage grid ── */

const GridRow = memo(function GridRow({ ix, unit }: { ix: BuildIndex; unit: Unit }) {
  return (
    <div className="flex items-center border-b border-line/70 last:border-b-0 hover:bg-hover">
      <button onClick={() => openUnit(unit.id)} className="sticky left-0 z-[1] flex w-[76px] shrink-0 items-center gap-1 bg-surface px-3 py-[3px] text-left text-meta font-semibold tnum hover:text-tint">
        {unit.code}
        {unit.typology === '4BHK' && <span className="text-micro font-medium text-ink-3">4B</span>}
        {unit.change && <span className="size-1.5 rounded-full bg-tint" title={unit.change} />}
      </button>
      <div className="flex gap-[3px] pr-3">
        {ix.stages.map((s, k) => {
          const { state } = cellOf(ix, unit, k)
          return (
            <button
              key={s.id}
              onClick={() => openUnit(unit.id)}
              title={`${unit.name} · ${s.name}: ${CELL[state].label}`}
              aria-label={`${unit.name}, ${s.name}: ${CELL[state].label}`}
              className={cn('size-[18px] shrink-0 rounded-[3px]', CELL[state].cls)}
            />
          )
        })}
      </div>
    </div>
  )
})

type Show = 'all' | 'attention'

function VillaGrid({ ix, units }: { ix: BuildIndex; units: Unit[] }) {
  const [zone, setZone] = useState('all')
  const [show, setShow] = useState<Show>('all')
  const list = useMemo(() => {
    let l = zone === 'all' ? units : units.filter((u) => u.zoneId === zone)
    if (show === 'attention') {
      l = l.filter((u) => {
        const c = currentOf(ix, u)
        return c && c.state !== 'in_progress' && c.state !== 'next'
      })
    }
    return l
  }, [ix, units, zone, show])
  const zones = ix.zones.filter((z) => units.some((u) => u.zoneId === z.id))

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        <InlineSelect value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Road">
          <option value="all">All {wordsOf(ix).zone}s</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </InlineSelect>
        <InlineSelect value={show} onChange={(e) => setShow(e.target.value as Show)} aria-label="Show">
          <option value="all">All {wordsOf(ix).many}</option>
          <option value="attention">Waiting, with QC or rework</option>
        </InlineSelect>
        <span className="ml-auto text-meta text-ink-2 tnum">{list.length} {wordsOf(ix).many}</span>
      </div>
      <div className="max-h-[640px] overflow-auto">
        <div className="min-w-max">
          <div className="sticky top-0 z-[2] flex border-b border-line bg-surface/95 backdrop-blur">
            <span className="sticky left-0 w-[76px] shrink-0 bg-surface px-3 py-2 text-micro font-medium text-ink-3">{wordsOf(ix).One}</span>
            <div className="flex gap-[3px] py-2 pr-3">
              {ix.stages.map((s) => (
                <span key={s.id} title={s.name} className="w-[18px] shrink-0 text-center text-[9.5px] font-semibold leading-3 text-ink-2">{s.short}</span>
              ))}
            </div>
          </div>
          {zones.map((z) => {
            const rows = list.filter((u) => u.zoneId === z.id)
            if (!rows.length) return null
            return (
              <div key={z.id}>
                <div className="sticky left-0 border-b border-line bg-canvas/70 px-3 py-1 text-micro font-semibold text-ink-2">{z.name}</div>
                {rows.map((u) => <GridRow key={u.id} ix={ix} unit={u} />)}
              </div>
            )
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line px-3 py-2.5 text-meta text-ink-2">
        {LEGEND.map((k) => (
          <span key={k} className="flex items-center gap-1.5"><span className={cn('size-3 rounded-[3px]', CELL[k].cls)} />{CELL[k].label}</span>
        ))}
      </div>
    </Panel>
  )
}

export function ProgressSection({ project, ix, scope }: { project: Project; ix: BuildIndex; scope: Scope }) {
  const { user, db } = scope
  const engineers = useMemo(() => project.siteManagerIds.map((id) => db.users.find((u) => u.id === id)!).filter(Boolean), [project, db.users])
  const isEngineer = engineers.some((e) => e.id === user.id)
  const [who, setWho] = useState<string>(isEngineer ? user.id : 'all')
  const units = useMemo(() => (who === 'all' ? ix.units : ix.units.filter((u) => u.engineerId === who)), [ix, who])
  const base = `/projects/${project.id}`
  const w = wordsOf(ix)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <InlineSelect value={who} onChange={(e) => setWho(e.target.value)} aria-label={`Whose ${w.many}`}>
          <option value="all">All {num(ix.units.length)} {w.many}</option>
          {engineers.filter((e) => ix.units.some((u) => u.engineerId === e.id)).map((e) => (
            <option key={e.id} value={e.id}>{e.id === user.id ? `My ${w.many}` : e.name}, {ix.units.filter((u) => u.engineerId === e.id).length} {w.many}</option>
          ))}
        </InlineSelect>
      </div>
      <BuildStats ix={ix} units={units} base={base} />
      <Section tour="progress-glance" title="Site at a glance">
        <SiteMap ix={ix} mine={who === 'all' ? undefined : who} dense={ix.units.length > 120} />
      </Section>
      <Section title={`${w.Many} past each stage`}>
        <StageLine ix={ix} units={units} />
      </Section>
      <Section tour="progress-grid" title={`${w.One} by stage`}>
        <VillaGrid ix={ix} units={units} />
      </Section>
    </div>
  )
}
