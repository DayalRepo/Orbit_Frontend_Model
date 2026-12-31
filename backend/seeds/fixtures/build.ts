import type { ID, Inspection, Observation, PlanLine, StageDef, Unit, UnitStage, UnitStageStatus, WeekPlan, Zone } from '@/types'
import { addDays, D, H, todayIST } from '../../../src/data/clock'
import { stageStock } from './stock'

/**
 * Palm Meadows: 400 G+2 villas on 20 roads. Every villa walks the same sequence of work,
 * QC inspects each stage, and each site engineer posts a plan for the week on Monday.
 * Villa numbers and lines in Mahesh's plan come from a real Monday post on a site WhatsApp group.
 */

export const MEADOWS = 'p-meadows'

const STRUCTURE_BEFORE = ['Bars and spacing match the bar bending schedule', 'Shuttering level, props firm', 'Plumbing and electrical sleeves in place', 'Cover blocks placed']
const STRUCTURE_AFTER = ['Thickness and level checked', 'No honeycombing or cracks', 'Curing going on for 7 days', 'Cube samples taken and labelled']

export const VILLA_SEQUENCE: StageDef[] = [
  { id: 'st-setout', name: 'Setting out', short: 'SO', group: 'Foundation', by: 'survey', checklist: ['Grid lines match the approved site plan', 'Villa corners checked with total station', 'Setbacks from the plot boundary correct', 'Level benchmark marked and protected'] },
  { id: 'st-exc', name: 'Excavation', short: 'EX', group: 'Foundation', by: 'contractor', contractorId: 'o-balaji', checklist: ['Depth matches the foundation drawing', 'Bottom levelled and rammed', 'Sides safe, no loose soil', 'Water pumped out'] },
  { id: 'st-pcc', name: 'Footing PCC', short: 'PC', group: 'Foundation', by: 'contractor', contractorId: 'o-balaji', checklist: ['PCC 100 mm thick', 'Mix 1:4:8 as specified', 'Top level checked', 'Cured for 3 days'] },
  { id: 'st-ftg', name: 'Footings and columns to plinth', short: 'FT', group: 'Foundation', by: 'contractor', contractorId: 'o-balaji', checkBefore: true, beforeChecklist: ['Bar size and spacing as per drawing', 'Cover blocks 50 mm', 'Shuttering firm and in line', 'Column starters in the right place'], checklist: ['No honeycombing', 'Columns within 10 mm of grid', 'Curing going on', 'Cube samples taken'] },
  { id: 'st-plinth', name: 'Plinth beam and PCC', short: 'PL', group: 'Foundation', by: 'contractor', contractorId: 'o-balaji', checklist: ['Plinth beam level checked', 'Anti-termite treatment done', 'Filling compacted in layers', 'Plinth PCC laid and level'] },
  { id: 'st-s1', name: '1st slab', short: 'S1', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-s2', name: '2nd slab', short: 'S2', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-s3', name: '3rd slab', short: 'S3', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-stair', name: 'Staircase concrete', short: 'SC', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checklist: ['Risers and treads all the same size', 'Waist slab thickness correct', 'Edges straight, no honeycombing'] },
  { id: 'st-block', name: 'Block work', short: 'BW', group: 'Walls and services', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Blocks wetted, joints 10 to 12 mm', 'Walls plumb and in line', 'Lintels and sills at the right level', 'Openings match the drawing'] },
  { id: 'st-elec', name: 'Electrical conduits', short: 'EC', group: 'Walls and services', by: 'contractor', contractorId: 'o-volta', checklist: ['Routes match the electrical layout', 'Boxes at the right height', 'Pipes fixed, joints sealed', 'Draw wires in place'] },
  { id: 'st-plumb', name: 'Plumbing lines', short: 'PB', group: 'Walls and services', by: 'contractor', contractorId: 'o-volta', checklist: ['Pressure test held for 2 hours', 'Drain slopes correct', 'Sleeves sealed', 'Points at the right height'] },
  { id: 'st-plint', name: 'Internal plaster', short: 'IP', group: 'Walls and services', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['12 mm thick, even', 'Walls plumb, corners straight', 'No hollow sound', 'Cured for 7 days'] },
  { id: 'st-plext', name: 'External plaster', short: 'XP', group: 'Walls and services', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['18 to 20 mm in two coats', 'Drip moulds and grooves in line', 'No cracks', 'Cured for 7 days'] },
  { id: 'st-wp', name: 'Waterproofing', short: 'WP', group: 'Finishes', by: 'contractor', contractorId: 'o-aquaseal', checklist: ['Toilets ponded for 48 hours, no leaks', 'Terrace slopes to the drains', 'Coating turns up the wall 300 mm'] },
  { id: 'st-screed', name: 'Floor screed', short: 'SD', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Level checked with water level', 'Thickness as per drawing', 'No cracks or hollow spots'] },
  { id: 'st-putty', name: 'Putty', short: 'PT', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Two coats, sanded smooth', 'No waves under side light', 'Corners sharp'] },
  { id: 'st-primer', name: 'Internal primer', short: 'PR', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Putty fully dry before primer', 'One even coat', 'No patches or drips'] },
  { id: 'st-tile', name: 'Flooring and tiles', short: 'FL', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Tiles level, joints even', 'No hollow tiles', 'Wet areas slope to drains', 'Skirting fixed'] },
  { id: 'st-doors', name: 'Doors and windows', short: 'DW', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Frames plumb and fixed', 'Shutters open and close freely', 'Glass and hardware fixed, no scratches'] },
  { id: 'st-paint', name: 'Final paint', short: 'FP', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['Two coats, even colour', 'No patches or drips', 'Clean edges at switches and frames'] },
  { id: 'st-hand', name: 'Handover check', short: 'HO', group: 'Finishes', by: 'contractor', contractorId: 'o-pinnacle', checklist: ['All earlier faults closed', 'Water, power and drains working', 'Villa clean, keys and manuals ready'] },
]

const IDX = Object.fromEntries(VILLA_SEQUENCE.map((s, i) => [s.id, i])) as Record<string, number>

/** Faults QC typically writes up, by stage */
const FAULTS: Record<string, string[]> = {
  'st-setout': ['Grid line B is 30 mm off', 'Benchmark peg disturbed, re-mark'],
  'st-exc': ['Pit F4 is 150 mm short of depth', 'Loose soil at the bottom of F2'],
  'st-pcc': ['PCC not level, 25 mm difference', 'Curing not done on day 2'],
  'st-ftg': ['Cover blocks missing at footing F3', 'Column C5 starter bars out of line', 'Honeycombing at column C2 base'],
  'st-plinth': ['Anti-termite certificate missing', 'Plinth filling not compacted near the rear wall'],
  'st-s1': ['Bar spacing over 150 mm at the slab edge', 'Shuttering joints open, slurry leaking', 'Honeycombing at beam B4 bottom'],
  'st-s2': ['Bar spacing over 150 mm at the slab edge', 'Props not on base plates', 'Honeycombing at beam B2 bottom', 'Electrical sleeve missing in the master bedroom'],
  'st-s3': ['Terrace slope not formed', 'Cover blocks missing near the staircase opening', 'Cracks on the slab top near the duct'],
  'st-stair': ['Risers differ by 15 mm', 'Waist slab 20 mm thin at the landing'],
  'st-block': ['Wall out of plumb by 12 mm at the kitchen', 'Mortar joints thicker than 15 mm', 'Lintel 40 mm low at the bedroom window'],
  'st-elec': ['Box at 1.2 m, drawing says 1.35 m', 'Conduit not fixed above the main door'],
  'st-plumb': ['Pressure dropped during the test', 'Drain slope too flat in the utility'],
  'st-plint': ['Hollow sound on the living room wall', 'Cracks at the window corners', 'Corner not straight at the staircase'],
  'st-plext': ['Cracks below the first floor sill', 'Drip mould broken on the north side'],
  'st-wp': ['Water seen below the second floor toilet', 'Coating stops short of the wall'],
  'st-screed': ['Level differs by 10 mm in the hall', 'Hollow patch near the kitchen door'],
  'st-putty': ['Waves under side light in the master bedroom', 'Corners rounded in the living room'],
  'st-primer': ['Patches on the staircase wall', 'Primer over damp putty in the toilet passage'],
  'st-tile': ['Hollow tiles in the kitchen', 'Water stands in the first floor toilet', 'Skirting joints do not match the floor'],
  'st-doors': ['Main door rubs at the floor', 'Window glass scratched in bedroom 2'],
  'st-paint': ['Drips on the staircase wall', 'Shade differs on the balcony wall'],
  'st-hand': ['Kitchen tap leaks', 'Two earlier faults still open'],
}

const WAITING_FOR: Record<string, string> = {
  'st-ftg': 'Steel, 12 mm bars', 'st-s1': 'Steel, 12 mm bars', 'st-s2': 'Steel, 10 mm bars', 'st-s3': 'Ready mix slot',
  'st-block': 'Blocks, 6 inch', 'st-plint': 'Plaster sand', 'st-plext': 'Plaster sand', 'st-tile': 'Floor tiles, 600 x 600',
  'st-doors': 'Door frames', 'st-putty': 'Putty bags', 'st-primer': 'Primer drums',
}

/** Engineers, each with their run of villas and how far along those villas are */
const ENGINEERS: { id: ID; from: number; to: number; min: number; max: number }[] = [
  { id: 'u-srinivas', from: 1, to: 100, min: 12, max: 22 },
  { id: 'u-mahesh', from: 101, to: 180, min: 3, max: 18 },
  { id: 'u-ajay', from: 181, to: 260, min: 2, max: 9 },
  { id: 'u-praveen', from: 261, to: 330, min: 1, max: 6 },
  { id: 'u-saiteja', from: 331, to: 400, min: 0, max: 3 },
]

const QC = ['u-anitha', 'u-rajesh']

/** Small seeded random, so the demo looks the same every time */
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Monday of the week `date` is in */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

interface Override {
  done: number
  status?: UnitStageStatus
  waitingFor?: string
  change?: string
  /** Hours ago the last stage was approved, so it lands in this week's results */
  approvedHoursAgo?: number
  observations?: { text: string; severity: 'minor' | 'major'; fixByOffset: number; fixed?: boolean }[]
  round?: number
}

/** Mahesh's villas, matched to his Monday post */
const MAHESH: Record<number, Override> = {
  105: { done: IDX['st-primer'], status: 'in_progress' },
  106: { done: IDX['st-primer'], status: 'qc' },
  109: { done: IDX['st-screed'] + 1, approvedHoursAgo: 30 },
  112: { done: IDX['st-putty'], status: 'qc' },
  120: { done: IDX['st-s2'], status: 'in_progress' },
  124: { done: IDX['st-plint'], status: 'in_progress', change: 'Buyer asked to turn this 3BHK into a 4BHK' },
  126: { done: IDX['st-stair'] + 1, approvedHoursAgo: 20 },
  130: { done: IDX['st-s1'], status: 'in_progress' },
  134: { done: IDX['st-plext'], status: 'in_progress' },
  138: { done: IDX['st-wp'], status: 'qc', round: 2, observations: [{ text: 'Water seen below the second floor toilet', severity: 'minor', fixByOffset: 0, fixed: true }] },
  146: { done: IDX['st-plint'], status: 'qc' },
  148: { done: IDX['st-plint'], status: 'in_progress' },
  155: { done: IDX['st-plint'], status: 'rework', observations: [{ text: 'Hollow sound on the living room wall', severity: 'minor', fixByOffset: -1 }] },
  162: { done: IDX['st-block'], status: 'rework', observations: [{ text: 'Wall out of plumb by 12 mm at the kitchen', severity: 'major', fixByOffset: 4 }, { text: 'Lintel 40 mm low at the bedroom window', severity: 'minor', fixByOffset: 1 }] },
  163: { done: IDX['st-block'], status: 'in_progress' },
  164: { done: IDX['st-s3'], status: 'check_before' },
  165: { done: IDX['st-s2'], status: 'in_progress' },
  171: { done: IDX['st-s1'], status: 'waiting', waitingFor: 'Steel, 12 mm bars' },
  172: { done: IDX['st-s1'], status: 'waiting', waitingFor: 'Steel, 12 mm bars' },
  177: { done: IDX['st-plinth'], status: 'in_progress' },
  178: { done: IDX['st-plinth'], status: 'qc' },
}

/** Mahesh's Monday post, in his order. Unit lines name a villa and a stage; the rest is road work. */
const MAHESH_PLAN: ({ villa: number; stage: string } | { text: string; road: number; done?: boolean })[] = [
  { villa: 120, stage: 'st-s2' },
  { villa: 124, stage: 'st-plint' },
  { villa: 126, stage: 'st-stair' },
  { text: 'Balance MOM cladding and plantation work', road: 14, done: true },
  { villa: 105, stage: 'st-primer' },
  { villa: 106, stage: 'st-primer' },
  { text: 'Avenue plants work', road: 15 },
  { villa: 109, stage: 'st-screed' },
  { villa: 112, stage: 'st-putty' },
  { text: 'Pathway work starts', road: 17 },
  { villa: 146, stage: 'st-plint' },
  { villa: 148, stage: 'st-plint' },
  { villa: 171, stage: 'st-s1' },
  { villa: 172, stage: 'st-s1' },
  { villa: 177, stage: 'st-plinth' },
  { villa: 178, stage: 'st-plinth' },
  { villa: 155, stage: 'st-plint' },
  { villa: 165, stage: 'st-s2' },
  { villa: 162, stage: 'st-block' },
  { villa: 163, stage: 'st-block' },
  { villa: 164, stage: 'st-s3' },
  { villa: 130, stage: 'st-s1' },
  { villa: 134, stage: 'st-plext' },
  { villa: 138, stage: 'st-wp' },
]

export function seedBuild() {
  const rand = rng(20261111)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const stages = VILLA_SEQUENCE
  const zones: Zone[] = Array.from({ length: 20 }, (_, i) => ({ id: `z-mea-${i + 1}`, projectId: MEADOWS, name: `Road ${i + 1}`, kind: 'road' }))
  const units: Unit[] = []
  const unitStages: UnitStage[] = []
  const inspections: Inspection[] = []
  let rfi = 1000
  let ncr = 40
  let qcTurn = 0
  const today = todayIST()
  const monday = mondayOf(today)
  const hoursSinceMonday = Math.max(6, (Date.parse(`${today}T12:00:00+05:30`) - Date.parse(`${monday}T08:00:00+05:30`)) / 3_600_000)
  /** Stages approved this week, per engineer, so their plans have finished lines */
  const approvedThisWeek: Record<ID, { villa: number; stage: string }[]> = {}

  const inspector = () => QC[qcTurn++ % QC.length]
  const obs = (stageId: string, severity: 'minor' | 'major', fixBy: string, raisedAt: string, text?: string, status: Observation['status'] = 'open'): Observation => ({
    id: `ob-${rfi}-${Math.floor(rand() * 1e6)}`,
    text: text ?? pick(FAULTS[stageId] ?? ['Work not as per drawing']),
    severity,
    ncrCode: severity === 'major' ? `NCR-${String(++ncr).padStart(3, '0')}` : undefined,
    fixBy,
    status,
    raisedAt,
    ...(status === 'fixed' ? { fixedNote: 'Fixed and cleaned. Photo attached.', fixedAt: H(5) } : {}),
  })
  const photo = (villa: number, stage: StageDef, n: number) => ({ id: `ph-${villa}-${stage.id}-${n}`, name: `Villa ${villa} ${stage.name.toLowerCase()} ${n}.jpg`, size: 1_400_000 + n * 91_000, thumb: stageStock(stage.id, villa + n) })

  for (const eng of ENGINEERS) {
    approvedThisWeek[eng.id] = []
    for (let n = eng.from; n <= eng.to; n++) {
      const o = eng.id === 'u-mahesh' ? MAHESH[n] : undefined
      const road = Math.ceil(n / 20)
      const done = o?.done ?? Math.min(stages.length, eng.min + Math.floor(rand() * (eng.max - eng.min + 1)))
      const unit: Unit = {
        id: `un-${n}`, projectId: MEADOWS, zoneId: `z-mea-${road}`, code: String(n), name: `Villa ${n}`,
        typology: n % 5 === 0 ? '4BHK' : '3BHK', engineerId: eng.id, doneThrough: done, change: o?.change,
      }
      units.push(unit)

      // The last approved stage: some of them this week
      const lastHours = o?.approvedHoursAgo ?? (rand() < 0.3 ? Math.round(rand() * hoursSinceMonday) : 24 * (7 + Math.floor(rand() * 20)))
      if (done > 0 && (o?.approvedHoursAgo !== undefined || !o)) {
        const st = stages[done - 1]
        const at = H(lastHours)
        inspections.push({
          id: `in-${++rfi}`, code: `RFI-${rfi}`, projectId: MEADOWS, unitId: unit.id, stageId: st.id, unitStageId: `us-${n}-${st.id}`,
          kind: st.by === 'survey' ? 'survey' : 'after', status: 'approved', requestedById: eng.id, requestedAt: H(lastHours + 6),
          photos: [photo(n, st, 1)], inspectorId: inspector(), round: 1,
          checks: st.checklist.map((label) => ({ label, result: 'ok' as const })), observations: [], decidedAt: at,
        })
        unitStages.push({ id: `us-${n}-${st.id}`, projectId: MEADOWS, unitId: unit.id, stageId: st.id, status: 'approved', approvedAt: at, photos: [], inspectionIds: [`in-${rfi}`] })
        if (lastHours <= hoursSinceMonday) approvedThisWeek[eng.id].push({ villa: n, stage: st.id })
      }
      if (done >= stages.length) continue

      // The stage in hand now
      const st = stages[done]
      let status: UnitStageStatus | undefined = o ? o.status : undefined
      if (!o) {
        const r = rand()
        status = r < 0.42 ? 'in_progress' : r < 0.55 ? 'qc' : r < 0.63 ? 'rework' : r < 0.68 ? (st.checkBefore ? 'check_before' : 'in_progress') : r < 0.73 && WAITING_FOR[st.id] ? 'waiting' : undefined
        if (st.by === 'survey' && status === 'in_progress') status = 'survey'
      }
      if (!status) continue

      const usId = `us-${n}-${st.id}`
      const us: UnitStage = {
        id: usId, projectId: MEADOWS, unitId: unit.id, stageId: st.id, status,
        waitingFor: status === 'waiting' ? o?.waitingFor ?? WAITING_FOR[st.id] : undefined,
        startedAt: status === 'waiting' || status === 'survey' ? undefined : H(30 + Math.round(rand() * 120)),
        photos: [], inspectionIds: [],
      }
      unitStages.push(us)

      if (status === 'qc' || status === 'check_before' || status === 'rework') {
        const kind = status === 'check_before' ? 'before' : st.by === 'survey' ? 'survey' : 'after'
        const askedHours = Math.round(1 + rand() * 46)
        const decided = H(askedHours + 30)
        const list = kind === 'before' ? st.beforeChecklist ?? [] : st.checklist
        const id = `in-${++rfi}`
        let observations: Observation[] = []
        if (status === 'rework') {
          observations = o?.observations
            ? o.observations.map((x) => obs(st.id, x.severity, D(x.fixByOffset), decided, x.text, x.fixed ? 'fixed' : 'open'))
            : Array.from({ length: rand() < 0.35 ? 2 : 1 }, () => {
                const major = rand() < 0.18
                return obs(st.id, major ? 'major' : 'minor', D(Math.round(rand() * 8) - 3), decided)
              })
        } else if (o?.observations) {
          observations = o.observations.map((x) => obs(st.id, x.severity, D(x.fixByOffset), decided, x.text, x.fixed ? 'fixed' : 'open'))
        }
        const faultyChecks = new Set(status === 'rework' ? [Math.floor(rand() * list.length)] : [])
        inspections.push({
          id, code: `RFI-${rfi}`, projectId: MEADOWS, unitId: unit.id, stageId: st.id, unitStageId: usId,
          kind, status: status === 'rework' ? 'rework' : 'requested', requestedById: eng.id,
          requestedAt: status === 'rework' ? H(askedHours + 40) : H(askedHours),
          note: kind === 'before' ? 'Steel and shuttering ready. Pour planned for tomorrow morning.' : rand() < 0.5 ? 'Work done. Please inspect.' : undefined,
          photos: [photo(n, st, 1), photo(n, st, 2)], inspectorId: inspector(), round: o?.round ?? 1,
          checks: list.map((label, i) => ({ label, result: status === 'rework' ? (faultyChecks.has(i) ? 'fault' : 'ok') : undefined })),
          observations, decidedAt: status === 'rework' ? decided : undefined,
        })
        us.inspectionIds.push(id)
      }
    }
  }

  // Week plans: Mahesh's from his post, the rest from the work each engineer has in hand
  const unitIdOf = (villa: number) => `un-${villa}`
  const weekPlans: WeekPlan[] = []
  let line = 0
  weekPlans.push({
    id: 'wk-mahesh', projectId: MEADOWS, engineerId: 'u-mahesh', weekOf: monday, postedAt: `${monday}T08:40:00+05:30`,
    lines: MAHESH_PLAN.map((l): PlanLine => ('villa' in l
      ? { id: `pl-${++line}`, unitId: unitIdOf(l.villa), stageId: l.stage, waitingFor: MAHESH[l.villa]?.waitingFor }
      : { id: `pl-${++line}`, text: l.text, zoneId: `z-mea-${l.road}`, done: l.done })),
  })
  for (const eng of ENGINEERS) {
    if (eng.id === 'u-mahesh') continue
    const live = unitStages.filter((u) => u.status !== 'approved' && units.find((x) => x.id === u.unitId)?.engineerId === eng.id)
    // A believable Monday list: a few already passed by QC, most still in hand
    const passed = approvedThisWeek[eng.id].slice(0, 4 + Math.floor(rand() * 5)).map((a) => ({ unitId: unitIdOf(a.villa), stageId: a.stage }))
    const inHand = live.filter(() => rand() < 0.6).slice(0, 18 - passed.length).map((u) => ({ unitId: u.unitId, stageId: u.stageId }))
    const chosen = [...passed, ...inHand].sort((a, b) => Number(a.unitId.slice(3)) - Number(b.unitId.slice(3)))
    weekPlans.push({
      id: `wk-${eng.id}`, projectId: MEADOWS, engineerId: eng.id, weekOf: monday, postedAt: `${monday}T09:${String(10 + Math.floor(rand() * 40)).padStart(2, '0')}:00+05:30`,
      lines: chosen.map((c) => ({ id: `pl-${++line}`, ...c })),
    })
  }

  return {
    sequences: { [MEADOWS]: stages } as Record<ID, StageDef[]>,
    zones,
    units,
    unitStages,
    inspections,
    weekPlans,
    counters: { RFI: rfi, NCR: ncr },
  }
}
