import type { RoleKey } from '@/types'

/**
 * Phase 1 active site-execution roles.
 * Deferred roles remain in D1 for historical/org referential integrity and are documented in docs/ROLES_ROADMAP.md.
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

export const ACTIVE_SITE_ROLE_SET = new Set<RoleKey>(ACTIVE_SITE_ROLES)

export function isRoleActive(role: RoleKey): boolean {
  return ACTIVE_SITE_ROLE_SET.has(role)
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  super_admin: 'Orbit Super Admin',
  executive: 'Executive Director',
  project_lead: 'Project Lead',
  project_manager: 'Project Manager',
  qc: 'QA/QC Team',
  safety: 'Safety Officer',
  site_engineer: 'Site Engineer',
  stores: 'Store In-charge',
  procurement: 'Procurement (Deferred)',
  commercial: 'Commercial (Deferred)',
  package_manager: 'Package Manager (Deferred)',
  survey: 'Survey (Deferred)',
  contractor: 'Contractor (Deferred)',
  consultant: 'Consultant (Deferred)',
}
