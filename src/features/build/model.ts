import { useMemo } from 'react'
import { create } from 'zustand'
import { addDays, todayIST } from '@/data/clock'
import { mondayOf } from '@/utils/siteHelpers'
import { daysBetween } from '@/utils/format'
import type { DB, ID, Inspection, PlanLine, StageDef, Unit, UnitStage, WeekPlan, Zone } from '@/types'
import type { Tone } from '@/utils/work-items'

/** What a cell of the progress grid shows */
export type CellState = 'done' | 'next' | 'todo' | 'waiting' | 'survey' | 'check_before' | 'in_progress' | 'qc' | 'rework' | 'ncr'

export const CELL: Record<CellState, { label: string; tone: Tone; cls: string }> = {
  done: { label: 'Approved by QC', tone: 'ok', cls: 'bg-ok/75' },
  in_progress: { label: 'Work going on', tone: 'neutral', cls: 'bg-ink-3/55' },
  check_before: { label: 'QC check before start', tone: 'warn', cls: 'bg-warn/70 ring-1 ring-inset ring-warn' },
  survey: { label: 'With survey team', tone: 'warn', cls: 'bg-warn/35 ring-1 ring-inset ring-warn/60' },
  qc: { label: 'Waiting for QC', tone: 'warn', cls: 'bg-warn/70' },
  rework: { label: 'Rework', tone: 'bad', cls: 'bg-bad/70' },
  ncr: { label: 'NCR open', tone: 'bad', cls: 'bg-bad ring-2 ring-inset ring-bad' },
  waiting: { label: 'Waiting for material', tone: 'accent', cls: 'bg-accent-soft ring-1 ring-inset ring-accent/60' },
  next: { label: 'Can start', tone: 'neutral', cls: 'bg-surface ring-1 ring-inset ring-line-strong' },
  todo: { label: 'Not started', tone: 'neutral', cls: 'bg-subtle' },
}

/** Order the legend reads in, worst first after the good news */
export const LEGEND: CellState[] = ['done', 'in_progress', 'qc', 'check_before', 'rework', 'ncr', 'waiting', 'next']

export interface BuildIndex {
  projectId: ID
  stages: StageDef[]
  zones: Zone[]
  units: Unit[]
  byUnit: Map<ID, Map<ID, UnitStage>>
  inspections: Inspection[]
  inspectionsById: Map<ID, Inspection>
}

export function buildIndex(db: DB, projectId: ID): BuildIndex {
  const byUnit = new Map<ID, Map<ID, UnitStage>>()
  for (const us of db.unitStages) {
    if (us.projectId !== projectId) continue
    let m = byUnit.get(us.unitId)
    if (!m) byUnit.set(us.unitId, (m = new Map()))
    m.set(us.stageId, us)
  }
  const inspections = db.inspections.filter((i) => i.projectId === projectId)
  return {
    projectId,
    stages: db.sequences[projectId] ?? [],
    zones: db.zones.filter((z) => z.projectId === projectId),
    units: db.units.filter((u) => u.projectId === projectId),
    byUnit,
    inspections,
    inspectionsById: new Map(inspections.map((i) => [i.id, i])),
  }
}

export function useBuildIndex(db: DB, projectId: ID | undefined) {
  return useMemo(() => (projectId ? buildIndex(db, projectId) : undefined), [db, projectId])
}

/**
 * Where a villa sits on its road, the same way on the plan and in 3D: the first
 * half of a road's villas face it from the north, left to right, the second half
 * from the south, left to right, so numbers on both sides run the same way.
 */
export function plotOf(ix: BuildIndex, unit: Unit): { road: number; side: 0 | 1; slot: number; perSide: number } {
  const road = ix.zones.findIndex((z) => z.id === unit.zoneId)
  const row = ix.units.filter((u) => u.zoneId === unit.zoneId).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
  const perSide = Math.ceil(row.length / 2)
  const i = row.findIndex((u) => u.id === unit.id)
  return { road, side: i < perSide ? 0 : 1, slot: i < perSide ? i : i - perSide, perSide }
}

/** Villas are a house each; tower projects track each floor of each tower */
export function isTowerSite(ix: BuildIndex) {
  return ix.zones.some((z) => z.kind === 'tower')
}

export interface UnitWords {
  one: string
  many: string
  One: string
  Many: string
  /** What a zone is called: road or tower */
  zone: string
}

const VILLA_WORDS: UnitWords = { one: 'villa', many: 'villas', One: 'Villa', Many: 'Villas', zone: 'road' }
const FLOOR_WORDS: UnitWords = { one: 'floor', many: 'floors', One: 'Floor', Many: 'Floors', zone: 'tower' }

/** What to call the units of a project, so one screen serves villas and towers */
export function unitWords(form: 'tower' | 'midrise' | 'villa' | undefined): UnitWords {
  return form === 'villa' ? VILLA_WORDS : FLOOR_WORDS
}

export function wordsOf(ix: BuildIndex): UnitWords {
  return isTowerSite(ix) ? FLOOR_WORDS : VILLA_WORDS
}

export function hasUnits(db: DB, projectId: ID) {
  return !!db.sequences[projectId]?.length
}

/** The latest inspection on a live stage */
export function latestInspection(ix: BuildIndex, us?: UnitStage) {
  const id = us?.inspectionIds[us.inspectionIds.length - 1]
  return id ? ix.inspectionsById.get(id) : undefined
}

export function cellOf(ix: BuildIndex, unit: Unit, index: number): { state: CellState; record?: UnitStage } {
  if (index < 0 || index >= ix.stages.length) return { state: 'todo' }
  const stage = ix.stages[index]
  if (!stage) return { state: 'todo' }
  const record = ix.byUnit.get(unit.id)?.get(stage.id)
  if (record && record.status !== 'approved') {
    if (record.status === 'rework' && latestInspection(ix, record)?.observations.some((o) => o.ncrCode && o.status !== 'closed')) return { state: 'ncr', record }
    return { state: record.status, record }
  }
  if (index < unit.doneThrough || record?.status === 'approved') return { state: 'done', record }
  if (index === unit.doneThrough) return { state: 'next' }
  return { state: 'todo' }
}

/** The stage that needs attention on a unit right now: the live one, or the next to start */
export function currentOf(ix: BuildIndex, unit: Unit): { index: number; state: CellState; record?: UnitStage } | undefined {
  if (!ix.stages.length) return undefined
  const liveIndices = [...(ix.byUnit.get(unit.id)?.values() ?? [])]
    .filter((r) => r.status !== 'approved')
    .map((r) => ix.stages.findIndex((s) => s.id === r.stageId))
    .filter((i) => i >= 0)
  if (liveIndices.length) {
    const index = Math.min(...liveIndices)
    return { index, ...cellOf(ix, unit, index) }
  }
  if (unit.doneThrough >= ix.stages.length) return undefined
  return { index: unit.doneThrough, state: 'next' }
}

export function stageIndex(ix: BuildIndex, stageId: ID) {
  return ix.stages.findIndex((s) => s.id === stageId)
}

/** Plan lines and their state, worked out from what QC has approved */
export type LineState = 'done' | 'qc' | 'rework' | 'in_progress' | 'waiting' | 'not_started'

export const LINE: Record<LineState, { label: string; tone: Tone }> = {
  done: { label: 'Approved', tone: 'ok' },
  qc: { label: 'With QC', tone: 'warn' },
  rework: { label: 'Rework', tone: 'bad' },
  in_progress: { label: 'Going on', tone: 'neutral' },
  waiting: { label: 'Waiting', tone: 'accent' },
  not_started: { label: 'Not started', tone: 'neutral' },
}

export function lineState(ix: BuildIndex, line: PlanLine): LineState {
  if (line.text) return line.done ? 'done' : 'in_progress'
  const unit = ix.units.find((u) => u.id === line.unitId)
  if (!unit || !line.stageId) return 'not_started'
  const idx = stageIndex(ix, line.stageId)
  if (idx < 0) return 'not_started'
  const { state } = cellOf(ix, unit, idx)
  if (state === 'done') return 'done'
  if (state === 'qc' || state === 'check_before' || state === 'survey') return 'qc'
  if (state === 'rework' || state === 'ncr') return 'rework'
  if (state === 'in_progress') return 'in_progress'
  if (state === 'waiting') return 'waiting'
  return 'not_started'
}

export function thisWeekPlan(db: DB, projectId: ID, engineerId: ID): WeekPlan | undefined {
  const today = todayIST()
  return db.weekPlans.find((p) => p.projectId === projectId && p.engineerId === engineerId && p.weekOf <= today && addDays(p.weekOf, 7) > today)
}

export function weekLabel(weekOf: string) {
  const d = new Date(`${weekOf}T00:00:00Z`)
  return `Week of ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`
}

export { mondayOf }

/** Open faults whose date has passed */
export function overdueFaults(i: Inspection) {
  const today = todayIST()
  return i.observations.filter((o) => o.status === 'open' && o.fixBy < today)
}

export function hoursSince(at: string) {
  return Math.max(0, Math.round((Date.now() - Date.parse(at)) / 3_600_000))
}

export function waitText(at: string) {
  const h = hoursSince(at)
  if (h < 1) return 'under an hour'
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'}`
  const d = Math.floor(h / 24)
  return `${d} ${d === 1 ? 'day' : 'days'}`
}

export function daysLate(date: string) {
  return daysBetween(date, todayIST())
}

export const KIND_LABEL: Record<Inspection['kind'], string> = {
  before: 'Check before start',
  after: 'Inspection',
  survey: 'Marking check',
}

/* ── Which villa or inspection is open, from anywhere in the app ── */

interface BuildUI {
  unitId: ID | null
  inspectionId: ID | null
  openUnit: (id: ID) => void
  openInspection: (id: ID) => void
  close: () => void
}

export const useBuildUI = create<BuildUI>((set) => ({
  unitId: null,
  inspectionId: null,
  openUnit: (unitId) => set({ unitId, inspectionId: null }),
  openInspection: (inspectionId) => set({ inspectionId }),
  close: () => set({ unitId: null, inspectionId: null }),
}))

export const openUnit = (id: ID) => useBuildUI.getState().openUnit(id)
export const openInspection = (id: ID) => useBuildUI.getState().openInspection(id)
