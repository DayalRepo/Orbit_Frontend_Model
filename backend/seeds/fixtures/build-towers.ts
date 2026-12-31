import type { ID, Inspection, Observation, PlanLine, StageDef, Unit, UnitStage, UnitStageStatus, WeekPlan, Zone } from '@/types'
import { D, H, todayIST } from '../../../src/data/clock'
import { mondayOf, VILLA_SEQUENCE } from './build'
import { stageStock } from './stock'

/**
 * Tower sites tracked the same way as villas, one floor of one tower at a time.
 * The structure climbs floor by floor, and walls, services and finishes follow a
 * few floors behind. QC checks steel before every pour and inspects each stage.
 * The numbers follow the Treasor and Skyrena stories told elsewhere in the seed.
 */

const STRUCTURE_BEFORE = ['Bars and spacing match the bar bending schedule', 'Shuttering level, props firm', 'Plumbing and electrical sleeves in place', 'Cover blocks placed']
const STRUCTURE_AFTER = ['Thickness and level checked', 'No honeycombing or cracks', 'Curing going on for 7 days', 'Cube samples taken and labelled']
const FROM_VILLA = ['st-block', 'st-elec', 'st-plumb', 'st-plint', 'st-wp', 'st-screed', 'st-putty', 'st-primer', 'st-tile', 'st-doors', 'st-paint', 'st-hand']

export const TOWER_SEQUENCE: StageDef[] = [
  {
    id: 'st-col', name: 'Columns and shear walls', short: 'CW', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checkBefore: true,
    beforeChecklist: ['Starter bars and laps as per drawing', 'Column shutters plumb and braced', 'Cover blocks 40 mm', 'Lift core walls in line'],
    checklist: ['Columns within 10 mm of grid', 'No honeycombing', 'Curing going on', 'Cube samples taken'],
  },
  { id: 'st-slab', name: 'Floor slab', short: 'SL', group: 'Structure', by: 'contractor', contractorId: 'o-balaji', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  ...FROM_VILLA.map((id) => {
    const s = VILLA_SEQUENCE.find((x) => x.id === id)!
    return id === 'st-hand' ? { ...s, checklist: ['All earlier faults closed', 'Water, power and drains working in every flat', 'Flats clean, keys and manuals ready'] } : s
  }),
]

const IDX = Object.fromEntries(TOWER_SEQUENCE.map((s, i) => [s.id, i])) as Record<string, number>

const FAULTS: Record<string, string[]> = {
  'st-col': ['Column C7 out of plumb by 12 mm', 'Honeycombing at the lift core corner'],
  'st-slab': ['Bar spacing over 150 mm near the balcony edge', 'Props not on base plates near grid 4', 'Electrical sleeve missing in flat 3'],
  'st-block': ['Wall out of plumb at the kitchen of flat 2', 'Lintel 40 mm low at the bedroom window'],
  'st-elec': ['Boxes at the wrong height in flat 5', 'Conduit not fixed in the corridor ceiling'],
  'st-plumb': ['Pressure dropped during the test in flat 4', 'Drain slope too flat in the utility'],
  'st-plint': ['Hollow sound on the living room wall of flat 1', 'Cracks at the window corners'],
  'st-wp': ['Balcony coating stops short of the wall', 'Water seen below the toilet of flat 6'],
  'st-screed': ['Level differs by 10 mm across the corridor'],
  'st-putty': ['Waves under side light in the corridor'],
  'st-tile': ['Hollow tiles in the kitchen of flat 3'],
}

interface TowerPlan {
  projectId: ID
  towerId: ID
  name: string
  letter: string
  floors: number
  /** The floor whose slab is being built now; above it only massing */
  level: number
  /** How many floors the finishes trail the slab by, and how fast they thin out */
  lag: number
  engineerId: ID
  qcId: ID
  flatsPerFloor: number
  /** Stories this tower tells: a stage held on given floors */
  holds?: { floors: [number, number]; stage: string; status: UnitStageStatus; waitingFor?: string }[]
  /** The working floor's state, when it matters to a story */
  top?: { status: UnitStageStatus; stage: string; waitingFor?: string }
  above?: { status: UnitStageStatus; stage: string; waitingFor?: string }
}

const TOWERS: TowerPlan[] = [
  {
    projectId: 'p-treasor', towerId: 'tw-treasor-a', name: 'Tower A', letter: 'A', floors: 29, level: 12, lag: 2.6, engineerId: 'u-ravi', qcId: 'u-farida', flatsPerFloor: 7,
    // Floor 12 pour card waits on approval; Floor 13 columns wait for the late steel
    top: { status: 'check_before', stage: 'st-slab' },
    above: { status: 'waiting', stage: 'st-col', waitingFor: 'Steel, 12 mm bars' },
  },
  {
    projectId: 'p-treasor', towerId: 'tw-treasor-b', name: 'Tower B', letter: 'B', floors: 29, level: 18, lag: 2.2, engineerId: 'u-suresh', qcId: 'u-farida', flatsPerFloor: 7,
    // Balcony waterproofing on Floors 8 to 12 waits for the design team's answer
    holds: [{ floors: [8, 12], stage: 'st-wp', status: 'waiting', waitingFor: 'Answer to Q-0192' }],
    top: { status: 'in_progress', stage: 'st-slab' },
  },
  {
    projectId: 'p-skyrena', towerId: 'tw-sky-1', name: 'Block 1', letter: '1', floors: 14, level: 15, lag: 1.1, engineerId: 'u-farhan', qcId: 'u-kiran', flatsPerFloor: 8,
    // Volta is short of fitters: plumbing and electrical hold the upper floors
    holds: [{ floors: [7, 14], stage: 'st-elec', status: 'in_progress' }],
  },
  {
    projectId: 'p-skyrena', towerId: 'tw-sky-2', name: 'Block 2', letter: '2', floors: 14, level: 15, lag: 1.3, engineerId: 'u-farhan', qcId: 'u-kiran', flatsPerFloor: 8,
    holds: [{ floors: [9, 14], stage: 'st-plumb', status: 'in_progress' }],
  },
]

function rng(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function seedTowers(start: { RFI: number; NCR: number }) {
  const rand = rng(20261112)
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)]
  const zones: Zone[] = []
  const units: Unit[] = []
  const unitStages: UnitStage[] = []
  const inspections: Inspection[] = []
  const weekPlans: WeekPlan[] = []
  let rfi = start.RFI
  let ncr = start.NCR
  let line = 0
  const today = todayIST()
  const monday = mondayOf(today)
  const n = TOWER_SEQUENCE.length

  const photo = (unit: Unit, stage: StageDef, k: number) => ({ id: `ph-${unit.id}-${stage.id}-${k}`, name: `${unit.name} ${stage.name.toLowerCase()} ${k}.jpg`, size: 1_300_000 + k * 87_000, thumb: stageStock(stage.id, (unit.floor ?? 0) + k) })

  for (const t of TOWERS) {
    const zoneId = `z-${t.towerId}`
    zones.push({ id: zoneId, projectId: t.projectId, name: t.name, kind: 'tower', towerId: t.towerId })
    const inHand: { unitId: ID; stageId: ID }[] = []

    for (let f = 1; f <= t.floors; f++) {
      // Below the working floor the frame is done; finishes trail by `lag` floors per stage
      let done: number
      if (f < t.level) {
        const behind = t.level - f
        done = Math.min(n, 2 + Math.max(0, Math.floor((behind - 1) / t.lag + (rand() - 0.5))))
      } else done = 0
      const hold = t.holds?.find((h) => f >= h.floors[0] && f <= h.floors[1])
      if (hold && done >= IDX[hold.stage]) done = IDX[hold.stage]

      const unit: Unit = {
        id: `un-${t.towerId}-${f}`, projectId: t.projectId, zoneId, code: `${t.letter}-${String(f).padStart(2, '0')}`, name: `${t.name} · Floor ${f}`,
        typology: `${t.flatsPerFloor} flats`, engineerId: t.engineerId, doneThrough: done, floor: f,
      }
      units.push(unit)

      // Last approved stage, with its inspection
      if (done > 0) {
        const st = TOWER_SEQUENCE[done - 1]
        const hrs = 24 * (2 + Math.floor(rand() * 18))
        const id = `in-${++rfi}`
        inspections.push({
          id, code: `RFI-${rfi}`, projectId: t.projectId, unitId: unit.id, stageId: st.id, unitStageId: `us-${unit.id}-${st.id}`,
          kind: 'after', status: 'approved', requestedById: t.engineerId, requestedAt: H(hrs + 5), photos: [photo(unit, st, 1)], inspectorId: t.qcId, round: 1,
          checks: st.checklist.map((label) => ({ label, result: 'ok' as const })), observations: [], decidedAt: H(hrs),
        })
        unitStages.push({ id: `us-${unit.id}-${st.id}`, projectId: t.projectId, unitId: unit.id, stageId: st.id, status: 'approved', approvedAt: H(hrs), photos: [], inspectionIds: [id] })
      }

      // The stage in hand: the stories first, then a believable mix
      const story = f === t.level ? t.top : f === t.level + 1 ? t.above : hold && done === IDX[hold.stage] ? hold : undefined
      let status: UnitStageStatus | undefined
      let stageId: string | undefined
      let waitingFor: string | undefined
      if (story) ({ status, stage: stageId, waitingFor } = story)
      else if (f === t.level) {
        status = 'in_progress'
        stageId = TOWER_SEQUENCE[done].id
      } else if (f < t.level && done < n) {
        const r = rand()
        status = r < 0.4 ? 'in_progress' : r < 0.56 ? 'qc' : r < 0.66 ? 'rework' : undefined
        stageId = TOWER_SEQUENCE[done].id
      }
      if (!status || !stageId) continue
      // A story can name a stage ahead of the record: line the record up with it
      if (IDX[stageId] > done) unit.doneThrough = done = IDX[stageId]
      const st = TOWER_SEQUENCE[done]
      const usId = `us-${unit.id}-${st.id}`
      const us: UnitStage = {
        id: usId, projectId: t.projectId, unitId: unit.id, stageId: st.id, status, waitingFor,
        startedAt: status === 'waiting' ? undefined : H(20 + Math.round(rand() * 90)), photos: [], inspectionIds: [],
      }
      unitStages.push(us)
      if (status !== 'waiting') inHand.push({ unitId: unit.id, stageId: st.id })

      if (status === 'qc' || status === 'check_before' || status === 'rework') {
        const kind = status === 'check_before' ? 'before' : 'after'
        const asked = Math.round(2 + rand() * 40)
        const decided = H(asked + 26)
        const list = kind === 'before' ? st.beforeChecklist ?? [] : st.checklist
        const id = `in-${++rfi}`
        const observations: Observation[] = []
        if (status === 'rework') {
          const major = rand() < 0.2
          observations.push({
            id: `ob-${rfi}`, text: pick(FAULTS[st.id] ?? ['Work not as per drawing']), severity: major ? 'major' : 'minor',
            ncrCode: major ? `NCR-${String(++ncr).padStart(3, '0')}` : undefined, fixBy: D(Math.round(rand() * 6) - 2), status: 'open', raisedAt: decided,
          })
        }
        inspections.push({
          id, code: `RFI-${rfi}`, projectId: t.projectId, unitId: unit.id, stageId: st.id, unitStageId: usId, kind,
          status: status === 'rework' ? 'rework' : 'requested', requestedById: t.engineerId, requestedAt: status === 'rework' ? H(asked + 36) : H(asked),
          note: kind === 'before' ? 'Steel and shuttering ready. Pour card sent for approval.' : undefined,
          photos: [photo(unit, st, 1), photo(unit, st, 2)], inspectorId: t.qcId, round: 1,
          checks: list.map((label, i) => ({ label, result: status === 'rework' ? (i === 0 ? 'fault' : 'ok') : undefined })),
          observations, decidedAt: status === 'rework' ? decided : undefined,
        })
        us.inspectionIds.push(id)
      }
    }

    // A Monday list per engineer and tower: the working floors first
    const lines: PlanLine[] = inHand
      .sort((a, b) => Number(b.unitId.split('-').pop()) - Number(a.unitId.split('-').pop()))
      .slice(0, 12)
      .map((c) => ({ id: `tpl-${++line}`, ...c }))
    const existing = weekPlans.find((w) => w.engineerId === t.engineerId && w.projectId === t.projectId)
    if (existing) existing.lines.push(...lines)
    else weekPlans.push({ id: `wk-${t.engineerId}`, projectId: t.projectId, engineerId: t.engineerId, weekOf: monday, postedAt: `${monday}T09:05:00+05:30`, lines })
  }

  const sequences: Record<ID, StageDef[]> = {}
  for (const t of TOWERS) sequences[t.projectId] = TOWER_SEQUENCE
  return { sequences, zones, units, unitStages, inspections, weekPlans, counters: { RFI: rfi, NCR: ncr } }
}
