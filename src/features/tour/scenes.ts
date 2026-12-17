import { buildIndex, lineState, thisWeekPlan, useBuildUI } from '@/features/build/model'
import { useStoresUI } from '@/features/stores/ui'
import { itemStats } from '@/store/stores'
import type { ID } from '@/types'
import type { SceneKey, TourCtx } from './types'

const visible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
}

/** The first visible element carrying this tour anchor */
export function findTarget(key: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour~="${key}"]`)) if (visible(el)) return el
  return null
}

/** Waits for an anchor to be drawn: pages load lazily and drawers slide in */
export function waitForTarget(key: string, ms: number, cancelled: () => boolean): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const until = performance.now() + ms
    const look = () => {
      if (cancelled()) return resolve(null)
      const el = findTarget(key)
      if (el) return resolve(el)
      if (performance.now() > until) return resolve(null)
      setTimeout(look, 60)
    }
    look()
  })
}

/* ── Which real item to show: picked from the live data, so the tour never shows an empty screen ── */

const mineOn = (c: TourCtx) => new Set(c.db.units.filter((u) => u.projectId === c.projectId && u.engineerId === c.user.id).map((u) => u.id))

/** A villa of this engineer's with work going on, from this week's plan if there is one */
export function workingVilla(c: TourCtx): ID | undefined {
  const ix = buildIndex(c.db, c.projectId)
  const plan = thisWeekPlan(c.db, c.projectId, c.user.id)
  const fromPlan = plan?.lines.find((l) => l.unitId && lineState(ix, l) === 'in_progress')?.unitId
  if (fromPlan) return fromPlan
  const mine = mineOn(c)
  return c.db.unitStages.find((s) => mine.has(s.unitId) && s.status === 'in_progress')?.unitId ?? ix.units.find((u) => u.engineerId === c.user.id)?.id
}

/** An inspection QC sent back on one of this engineer's villas, one with a photo first */
function engineerRework(c: TourCtx): ID | undefined {
  const mine = mineOn(c)
  const back = c.db.inspections.filter((i) => mine.has(i.unitId) && i.status === 'rework' && i.observations.some((o) => o.status === 'open'))
  return (back.find((i) => i.observations.some((o) => o.status === 'open' && o.photo)) ?? back[0])?.id
}

/** A fresh check waiting for this QC engineer, with the site's photos */
function qcFresh(c: TourCtx): ID | undefined {
  const waiting = c.db.inspections.filter((i) => i.projectId === c.projectId && i.status === 'requested' && i.observations.length === 0 && (c.user.role !== 'qc' || i.inspectorId === c.user.id))
  return (waiting.find((i) => i.kind === 'after' && i.photos.length > 0) ?? waiting.find((i) => i.kind === 'after') ?? waiting[0])?.id
}

/** A second look: the site marked faults fixed and QC checks the fix */
function qcRecheck(c: TourCtx): ID | undefined {
  return c.db.inspections.find((i) => i.projectId === c.projectId && i.status === 'requested' && i.observations.some((o) => o.status === 'fixed') && (c.user.role !== 'qc' || i.inspectorId === c.user.id))?.id
}

function openNcr(c: TourCtx): ID | undefined {
  return c.db.inspections.find((i) => i.projectId === c.projectId && i.observations.some((o) => o.ncrCode && o.status !== 'closed'))?.id
}

/** A request the store can hand out now */
function issuable(c: TourCtx): ID | undefined {
  return c.db.storeRequests
    .filter((r) => r.projectId === c.projectId && (r.status === 'open' || r.status === 'part_issued'))
    .find((r) => {
      const it = c.db.boq.find((b) => b.id === r.itemId)
      return it && itemStats(c.db, it).stock > 0
    })?.id
}

function arriving(c: TourCtx): ID | undefined {
  return c.db.storePOs.find((p) => p.projectId === c.projectId && (p.status === 'approved' || p.status === 'part_received'))?.id
}

function pendingIndent(c: TourCtx): ID | undefined {
  return c.db.indents.find((i) => i.projectId === c.projectId && i.status === 'pending')?.id
}

/* ── Opening and closing ── */

function clickVisible(selector: string) {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) if (visible(el)) return el.click()
}
const closeSheet = () => clickVisible('[data-tour~="sheet"] button[aria-label="Close"]')
const closeDrawer = () => clickVisible('[data-tour~="drawer"] button[aria-label="Close"], [data-tour~="drawer"] button[aria-label="Back"]')

async function press(key: string, cancelled: () => boolean) {
  const el = await waitForTarget(key, 4000, cancelled)
  el?.click()
}

/** Taps the first visible match inside an open sheet, never the page behind it */
async function pressInSheet(key: string, cancelled: () => boolean) {
  const until = performance.now() + 4000
  while (!cancelled() && performance.now() < until) {
    const el = [...document.querySelectorAll<HTMLElement>(`[data-tour~="sheet"] [data-tour~="${key}"]`)].find(visible)
    if (el) return el.click()
    await new Promise((r) => setTimeout(r, 60))
  }
}

const inspection = (pick: (c: TourCtx) => ID | undefined) => ({
  open: (c: TourCtx) => {
    const id = pick(c)
    if (id) useBuildUI.getState().openInspection(id)
  },
  close: () => useBuildUI.setState({ inspectionId: null }),
})

const storeForm = (make: (c: TourCtx) => Parameters<ReturnType<typeof useStoresUI.getState>['open']>[0] | undefined) => ({
  open: (c: TourCtx) => {
    const f = make(c)
    if (f) useStoresUI.getState().open(f)
  },
  close: () => useStoresUI.getState().close(),
})

/**
 * What the tour opens over a page and how it closes it again. Nothing here
 * changes the site's data: it only opens what a person could open by tapping.
 */
export const SCENES: Record<SceneKey, { open: (c: TourCtx, cancelled: () => boolean) => void | Promise<void>; close: () => void }> = {
  unit: {
    open: (c) => {
      const id = workingVilla(c)
      if (id) useBuildUI.getState().openUnit(id)
    },
    close: () => useBuildUI.setState({ unitId: null }),
  },
  'se-inspection': inspection(engineerRework),
  'qc-inspection': inspection(qcFresh),
  'qc-recheck': inspection(qcRecheck),
  ncr: inspection(openNcr),
  photo: { open: (_c, cancelled) => pressInSheet('photo', cancelled), close: () => clickVisible('[data-tour~="photo-viewer"]') },
  'add-fault': { open: (_c, cancelled) => pressInSheet('insp-add-fault', cancelled), close: () => clickVisible('[data-tour~="fault-cancel"]') },
  headcount: { open: (_c, cancelled) => press('labour-take', cancelled), close: closeSheet },
  'add-work': { open: (_c, cancelled) => press('plan-add', cancelled), close: closeSheet },
  'pm-report': { open: (_c, cancelled) => press('pm-report', cancelled), close: closeSheet },
  'exec-report': { open: (_c, cancelled) => press('weekly-report', cancelled), close: closeSheet },
  decision: { open: (_c, cancelled) => press('agenda-open', cancelled), close: closeDrawer },
  'se-request': storeForm((c) => {
    const unitId = workingVilla(c)
    const stageId = c.db.unitStages.find((s) => s.unitId === unitId && s.status === 'in_progress')?.stageId
    return { kind: 'request', projectId: c.projectId, unitId, stageId }
  }),
  issue: storeForm((c) => {
    const id = issuable(c)
    return id ? { kind: 'issue', requestId: id } : undefined
  }),
  grn: storeForm((c) => {
    const id = arriving(c)
    return id ? { kind: 'grn', poId: id } : undefined
  }),
  indent: storeForm((c) => ({ kind: 'indent', projectId: c.projectId })),
  'make-po': storeForm((c) => {
    const id = pendingIndent(c)
    return id ? { kind: 'po', projectId: c.projectId, indentIds: [id] } : undefined
  }),
}

/* ── The stack of what is open: a step names what it needs, the rest is closed ── */

let open: SceneKey[] = []

const asList = (s: SceneKey | SceneKey[] | undefined): SceneKey[] => (s ? (Array.isArray(s) ? s : [s]) : [])

/** Close whatever the next step does not need, top first */
export function closeScenesBeyond(want: SceneKey | SceneKey[] | undefined) {
  const list = asList(want)
  let keep = 0
  while (keep < open.length && open[keep] === list[keep]) keep++
  for (let i = open.length - 1; i >= keep; i--) SCENES[open[i]].close()
  open = open.slice(0, keep)
}

/** Open the rest of what the step needs, bottom first */
export async function openScenes(want: SceneKey | SceneKey[] | undefined, c: TourCtx, cancelled: () => boolean) {
  for (const k of asList(want).slice(open.length)) {
    await SCENES[k].open(c, cancelled)
    if (cancelled()) return
    open.push(k)
  }
}

export function closeAllScenes() {
  closeScenesBeyond(undefined)
}
