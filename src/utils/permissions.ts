import type { Approval, Issue, PersonaId, Project, RoleKey, Task, User } from '@/types'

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
  | 'safety.inspect'
  | 'survey.mark'
  | 'stores.act'
  | 'stores.order'
  | 'stores.approve'
  | 'pass.create'
  | 'ncr.create'

const ROLE_MATRIX: Record<RoleKey, Action[]> = {
  super_admin: [
    'stores.order', 'stores.approve', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.review', 'workers.reassign', 'documents.upload', 'qc.inspect', 'safety.inspect', 'survey.mark', 'pass.create', 'ncr.create',
  ],
  executive: [
    'stores.order', 'stores.approve', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.review', 'workers.reassign', 'documents.upload', 'qc.inspect', 'safety.inspect', 'survey.mark', 'pass.create', 'ncr.create',
  ],
  project_lead: [
    'stores.order', 'stores.approve', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'dpr.review', 'site.update', 'workers.reassign', 'documents.upload', 'qc.inspect', 'safety.inspect', 'pass.create', 'ncr.create',
  ],
  project_manager: [
    'stores.order', 'finance.view', 'task.create', 'rfi.create', 'rfi.manage', 'mr.create', 'procurement.act', 'po.create',
    'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'dpr.review', 'site.update', 'workers.reassign', 'documents.upload', 'qc.inspect', 'safety.inspect', 'pass.create', 'ncr.create',
  ],
  site_engineer: [
    'task.create', 'rfi.create', 'mr.create', 'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'site.update', 'documents.upload', 'build.plan', 'pass.create', 'ncr.create',
  ],
  qc: ['issue.create', 'issue.escalate', 'documents.upload', 'qc.inspect', 'safety.inspect', 'task.create', 'ncr.create', 'rfi.create'],
  survey: ['survey.mark', 'qc.inspect', 'issue.create', 'documents.upload'],
  stores: ['documents.upload', 'stores.act', 'delivery.log', 'mr.create', 'pass.create'],
  procurement: [
    'finance.view', 'task.create', 'mr.create', 'procurement.act', 'po.create', 'delivery.log', 'stores.order', 'documents.upload', 'pass.create',
  ],
  commercial: ['finance.view', 'task.create', 'documents.upload'],
  package_manager: [
    'task.create', 'rfi.create', 'mr.create', 'delivery.log', 'issue.create', 'issue.escalate', 'dpr.submit', 'site.update', 'documents.upload', 'pass.create', 'ncr.create',
  ],
  safety: ['task.create', 'issue.create', 'issue.escalate', 'documents.upload', 'ncr.create', 'safety.inspect'],
  contractor: ['issue.create', 'dpr.submit', 'documents.upload'],
  consultant: ['rfi.manage', 'issue.create', 'documents.upload'],
}

/** The survey team marks the ground. Executives can stand in when needed. */
export function canMarkSurvey(user: User): boolean {
  return user.role === 'survey' || user.role === 'executive'
}

/**
 * Site engineers, QC, survey and the store keeper are posted to one site and stay there.
 * They never choose a project, so the app opens straight into their site.
 */
export function isSiteBound(user: Pick<User, 'role'>): boolean {
  return user.role === 'site_engineer' || user.role === 'qc' || user.role === 'stores' || user.role === 'survey'
}

/**
 * Everyone below HQ (executive/procurement/commercial) works on one project.
 */
export function worksOnOneProject(user: Pick<User, 'role'>): boolean {
  return isSiteBound(user) || user.role === 'project_manager' || user.role === 'package_manager'
}

export function personaOf(user: User): PersonaId | null {
  if (
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    user.role === 'project_manager' ||
    user.role === 'site_engineer' ||
    user.role === 'qc' ||
    user.role === 'safety' ||
    user.role === 'stores'
  ) {
    return user.role
  }
  return null
}

export function can(user: User, action: Action): boolean {
  return (ROLE_MATRIX[user.role] ?? []).includes(action)
}

/** Anyone who owns the work, or manages it, can edit it */
export function canEditTask(user: User, task: Task, project?: Project): boolean {
  return (
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    project?.pmId === user.id ||
    task.assigneeId === user.id ||
    task.creatorId === user.id
  )
}

export function canReassignTask(user: User, task: Task, project?: Project): boolean {
  return user.role === 'executive' || user.role === 'project_lead' || project?.pmId === user.id || task.creatorId === user.id
}

export function canEditIssue(user: User, issue: Issue, project?: Project): boolean {
  return (
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    project?.pmId === user.id ||
    issue.ownerId === user.id ||
    issue.creatorId === user.id ||
    issue.escalated?.toId === user.id
  )
}

export function canManageRFI(user: User, project?: Project): boolean {
  return user.role === 'executive' || user.role === 'project_lead' || user.role === 'consultant' || project?.pmId === user.id
}

/** The named approver decides. Executive & Project Lead may decide across projects; overrides are logged. */
export function canDecide(user: User, approval: Approval): boolean {
  return approval.status === 'pending' && (approval.approverId === user.id || user.role === 'executive' || user.role === 'project_lead')
}

export function canAdvanceMR(user: User, project?: Project): boolean {
  return (
    can(user, 'procurement.act') &&
    (user.role === 'executive' || user.role === 'project_lead' || user.role === 'procurement' || project?.pmId === user.id)
  )
}

/** POs above this need the Executive Director */
export const EXEC_APPROVAL_LIMIT = 10_00_000
