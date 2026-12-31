import type { Headcount, ID, StageDef, Unit, UnitStage } from '@/types'
import { D, H } from '../../../src/data/clock'
import { MEADOWS } from './build'

/** The gangs each contractor sends, in the order engineers count them at the gate */
export const CONTRACTOR_TEAMS: Record<ID, string[]> = {
  'o-balaji': ['Masons', 'Bar benders', 'Carpenters', 'Helpers'],
  'o-pinnacle': ['Masons', 'Plasterers', 'Tilers', 'Painters', 'Helpers'],
  'o-volta': ['Electricians', 'Plumbers', 'Helpers'],
  'o-aquaseal': ['Applicators', 'Helpers'],
  'o-greenscape': ['Road gang', 'Gardeners', 'Helpers'],
  'o-flowline': ['Plumbers', 'Helpers'],
}
export const DEFAULT_TEAMS = ['Skilled', 'Helpers']

export const teamsOf = (contractorId: ID) => CONTRACTOR_TEAMS[contractorId] ?? DEFAULT_TEAMS

/** Workers a gang needs per live unit, roughly, by team */
const PER_UNIT: Record<string, number> = {
  Masons: 0.7, 'Bar benders': 0.5, Carpenters: 0.6, Helpers: 1.1, Plasterers: 0.8, Tilers: 0.4, Painters: 0.5,
  Electricians: 0.5, Plumbers: 0.5, Applicators: 0.6, 'Road gang': 4, Gardeners: 2, Skilled: 0.6,
}

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

const isSunday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0

/**
 * Two weeks of morning counts for each Palm Meadows engineer, sized to the work they
 * have in hand. Today's count is missing for the demo engineer and one other, so the
 * engineer is asked for it and the project manager sees who has not counted.
 */
export function seedHeadcounts(input: { units: Unit[]; stages: StageDef[]; unitStages: UnitStage[] }): Headcount[] {
  const stageById = new Map(input.stages.map((s) => [s.id, s]))
  const engOf = new Map(input.units.map((u) => [u.id, u.engineerId]))
  // Live units per engineer per contractor
  const live = new Map<ID, Map<ID, number>>()
  for (const us of input.unitStages) {
    if (!['in_progress', 'qc', 'rework', 'check_before'].includes(us.status)) continue
    const c = stageById.get(us.stageId)?.contractorId
    const e = engOf.get(us.unitId)
    if (!c || !e) continue
    if (!live.has(e)) live.set(e, new Map())
    live.get(e)!.set(c, (live.get(e)!.get(c) ?? 0) + 1)
  }
  // Mahesh also has the road work on his plan
  live.get('u-mahesh')?.set('o-greenscape', 1)

  const out: Headcount[] = []
  const skipToday = new Set(['u-mahesh', 'u-saiteja'])
  for (const [engineerId, byContractor] of live) {
    for (let back = 13; back >= 0; back--) {
      const date = D(-back)
      if (isSunday(date) || (back === 0 && skipToday.has(engineerId))) continue
      const contractors = [...byContractor.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([contractorId, n]) => ({
          contractorId,
          teams: teamsOf(contractorId).map((team) => {
            const swing = 0.8 + hash(`${engineerId}${contractorId}${team}${date}`) * 0.4
            return { team, count: Math.max(1, Math.round(Math.min(n, 14) * (PER_UNIT[team] ?? 0.6) * swing)) }
          }),
        }))
      out.push({
        id: `hc-${engineerId}-${date}`, projectId: MEADOWS, engineerId, date, contractors,
        at: back === 0 ? H(9) : `${date}T09:${String(5 + Math.floor(hash(engineerId + date) * 40)).padStart(2, '0')}:00+05:30`,
      })
    }
  }
  return out
}
