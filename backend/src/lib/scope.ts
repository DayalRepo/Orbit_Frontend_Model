import type { AuthUser, RoleKey } from '../types'

const FINANCE_ROLES = new Set<RoleKey>(['executive', 'project_manager', 'procurement', 'commercial'])
const ADMIN_ROLES = new Set<RoleKey>(['executive', 'project_manager'])
const QC_ROLES = new Set<RoleKey>(['executive', 'project_manager', 'qc'])
const PASS_APPROVE_ROLES = new Set<RoleKey>(['executive', 'project_manager', 'stores', 'procurement'])
const INVOICE_APPROVE_ROLES = new Set<RoleKey>(['executive', 'project_manager', 'commercial'])

export function canSeeFinance(role: RoleKey): boolean {
  return FINANCE_ROLES.has(role)
}

export function canManageUsers(role: RoleKey): boolean {
  return ADMIN_ROLES.has(role)
}

export function canVerifyQC(role: RoleKey): boolean {
  return QC_ROLES.has(role)
}

export function canApprovePasses(role: RoleKey): boolean {
  return PASS_APPROVE_ROLES.has(role)
}

export function canApproveInvoices(role: RoleKey): boolean {
  return INVOICE_APPROVE_ROLES.has(role)
}

export function canAccessProject(user: AuthUser, projectId: string): boolean {
  if (user.role === 'executive' || user.role === 'procurement' || user.role === 'commercial') {
    return true
  }
  return user.projectIds.includes(projectId)
}

export function canDeleteRecord(user: AuthUser, creatorId?: string | null): boolean {
  if (user.role === 'executive' || user.role === 'project_manager') return true
  return Boolean(creatorId && creatorId === user.id)
}

export function stripProjectFinancials<T extends Record<string, unknown>>(
  project: T,
  allowed: boolean,
): T {
  if (allowed) return project
  const copy = { ...project }
  delete copy.money
  delete copy.money_budget
  delete copy.money_spent
  delete copy.money_committed
  delete copy.money_likely_cost
  delete copy.money_bills_waiting
  return copy
}
