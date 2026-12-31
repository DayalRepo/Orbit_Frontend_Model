import type { RoleKey } from '../types'

/**
 * Phase 1 active site-execution roles for Orbit.
 * Remaining roles are preserved in D1 for Phase 2 (see docs/ROLES_ROADMAP.md).
 */
export const ACTIVE_SITE_ROLES: readonly RoleKey[] = [
  'super_admin',
  'executive',
  'project_lead',
  'project_manager',
  'qc',
  'safety',
  'site_engineer',
  'stores',
] as const

export const DEFERRED_ROLES: readonly RoleKey[] = [
  'procurement',
  'commercial',
  'package_manager',
  'survey',
  'contractor',
  'consultant',
] as const

const ACTIVE_SET = new Set<string>(ACTIVE_SITE_ROLES)

export function isRoleActive(role: string): boolean {
  return ACTIVE_SET.has(role)
}

export function isSuperAdmin(role: string): boolean {
  return role === 'super_admin'
}
