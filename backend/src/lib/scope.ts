import type { AuthUser, RoleKey } from '../types'

const FINANCE_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'procurement', 'commercial'])
const ADMIN_ROLES = new Set<RoleKey>(['executive', 'project_manager'])
const QC_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'qc', 'survey', 'safety'])
const SAFETY_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'safety', 'qc'])
const PASS_APPROVE_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'stores', 'procurement'])
const INVOICE_APPROVE_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'commercial'])
const STORES_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'stores', 'procurement', 'site_engineer', 'package_manager'])
const PROCUREMENT_ROLES = new Set<RoleKey>(['executive', 'project_lead', 'project_manager', 'procurement', 'commercial', 'stores'])

export function canSeeFinance(role: RoleKey): boolean {
  return FINANCE_ROLES.has(role)
}

export function canManageUsers(role: RoleKey): boolean {
  return ADMIN_ROLES.has(role)
}

export function canManageTargetRole(actorRole: RoleKey, targetRole: RoleKey): boolean {
  if (actorRole === 'executive') return true
  if (actorRole === 'project_manager') {
    return targetRole !== 'executive'
  }
  return false
}

export function canVerifyQC(role: RoleKey): boolean {
  return QC_ROLES.has(role)
}

export function canManageSafety(role: RoleKey): boolean {
  return SAFETY_ROLES.has(role)
}

export function canApprovePasses(role: RoleKey): boolean {
  return PASS_APPROVE_ROLES.has(role)
}

export function canApproveInvoices(role: RoleKey): boolean {
  return INVOICE_APPROVE_ROLES.has(role)
}

export function canManageStores(role: RoleKey): boolean {
  return STORES_ROLES.has(role)
}

export function canManageProcurement(role: RoleKey): boolean {
  return PROCUREMENT_ROLES.has(role)
}

export function canAccessProject(user: AuthUser, projectId: string): boolean {
  if (
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    user.role === 'procurement' ||
    user.role === 'commercial'
  ) {
    return true
  }
  return user.projectIds.includes(projectId)
}

export function canDeleteRecord(
  user: AuthUser,
  creatorId?: string | null,
  projectId?: string | null,
): boolean {
  if (projectId && !canAccessProject(user, projectId)) return false
  if (user.role === 'executive' || user.role === 'project_lead' || user.role === 'project_manager') return true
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

export function stripPurchaseOrderFinancials<T extends Record<string, unknown>>(
  po: T,
  allowed: boolean,
): T {
  if (allowed) return po
  const copy: Record<string, unknown> = { ...po }
  delete copy.total_inr
  if (typeof copy.lines_json === 'string') {
    try {
      const lines = JSON.parse(copy.lines_json) as Array<Record<string, unknown>>
      const sanitized = lines.map((line) => {
        const clean = { ...line }
        delete clean.rate
        delete clean.rateInr
        delete clean.amount
        delete clean.amountInr
        delete clean.total
        delete clean.totalInr
        return clean
      })
      copy.lines_json = JSON.stringify(sanitized)
    } catch {
      /* ignore malformed JSON */
    }
  }
  return copy as T
}

export function stripApprovalFinancials<T extends Record<string, unknown>>(
  approval: T,
  allowed: boolean,
): T {
  if (allowed) return approval
  const copy: Record<string, unknown> = { ...approval }
  delete copy.amount
  delete copy.price_check_json
  if (typeof copy.details_json === 'string') {
    try {
      const details = JSON.parse(copy.details_json) as Record<string, unknown>
      const clean = { ...details }
      delete clean.amount
      delete clean.rate
      delete clean.total
      delete clean.budget
      copy.details_json = JSON.stringify(clean)
    } catch {
      /* ignore */
    }
  }
  return copy as T
}

export function generateSafeCode(prefix: string): string {
  const bytes = new Uint8Array(3)
  crypto.getRandomValues(bytes)
  const num = ((bytes[0] << 16) | (bytes[1] << 8) | bytes[2]) % 900000
  const suffix = String(100000 + num).slice(-4)
  const tag = bytes[2].toString(36).toUpperCase().padStart(2, '0').slice(-2)
  return `${prefix}-${suffix}${tag}`
}
