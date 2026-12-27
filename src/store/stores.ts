import { addDays, nowISO, todayIST } from '@/data/clock'
import type { Approval, BOQItem, DB, ID, ReconLine, ReconStatus, Reconciliation, StorePOLine, Unit } from '@/types'
import { fmtDate, inr, num } from '@/utils/format'
import { syncMutation } from '@/services/backendSync'

/**
 * Site stores, the RealX replacement. Every rule that holds a quantity to the BOQ lives here.
 * Pure functions over the store draft; components run them through `act` from store/build.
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
function ping(db: DB, actorId: ID, userId: ID, title: string, body: string, projectId: ID, kind: 'material' | 'approval' | 'delivery' = 'material') {
  if (userId === actorId) return
  db.notifications.unshift({ id: nextId(db, 'n'), userId, kind, title, body, projectId, at: nowISO(), read: false })
}
const storekeepers = (db: DB, projectId: ID) => db.users.filter((u) => u.role === 'stores' && u.projectIds.includes(projectId))

/** Tonnes to one place (two under a tonne); small part-quantities (e.g. 0.4 cum) to one place, so they never read as 0 */
export const fmtQty = (n: number, unit: string) => `${unit === 'MT' && Math.abs(n) < 1 ? num(Math.round(n * 100) / 100) : unit === 'MT' || (Math.abs(n) < 10 && Math.round(n) !== Math.round(n * 10) / 10) ? num(Math.round(n * 10) / 10) : num(Math.round(n))} ${unit}`

/* ── Numbers for one BOQ line ── */

export interface ItemStats {
  item: BOQItem
  ordered: number
  received: number
  issued: number
  stock: number
  /** Indents the project manager has not ordered yet */
  indented: number
  /** BOQ quantity not yet ordered or indented */
  balance: number
  /** Asked for by site, not yet issued */
  wanted: number
  short: number
}

export function itemStats(db: DB, item: BOQItem): ItemStats {
  const pos = db.storePOs.filter((p) => p.projectId === item.projectId && p.status !== 'rejected')
  const ordered = item.carried.ordered + pos.flatMap((p) => p.lines).filter((l) => l.itemId === item.id).reduce((s, l) => s + l.qty, 0)
  const received = item.carried.received + db.grns.flatMap((g) => g.lines).filter((l) => l.itemId === item.id).reduce((s, l) => s + l.accepted, 0)
  const issued = item.carried.issued + db.issueNotes.filter((n) => n.itemId === item.id).reduce((s, n) => s + n.qty, 0)
  const indented = db.indents.filter((i) => i.itemId === item.id && i.status === 'pending').reduce((s, i) => s + i.qty, 0)
  const wanted = db.storeRequests.filter((r) => r.itemId === item.id && (r.status === 'open' || r.status === 'part_issued')).reduce((s, r) => s + r.qty - r.issuedQty, 0)
  // Leftovers the store has checked back in from site
  const back = db.materialReturns.filter((r) => r.itemId === item.id && r.status === 'received').reduce((s, r) => s + (r.receivedQty ?? 0), 0)
  const stock = received - issued + back
  return { item, ordered, received, issued, stock, indented, balance: item.boqQty - ordered - indented, wanted, short: Math.max(0, wanted - stock) }
}

/** What one unit should use of an item, and what it has had */
export function unitUse(db: DB, item: BOQItem, unit: Unit) {
  const norm = item.perUnit?.[unit.typology] ?? 0
  const issued = db.issueNotes.filter((n) => n.itemId === item.id && n.unitId === unit.id).reduce((s, n) => s + n.qty, 0)
  const asked = db.storeRequests.filter((r) => r.itemId === item.id && r.unitId === unit.id && (r.status === 'open' || r.status === 'part_issued')).reduce((s, r) => s + r.qty - r.issuedQty, 0)
  return { norm, issued, asked }
}

/* ── Material requests from site ── */

export function raiseRequest(db: DB, actor: ID, input: { projectId: ID; itemId: ID; qty: number; unitId?: ID; stageId?: ID; neededBy: string; note?: string }) {
  const item = db.boq.find((b) => b.id === input.itemId)
  if (!item || input.qty <= 0) return
  const r = {
    id: nextId(db, 'mrq'), code: code(db, 'MRQ', 'MRQ'), ...input, note: input.note || undefined,
    requestedById: actor, requestedAt: nowISO(), status: 'open' as const, issuedQty: 0,
  }
  db.storeRequests.unshift(r)
  const unit = db.units.find((u) => u.id === input.unitId)
  storekeepers(db, input.projectId).forEach((s) => ping(db, actor, s.id, 'Material asked for', `${r.code}: ${fmtQty(r.qty, item.unit)} of ${item.name}${unit ? ` for ${unit.name}` : ''}`, input.projectId))
  log(db, input.projectId, actor, `asked the store for ${fmtQty(r.qty, item.unit)} of ${item.name}${unit ? ` for ${unit.name}` : ''} (${r.code})`)
  void syncMutation('POST', '/v1/stores/requests', {
    projectId: input.projectId, itemId: input.itemId, qty: input.qty, unitId: input.unitId ?? null,
    stageId: input.stageId ?? null, neededBy: input.neededBy, note: input.note ?? null,
  }, 'store_request.create', { id: r.id, code: r.code, ...input })
  return r.code
}

export function issueAgainst(db: DB, actor: ID, requestId: ID, qty: number, takenBy: string) {
  const r = db.storeRequests.find((x) => x.id === requestId)
  const item = r && db.boq.find((b) => b.id === r.itemId)
  if (!r || !item || qty <= 0) return
  const s = itemStats(db, item)
  const give = Math.min(qty, r.qty - r.issuedQty, s.stock)
  if (give <= 0) return
  const stage = r.stageId ? db.sequences[r.projectId]?.find((x) => x.id === r.stageId) : undefined
  const n = {
    id: nextId(db, 'min'), code: code(db, 'MIN', 'MIN'), projectId: r.projectId, requestId: r.id, itemId: r.itemId, qty: give,
    unitId: r.unitId, stageId: r.stageId, contractorId: stage?.contractorId, engineerId: r.requestedById, issuedById: actor, takenBy: takenBy || 'Site', at: nowISO(),
  }
  db.issueNotes.unshift(n)
  r.issuedQty += give
  r.status = r.issuedQty >= r.qty ? 'issued' : 'part_issued'
  const unit = db.units.find((u) => u.id === r.unitId)
  ping(db, actor, r.requestedById, r.status === 'issued' ? 'Material issued' : 'Part of material issued', `${n.code}: ${fmtQty(give, item.unit)} of ${item.name}${unit ? ` for ${unit.name}` : ''}`, r.projectId)
  log(db, r.projectId, actor, `issued ${fmtQty(give, item.unit)} of ${item.name}${unit ? ` for ${unit.name}` : ''} (${n.code})`)
  void syncMutation('POST', '/v1/stores/issue-notes', {
    projectId: r.projectId, requestId: r.id, itemId: r.itemId, qty: give, unitId: r.unitId ?? null,
    stageId: r.stageId ?? null, contractorId: stage?.contractorId ?? null, engineerId: r.requestedById,
    takenBy: takenBy || 'Site',
  }, 'issue_note.create', { id: n.id, code: n.code, projectId: r.projectId, requestId: r.id, itemId: r.itemId, qty: give, takenBy: takenBy || 'Site' })
  return n.code
}

export function rejectRequest(db: DB, actor: ID, requestId: ID, note: string) {
  const r = db.storeRequests.find((x) => x.id === requestId)
  if (!r || r.status === 'issued') return
  r.status = 'rejected'
  r.rejectNote = note || undefined
  ping(db, actor, r.requestedById, 'Material request turned down', `${r.code}${note ? `: ${note}` : ''}`, r.projectId)
  void syncMutation('PATCH', `/v1/stores/requests/${encodeURIComponent(requestId)}`, { status: 'rejected', rejectNote: note || null }, 'store_request.update', { id: requestId, status: 'rejected' })
}

/* ── Indents to the project manager: only up to what the BOQ has left ── */

export function raiseIndent(db: DB, actor: ID, input: { projectId: ID; itemId: ID; qty: number; neededBy: string; reason: string }) {
  const item = db.boq.find((b) => b.id === input.itemId)
  if (!item || input.qty <= 0) return
  const s = itemStats(db, item)
  if (input.qty > s.balance) return
  const i = { id: nextId(db, 'ind'), code: code(db, 'IND', 'IND'), ...input, raisedById: actor, raisedAt: nowISO(), status: 'pending' as const }
  db.indents.unshift(i)
  // The project manager turns the store's indents into purchase orders
  const pm = db.projects.find((p) => p.id === input.projectId)?.pmId
  if (pm) ping(db, actor, pm, 'Indent from the store: make a PO', `${i.code}: ${fmtQty(i.qty, item.unit)} of ${item.name}`, input.projectId)
  log(db, input.projectId, actor, `sent ${i.code} to the project manager for ${fmtQty(i.qty, item.unit)} of ${item.name}`)
  void syncMutation('POST', '/v1/stores/indents', {
    projectId: input.projectId, itemId: input.itemId, qty: input.qty, neededBy: input.neededBy, reason: input.reason,
  }, 'indent.create', { id: i.id, code: i.code, ...input })
  return i.code
}

export function rejectIndent(db: DB, actor: ID, indentId: ID) {
  const i = db.indents.find((x) => x.id === indentId)
  if (!i || i.status !== 'pending') return
  i.status = 'rejected'
  ping(db, actor, i.raisedById, 'Indent turned down', i.code, i.projectId)
  void syncMutation('PATCH', `/v1/stores/indents/${encodeURIComponent(indentId)}`, { status: 'rejected' }, 'indent.update', { id: indentId, status: 'rejected' })
}

/* ── Purchase orders: the project manager makes them from indents, head office approves ── */

export function createStorePO(db: DB, actor: ID, input: { projectId: ID; vendorId: ID; lines: StorePOLine[]; indentIds: ID[]; deliveryBy: string }) {
  if (!input.lines.length) return
  const total = input.lines.reduce((s, l) => s + l.qty * l.rate, 0)
  const vendor = db.orgs.find((o) => o.id === input.vendorId)?.name ?? 'supplier'
  const po = {
    id: nextId(db, 'spo'), code: code(db, 'SPO', 'PO'), ...input, createdById: actor, createdAt: nowISO(),
    status: 'pending' as const, approvalId: undefined as ID | undefined,
  }
  db.storePOs.unshift(po)
  for (const id of input.indentIds) {
    const i = db.indents.find((x) => x.id === id)
    if (i) { i.status = 'ordered'; i.poId = po.id }
  }
  const first = db.boq.find((b) => b.id === input.lines[0].itemId)!
  const over = input.lines.filter((l) => l.rate > (db.boq.find((b) => b.id === l.itemId)?.rate ?? Infinity))
  const approval: Approval = {
    id: nextId(db, 'a'), code: code(db, 'APPR', 'APPR'), type: 'purchase_order',
    title: `Approve ${first.name.toLowerCase()} order`,
    summary: `${input.lines.map((l) => `${fmtQty(l.qty, db.boq.find((b) => b.id === l.itemId)!.unit)} of ${db.boq.find((b) => b.id === l.itemId)!.name}`).join(', ')} from ${vendor}.${over.length ? ' Rate is above the BOQ rate.' : ' Within BOQ rate.'}`,
    projectId: input.projectId, requestedById: actor, approverId: 'u-arvind', amount: total, storePoId: po.id,
    status: 'pending', due: addDays(todayIST(), 1), priority: 'high',
    details: [{ label: 'Order', value: po.code }, { label: 'Supplier', value: vendor }, { label: 'Delivery', value: fmtDate(input.deliveryBy) }],
    priceCheck: { lastRate: first.rate, rate: input.lines[0].rate, unit: first.unit, quotes: 3 },
    related: [], createdAt: nowISO(),
  }
  db.approvals.unshift(approval)
  po.approvalId = approval.id
  ping(db, actor, approval.approverId, 'Order to approve', `${po.code}, ${inr(total)}`, input.projectId, 'approval')
  log(db, input.projectId, actor, `made ${po.code} with ${vendor} for ${inr(total)}`)
  void syncMutation('POST', '/v1/stores/purchase-orders', {
    projectId: input.projectId, vendorId: input.vendorId, poScope: 'store', lines: input.lines,
    totalInr: Math.round(total), deliveryDate: input.deliveryBy, indentIds: input.indentIds,
  }, 'store_po.create', { id: po.id, code: po.code, ...input, totalInr: Math.round(total) })
  return po.code
}

/** Called when the approval for a store PO is decided, from the approvals screen or the stores screen */
export function syncStorePO(db: DB, actor: ID, poId: ID, decision: 'approved' | 'rejected' | 'changes_requested') {
  const po = db.storePOs.find((p) => p.id === poId)
  if (!po || po.status !== 'pending') return
  po.status = decision === 'approved' ? 'approved' : 'rejected'
  po.decidedById = actor
  po.decidedAt = nowISO()
  if (po.status === 'rejected') {
    // The indents go back to the project manager to be ordered again
    for (const id of po.indentIds) {
      const i = db.indents.find((x) => x.id === id)
      if (i) { i.status = 'pending'; i.poId = undefined }
    }
  }
  storekeepers(db, po.projectId).forEach((s) => ping(db, actor, s.id, po.status === 'approved' ? 'Order approved, delivery coming' : 'Order turned down', po.code, po.projectId, 'delivery'))
  ping(db, actor, po.createdById, po.status === 'approved' ? `${po.code} approved` : `${po.code} turned down`, po.status === 'approved' ? 'The supplier can deliver.' : 'The indents are back with you to order again.', po.projectId, 'approval')
}

/** Approve or turn down from the stores screen: same path as the approvals screen */
export function decideStorePO(db: DB, actor: ID, poId: ID, decision: 'approved' | 'rejected') {
  const po = db.storePOs.find((p) => p.id === poId)
  const a = po?.approvalId ? db.approvals.find((x) => x.id === po.approvalId) : undefined
  if (a && a.status === 'pending') {
    a.status = decision
    a.decidedAt = nowISO()
    a.decidedById = actor
  }
  // Same as approving from the approvals screen: an approved order is money promised
  const project = po && db.projects.find((p) => p.id === po.projectId)
  if (po?.status === 'pending' && decision === 'approved' && project?.money) {
    project.money.committed += po.lines.reduce((s, l) => s + l.qty * l.rate, 0)
  }
  syncStorePO(db, actor, poId, decision)
  void syncMutation('PATCH', `/v1/stores/purchase-orders/${encodeURIComponent(poId)}/decide`, { decision }, 'store_po.decide', { id: poId, decision })
}

/* ── Goods receipt at the gate ── */

export function receivedAgainst(db: DB, poId: ID, itemId: ID) {
  return db.grns.filter((g) => g.poId === poId).flatMap((g) => g.lines).filter((l) => l.itemId === itemId).reduce((s, l) => s + l.received, 0)
}

export function receiveGoods(db: DB, actor: ID, input: { poId: ID; lines: { itemId: ID; received: number; accepted: number }[]; challan: string; vehicle?: string; note?: string }) {
  const po = db.storePOs.find((p) => p.id === input.poId)
  if (!po || (po.status !== 'approved' && po.status !== 'part_received')) return
  const lines = input.lines
    .map((l) => {
      const ordered = po.lines.find((x) => x.itemId === l.itemId)?.qty ?? 0
      const left = ordered - receivedAgainst(db, po.id, l.itemId)
      const received = Math.max(0, Math.min(l.received, left))
      return { itemId: l.itemId, received, accepted: Math.max(0, Math.min(l.accepted, received)) }
    })
    .filter((l) => l.received > 0)
  if (!lines.length) return
  const g = { id: nextId(db, 'grn'), code: code(db, 'GRN', 'GRN'), projectId: po.projectId, poId: po.id, lines, challan: input.challan, vehicle: input.vehicle || undefined, note: input.note || undefined, receivedById: actor, at: nowISO() }
  db.grns.unshift(g)
  const full = po.lines.every((l) => receivedAgainst(db, po.id, l.itemId) >= l.qty)
  po.status = full ? 'received' : 'part_received'
  // Site engineers waiting on this material hear it has come
  const items = new Set(lines.map((l) => l.itemId))
  const waiting = new Set(db.storeRequests.filter((r) => items.has(r.itemId) && (r.status === 'open' || r.status === 'part_issued')).map((r) => r.requestedById))
  const item = db.boq.find((b) => b.id === lines[0].itemId)!
  waiting.forEach((u) => ping(db, actor, u, 'Material came in', `${item.name}: ${fmtQty(lines[0].accepted, item.unit)} at the store`, po.projectId, 'delivery'))
  log(db, po.projectId, actor, `received ${g.code} against ${po.code}`)
  void syncMutation('POST', '/v1/stores/grns', {
    projectId: po.projectId, poId: po.id, lines, challan: input.challan, vehicle: input.vehicle ?? null, note: input.note ?? null,
  }, 'grn.create', { id: g.id, code: g.code, projectId: po.projectId, poId: po.id, lines, challan: input.challan })
  return g.code
}

/* ── RealX import: BOQ lines and their running totals ── */

export interface RealXRow { code: string; name: string; group: string; unit: string; boqQty: number; rate: number; ordered: number; received: number; issued: number }

export function importRealX(db: DB, actor: ID, projectId: ID, file: string, rows: RealXRow[]) {
  let added = 0
  let updated = 0
  for (const r of rows) {
    const existing = db.boq.find((b) => b.projectId === projectId && b.code === r.code)
    if (existing) {
      Object.assign(existing, { name: r.name, group: r.group, unit: r.unit, boqQty: r.boqQty, rate: r.rate })
      existing.carried = { ordered: r.ordered, received: r.received, issued: r.issued }
      updated++
    } else {
      db.boq.push({ id: nextId(db, 'boq'), projectId, code: r.code, name: r.name, group: r.group, unit: r.unit, boqQty: r.boqQty, rate: r.rate, carried: { ordered: r.ordered, received: r.received, issued: r.issued } })
      added++
    }
  }
  db.realxImports.unshift({ projectId, at: nowISO(), byId: actor, file, rows: rows.length })
  log(db, projectId, actor, `imported ${rows.length} lines from RealX (${file})`)
  return { added, updated }
}

/* ── Contractor reconciliation: material issued against what approved work should have used ── */

/** How much of a stage's material a unit has drawn while the stage is live */
export function liveWeight(status?: string) {
  if (status === 'in_progress') return 0.5
  if (status === 'qc' || status === 'rework' || status === 'check_before') return 1
  return 0
}

/** Handling added to the BOQ rate when material is charged back */
export const RECOVERY_HANDLING = 0.1

const q = (n: number, unit: string) => (unit === 'MT' ? Math.round(n * 100) / 100 : Math.round(n))

/** Contractors who do a stage that uses stores material, or who have drawn any */
export function reconContractors(db: DB, projectId: ID): ID[] {
  const seq = db.sequences[projectId] ?? []
  const ids = new Set<ID>()
  for (const it of db.boq.filter((b) => b.projectId === projectId)) {
    for (const sid of it.stageIds ?? []) { const c = seq.find((x) => x.id === sid)?.contractorId; if (c) ids.add(c) }
    Object.keys(it.carried.byContractor ?? {}).forEach((c) => ids.add(c))
  }
  return [...ids]
}

export function reconcile(db: DB, projectId: ID, contractorId: ID): ReconLine[] {
  const seq = db.sequences[projectId] ?? []
  const idx = new Map(seq.map((x, i) => [x.id, i]))
  const units = db.units.filter((u) => u.projectId === projectId)
  const rec = new Map(db.unitStages.filter((u) => u.projectId === projectId).map((u) => [`${u.unitId}|${u.stageId}`, u.status]))
  const lines: ReconLine[] = []
  // Overuse is counted from the start; what earlier reconciliations sent to billing is not charged twice
  const earlier = db.reconciliations.filter((r) => r.projectId === projectId && r.contractorId === contractorId && r.status === 'to_billing')
  for (const it of db.boq.filter((b) => b.projectId === projectId)) {
    const all = it.stageIds ?? []
    const mine = all.filter((x) => seq[idx.get(x) ?? -1]?.contractorId === contractorId)
    const issued = (it.carried.byContractor?.[contractorId] ?? 0) + db.issueNotes.filter((n) => n.itemId === it.id && n.contractorId === contractorId).reduce((s, n) => s + n.qty, 0)
    if (!mine.length && issued <= 0) continue
    let due = 0
    let inHand = 0
    const counted = new Set<ID>()
    for (const u of units) {
      const share = (it.perUnit?.[u.typology] ?? 0) / Math.max(1, all.length)
      for (const x of mine) {
        const status = rec.get(`${u.id}|${x}`)
        if ((idx.get(x) ?? 99) < u.doneThrough || status === 'approved') { due += share; counted.add(u.id) }
        else inHand += share * liveWeight(status)
      }
    }
    const wastagePct = it.wastagePct ?? 0
    const over = Math.max(0, issued - due * (1 + wastagePct / 100) - inHand)
    const rate = Math.round(it.rate * (1 + RECOVERY_HANDLING))
    const overQ = q(over, it.unit)
    const recovered = q(earlier.flatMap((r) => r.lines).filter((l) => l.itemId === it.id).reduce((s, l) => s + l.recoverQty, 0), it.unit)
    const recoverQty = q(Math.max(0, overQ - recovered), it.unit)
    lines.push({ itemId: it.id, issued: q(issued, it.unit), due: q(due, it.unit), wastagePct, inHand: q(inHand, it.unit), over: overQ, recovered, recoverQty, rate, recovery: Math.round(recoverQty * rate), units: counted.size })
  }
  return lines
}

export function saveReconciliation(db: DB, actor: ID, projectId: ID, contractorId: ID) {
  const lines = reconcile(db, projectId, contractorId)
  const r: Reconciliation = {
    id: nextId(db, 'rec'), code: code(db, 'REC', 'REC'), projectId, contractorId, asOf: todayIST(),
    preparedById: actor, preparedAt: nowISO(), lines, status: 'draft',
    history: [{ at: nowISO(), byId: actor, text: 'Made the reconciliation' }],
  }
  db.reconciliations.unshift(r)
  const org = db.orgs.find((o) => o.id === contractorId)
  log(db, projectId, actor, `made ${r.code} for ${org?.name}`)
  void syncMutation('POST', '/v1/stores/reconciliations', { projectId, contractorId, asOf: r.asOf, lines, status: 'draft' }, 'reconciliation.save', { id: r.id, projectId, contractorId })
  return r.code
}

const RECON_TEXT: Record<ReconStatus, string> = {
  draft: 'Made the reconciliation',
  shared: 'Shared with the contractor',
  agreed: 'Contractor agreed',
  disputed: 'Contractor disputed',
  to_billing: 'Sent the recovery to billing',
}

export function moveReconciliation(db: DB, actor: ID, id: ID, to: ReconStatus, note?: string) {
  const r = db.reconciliations.find((x) => x.id === id)
  if (!r) return
  const allowed: Record<ReconStatus, ReconStatus[]> = { draft: ['shared'], shared: ['agreed', 'disputed'], disputed: ['agreed'], agreed: ['to_billing'], to_billing: [] }
  if (!allowed[r.status].includes(to)) return
  r.status = to
  if (note) r.note = note
  r.history.push({ at: nowISO(), byId: actor, text: `${RECON_TEXT[to]}${note ? `: “${note}”` : ''}` })
  const org = db.orgs.find((o) => o.id === r.contractorId)
  const total = r.lines.reduce((s, l) => s + l.recovery, 0)
  if (to === 'shared' && org?.contactId) ping(db, actor, org.contactId, 'Material reconciliation to check', `${r.code}: ${r.lines.filter((l) => l.recoverQty > 0).length} items to recover`, r.projectId)
  if (to === 'disputed') { const pm = db.projects.find((p) => p.id === r.projectId)?.pmId; if (pm) ping(db, actor, pm, `${org?.name} disputed ${r.code}`, note ?? '', r.projectId) }
  if (to === 'to_billing') {
    db.users.filter((u) => u.role === 'commercial').forEach((u) => ping(db, actor, u.id, 'Recovery to deduct from the next bill', `${org?.name}: ${inr(total)} (${r.code})`, r.projectId, 'approval'))
  }
  log(db, r.projectId, actor, `${RECON_TEXT[to].toLowerCase()} for ${r.code}`)
  void syncMutation('PATCH', `/v1/stores/reconciliations/${encodeURIComponent(id)}`, { status: to, note }, 'reconciliation.move', { id, status: to, note })
}
