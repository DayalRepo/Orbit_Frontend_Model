import type { Approval, Issue, PersonaId, Project, Task, User } from '@/types'

export type Action =
  | 'finance.view'
  | 'task.create'
  | 'rfi.create'
  | 'rfi.manage'
  | 'mr.create'
  | 'procurement.act'
  | 'po.create'
  | 'delivery.log'
  | 'issue.create'
  | 'issue.escalate'
  | 'dpr.submit'
  | 'dpr.review'
  | 'site.update'
  | 'workers.reassign'
  | 'documents.upload'
  | 'build.plan'
  | 'qc.inspect'
  | 'survey.mark'
  | 'stores.act'
  | 'stores.order'
  | 'stores.approve'

const MATRIX: Record<PersonaId, Action[]> = {
  executive: [
    'stores.order', 'stores.approve', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.review', 'workers.reassign', 'documents.upload',
  ],
  project_manager: [
    'stores.order', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'dpr.review', 'site.update', 'workers.reassign', 'documents.upload',
  ],
  site_engineer: [
    'task.create', 'rfi.create', 'mr.create', 'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'site.update', 'documents.upload', 'build.plan',
  ],
  qc: ['issue.create', 'documents.upload', 'qc.inspect'],
  stores: ['documents.upload', 'stores.act'],
}

/** The survey team marks the ground. In the demo the executive can stand in for anyone. */
export function canMarkSurvey(user: User): boolean {
  return user.role === 'survey' || user.role === 'executive'
}

/**
 * Site engineers, QC and the store keeper are posted to one site and stay there.
 * They never choose a project, so the app opens straight into their site.
 */
export function isSiteBound(user: Pick<User, 'role'>): boolean {
  return user.role === 'site_engineer' || user.role === 'qc' || user.role === 'stores'
}

/**
 * Everyone below the executive works on one project. Project managers oversee
 * the whole of it; site people see their part. Neither ever picks a project.
 */
export function worksOnOneProject(user: Pick<User, 'role'>): boolean {
  return isSiteBound(user) || user.role === 'project_manager'
}

export function personaOf(user: User): PersonaId | null {
  if (user.role === 'executive' || user.role === 'project_manager' || user.role === 'site_engineer' || user.role === 'qc' || user.role === 'stores') return user.role
  return null
}

export function can(user: User, action: Action): boolean {
  const persona = personaOf(user)
  return persona ? MATRIX[persona].includes(action) : false
}

/** Anyone who owns the work, or manages it, can edit it */
export function canEditTask(user: User, task: Task, project?: Project): boolean {
  return (
    user.role === 'executive' ||
    project?.pmId === user.id ||
    task.assigneeId === user.id ||
    task.creatorId === user.id
  )
}

export function canReassignTask(user: User, task: Task, project?: Project): boolean {
  return user.role === 'executive' || project?.pmId === user.id || task.creatorId === user.id
}

export function canEditIssue(user: User, issue: Issue, project?: Project): boolean {
  return (
    user.role === 'executive' ||
    project?.pmId === user.id ||
    issue.ownerId === user.id ||
    issue.creatorId === user.id ||
    issue.escalated?.toId === user.id
  )
}

export function canManageRFI(user: User, project?: Project): boolean {
  return user.role === 'executive' || project?.pmId === user.id
}

/** The named approver decides. The executive may decide anything; that override is logged. */
export function canDecide(user: User, approval: Approval): boolean {
  return approval.status === 'pending' && (approval.approverId === user.id || user.role === 'executive')
}

export function canAdvanceMR(user: User, project?: Project): boolean {
  return can(user, 'procurement.act') && (user.role === 'executive' || project?.pmId === user.id)
}

/** POs above this need the Executive Director */
export const EXEC_APPROVAL_LIMIT = 10_00_000
