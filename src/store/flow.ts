import { nowISO, todayIST } from '@/data/clock'
import type { BOQItem, DB, Headcount, HeadcountTeam, ID, MaterialUse, Unit } from '@/types'
import { fmtQty } from './stores'
import { syncMutation } from '@/services/backendSync'

/**
 * Material after it leaves the store: at each unit it goes into the work, into rework,
 * is wasted, goes back to the store or moves to another unit. Whatever is not yet
 * accounted for is leftover, still at the unit. Pure functions over the store draft.
 */

function nextId(db: DB, prefix: string) {
  db.counters.ID = (db.counters.ID ?? 0) + 1
  return `${prefix}-n${db.counters.ID}`
}
function code(db: DB, series: string, label: string) {
  db.counters[series] = (db.counters[series] ?? 0) + 1
  return `${label}-${db.counters[series]}`
}
function log(db: DB, projectId: ID, actorId: ID, text: string) {
  db.activity.unshift({ id: nextId(db, 'ac'), projectId, actorId, text, at: nowISO() })
}
function ping(db: DB, actorId: ID, userId: ID, title: string, body: string, projectId: ID) {
  if (userId === actorId) return
  db.notifications.unshift({ id: nextId(db, 'n'), userId, kind: 'material', title, body, projectId, at: nowISO(), read: false })
}

/** Below this, a balance is rounding, not material */
export const EPS = (unit: string) => (unit === 'MT' ? 0.05 : 0.5)
const r2 = (n: number, unit: string) => (unit === 'MT' ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10)

/* ── What is at one unit ── */

export interface UnitBalance {
  unit: Unit
  item: BOQItem
  issued: number
  movedIn: number
  used: number
  rework: number
  wasted: number
  returned: number
  movedOut: number
  /** Still at the unit, not yet accounted for */
  leftover: number
  /** The work it was issued for is approved, so the leftover should be accounted for now */
  workDone: boolean
  lastIssuedAt?: string
}

export function unitBalance(db: DB, unit: Unit, item: BOQItem): UnitBalance {
  const notes = db.issueNotes.filter((n) => n.unitId === unit.id && n.itemId === item.id)
  const issued = notes.reduce((s, n) => s + n.qty, 0)
  const uses = db.materialUses.filter((u) => u.unitId === unit.id && u.itemId === item.id)
  const movedIn = db.materialUses.filter((u) => u.movedToUnitId === unit.id && u.itemId === item.id).reduce((s, u) => s + u.moved, 0)
  const sum = (k: 'used' | 'rework' | 'wasted' | 'returned' | 'moved') => uses.reduce((s, u) => s + u[k], 0)
  const used = sum('used'), rework = sum('rework'), wasted = sum('wasted'), returned = sum('returned'), movedOut = sum('moved')
  const seq = db.sequences[unit.projectId] ?? []
  const stageDone = (stageId?: ID) => {
    if (!stageId) return false
    const i = seq.findIndex((s) => s.id === stageId)
    return i >= 0 && (i < unit.doneThrough || db.unitStages.some((x) => x.unitId === unit.id && x.stageId === stageId && x.status === 'approved'))
  }
  return {
    unit, item, issued, movedIn, used, rework, wasted, returned, movedOut,
    leftover: r2(issued + movedIn - used - rework - wasted - returned - movedOut, item.unit),
    workDone: notes.length > 0 && notes.every((n) => stageDone(n.stageId)),
    lastIssuedAt: notes.map((n) => n.at).sort().at(-1),
  }
}

/** Every unit and material where this engineer has material sitting, biggest first within each unit */
export function engineerHoldings(db: DB, projectId: ID, engineerId?: ID): UnitBalance[] {
  const keys = new Set<string>()
  for (const n of db.issueNotes) if (n.projectId === projectId && n.unitId) keys.add(`${n.unitId}|${n.itemId}`)
  for (const u of db.materialUses) if (u.projectId === projectId && u.movedToUnitId) keys.add(`${u.movedToUnitId}|${u.itemId}`)
  const out: UnitBalance[] = []
  for (const k of keys) {
    const [unitId, itemId] = k.split('|')
    const unit = db.units.find((u) => u.id === unitId)
    const item = db.boq.find((b) => b.id === itemId)
    if (!unit || !item || (engineerId && unit.engineerId !== engineerId)) continue
    const b = unitBalance(db, unit, item)
    if (b.leftover > EPS(item.unit)) out.push(b)
  }
  return out.sort((a, b) => Number(b.workDone) - Number(a.workDone) || (a.lastIssuedAt ?? '').localeCompare(b.lastIssuedAt ?? ''))
}

/* ── Site engineer: account for material at a unit ── */

export interface UseInput {
  projectId: ID
  unitId: ID
  itemId: ID
  stageId?: ID
  used: number
  rework: number
  wasted: number
  returned: number
  moved: number
  movedToUnitId?: ID
  reworkInspectionId?: ID
  note?: string
}

export function recordUse(db: DB, actor: ID, input: UseInput) {
  const unit = db.units.find((u) => u.id === input.unitId)
  const item = db.boq.find((b) => b.id === input.itemId)
  if (!unit || !item) return
  const total = input.used + input.rework + input.wasted + input.returned + input.moved
  const bal = unitBalance(db, unit, item)
  if (total <= 0 || total > bal.leftover + EPS(item.unit)) return
  if (input.moved > 0 && (!input.movedToUnitId || input.movedToUnitId === unit.id)) return
  const use: MaterialUse = {
    id: nextId(db, 'use'), code: code(db, 'USE', 'USE'), projectId: input.projectId, itemId: item.id, unitId: unit.id, stageId: input.stageId,
    engineerId: actor, used: input.used, rework: input.rework, wasted: input.wasted, returned: input.returned, moved: input.moved,
    movedToUnitId: input.moved > 0 ? input.movedToUnitId : undefined, reworkInspectionId: input.rework > 0 ? input.reworkInspectionId : undefined,
    note: input.note || undefined, at: nowISO(),
  }
  if (input.returned > 0) {
    const ret = { id: nextId(db, 'ret'), code: code(db, 'RET', 'RET'), projectId: input.projectId, itemId: item.id, unitId: unit.id, engineerId: actor, qty: input.returned, status: 'pending' as const, at: nowISO() }
    db.materialReturns.unshift(ret)
    use.returnId = ret.id
    db.users.filter((u) => u.role === 'stores' && u.projectIds.includes(input.projectId))
      .forEach((s) => ping(db, actor, s.id, 'Material coming back', `${ret.code}: ${fmtQty(ret.qty, item.unit)} of ${item.name} from ${unit.name}`, input.projectId))
  }
  db.materialUses.unshift(use)
  const parts = [
    input.used && `${fmtQty(input.used, item.unit)} used`,
    input.rework && `${fmtQty(input.rework, item.unit)} on rework`,
    input.wasted && `${fmtQty(input.wasted, item.unit)} wasted`,
    input.returned && `${fmtQty(input.returned, item.unit)} back to store`,
    input.moved && `${fmtQty(input.moved, item.unit)} moved to ${db.units.find((u) => u.id === input.movedToUnitId)?.name}`,
  ].filter(Boolean)
  log(db, input.projectId, actor, `accounted for ${item.name} at ${unit.name}: ${parts.join(', ')} (${use.code})`)
  void syncMutation('POST', '/v1/stores/material-uses', {
    projectId: input.projectId, itemId: item.id, unitId: unit.id, stageId: input.stageId ?? null,
    used: input.used, rework: input.rework, wasted: input.wasted, returned: input.returned,
    moved: input.moved, movedToUnitId: input.movedToUnitId ?? null, reworkInspectionId: input.reworkInspectionId ?? null,
    note: input.note ?? null,
  }, 'material_use.create', { id: use.id, code: use.code, ...input })
  return use.code
}

/* ── Site / Warehouse: create extra-material return from a task, issue, or unit ── */

export function createReturn(
  db: DB,
  actor: ID,
  input: { projectId: ID; itemId: ID; qty: number; unitId?: ID; linkedTaskId?: ID; linkedIssueId?: ID; engineerId?: ID; reason?: string },
) {
  const item = db.boq.find((b) => b.id === input.itemId)
  if (!item || input.qty <= 0) return
  const ret = {
    id: nextId(db, 'ret'),
    code: code(db, 'RET', 'RET'),
    projectId: input.projectId,
    itemId: item.id,
    unitId: input.unitId,
    linkedTaskId: input.linkedTaskId,
    linkedIssueId: input.linkedIssueId,
    engineerId: input.engineerId ?? actor,
    qty: input.qty,
    reason: input.reason?.trim() || 'Extra site material returned to warehouse',
    status: 'pending' as const,
    at: nowISO(),
  }
  db.materialReturns.unshift(ret)
  const unit = db.units.find((u) => u.id === input.unitId)
  db.users
    .filter((u) => u.role === 'stores' && u.projectIds.includes(input.projectId))
    .forEach((s) => ping(db, actor, s.id, 'Extra material returning', `${ret.code}: ${fmtQty(ret.qty, item.unit)} of ${item.name}${unit ? ` from ${unit.name}` : ''}`, input.projectId))
  log(db, input.projectId, actor, `logged return ${ret.code} of ${fmtQty(ret.qty, item.unit)} of ${item.name} back to warehouse`)
  void syncMutation('POST', '/v1/stores/returns', {
    projectId: input.projectId, itemId: item.id, qty: input.qty, unitId: input.unitId ?? null,
    linkedTaskId: input.linkedTaskId ?? null, linkedIssueId: input.linkedIssueId ?? null,
    engineerId: ret.engineerId, reason: ret.reason,
  }, 'material_return.create', { id: ret.id, code: ret.code, ...input })
  return ret.code
}

/* ── Store: take leftovers back ── */

export function receiveReturn(db: DB, actor: ID, returnId: ID, qty: number, conditionNote?: string) {
  const r = db.materialReturns.find((x) => x.id === returnId)
  const item = r && db.boq.find((b) => b.id === r.itemId)
  if (!r || !item || r.status !== 'pending' || qty < 0) return
  r.status = 'received'
  r.receivedQty = Math.min(qty, r.qty)
  r.conditionNote = conditionNote?.trim() || r.conditionNote
  r.receivedById = actor
  r.receivedAt = nowISO()
  const short = r.qty - r.receivedQty
  ping(db, actor, r.engineerId, short > EPS(item.unit) ? 'Return checked in, short' : 'Return checked in', `${r.code}: ${fmtQty(r.receivedQty, item.unit)} of ${item.name}${short > EPS(item.unit) ? `, ${fmtQty(short, item.unit)} less than sent` : ''}`, r.projectId)
  log(db, r.projectId, actor, `took back ${fmtQty(r.receivedQty, item.unit)} of ${item.name} (${r.code})`)
  void syncMutation('PATCH', `/v1/stores/returns/${encodeURIComponent(returnId)}/receive`, {
    receivedQty: r.receivedQty, conditionNote: r.conditionNote ?? null,
  }, 'material_return.receive', { id: returnId, receivedQty: r.receivedQty, conditionNote: r.conditionNote })
  return r.code
}


/* ── Where everything the store issued has gone ── */

export interface Flow {
  issued: number
  used: number
  rework: number
  wasted: number
  /** Checked back into the store */
  returned: number
  /** Sent back, the store has not checked it in */
  returning: number
  /** Sent back but did not arrive: counted as lost */
  lost: number
  /** Still at units, not accounted for */
  atSite: number
}

const empty = (): Flow => ({ issued: 0, used: 0, rework: 0, wasted: 0, returned: 0, returning: 0, lost: 0, atSite: 0 })

export function addFlow(a: Flow, b: Flow): Flow {
  return { issued: a.issued + b.issued, used: a.used + b.used, rework: a.rework + b.rework, wasted: a.wasted + b.wasted, returned: a.returned + b.returned, returning: a.returning + b.returning, lost: a.lost + b.lost, atSite: a.atSite + b.atSite }
}

/** Wastage as a share of what was put into the work, rework and waste */
export function wastePct(f: Flow) {
  const consumed = f.used + f.rework + f.wasted + f.lost
  return consumed > 0 ? ((f.wasted + f.lost) / consumed) * 100 : 0
}

/** Over the contract's wastage allowance by more than a tenth of it, so rounding on site is not flagged */
export function overAllowance(f: Flow, item: BOQItem) {
  const allow = item.wastagePct ?? 0
  return allow > 0 && wastePct(f) > allow * 1.1
}

export interface ItemFlow { item: BOQItem; total: Flow; byEngineer: Map<ID, Flow> }

/** One pass over issues, uses and returns, split by material and by the engineer whose unit it went to */
export function projectFlow(db: DB, projectId: ID): ItemFlow[] {
  const items = db.boq.filter((b) => b.projectId === projectId)
  const unitEng = new Map(db.units.filter((u) => u.projectId === projectId).map((u) => [u.id, u.engineerId]))
  const flows = new Map<ID, ItemFlow>(items.map((it) => [it.id, { item: it, total: empty(), byEngineer: new Map() }]))
  const bucket = (itemId: ID, eng: ID | undefined) => {
    const f = flows.get(itemId)
    if (!f) return undefined
    const key = eng ?? 'site'
    if (!f.byEngineer.has(key)) f.byEngineer.set(key, empty())
    return [f.total, f.byEngineer.get(key)!] as const
  }
  for (const n of db.issueNotes) {
    if (n.projectId !== projectId) continue
    const eng = n.engineerId ?? (n.unitId ? unitEng.get(n.unitId) : undefined)
    bucket(n.itemId, eng)?.forEach((f) => { f.issued += n.qty; f.atSite += n.qty })
  }
  const returns = new Map(db.materialReturns.map((r) => [r.id, r]))
  for (const u of db.materialUses) {
    if (u.projectId !== projectId) continue
    const eng = unitEng.get(u.unitId)
    const ret = u.returnId ? returns.get(u.returnId) : undefined
    bucket(u.itemId, eng)?.forEach((f) => {
      f.used += u.used
      f.rework += u.rework
      f.wasted += u.wasted
      if (ret?.status === 'received') { f.returned += ret.receivedQty ?? 0; f.lost += u.returned - (ret.receivedQty ?? 0) }
      else f.returning += u.returned
      f.atSite -= u.used + u.rework + u.wasted + u.returned
    })
    // Moved between units: off one engineer's books and onto another's
    if (u.moved > 0) {
      const from = bucket(u.itemId, eng)
      const to = bucket(u.itemId, u.movedToUnitId ? unitEng.get(u.movedToUnitId) : undefined)
      if (from && to) { from[1].atSite -= u.moved; to[1].atSite += u.moved }
    }
  }
  return [...flows.values()]
}

/* ── Daily headcount ── */

export function headcountTotal(h: Pick<Headcount, 'contractors'>) {
  return h.contractors.reduce((s, c) => s + c.teams.reduce((t, x) => t + x.count, 0), 0)
}

export function contractorTotal(teams: HeadcountTeam[]) {
  return teams.reduce((s, t) => s + t.count, 0)
}

export function saveHeadcount(db: DB, actor: ID, input: { projectId: ID; date?: string; contractors: Headcount['contractors']; note?: string }) {
  const date = input.date ?? todayIST()
  const contractors = input.contractors
    .map((c) => ({ contractorId: c.contractorId, teams: c.teams.filter((t) => t.team.trim() && t.count > 0).map((t) => ({ team: t.team.trim(), count: Math.round(t.count) })) }))
    .filter((c) => c.teams.length)
  const existing = db.headcounts.find((h) => h.projectId === input.projectId && h.engineerId === actor && h.date === date)
  if (existing) {
    existing.contractors = contractors
    existing.note = input.note || undefined
    existing.at = nowISO()
  } else {
    db.headcounts.unshift({ id: nextId(db, 'hc'), projectId: input.projectId, engineerId: actor, date, contractors, note: input.note || undefined, at: nowISO() })
  }
  const total = headcountTotal({ contractors })
  log(db, input.projectId, actor, `${existing ? 'changed' : 'took'} the headcount: ${total} workers from ${contractors.length} ${contractors.length === 1 ? 'contractor' : 'contractors'}`)
  void syncMutation('POST', '/v1/build/headcounts', { projectId: input.projectId, date, contractors, note: input.note ?? null }, 'headcount.save', { projectId: input.projectId, date, contractors, note: input.note })
  return total
}
