import { memo, useEffect, useMemo, useRef } from 'react'
import { cn } from '@/utils/format'
import type { Unit, Zone } from '@/types'
import { CELL, currentOf, isTowerSite, openUnit, plotOf, type BuildIndex, type CellState } from './model'

/**
 * The site as people on it picture it. Villas sit on both sides of their road
 * with their number on them, the way the layout plan and the plot boards read.
 * Towers stand as elevations, one labelled row per floor, ground at the bottom.
 * Colour says what the unit is waiting on; the thin bar says how far it has come.
 */

type TileState = CellState | 'handed'

const TILE: Record<TileState, string> = {
  handed: 'bg-ok-soft text-ok shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-ok)_45%,transparent)]',
  done: 'bg-ok-soft text-ok',
  in_progress: 'bg-surface text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
  next: 'bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]',
  todo: 'bg-subtle text-ink-3',
  qc: 'bg-warn-soft text-warn shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-warn)_45%,transparent)]',
  check_before: 'bg-warn-soft text-warn shadow-[inset_0_0_0_1.5px_var(--color-warn)]',
  survey: 'bg-warn-soft text-warn shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-warn)_45%,transparent)]',
  rework: 'bg-bad-soft text-bad shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-bad)_50%,transparent)]',
  ncr: 'bg-bad text-on-tint',
  waiting: 'bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-accent)_50%,transparent)]',
}

const LABEL: Record<TileState, string> = { ...Object.fromEntries(Object.entries(CELL).map(([k, v]) => [k, v.label])), handed: 'All stages approved' } as Record<TileState, string>

export const MAP_LEGEND: TileState[] = ['in_progress', 'qc', 'rework', 'waiting', 'next', 'handed']

function stateOf(ix: BuildIndex, u: Unit): TileState {
  return currentOf(ix, u)?.state ?? 'handed'
}

interface Common {
  ix: BuildIndex
  /** An engineer's units stay bright, the rest fade */
  mine?: string
  /** One unit to ring and scroll to */
  focus?: string
  /** Smaller tiles, for overviews */
  dense?: boolean
  onOpen?: (u: Unit) => void
}

const Tile = memo(function Tile({ ix, u, label, faded, focused, dense, onOpen, wide }: { ix: BuildIndex; u: Unit; label: string; faded: boolean; focused: boolean; dense?: boolean; onOpen: (u: Unit) => void; wide?: boolean }) {
  const state = stateOf(ix, u)
  const cur = currentOf(ix, u)
  const stage = cur ? ix.stages[cur.index] : undefined
  // A floor with nothing on it yet is still only drawn on paper
  const unbuilt = u.floor !== undefined && u.doneThrough === 0 && (state === 'next' || state === 'todo')
  const pct = ix.stages.length > 0 ? Math.min(100, Math.round((u.doneThrough / ix.stages.length) * 100)) : 0
  const text = `${u.name}: ${stage ? `${stage.name}, ${LABEL[state].toLowerCase()}` : LABEL.handed}. ${u.doneThrough} of ${ix.stages.length} stages approved.`
  return (
    <button
      type="button"
      data-unit={u.id}
      onClick={() => onOpen(u)}
      title={text}
      aria-label={text}
      className={cn(
        'relative flex min-w-0 items-center overflow-hidden rounded-[5px] font-semibold tnum transition-[transform,opacity,box-shadow] hover:z-10 hover:scale-[1.08] hover:shadow-float focus-visible:z-10',
        wide ? 'justify-between gap-2 px-2' : 'justify-center',
        dense ? 'h-[22px] text-[10px]' : 'h-8 text-[11px] md:text-meta',
        unbuilt ? 'bg-transparent text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line)] [background-image:repeating-linear-gradient(135deg,transparent_0_5px,var(--color-line)_5px_6px)]' : TILE[state],
        faded && 'opacity-30',
        focused && 'z-10 ring-2 ring-tint ring-offset-2 ring-offset-surface',
      )}
    >
      <span className="truncate">{label}</span>
      {wide && stage && <span className="truncate text-[10.5px] font-medium opacity-80">{unbuilt ? 'Not built yet' : stage.name}</span>}
      {state !== 'handed' && pct > 0 && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-ok/80" style={{ width: `${pct}%` }} aria-hidden />}
    </button>
  )
})

function useScrollToFocus(focus: string | undefined) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!focus) return
    box.current?.querySelector(`[data-unit="${focus}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' })
  }, [focus])
  return box
}

/* ── Villas: roads with plots on both sides ───────────────────────── */

function Road({ ix, zone, units, mine, focus, dense, onOpen }: Common & { zone: Zone; units: Unit[]; onOpen: (u: Unit) => void }) {
  const sides = useMemo(() => {
    const north: Unit[] = []
    const south: Unit[] = []
    for (const u of units) (plotOf(ix, u).side === 0 ? north : south).push(u)
    const key = (u: Unit) => plotOf(ix, u).slot
    return [north.sort((a, b) => key(a) - key(b)), south.sort((a, b) => key(a) - key(b))]
  }, [ix, units])
  const per = Math.max(sides[0].length, sides[1].length, 1)
  const attention = units.filter((u) => ['rework', 'ncr', 'waiting'].includes(stateOf(ix, u))).length
  const row = (list: Unit[]) => (
    <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}>
      {list.map((u) => <Tile key={u.id} ix={ix} u={u} label={u.code} dense={dense} faded={!!mine && u.engineerId !== mine} focused={focus === u.id} onOpen={onOpen} />)}
    </div>
  )
  return (
    <div className="min-w-0 rounded-[9px] bg-canvas p-1.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
      {row(sides[0])}
      <div className={cn('my-[3px] flex items-center gap-2 rounded-[4px] bg-subtle px-2', dense ? 'h-4' : 'h-5')}>
        <span className="text-[10px] font-semibold text-ink-2">{zone.name}</span>
        <span className="h-px flex-1 border-t border-dashed border-line-strong" aria-hidden />
        {attention > 0 && <span className="text-[10px] font-medium text-accent tnum">{attention} need you</span>}
      </div>
      {row(sides[1])}
    </div>
  )
}

/* ── Towers: one labelled row per floor, ground at the bottom ─────── */

function TowerElevation({ ix, zone, units, mine, focus, dense, onOpen }: Common & { zone: Zone; units: Unit[]; onOpen: (u: Unit) => void }) {
  const floors = [...units].sort((a, b) => (b.floor ?? 0) - (a.floor ?? 0))
  const built = units.filter((u) => u.doneThrough >= 2).length
  return (
    <div className="min-w-[200px] flex-1">
      <p className="mb-2 flex items-baseline justify-between gap-2 text-label">
        <span className="font-semibold">{zone.name}</span>
        <span className="text-meta text-ink-2 tnum">{built >= units.length ? 'Frame done' : `Frame at Floor ${built + 1}`}</span>
      </p>
      <div className="flex flex-col gap-[3px] rounded-t-[8px] border-x border-t border-line-strong p-[3px]">
        {floors.map((u) => (
          <div key={u.id} className="grid grid-cols-[22px_minmax(0,1fr)] items-center gap-1.5">
            <span className="text-right text-[10px] font-medium text-ink-3 tnum">{u.floor}</span>
            <Tile ix={ix} u={u} label={`Floor ${u.floor}`} wide={!dense} dense={dense} faded={!!mine && u.engineerId !== mine} focused={focus === u.id} onOpen={onOpen} />
          </div>
        ))}
      </div>
      <div className="h-1.5 rounded-b-[3px] bg-ink-3/40" aria-hidden />
      <p className="mt-1 text-center text-[10px] font-medium text-ink-3">Ground</p>
    </div>
  )
}

export function MapLegend({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5 text-meta text-ink-2', className)}>
      {MAP_LEGEND.map((k) => (
        <span key={k} className="flex items-center gap-1.5"><span className={cn('size-3 rounded-[3px]', TILE[k])} />{k === 'next' ? 'Not started or can start' : LABEL[k]}</span>
      ))}
      <span className="flex items-center gap-1.5"><span className="relative h-3 w-5 overflow-hidden rounded-[3px] bg-subtle"><span className="absolute bottom-0 left-0 h-[2px] w-3 bg-ok" /></span>Stages approved</span>
    </div>
  )
}

/** Every unit of a site, or of some zones of it, in the shape of the site */
export function SiteMap({ ix, zones, only, mine, focus, dense, onOpen, legend = true, className }: Common & { zones?: string[]; only?: (u: Unit) => boolean; legend?: boolean; className?: string }) {
  const open = onOpen ?? ((u: Unit) => openUnit(u.id))
  const box = useScrollToFocus(focus)
  const shown = ix.zones.filter((z) => !zones || zones.includes(z.id))
  const byZone = useMemo(() => new Map(shown.map((z) => [z.id, ix.units.filter((u) => u.zoneId === z.id && (!only || only(u)))])), [ix, shown, only])
  const towers = isTowerSite(ix)

  return (
    <div ref={box} className={cn('rounded-panel bg-surface p-3 shadow-card md:p-4', className)}>
      {towers ? (
        <div className="no-scrollbar flex gap-5 overflow-x-auto">
          {shown.map((z) => <TowerElevation key={z.id} ix={ix} zone={z} units={byZone.get(z.id) ?? []} mine={mine} focus={focus} dense={dense} onOpen={open} />)}
        </div>
      ) : (
        <div className={cn('grid gap-x-4', dense ? 'gap-y-2.5' : 'gap-y-3', shown.length > 1 && 'lg:grid-cols-2')}>
          {shown.map((z) => <Road key={z.id} ix={ix} zone={z} units={byZone.get(z.id) ?? []} mine={mine} focus={focus} dense={dense} onOpen={open} />)}
        </div>
      )}
      {legend && <MapLegend className="mt-3 border-t border-line pt-3" />}
    </div>
  )
}
