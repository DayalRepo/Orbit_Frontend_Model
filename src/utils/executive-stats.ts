import { addDays, todayIST } from '@/data/clock'
import type { ID, RecordRef, User } from '@/types'
import { daysBetween, toISTDate } from './format'
import { delayDays, timeUsedPct } from './project'
import type { Scope } from './scope'
import { toWorkItems } from './work-items'

const WINDOW_DAYS = 30

export interface DelayCause {
  label: string
  count: number
  projects: number
  waitDays: number
  oldestSource?: RecordRef
  examples: { title: string; projectId: ID; ref: RecordRef; source?: RecordRef }[]
}

export interface PersonStats {
  user: User
  open: number
  late: number
  done: number
  onTime: number
  reports: number
  checks: number
  siteActions: number
  moved: number
  firstOpen?: { title: string; ref: RecordRef }
}

export interface InsightSignal {
  id: string
  title: string
  fact: string
  projectId?: ID
  ref?: RecordRef
  tone: 'warn' | 'accent'
}

export type FlowKind = 'checks' | 'tasks' | 'reports'

export interface WaitingItem {
  label: string
  title: string
  projectId: ID
  days: number
  ref: RecordRef
}

/** A current snapshot, with recent activity measured over the last 30 calendar days. */
export function executiveStats(scope: Scope) {
  const { view, db } = scope
  const today = todayIST()
  const dateOf = (at: string) => at.length === 10 ? at : toISTDate(at)
  const age = (at?: string) => at ? daysBetween(dateOf(at), today) : Infinity
  const recent = (at?: string) => age(at) >= 0 && age(at) < WINDOW_DAYS
  const items = toWorkItems(view, db, true)
  const tasks = view.tasks
  const stopped = tasks.filter((t) => t.status === 'blocked')
  const projects = view.projects.map((project) => {
    const projectTasks = tasks.filter((t) => t.projectId === project.id)
    return {
      project,
      slip: delayDays(project),
      timeUsed: timeUsedPct(project),
      gap: project.progress - timeUsedPct(project),
      stopped: projectTasks.filter((t) => t.status === 'blocked').length,
      stoppedRef: projectTasks.find((t) => t.status === 'blocked')?.id,
      lateWork: items.filter((i) => i.projectId === project.id && !i.isDone && i.isOverdue).length,
      budgetOver: project.money ? Math.max(0, project.money.likelyCost - project.money.budget) : 0,
      doneRecently: projectTasks.filter((t) => t.status === 'done' && recent(t.completedAt)).length,
      checksApproved: db.inspections.filter((i) => i.projectId === project.id && i.status === 'approved' && recent(i.decidedAt)).length,
      progressUpdates: view.dprs.filter((d) => d.projectId === project.id && d.status !== 'draft' && recent(d.submittedAt ?? d.date)).flatMap((d) => d.progressUpdates ?? []).reduce((sum, update) => sum + Math.max(0, update.to - update.from), 0),
    }
  })

  const causes = new Map<string, DelayCause>()
  for (const task of stopped) {
    const ref = task.blockedBy?.[0]
    let label = 'Other'
    if (ref?.kind === 'delivery') label = 'Delivery'
    else if (ref?.kind === 'material_request') label = 'Material'
    else if (ref?.kind === 'rfi') label = 'Design'
    else if (ref?.kind === 'approval') label = 'Approval'
    else if (ref?.kind === 'issue') {
      const issue = view.issues.find((i) => i.id === ref.id)
      label = issue?.category === 'Money' ? 'Payment' : issue?.category === 'Contractor' ? 'Crew' : issue?.category === 'Quality' ? 'Quality' : issue?.category === 'Safety' ? 'Safety' : issue?.category === 'Design' ? 'Design' : issue?.category === 'Material' ? 'Material' : 'Other'
    }
    const existing = causes.get(label) ?? { label, count: 0, projects: 0, waitDays: 0, examples: [] }
    existing.count += 1
    existing.examples.push({ title: task.title, projectId: task.projectId, ref: { kind: 'task', id: task.id }, source: ref })
    causes.set(label, existing)
  }
  const sourceWait = (ref?: RecordRef) => {
    if (!ref) return 0
    const date = ref.kind === 'delivery' ? view.deliveries.find((d) => d.id === ref.id)?.originalExpected
      : ref.kind === 'rfi' ? view.rfis.find((r) => r.id === ref.id)?.raisedOn
      : ref.kind === 'approval' ? view.approvals.find((a) => a.id === ref.id)?.createdAt
      : ref.kind === 'issue' ? view.issues.find((i) => i.id === ref.id)?.createdAt
      : ref.kind === 'material_request' ? view.materialRequests.find((m) => m.id === ref.id)?.createdAt
      : undefined
    if (date) return Math.max(0, age(date))
    return 0
  }
  const delayCauses = [...causes.values()].map((cause) => {
    const oldest = [...new Map(cause.examples.filter((x) => x.source).map((x) => [x.source!.kind + ':' + x.source!.id, x.source!])).values()].sort((a, b) => sourceWait(b) - sourceWait(a))[0]
    return { ...cause, projects: new Set(cause.examples.map((x) => x.projectId)).size, waitDays: sourceWait(oldest), oldestSource: oldest }
  }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

  // Work items are assigned actions, not a score. Reports and QC checks are shown separately.
  const people: PersonStats[] = db.users.filter((u) => !u.orgId && u.projectIds.some((id) => view.projects.some((p) => p.id === id))).map((user) => {
    const assigned = items.filter((i) => i.responsibleId === user.id && i.kind !== 'site_update' && i.kind !== 'dpr')
    const done = assigned.filter((i) => i.isDone && recent(i.sortAt))
    const open = assigned.filter((i) => !i.isDone)
    const reports = view.dprs.filter((d) => d.createdById === user.id && d.status !== 'draft' && recent(d.submittedAt ?? d.date)).length
    const checks = db.inspections.filter((i) => i.inspectorId === user.id && view.projects.some((p) => p.id === i.projectId) && !!i.decidedAt && recent(i.decidedAt)).length
    const siteActions = db.inspections.filter((i) => i.requestedById === user.id && view.projects.some((p) => p.id === i.projectId) && recent(i.requestedAt)).length
        + db.weekPlans.filter((p) => p.engineerId === user.id && view.projects.some((project) => project.id === p.projectId) && recent(p.postedAt)).length
        + db.issueNotes.filter((n) => n.issuedById === user.id && view.projects.some((p) => p.id === n.projectId) && recent(n.at)).length
        + db.grns.filter((g) => g.receivedById === user.id && view.projects.some((p) => p.id === g.projectId) && recent(g.at)).length
    return {
      user,
      open: open.length,
      late: open.filter((i) => i.isOverdue).length,
      done: done.length,
      onTime: done.filter((i) => !i.due || dateOf(i.sortAt) <= i.due).length,
      reports, checks, siteActions,
      moved: done.length + reports + checks + siteActions,
      firstOpen: open[0] ? { title: open[0].title, ref: open[0].ref } : undefined,
    }
  }).sort((a, b) => b.late - a.late || b.moved - a.moved || a.user.name.localeCompare(b.user.name))

  const recentReports = view.dprs.filter((d) => d.status !== 'draft' && recent(d.submittedAt ?? d.date))
  const lateDeliveries = view.deliveries.filter((d) => d.status === 'delayed')
  const pendingApprovals = view.approvals.filter((a) => a.status === 'pending')
  const overBudget = view.projects.filter((p) => p.money && p.money.likelyCost > p.money.budget)
  const onPlanTowers = view.projects.flatMap((p) => p.towers.filter((t) => t.cycle && t.cycle.actual <= t.cycle.plan).map((t) => ({ project: p, tower: t })))
  const waiting: WaitingItem[] = [
    ...pendingApprovals.map((a) => ({ label: 'Approval', title: a.title, projectId: a.projectId, days: daysBetween(toISTDate(a.createdAt), today), ref: { kind: 'approval' as const, id: a.id } })),
    ...view.rfis.filter((r) => r.status === 'open').map((r) => ({ label: 'Design answer', title: r.subject, projectId: r.projectId, days: daysBetween(r.raisedOn, today), ref: { kind: 'rfi' as const, id: r.id } })),
    ...view.materialRequests.filter((m) => !['fulfilled', 'rejected'].includes(m.stage)).map((m) => ({ label: 'Material request', title: m.material, projectId: m.projectId, days: daysBetween(toISTDate(m.stageTimes[m.stage] ?? m.createdAt), today), ref: { kind: 'material_request' as const, id: m.id } })),
  ].filter((w) => w.days > 0).sort((a, b) => b.days - a.days).slice(0, 6)

  const flow = Array.from({ length: 15 }, (_, index) => {
    const date = addDays(today, index - 14)
    return {
      date,
      checks: db.inspections.filter((i) => view.projects.some((p) => p.id === i.projectId) && i.status === 'approved' && !!i.decidedAt && dateOf(i.decidedAt) === date).length,
      tasks: view.tasks.filter((t) => t.status === 'done' && !!t.completedAt && dateOf(t.completedAt) === date).length,
      reports: view.dprs.filter((d) => d.status !== 'draft' && dateOf(d.submittedAt ?? d.date) === date).length,
    }
  })

  const signals: InsightSignal[] = []
  const hiddenStop = projects.find((p) => p.slip <= 0 && p.stopped > 0)
  if (hiddenStop) signals.push({ id: 'hidden-stop', title: 'On time, but work stopped', fact: hiddenStop.project.shortName + ' · ' + hiddenStop.stopped + ' stopped task', projectId: hiddenStop.project.id, ref: hiddenStop.stoppedRef ? { kind: 'task', id: hiddenStop.stoppedRef } : undefined, tone: 'warn' })
  const doubleSlip = [...projects].filter((p) => p.slip > 0 && p.budgetOver > 0).sort((a, b) => b.slip - a.slip)[0]
  if (doubleSlip) signals.push({ id: 'double-slip', title: 'Finish and cost over plan', fact: doubleSlip.project.shortName + ' · ' + doubleSlip.slip + ' days · ₹' + (doubleSlip.budgetOver / 1_00_00_000).toFixed(1) + ' crore over', projectId: doubleSlip.project.id, tone: 'accent' })
  const biggestGap = [...projects].filter((p) => p.gap <= -10 && p.project.id !== doubleSlip?.project.id).sort((a, b) => a.gap - b.gap)[0]
  if (biggestGap) signals.push({ id: 'work-gap', title: 'Progress behind time used', fact: biggestGap.project.shortName + ' · ' + -biggestGap.gap + ' points behind', projectId: biggestGap.project.id, tone: 'warn' })
  if (signals.length < 3 && waiting[0]) signals.push({ id: 'long-wait', title: 'Longest unanswered item', fact: waiting[0].days + ' days · ' + waiting[0].title, projectId: waiting[0].projectId, ref: waiting[0].ref, tone: 'warn' })

  return {
    projects,
    delayCauses,
    people,
    stopped,
    lateDeliveries,
    pendingApprovals,
    overBudget,
    onPlanTowers,
    waiting,
    flow,
    signals: signals.slice(0, 3),
    recentReports,
    recentDone: tasks.filter((t) => t.status === 'done' && recent(t.completedAt)).length,
    recentInspections: db.inspections.filter((i) => view.projects.some((p) => p.id === i.projectId) && i.status === 'approved' && recent(i.decidedAt)).length,
    windowDays: WINDOW_DAYS,
  }
}
