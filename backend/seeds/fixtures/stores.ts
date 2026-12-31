import type { DB, Reconciliation, Approval, BOQItem, GoodsReceipt, ID, Indent, IssueNote, MaterialReturn, MaterialUse, StageDef, StorePO, StoreRequest, Unit, UnitStage } from '@/types'
import { D, H } from '../../../src/data/clock'
import { MEADOWS } from './build'
import { liveWeight, reconcile } from '@/store/stores'

/**
 * Palm Meadows site store. The BOQ, and what RealX had ordered, received and issued
 * before Orbit took over, worked out from how far each villa has got. On top of that,
 * a week of live work: requests, issues, indents, orders and receipts.
 */

type Line = Omit<BOQItem, 'id' | 'projectId' | 'boqQty' | 'carried'> & { stock: number }

const LINES: Line[] = [
  { code: '01-STL-08', wastagePct: 3, name: 'TMT steel, 8 mm', group: 'Steel', unit: 'MT', rate: 62_500, perUnit: { '3BHK': 1.1, '4BHK': 1.3 }, stageIds: ['st-ftg', 'st-s1', 'st-s2', 'st-s3', 'st-stair'], stock: 6.4 },
  { code: '01-STL-10', wastagePct: 3, name: 'TMT steel, 10 mm', group: 'Steel', unit: 'MT', rate: 61_800, perUnit: { '3BHK': 1.6, '4BHK': 1.9 }, stageIds: ['st-s1', 'st-s2', 'st-s3'], stock: 7.9 },
  { code: '01-STL-12', wastagePct: 3, name: 'TMT steel, 12 mm', group: 'Steel', unit: 'MT', rate: 61_200, perUnit: { '3BHK': 2.4, '4BHK': 2.8 }, stageIds: ['st-ftg', 'st-s1', 'st-s2', 'st-s3'], stock: 1.8 },
  { code: '01-STL-16', wastagePct: 3, name: 'TMT steel, 16 mm', group: 'Steel', unit: 'MT', rate: 60_900, perUnit: { '3BHK': 1.2, '4BHK': 1.4 }, stageIds: ['st-ftg', 'st-plinth'], stock: 4.1 },
  { code: '02-CEM-53', wastagePct: 2, name: 'OPC cement, 53 grade', group: 'Cement and concrete', unit: 'bags', rate: 385, perUnit: { '3BHK': 1450, '4BHK': 1700 }, stageIds: ['st-pcc', 'st-ftg', 'st-plinth', 'st-stair', 'st-block', 'st-plint', 'st-plext', 'st-screed'], stock: 3820 },
  { code: '02-RMC-25', wastagePct: 1.5, name: 'Ready mix concrete, M25', group: 'Cement and concrete', unit: 'cum', rate: 5_650, perUnit: { '3BHK': 58, '4BHK': 68 }, stageIds: ['st-s1', 'st-s2', 'st-s3'], stock: 0 },
  { code: '02-AGG-20', wastagePct: 5, name: 'Aggregate, 20 mm', group: 'Cement and concrete', unit: 'cum', rate: 1_450, perUnit: { '3BHK': 22, '4BHK': 26 }, stageIds: ['st-pcc', 'st-ftg', 'st-plinth', 'st-stair'], stock: 96 },
  { code: '03-BLK-06', wastagePct: 5, name: 'Solid blocks, 6 inch', group: 'Masonry and plaster', unit: 'nos', rate: 48, perUnit: { '3BHK': 5200, '4BHK': 6100 }, stageIds: ['st-block'], stock: 21_400 },
  { code: '03-SND-PL', wastagePct: 5, name: 'Plaster sand', group: 'Masonry and plaster', unit: 'cum', rate: 2_350, perUnit: { '3BHK': 38, '4BHK': 44 }, stageIds: ['st-plint', 'st-plext'], stock: 142 },
  { code: '04-WPC-01', wastagePct: 3, name: 'Waterproofing compound', group: 'Finishes', unit: 'kg', rate: 165, perUnit: { '3BHK': 120, '4BHK': 140 }, stageIds: ['st-wp'], stock: 640 },
  { code: '04-PTY-40', wastagePct: 3, name: 'Wall putty, 40 kg bag', group: 'Finishes', unit: 'bags', rate: 820, perUnit: { '3BHK': 55, '4BHK': 64 }, stageIds: ['st-putty'], stock: 210 },
  { code: '04-PRM-20', wastagePct: 3, name: 'Interior primer', group: 'Finishes', unit: 'litres', rate: 210, perUnit: { '3BHK': 110, '4BHK': 130 }, stageIds: ['st-primer'], stock: 480 },
  { code: '04-TIL-60', wastagePct: 5, name: 'Vitrified tiles, 600 x 600', group: 'Finishes', unit: 'sqm', rate: 640, perUnit: { '3BHK': 210, '4BHK': 250 }, stageIds: ['st-tile'], stock: 1_180 },
  { code: '05-CND-25', wastagePct: 3, name: 'PVC conduit, 25 mm', group: 'Services', unit: 'm', rate: 38, perUnit: { '3BHK': 900, '4BHK': 1050 }, stageIds: ['st-elec'], stock: 4_200 },
  { code: '05-CPV-25', wastagePct: 3, name: 'CPVC pipe, 1 inch', group: 'Services', unit: 'm', rate: 172, perUnit: { '3BHK': 260, '4BHK': 300 }, stageIds: ['st-plumb'], stock: 1_150 },
]

/** Contractors who drew more than the work needed, before Orbit: what reconciliation should catch */
const OVERUSE: Record<string, number> = {
  '03-SND-PL|o-pinnacle': 1.14,
  '02-CEM-53|o-pinnacle': 1.08,
  '04-TIL-60|o-pinnacle': 1.07,
  '01-STL-12|o-balaji': 1.09,
  '02-RMC-25|o-balaji': 1.035,
  '04-WPC-01|o-aquaseal': 1.12,
}

const round = (n: number, unit: string) => (unit === 'MT' ? Math.round(n * 10) / 10 : Math.round(n))

/** The usual supplier for a BOQ line: by its code where one group has several suppliers, else by group */
const VENDOR_BY_CODE: Record<string, ID> = { '02-RMC-25': 'v-vajra', '02-AGG-20': 'v-godavari', '03-SND-PL': 'v-godavari', '04-TIL-60': 'v-stonecraft', '05-CPV-25': 'v-pipeline' }
export const vendorFor = (item: Pick<BOQItem, 'code' | 'group'>): ID | undefined => VENDOR_BY_CODE[item.code] ?? STORE_VENDOR[item.group]

export const STORE_VENDOR: Record<string, ID> = {
  Steel: 'v-deccansteel', 'Cement and concrete': 'v-krishna', 'Masonry and plaster': 'v-sriblocks', Finishes: 'v-colourhub', Services: 'v-nexa',
}

export function seedStores(input: { units: Unit[]; stages: StageDef[]; unitStages: UnitStage[] }) {
  const { units, stages } = input
  const idx = Object.fromEntries(stages.map((s, i) => [s.id, i])) as Record<string, number>
  const live = new Map(input.unitStages.filter((u) => u.status !== 'approved').map((u) => [`${u.unitId}|${u.stageId}`, u.status]))
  const id = (code: string) => `boq-${code.toLowerCase()}`

  const stageOf = Object.fromEntries(stages.map((x) => [x.id, x]))
  const boq: BOQItem[] = LINES.map(({ stock, ...l }) => {
    const per = l.perUnit!
    const st = l.stageIds!
    const total = units.reduce((s, u) => s + (per[u.typology] ?? 0), 0)
    // Material already in each villa, by the contractor who did the stage: approved stages in full, live ones in part
    const byContractor: Record<ID, number> = {}
    for (const u of units) {
      for (const x of st) {
        const w = idx[x] < u.doneThrough ? 1 : liveWeight(live.get(`${u.id}|${x}`))
        const c = stageOf[x]?.contractorId
        if (!w || !c) continue
        byContractor[c] = (byContractor[c] ?? 0) + ((per[u.typology] ?? 0) / st.length) * w
      }
    }
    // What RealX issued: a little over the work for most, more for a few
    for (const c of Object.keys(byContractor)) byContractor[c] = round(byContractor[c] * (OVERUSE[`${l.code}|${c}`] ?? 1.012), l.unit)
    const issued = round(Object.values(byContractor).reduce((a, b) => a + b, 0), l.unit)
    const received = round(issued + stock, l.unit)
    return {
      ...l, id: id(l.code), projectId: MEADOWS,
      // 2% contingency over the take-off, as BOQs carry
      boqQty: round(total * 1.02, l.unit),
      carried: { issued, received, ordered: received, byContractor },
    }
  })
  const item = (code: string) => boq.find((b) => b.code === code)!

  // ── Requests from site engineers this week ──
  const storeRequests: StoreRequest[] = []
  const issueNotes: IssueNote[] = []
  let mrq = 3400
  let min = 8800
  const req = (code: string, qty: number, unit: number, stageId: string, by: ID, hoursAgo: number, issued: number, takenBy: string, contractorId: ID, note?: string) => {
    const it = item(code)
    const r: StoreRequest = {
      id: `mrq-${++mrq}`, code: `MRQ-${mrq}`, projectId: MEADOWS, itemId: it.id, qty, unitId: `un-${unit}`, stageId, requestedById: by,
      requestedAt: H(hoursAgo), neededBy: D(hoursAgo > 30 ? 0 : 1), note, issuedQty: issued,
      status: issued >= qty ? 'issued' : issued > 0 ? 'part_issued' : 'open',
    }
    storeRequests.push(r)
    if (issued > 0) {
      issueNotes.push({ id: `min-${++min}`, code: `MIN-${min}`, projectId: MEADOWS, requestId: r.id, itemId: it.id, qty: issued, unitId: r.unitId, stageId, contractorId, engineerId: by, issuedById: 'u-naresh', takenBy, at: H(Math.max(1, hoursAgo - 3)) })
    }
  }
  // Mahesh: the two villas held for 12 mm steel, and the week's other work
  req('01-STL-12', 2.4, 171, 'st-s1', 'u-mahesh', 52, 0, '', 'o-balaji', 'Bar bending can start the day steel comes')
  req('01-STL-12', 2.4, 172, 'st-s1', 'u-mahesh', 52, 0, '', 'o-balaji')
  req('01-STL-10', 1.6, 165, 'st-s2', 'u-mahesh', 70, 1.6, 'Venkat Naidu', 'o-balaji')
  req('01-STL-12', 2.4, 165, 'st-s2', 'u-mahesh', 70, 1.2, 'Venkat Naidu', 'o-balaji', 'Balance when the next lot comes')
  req('03-SND-PL', 19, 146, 'st-plint', 'u-mahesh', 96, 19, 'Dinesh Kulkarni', 'o-pinnacle')
  req('03-SND-PL', 19, 148, 'st-plint', 'u-mahesh', 26, 19, 'Dinesh Kulkarni', 'o-pinnacle')
  req('02-CEM-53', 180, 148, 'st-plint', 'u-mahesh', 26, 180, 'Dinesh Kulkarni', 'o-pinnacle')
  req('03-SND-PL', 22, 124, 'st-plint', 'u-mahesh', 8, 0, '', 'o-pinnacle', '4BHK conversion: more wall area than the 3BHK take-off')
  req('04-PRM-20', 110, 105, 'st-primer', 'u-mahesh', 44, 110, 'Dinesh Kulkarni', 'o-pinnacle')
  req('04-PRM-20', 110, 106, 'st-primer', 'u-mahesh', 44, 110, 'Dinesh Kulkarni', 'o-pinnacle')
  req('04-PTY-40', 55, 112, 'st-putty', 'u-mahesh', 90, 55, 'Dinesh Kulkarni', 'o-pinnacle')
  req('03-BLK-06', 2600, 163, 'st-block', 'u-mahesh', 5, 0, '', 'o-pinnacle', 'First floor walls')
  // Other engineers
  req('02-CEM-53', 320, 196, 'st-ftg', 'u-ajay', 30, 320, 'Venkat Naidu', 'o-balaji')
  req('01-STL-16', 1.2, 203, 'st-ftg', 'u-ajay', 20, 1.2, 'Venkat Naidu', 'o-balaji')
  req('01-STL-12', 2.4, 214, 'st-s1', 'u-ajay', 18, 0, '', 'o-balaji')
  req('02-AGG-20', 8, 288, 'st-pcc', 'u-praveen', 12, 8, 'Venkat Naidu', 'o-balaji')
  req('02-CEM-53', 140, 291, 'st-pcc', 'u-praveen', 4, 0, '', 'o-balaji')
  req('04-TIL-60', 210, 22, 'st-tile', 'u-srinivas', 60, 210, 'Dinesh Kulkarni', 'o-pinnacle')
  req('04-TIL-60', 250, 25, 'st-tile', 'u-srinivas', 7, 0, '', 'o-pinnacle')
  req('05-CPV-25', 260, 34, 'st-plumb', 'u-srinivas', 3, 0, '', 'o-volta')

  // ── The rest of the fortnight since the move from RealX: material for the work engineers had in hand ──
  const unitById = new Map(units.map((u) => [u.id, u]))
  const asked = new Set(storeRequests.map((r) => `${r.unitId}|${r.stageId}`))
  const TAKER: Record<ID, string> = { 'o-balaji': 'Venkat Naidu', 'o-pinnacle': 'Dinesh Kulkarni', 'o-volta': 'Mohan Das', 'o-aquaseal': 'Gopal Rathod' }
  const NINE_DAYS = 9 * 86_400_000
  const recent = input.unitStages.filter((us) =>
    stageOf[us.stageId]?.by === 'contractor' && !asked.has(`${us.unitId}|${us.stageId}`) &&
    (['in_progress', 'qc', 'rework'].includes(us.status) || (us.status === 'approved' && us.approvedAt && Date.now() - Date.parse(us.approvedAt) < NINE_DAYS)))
  let made = 0
  let reworkStages = 0
  for (const us of recent) {
    // Villas QC sent back always draw some: the rework material is what the PM wants to see
    const rework = us.status === 'rework' && reworkStages < 10
    if (!rework && (made >= 48 || hash(us.id) > 0.3)) continue
    if (rework) reworkStages++
    const u = unitById.get(us.unitId)!
    const st = stageOf[us.stageId]
    for (const it of boq.filter((b) => b.stageIds?.includes(us.stageId))) {
      const share = round((it.perUnit![u.typology] ?? 0) / it.stageIds!.length, it.unit)
      if (share <= 0) continue
      // Mostly last week, so this week's issue rate (and the store's days of cover) stays as it was
      const hoursAgo = 100 + Math.round(hash(us.id + it.id) * 115)
      req(it.code, share, Number(u.code), us.stageId, u.engineerId, hoursAgo, share, TAKER[st.contractorId ?? ''] ?? 'Site', st.contractorId ?? '')
      made++
    }
  }

  // ── What engineers have told the store about that material: used, rework, wasted, back to store ──
  const { materialUses, materialReturns, useCounter, retCounter } = seedUses(issueNotes, boq, units, stages, input.unitStages)

  // ── Indents to the project manager, orders, receipts ──
  const indents: Indent[] = [
    { id: 'ind-610', code: 'IND-610', projectId: MEADOWS, itemId: item('01-STL-12').id, qty: 18, raisedById: 'u-naresh', raisedAt: H(50), neededBy: D(2), reason: 'Open requests for 7.2 MT against 1.8 MT in stock. Slabs on villas 171, 172 and 214 are held.', status: 'ordered', poId: 'spo-1213' },
    { id: 'ind-611', code: 'IND-611', projectId: MEADOWS, itemId: item('02-RMC-25').id, qty: 240, raisedById: 'u-naresh', raisedAt: H(28), neededBy: D(3), reason: 'Slab pours for villas 120, 164, 165 and Phase 2 first slabs this fortnight.', status: 'pending' },
    { id: 'ind-612', code: 'IND-612', projectId: MEADOWS, itemId: item('04-TIL-60').id, qty: 2600, raisedById: 'u-naresh', raisedAt: H(6), neededBy: D(10), reason: 'Phase 1 flooring: 12 villas in the next three weeks.', status: 'pending' },
    { id: 'ind-605', code: 'IND-605', projectId: MEADOWS, itemId: item('02-CEM-53').id, qty: 6000, raisedById: 'u-naresh', raisedAt: H(160), neededBy: D(-2), reason: 'Plaster and block work across roads 6 to 9.', status: 'ordered', poId: 'spo-1209' },
    { id: 'ind-606', code: 'IND-606', projectId: MEADOWS, itemId: item('03-SND-PL').id, qty: 300, raisedById: 'u-naresh', raisedAt: H(150), neededBy: D(-1), reason: 'Internal plaster, roads 5 to 8.', status: 'ordered', poId: 'spo-1210' },
  ]

  const storePOs: StorePO[] = [
    { id: 'spo-1209', code: 'PO-1209', projectId: MEADOWS, vendorId: 'v-krishna', lines: [{ itemId: item('02-CEM-53').id, qty: 6000, rate: 382 }], indentIds: ['ind-605'], createdById: 'u-vikram', createdAt: H(140), deliveryBy: D(-2), status: 'part_received', decidedById: 'u-arvind', decidedAt: H(130) },
    { id: 'spo-1210', code: 'PO-1210', projectId: MEADOWS, vendorId: 'v-godavari', lines: [{ itemId: item('03-SND-PL').id, qty: 300, rate: 2_340 }], indentIds: ['ind-606'], createdById: 'u-vikram', createdAt: H(140), deliveryBy: D(-1), status: 'received', decidedById: 'u-arvind', decidedAt: H(128) },
    { id: 'spo-1213', code: 'PO-1213', projectId: MEADOWS, vendorId: 'v-deccansteel', lines: [{ itemId: item('01-STL-12').id, qty: 18, rate: 63_400 }], indentIds: ['ind-610'], createdById: 'u-vikram', createdAt: H(26), deliveryBy: D(2), status: 'pending', approvalId: 'a-spo-1213' },
  ]
  const grns: GoodsReceipt[] = [
    { id: 'grn-4410', code: 'GRN-4410', projectId: MEADOWS, poId: 'spo-1209', lines: [{ itemId: item('02-CEM-53').id, received: 2400, accepted: 2400 }], challan: 'KCA/7781', vehicle: 'TS 07 UB 4412', receivedById: 'u-naresh', at: H(70) },
    { id: 'grn-4411', code: 'GRN-4411', projectId: MEADOWS, poId: 'spo-1210', lines: [{ itemId: item('03-SND-PL').id, received: 160, accepted: 160 }], challan: 'GA/2290', vehicle: 'TS 08 HK 9021', receivedById: 'u-naresh', at: H(60) },
    { id: 'grn-4412', code: 'GRN-4412', projectId: MEADOWS, poId: 'spo-1209', lines: [{ itemId: item('02-CEM-53').id, received: 1800, accepted: 1760 }], challan: 'KCA/7802', vehicle: 'TS 07 UB 4412', note: '40 bags set hard, sent back', receivedById: 'u-naresh', at: H(30) },
    { id: 'grn-4413', code: 'GRN-4413', projectId: MEADOWS, poId: 'spo-1210', lines: [{ itemId: item('03-SND-PL').id, received: 140, accepted: 140 }], challan: 'GA/2311', vehicle: 'TS 08 HK 9021', receivedById: 'u-naresh', at: H(10) },
  ]
  // RealX totals are what happened before Orbit: take Orbit's receipts and issues back out, so stock lands where it is today
  for (const g of grns) for (const l of g.lines) {
    const it = boq.find((b) => b.id === l.itemId)!
    it.carried.received = round(it.carried.received - l.accepted, it.unit)
  }
  for (const n of issueNotes) {
    const it = boq.find((b) => b.id === n.itemId)!
    it.carried.issued = round(it.carried.issued - n.qty, it.unit)
    const by = it.carried.byContractor
    if (by && n.contractorId && by[n.contractorId] !== undefined) by[n.contractorId] = round(by[n.contractorId] - n.qty, it.unit)
  }
  // Leftovers checked back in are in today's stock too
  for (const r of materialReturns) {
    if (r.status !== 'received') continue
    const it = boq.find((b) => b.id === r.itemId)!
    it.carried.received = round(it.carried.received - (r.receivedQty ?? 0), it.unit)
  }
  // Every RealX order had been delivered by the time Orbit took over
  for (const it of boq) it.carried.ordered = it.carried.received

  const approvals: Approval[] = [
    {
      id: 'a-spo-1213', code: 'APPR-690', type: 'purchase_order', title: 'Approve 12 mm steel order',
      summary: '18 MT of TMT steel, 12 mm, from Deccan Steel Traders for Palm Meadows. Rate is ₹2,200 a tonne over the BOQ rate. Slabs on three villas are waiting.',
      projectId: MEADOWS, requestedById: 'u-vikram', approverId: 'u-arvind', amount: 18 * 63_400, storePoId: 'spo-1213',
      status: 'pending', due: D(0), priority: 'high',
      details: [{ label: 'Order', value: 'PO-1213' }, { label: 'Supplier', value: 'Deccan Steel Traders' }, { label: 'Delivery', value: 'In 2 days' }, { label: 'BOQ left after this', value: 'Checked, within BOQ' }],
      priceCheck: { lastRate: 61_200, rate: 63_400, unit: 'MT', quotes: 3 },
      related: [], createdAt: H(26),
    },
  ]

  return {
    boq,
    storeRequests,
    issueNotes,
    indents,
    storePOs,
    grns,
    materialUses,
    materialReturns,
    approvals,
    realxImports: [{ projectId: MEADOWS, at: H(24 * 9), byId: 'u-naresh', file: 'RealX_PalmMeadows_StockLedger.csv', rows: boq.length }],
    counters: { MRQ: mrq, MIN: min, IND: 612, SPO: 1213, GRN: 4413, REC: 31, USE: useCounter, RET: retCounter },
  }
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10_000) / 10_000
}

/** Rounding a site engineer would write down: tonnes to two places, cubic metres to one, the rest whole */
const siteRound = (n: number, unit: string) => (unit === 'MT' ? Math.round(n * 100) / 100 : Math.round(n))

/** Where a contractor's waste runs over what the contract allows: the dashboard should show these */
const HEAVY_WASTE: Record<string, number> = { 'o-pinnacle|03-SND-PL': 2.1, 'o-pinnacle|04-TIL-60': 1.8, 'o-pinnacle|02-CEM-53': 1.6, 'o-aquaseal|04-WPC-01': 2.2 }

/**
 * Use reports for the material issued since the move from RealX. Finished work is
 * accounted for in full, with leftovers sent back; rework draws extra; work in hand
 * is part accounted. A few finished villas are left for the engineer to account for.
 */
function seedUses(notes: IssueNote[], boq: BOQItem[], units: Unit[], stages: StageDef[], unitStages: UnitStage[]) {
  const idx = Object.fromEntries(stages.map((s, i) => [s.id, i])) as Record<string, number>
  const unitById = new Map(units.map((u) => [u.id, u]))
  const live = new Map(unitStages.map((u) => [`${u.unitId}|${u.stageId}`, u]))
  const materialUses: MaterialUse[] = []
  const materialReturns: MaterialReturn[] = []
  let use = 2100
  let ret = 640
  for (const n of [...notes].reverse()) {
    const u = unitById.get(n.unitId ?? '')
    const it = boq.find((b) => b.id === n.itemId)!
    if (!u || !n.stageId) continue
    const h = hash(n.id)
    const done = idx[n.stageId] < u.doneThrough
    const us = live.get(`${u.id}|${n.stageId}`)
    const status = done ? 'approved' : us?.status
    // Some finished work not yet accounted for: the engineer's to-do
    if (done && h < 0.16) continue
    if (status === 'in_progress' && h < 0.7) continue
    if (status === 'qc' && h < 0.45) continue
    if (!status || status === 'waiting') continue
    const allow = (it.wastagePct ?? 3) / 100
    const heavy = HEAVY_WASTE[`${n.contractorId}|${it.code}`] ?? (0.45 + hash(n.id + 'w') * 0.6)
    const q = n.qty
    let wasted = siteRound(q * allow * heavy, it.unit)
    let rework = 0
    let returned = 0
    let used: number
    let reworkInspectionId: ID | undefined
    if (status === 'approved') {
      returned = h > 0.55 ? siteRound(q * (0.01 + hash(n.id + 'r') * 0.035), it.unit) : 0
      used = siteRound(q - wasted - returned, it.unit)
    } else if (status === 'rework') {
      rework = siteRound(q * (0.04 + hash(n.id + 'k') * 0.05), it.unit)
      used = siteRound(q * 0.84, it.unit)
      reworkInspectionId = us?.inspectionIds[0]
    } else {
      // Work in hand: part of it in, the rest still at the villa
      used = siteRound(q * (status === 'qc' ? 0.9 : 0.5), it.unit)
      wasted = siteRound(wasted * (status === 'qc' ? 0.8 : 0.4), it.unit)
    }
    if (used + rework + wasted + returned <= 0) continue
    const at = new Date((Date.parse(n.at) * 2 + Date.now()) / 3).toISOString()
    const m: MaterialUse = {
      id: `use-${++use}`, code: `USE-${use}`, projectId: MEADOWS, itemId: it.id, unitId: u.id, stageId: n.stageId, engineerId: u.engineerId,
      used, rework, wasted, returned, moved: 0, reworkInspectionId, at,
      note: rework ? 'Hacked and redone after QC' : wasted > q * allow * 1.4 ? 'Spillage while shifting, and offcuts' : undefined,
    }
    if (returned > 0) {
      const recent = Date.now() - Date.parse(at) < 52 * 3_600_000
      const shortBy = hash(n.id + 's') < 0.08 ? siteRound(returned * 0.3, it.unit) : 0
      const r: MaterialReturn = {
        id: `ret-${++ret}`, code: `RET-${ret}`, projectId: MEADOWS, itemId: it.id, unitId: u.id, engineerId: u.engineerId, qty: returned, at,
        status: recent ? 'pending' : 'received',
        ...(recent ? {} : { receivedQty: siteRound(returned - shortBy, it.unit), receivedById: 'u-naresh', receivedAt: new Date(Date.parse(at) + 5 * 3_600_000).toISOString() }),
      }
      materialReturns.push(r)
      m.returnId = r.id
    }
    materialUses.push(m)
  }
  materialUses.sort((a, b) => b.at.localeCompare(a.at))
  materialReturns.sort((a, b) => b.at.localeCompare(a.at))
  // The latest two are still on their way: the store has something to check in
  materialReturns.slice(0, 2).forEach((r, i) => {
    Object.assign(r, {
      status: 'pending',
      at: H(6 + i * 14),
      receivedQty: undefined,
      receivedById: undefined,
      receivedAt: undefined,
      reason:
        i === 0
          ? 'Excess material left after slab pour completion — returning unused stock to site warehouse'
          : 'Surplus bags from completed plastering task — dry and sealed for store check-in',
    })
    const u = materialUses.find((x) => x.returnId === r.id)
    if (u) u.at = r.at
  })
  materialUses.sort((a, b) => b.at.localeCompare(a.at))
  return { materialUses, materialReturns, useCounter: use, retCounter: ret }
}

/** Last month's reconciliation with the structure contractor, already sent to billing */
export function seedReconciliations(db: DB): Reconciliation[] {
  const lines = reconcile(db, MEADOWS, 'o-balaji').map((l) => {
    const k = 0.86
    const over = l.over * 0.7
    const r = (n: number) => (n % 1 ? Math.round(n * 100) / 100 : Math.round(n))
    return { ...l, issued: r(l.issued * k), due: r(l.due * k), inHand: r(l.inHand * 0.8), over: r(over), recovered: 0, recoverQty: r(over), recovery: Math.round(r(over) * l.rate), units: Math.round(l.units * k) }
  })
  return [{
    id: 'rec-31', code: 'REC-31', projectId: MEADOWS, contractorId: 'o-balaji', asOf: D(-31), preparedById: 'u-naresh', preparedAt: H(24 * 31), lines, status: 'to_billing',
    history: [
      { at: H(24 * 31), byId: 'u-naresh', text: 'Made the reconciliation' },
      { at: H(24 * 30), byId: 'u-naresh', text: 'Shared with the contractor' },
      { at: H(24 * 28), byId: 'u-naresh', text: 'Contractor agreed' },
      { at: H(24 * 27), byId: 'u-vikram', text: 'Sent the recovery to billing' },
    ],
  }]
}
