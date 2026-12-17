import { todayIST } from '@/data/clock'
import type { DB, ID, ISODate, MRStage, Priority, RecordKind, RecordRef, User } from '@/types'
import { num } from './format'
import type { ScopedData } from './scope'

export type WorkCategory = 'tasks' | 'approvals' | 'rfis' | 'issues' | 'material' | 'site'
export type WorkView = 'my' | 'assigned' | 'completed'
export type Tone = 'neutral' | 'bad' | 'warn' | 'ok' | 'accent'

export interface WorkItem {
  ref: RecordRef
  kind: RecordKind
  category: WorkCategory
  code: string
  title: string
  projectId: ID
  workPackageId?: ID
  towerId?: ID
  responsibleId: ID
  creatorId: ID
  status: string
  tone: Tone
  priority: Priority
  due?: ISODate
  amount?: number
  meta?: string
  isDone: boolean
  isBlocked: boolean
  isOverdue: boolean
  isEscalated: boolean
  hasDelayedDelivery: boolean
  escalatedToId?: ID
  /** The same person already has an open task for this, so it needn't be listed twice */
  coveredByTask?: boolean
  sortAt: string
  /** Form that finishes this work directly, if any */
  formAction?: { form: string; prefill?: Record<string, unknown> }
}

export const MR_STAGE_LABEL: Record<MRStage, string> = {
  pm_review: 'Project Manager to check',
  procurement: 'With purchase team',
  vendor_confirmed: 'Supplier agreed',
  po_created: 'Order made',
  delivery: 'Part delivered',
  fulfilled: 'Delivered',
  changes_requested: 'Changes needed',
  rejected: 'Rejected',
}

export const SIMPLE_MR_LABEL: Record<MRStage, string> = {
  pm_review: 'Asked', procurement: 'Asked', vendor_confirmed: 'Asked', changes_requested: 'Changes needed', rejected: 'Rejected',
  po_created: 'Ordered', delivery: 'Part arrived', fulfilled: 'Arrived',
}

const TASK_STATUS = { todo: 'Not started', in_progress: 'Going on', blocked: 'Stopped', done: 'Done' }
const ISSUE_STATUS = { open: 'Open', in_progress: 'Going on', blocked: 'Stopped', resolved: 'Fixed' }
const RFI_STATUS = { open: 'Waiting', answered: 'Answered', closed: 'Closed' }
const APPROVAL_STATUS = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected', changes_requested: 'Changes needed' }
const URGENCY_PRIORITY = { critical: 'critical', urgent: 'high', normal: 'medium' } as const

export function toWorkItems(data: ScopedData, db: DB, canSeeFinance: boolean): WorkItem[] {
  const today = todayIST()
  const items: WorkItem[] = []
  const overdue = (d: ISODate | undefined, done: boolean) => !done && !!d && d < today

  for (const t of data.tasks) {
    const done = t.status === 'done'
    const blocked = t.status === 'blocked'
    items.push({
      ref: { kind: 'task', id: t.id }, kind: 'task', category: 'tasks', code: t.code, title: t.title,
      projectId: t.projectId, workPackageId: t.workPackageId, towerId: t.towerId,
      responsibleId: t.assigneeId, creatorId: t.creatorId,
      status: TASK_STATUS[t.status], tone: blocked ? 'bad' : done ? 'ok' : 'neutral',
      priority: t.priority, due: t.due, meta: blocked ? t.blockedReason : undefined,
      isDone: done, isBlocked: blocked, isOverdue: overdue(t.due, done), isEscalated: false, hasDelayedDelivery: false,
      sortAt: t.completedAt ?? t.createdAt, formAction: done ? undefined : t.formAction,
    })
  }

  for (const i of data.issues) {
    const done = i.status === 'resolved'
    const blocked = i.status === 'blocked'
    items.push({
      ref: { kind: 'issue', id: i.id }, kind: 'issue', category: 'issues', code: i.code, title: i.title,
      projectId: i.projectId, workPackageId: i.workPackageId, towerId: i.towerId,
      responsibleId: i.escalated?.toId ?? i.ownerId, creatorId: i.creatorId,
      status: ISSUE_STATUS[i.status], tone: blocked ? 'bad' : done ? 'ok' : 'neutral',
      priority: i.priority, due: i.due, amount: canSeeFinance ? i.financialImpact : undefined,
      meta: `${i.category} · ${i.location}`,
      isDone: done, isBlocked: blocked, isOverdue: overdue(i.due, done), isEscalated: !!i.escalated && !done, escalatedToId: i.escalated?.toId, hasDelayedDelivery: false,
      coveredByTask: data.tasks.some((t) => t.status !== 'done' && t.assigneeId === i.ownerId && t.related.some((r) => r.kind === 'issue' && r.id === i.id)),
      sortAt: i.resolvedAt ?? i.createdAt,
    })
  }

  for (const r of data.rfis) {
    const done = r.status === 'closed'
    const internalEscalation = r.escalated && db.users.find((u) => u.id === r.escalated!.toId)?.role !== 'consultant'
    const consultant = db.users.find((u) => u.id === r.sentToId)
    items.push({
      ref: { kind: 'rfi', id: r.id }, kind: 'rfi', category: 'rfis', code: r.code, title: r.subject,
      projectId: r.projectId, workPackageId: r.workPackageId, towerId: r.towerId,
      responsibleId: internalEscalation ? r.escalated!.toId : r.ownerId, creatorId: r.raisedById,
      status: r.escalated && r.status === 'open' ? 'Sent to senior' : RFI_STATUS[r.status],
      tone: done || r.status === 'answered' ? 'ok' : r.escalated ? 'accent' : 'neutral',
      priority: r.priority, due: r.responseBy,
      meta: consultant ? `With ${consultant.name}` : undefined,
      isDone: done, isBlocked: false, isOverdue: r.status === 'open' && overdue(r.responseBy, false),
      isEscalated: !!r.escalated && r.status === 'open', escalatedToId: r.escalated?.toId, hasDelayedDelivery: false,
      sortAt: r.response?.at ?? r.createdAt,
    })
  }

  for (const a of data.approvals) {
    const done = a.status !== 'pending'
    items.push({
      ref: { kind: 'approval', id: a.id }, kind: 'approval', category: 'approvals', code: a.code, title: a.title,
      projectId: a.projectId, workPackageId: a.workPackageId, towerId: a.towerId,
      responsibleId: a.approverId, creatorId: a.requestedById,
      status: APPROVAL_STATUS[a.status],
      tone: a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : a.status === 'changes_requested' ? 'warn' : 'neutral',
      priority: a.priority, due: a.due, amount: a.amount,
      isDone: done, isBlocked: false, isOverdue: overdue(a.due, done), isEscalated: false, hasDelayedDelivery: false,
      sortAt: a.decidedAt ?? a.createdAt,
    })
  }

  for (const m of data.materialRequests) {
    const done = m.stage === 'fulfilled' || m.stage === 'rejected'
    const delayed = !done && m.deliveryIds.some((id) => db.deliveries.find((d) => d.id === id)?.status === 'delayed')
    const approval = db.approvals.find((a) => a.subject?.kind === 'material_request' && a.subject.id === m.id && a.status === 'pending')
    const project = db.projects.find((p) => p.id === m.projectId)
    const responsible = m.stage === 'pm_review' ? approval?.approverId ?? project?.pmId ?? m.createdById : m.stage === 'changes_requested' ? m.createdById : m.procurementId
    items.push({
      ref: { kind: 'material_request', id: m.id }, kind: 'material_request', category: 'material', code: m.code,
      title: `${m.material}, ${num(m.qty)} ${m.unit}`,
      projectId: m.projectId, workPackageId: m.workPackageId, towerId: m.towerId,
      responsibleId: responsible, creatorId: m.createdById,
      // Without money access (the site), only asked, ordered and arrived matter
      status: delayed ? 'Delivery late' : canSeeFinance ? MR_STAGE_LABEL[m.stage] : SIMPLE_MR_LABEL[m.stage],
      tone: delayed ? 'accent' : m.stage === 'fulfilled' ? 'ok' : m.stage === 'rejected' ? 'bad' : m.stage === 'changes_requested' ? 'warn' : 'neutral',
      priority: URGENCY_PRIORITY[m.urgency], due: m.requiredBy, meta: m.spec,
      isDone: done, isBlocked: delayed, isOverdue: overdue(m.requiredBy, done), isEscalated: false, hasDelayedDelivery: delayed,
      sortAt: m.createdAt,
    })
  }

  for (const d of data.dprs) {
    const project = db.projects.find((p) => p.id === d.projectId)
    const tower = project?.towers.find((t) => t.id === d.towerId)
    const done = d.status === 'reviewed'
    items.push({
      ref: { kind: 'dpr', id: d.id }, kind: 'dpr', category: 'site', code: d.code,
      title: `Daily report, ${tower?.name ?? project?.shortName ?? ''}`,
      projectId: d.projectId, towerId: d.towerId,
      responsibleId: d.status === 'draft' ? d.createdById : project?.pmId ?? d.createdById, creatorId: d.createdById,
      status: d.status === 'draft' ? 'Not sent yet' : d.status === 'submitted' ? 'Waiting for check' : 'Checked',
      tone: done ? 'ok' : 'neutral', priority: 'low', due: d.date,
      meta: d.location,
      isDone: done, isBlocked: false, isOverdue: false, isEscalated: false, hasDelayedDelivery: false,
      sortAt: d.submittedAt ?? d.date,
    })
  }

  for (const u of data.siteUpdates) {
    items.push({
      ref: { kind: 'site_update', id: u.id }, kind: 'site_update', category: 'site', code: u.code, title: u.title,
      projectId: u.projectId, workPackageId: u.workPackageId, towerId: u.towerId,
      responsibleId: u.byId, creatorId: u.byId,
      status: 'Noted', tone: 'neutral', priority: 'low', meta: u.note,
      isDone: true, isBlocked: false, isOverdue: false, isEscalated: false, hasDelayedDelivery: false,
      sortAt: u.at,
    })
  }

  return items
}

const P_RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 }

/** Blocked and overdue first, then priority, then the nearest date */
export function rank(a: WorkItem, b: WorkItem): number {
  const score = (x: WorkItem) => P_RANK[x.priority] * 2 - (x.isBlocked ? 1 : 0) - (x.isOverdue ? 1 : 0)
  return score(a) - score(b) || (a.due ?? '9999').localeCompare(b.due ?? '9999')
}

export function inView(item: WorkItem, view: WorkView, user: User): boolean {
  switch (view) {
    case 'my':
      return !item.isDone && item.responsibleId === user.id && item.kind !== 'site_update'
    case 'assigned':
      return !item.isDone && item.creatorId === user.id && item.responsibleId !== user.id
    case 'completed':
      return item.isDone && (item.responsibleId === user.id || item.creatorId === user.id)
  }
}

/** A blocker worth a leader's attention: blocked and important, or a critical live issue */
export function isCriticalBlocker(item: WorkItem): boolean {
  if (item.isDone || (item.kind !== 'task' && item.kind !== 'issue')) return false
  if (item.isBlocked && (item.priority === 'critical' || item.priority === 'high')) return true
  return item.kind === 'issue' && item.priority === 'critical'
}

/** Everything the person should personally act on, approvals included */
export function myWork(items: WorkItem[], user: User): WorkItem[] {
  return items
    .filter((i) => !i.isDone && i.responsibleId === user.id && !i.coveredByTask)
    .sort(rank)
}

/** Rows on personal lists read as actions, so RFIs and issues get the verb they're asking for */
export function actionTitle(item: WorkItem): string {
  // A question sent up to a leader is about pushing for the answer, not writing it
  if (item.kind === 'rfi') return item.isEscalated ? `Answer late from design team: ${item.title}` : `Answer ${item.code}: ${item.title}`
  if (item.kind === 'issue') return `Fix: ${item.title}`
  return item.title
}

export const CATEGORY_LABEL: Record<WorkCategory, string> = {
  tasks: 'Tasks',
  approvals: 'Approvals',
  rfis: 'Questions',
  issues: 'Problems',
  material: 'Material',
  site: 'Site work',
}

export const VIEW_LABEL: Record<WorkView, string> = {
  my: 'Mine',
  assigned: 'Waiting on others',
  completed: 'Done',
}
