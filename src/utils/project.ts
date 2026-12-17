import { todayIST } from '@/data/clock'
import type { Project, ProjectStatus, Tower } from '@/types'
import { daysBetween, fmtDate, inr } from './format'

/** Days the likely finish is behind the date promised to buyers. Negative means early. */
export function delayDays(p: Pick<Project, 'plan'>): number {
  return daysBetween(p.plan.plannedFinish, p.plan.likelyFinish)
}

/** On time up to the promised date, "may be late" for up to a month, then late */
export function statusFromPlan(p: Pick<Project, 'plan'>): ProjectStatus {
  const d = delayDays(p)
  if (d <= 0) return 'on_track'
  if (d <= 30) return 'at_risk'
  return 'delayed'
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** "18 days late", "On time", "2 days early" */
export function finishText(p: Pick<Project, 'plan'>): string {
  const d = delayDays(p)
  if (d > 0) return `${days(d)} late`
  if (d < 0) return `${days(-d)} early`
  return 'On time'
}

/** Short finish line for rows: "Finish 14 May 2028 · 18 days late" */
export function finishLine(p: Pick<Project, 'plan'>): string {
  return `Finish ${fmtDate(p.plan.likelyFinish)} · ${finishText(p)}`
}

/** Share of the time from start to promised finish that has passed */
export function timeUsedPct(p: Pick<Project, 'plan'>): number {
  const total = daysBetween(p.plan.start, p.plan.plannedFinish)
  const used = daysBetween(p.plan.start, todayIST())
  return Math.max(0, Math.min(100, Math.round((used / total) * 100)))
}

export interface MoneyView {
  budget: number
  spent: number
  committed: number
  /** Not yet spent or promised to anyone */
  free: number
  likelyCost: number
  /** Positive when the likely cost is above budget */
  overBy: number
  billsWaiting: number
  spentPct: number
  committedPct: number
}

export function moneyOf(p: Project): MoneyView | undefined {
  const m = p.money
  if (!m) return undefined
  return {
    ...m,
    free: Math.max(0, m.budget - m.spent - m.committed),
    overBy: m.likelyCost - m.budget,
    spentPct: Math.round((m.spent / m.budget) * 100),
    committedPct: Math.round((m.committed / m.budget) * 100),
  }
}

/** "₹3.20 crore over budget" / "₹1.80 crore under budget" */
export function budgetText(m: MoneyView): string {
  if (Math.abs(m.overBy) < 1_00_000) return 'On budget'
  return m.overBy > 0 ? `${inr(m.overBy)} over budget` : `${inr(-m.overBy)} under budget`
}

/** Floors built so far, read from "Floor 12"; undefined for villas and finishing stages */
export function floorsDone(t: Tower): number | undefined {
  const m = /^Floor (\d+)$/.exec(t.currentLevel)
  return m ? Number(m[1]) : undefined
}
