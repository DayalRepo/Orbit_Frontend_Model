import { todayIST } from '@/data/clock'
import { buildIndex, hoursSince, lineState, thisWeekPlan, waitText, type BuildIndex } from '@/features/build/model'
import { fmtQty, itemStats } from '@/store/stores'
import type { AskTurn, DB, Project, RecordRef } from '@/types'
import { fmtDate, num } from './format'
import type { Scope } from './scope'

type Answer = Pick<AskTurn, 'text' | 'items' | 'sources'>
type Item = NonNullable<AskTurn['items']>[number]

/**
 * Sample answers for villa sites, read from the same records the screens use:
 * week plans, inspections, stages waiting for material and the site store.
 * Without this, a villa site looks quiet to Ask Orbit while villas are held up.
 */

const words = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`

function unitStage(ix: BuildIndex, unitId: string, stageId: string) {
  const unit = ix.units.find((u) => u.id === unitId)
  const stage = ix.stages.find((s) => s.id === stageId)
  return `${unit?.name ?? 'Villa'}, ${stage?.name ?? 'stage'}`
}

function inspectionSource(i: { id: string; code: string }, label: string) {
  return { ref: { kind: 'inspection', id: i.id } as RecordRef, label: `${i.code} ${label}` }
}

/** Only the villas this person looks after, when they look after some */
function myUnits(ix: BuildIndex, scope: Scope) {
  const mine = ix.units.filter((u) => u.engineerId === scope.user.id)
  return scope.user.role === 'site_engineer' && mine.length ? new Set(mine.map((u) => u.id)) : undefined
}

function holds(db: DB, ix: BuildIndex, scope: Scope, project: Project): Answer {
  const today = todayIST()
  const only = myUnits(ix, scope)
  const inScope = (unitId: string) => !only || only.has(unitId)
  const items: Item[] = []
  const sources: { ref: RecordRef; label: string }[] = []

  const ncr = ix.inspections.filter((i) => inScope(i.unitId) && i.observations.some((o) => o.ncrCode && o.status !== 'closed'))
  for (const i of ncr) {
    const o = i.observations.find((x) => x.ncrCode && x.status !== 'closed')!
    items.push({ title: `${o.ncrCode}: ${unitStage(ix, i.unitId, i.stageId)}`, lines: [`Major fault: ${o.text}`, 'Work on this villa waits for the NCR to close.'], ref: { kind: 'inspection', id: i.id } })
    sources.push(inspectionSource(i, 'NCR'))
  }

  // Stages held for material, grouped by what they wait for
  const waiting = new Map<string, string[]>()
  for (const [unitId, stages] of ix.byUnit) {
    if (!inScope(unitId)) continue
    for (const r of stages.values()) {
      if (r.status !== 'waiting') continue
      const why = r.waitingFor ?? 'Material'
      waiting.set(why, [...(waiting.get(why) ?? []), unitStage(ix, unitId, r.stageId)])
    }
  }
  for (const [why, list] of [...waiting].sort((a, b) => b[1].length - a[1].length).slice(0, 3)) {
    items.push({ title: `${words(list.length, 'stage')} waiting: ${why}`, lines: [list.slice(0, 4).join('; ') + (list.length > 4 ? ` and ${list.length - 4} more` : '')] })
  }

  const late = ix.inspections.filter((i) => inScope(i.unitId) && i.status === 'rework' && i.observations.some((o) => o.status === 'open' && o.fixBy < today))
  if (late.length) {
    items.push({ title: `${words(late.length, 'villa')} with rework past the fix date`, lines: late.slice(0, 4).map((i) => unitStage(ix, i.unitId, i.stageId)) })
    late.slice(0, 3).forEach((i) => sources.push(inspectionSource(i, 'rework')))
  }

  const slow = ix.inspections.filter((i) => inScope(i.unitId) && i.status === 'requested' && hoursSince(i.requestedAt) >= 24).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
  if (slow.length) items.push({ title: `${words(slow.length, 'inspection')} waiting more than a day for QC`, lines: [`Oldest: ${unitStage(ix, slow[0].unitId, slow[0].stageId)}, ${waitText(slow[0].requestedAt)}.`], ref: { kind: 'inspection', id: slow[0].id } })

  const short = db.boq.filter((b) => b.projectId === project.id).map((b) => itemStats(db, b)).filter((s) => s.short > 0)
  for (const s of short) items.push({ title: `${s.item.name} is short`, lines: [`${fmtQty(Math.max(0, s.stock), s.item.unit)} in store, site has asked for ${fmtQty(s.wanted, s.item.unit)}.`, s.ordered > s.received ? `${fmtQty(s.ordered - s.received, s.item.unit)} is on order.` : 'Nothing is on order yet.'] })

  const where = only ? 'your villas' : project.shortName
  if (!items.length) return { text: `Nothing is holding up ${where} right now: no material holds, no NCRs and no late rework.` }
  return { text: `${words(items.length, 'thing')} ${items.length === 1 ? 'is' : 'are'} holding up ${where}:`, items: items.slice(0, 8), sources: sources.slice(0, 8) }
}

function store(db: DB, project: Project): Answer {
  const since = Date.now() - 7 * 86_400_000
  const lines = db.boq.filter((b) => b.projectId === project.id).map((b) => {
    const s = itemStats(db, b)
    const used = db.issueNotes.filter((n) => n.itemId === b.id && Date.parse(n.at) >= since).reduce((t, n) => t + n.qty, 0)
    return { s, days: used ? s.stock / (used / 7) : Infinity }
  })
  const short = lines.filter((l) => l.s.short > 0)
  const soon = lines.filter((l) => l.s.short === 0 && l.days < 7).sort((a, b) => a.days - b.days)
  const open = db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued'))
  const due = db.storePOs.filter((p) => p.projectId === project.id && (p.status === 'approved' || p.status === 'part_received')).sort((a, b) => a.deliveryBy.localeCompare(b.deliveryBy))
  const items: Item[] = [
    ...short.map((l) => ({ title: `${l.s.item.name}: short`, lines: [`${fmtQty(Math.max(0, l.s.stock), l.s.item.unit)} in store, ${fmtQty(l.s.wanted, l.s.item.unit)} asked for.`] })),
    ...soon.map((l) => ({ title: `${l.s.item.name}: about ${Math.max(0, Math.floor(l.days))} days left`, lines: [`${fmtQty(l.s.stock, l.s.item.unit)} in store at last week's pace.`] })),
    ...due.slice(0, 3).map((p) => {
      const it = db.boq.find((b) => b.id === p.lines[0]?.itemId)
      return { title: `Coming: ${it?.name ?? p.code}`, lines: [`${p.code}${it ? `, ${fmtQty(p.lines[0].qty, it.unit)}` : ''}, due ${fmtDate(p.deliveryBy)}${p.deliveryBy < todayIST() ? ' (late)' : ''}.`] }
    }),
  ]
  return {
    text: `${words(short.length, 'material')} short and ${words(soon.length, 'material')} running out this week. ${words(open.length, 'request')} from site ${open.length === 1 ? 'is' : 'are'} waiting to be issued.`,
    items,
    sources: open.slice(0, 6).map((r) => ({ ref: { kind: 'store_request', id: r.id }, label: r.code })),
  }
}

function week(db: DB, ix: BuildIndex, scope: Scope, project: Project): Answer {
  const ids = scope.user.role === 'site_engineer' ? [scope.user.id] : project.siteManagerIds
  const items: Item[] = ids.map((id) => {
    const plan = thisWeekPlan(db, project.id, id)
    const name = db.users.find((u) => u.id === id)?.name ?? 'Engineer'
    if (!plan) return { title: name, lines: ['No plan posted this week.'] }
    const states = plan.lines.map((l) => lineState(ix, l))
    const c = (s: string) => states.filter((x) => x === s).length
    return { title: name, lines: [`${c('done')} of ${plan.lines.length} approved by QC · ${c('qc')} with QC · ${c('rework')} rework · ${c('waiting')} waiting`] }
  })
  return { text: scope.user.role === 'site_engineer' ? 'Your week so far:' : `This week at ${project.shortName}, by site engineer:`, items }
}

function myQueue(db: DB, ix: BuildIndex, scope: Scope, project: Project): Answer | null {
  const { user } = scope
  if (user.role === 'qc') {
    const mine = ix.inspections.filter((i) => i.inspectorId === user.id && i.status === 'requested').sort((a, b) => Number(b.kind === 'before') - Number(a.kind === 'before') || a.requestedAt.localeCompare(b.requestedAt))
    return {
      text: `${words(mine.length, 'inspection')} ${mine.length === 1 ? 'is' : 'are'} waiting for you. Checks before start come first, because work cannot begin without them.`,
      items: mine.slice(0, 6).map((i) => ({ title: unitStage(ix, i.unitId, i.stageId), lines: [`${i.kind === 'before' ? 'Check before start' : 'Inspection'} · asked ${waitText(i.requestedAt)}`], ref: { kind: 'inspection', id: i.id } })),
    }
  }
  if (user.role === 'stores') {
    const open = db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued')).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
    return {
      text: `${words(open.length, 'request')} to issue, oldest first:`,
      items: open.slice(0, 6).map((r) => {
        const it = db.boq.find((b) => b.id === r.itemId)
        const unit = db.units.find((u) => u.id === r.unitId)
        return { title: `${it?.name ?? r.code}, ${it ? fmtQty(r.qty - r.issuedQty, it.unit) : ''}`, lines: [`${r.code} · ${unit?.name ?? 'Site'}`], ref: { kind: 'store_request', id: r.id } }
      }),
    }
  }
  if (user.role === 'site_engineer') return week(db, ix, scope, project)
  return null
}

/** A villa-site answer when the question is about site work; otherwise null, and the general answers take it */
export function villaAnswer(q: string, scope: Scope, project: Project): Answer | null {
  const { db } = scope
  const ix = buildIndex(db, project.id)
  if (/my (pending )?(task|work|item|inspection|request)|waiting for me|to issue|to inspect|to.?do/.test(q)) return myQueue(db, ix, scope, project)
  if (/block|holding|stuck|stopp|delaying|problem|hold|ncr|rework/.test(q)) return holds(db, ix, scope, project)
  if (/material|steel|cement|stock|store|short|run(ning)? out|deliver|order|indent/.test(q)) return store(db, project)
  if (/week|plan|engineer|target|progress|status|how is|summary/.test(q)) return week(db, ix, scope, project)
  return null
}
