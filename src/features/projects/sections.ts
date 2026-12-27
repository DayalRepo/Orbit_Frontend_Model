import { useMemo } from 'react'
import { Building2, CalendarDays, ClipboardCheck, ClipboardList, ChartNoAxesColumn, Folder, HardHat, House, Houses, LayoutDashboard, ListChecks, Package, PackageSearch, Receipt, ShieldAlert, Users, Warehouse, type LucideIcon } from 'lucide-react'
import { buildIndex, hasUnits, lineState, thisWeekPlan, unitWords } from '@/features/build/model'
import { isSiteBound } from '@/utils/permissions'
import { todayIST } from '@/data/clock'
import { narrow, type Scope } from '@/utils/scope'
import { toWorkItems } from '@/utils/work-items'
import type { DB, Project, User } from '@/types'

export type SectionKey = 'overview' | 'units' | 'progress' | 'quality' | 'safety' | 'ncrs' | 'plan' | 'labour' | 'work' | 'stores' | 'passes' | 'usage' | 'materials' | 'invoices' | 'documents'

interface SectionDef {
  value: SectionKey
  label: string
  icon: LucideIcon
  /** Only on projects built unit by unit (villas) */
  build?: boolean
  /** Only where a site store runs against a BOQ */
  store?: boolean
  /** Only where there is no site store */
  noStore?: boolean
  /** Only roles with finance visibility */
  finance?: boolean
}

const SECTIONS: SectionDef[] = [
  { value: 'overview', label: 'Overview', icon: LayoutDashboard },
  { value: 'units', label: 'Villas', icon: House, build: true },
  { value: 'progress', label: 'Progress', icon: ChartNoAxesColumn, build: true },
  { value: 'quality', label: 'QC', icon: ClipboardCheck, build: true },
  { value: 'safety', label: 'Safety', icon: HardHat },
  { value: 'ncrs', label: 'NCRs', icon: ShieldAlert },
  { value: 'plan', label: 'Week plan', icon: CalendarDays, build: true },
  { value: 'labour', label: 'Headcount', icon: Users, build: true },
  { value: 'work', label: 'Work', icon: ListChecks },
  { value: 'stores', label: 'Stores', icon: Warehouse, store: true },
  { value: 'passes', label: 'Passes', icon: ClipboardList },
  { value: 'usage', label: 'Material use', icon: PackageSearch, store: true },
  { value: 'materials', label: 'Material', icon: Package, noStore: true },
  { value: 'invoices', label: 'Invoices', icon: Receipt, finance: true },
  { value: 'documents', label: 'Files', icon: Folder },
]

/** Old links to tabs that were folded into others */
export const OLD_SECTION: Record<string, SectionKey> = { packages: 'work', tasks: 'work', issues: 'work', team: 'overview' }

/**
 * People posted to one site see only the parts of it they work in, in the order
 * they use them, under the names they use. Everyone else sees every section.
 */
function roleSections(user: User, build: boolean): { keys: SectionKey[]; labels: Partial<Record<SectionKey, string>> } | null {
  // Villa project managers & project leads use the structured operational workspace
  if ((user.role === 'project_manager' || user.role === 'project_lead') && build) {
    return { keys: ['overview', 'plan', 'labour', 'units', 'progress', 'quality', 'safety', 'ncrs', 'stores', 'passes', 'usage', 'invoices', 'documents'], labels: { quality: 'Inspections', stores: 'Store' } }
  }
  if (user.role === 'safety') {
    return { keys: ['safety', 'ncrs', 'work', 'documents'], labels: { documents: 'Files' } }
  }
  if (!isSiteBound(user)) return null
  if (user.role === 'stores') return { keys: ['stores', 'passes', 'materials'], labels: { stores: 'Store', materials: 'Material' } }
  if (user.role === 'qc') return { keys: ['quality', 'ncrs', 'safety', 'units', 'documents'], labels: { quality: 'Inspections', documents: 'Drawings' } }
  // Site engineer: on villa sites the week plan, villas, QC and the store run the day
  return build
    ? { keys: ['plan', 'units', 'quality', 'ncrs', 'stores', 'passes', 'labour', 'documents'], labels: { units: 'My villas', quality: 'Inspections', stores: 'Store', documents: 'Drawings' } }
    : { keys: ['work', 'ncrs', 'passes', 'materials', 'documents'], labels: { documents: 'Drawings' } }
}

export interface ProjectSection extends SectionDef {
  to: string
  /** Things waiting in this section, when that number helps someone act */
  count?: number
}

export function hasStore(db: DB, projectId: string) {
  return db.boq.some((b) => b.projectId === projectId)
}

export function sectionPath(projectId: string, key: SectionKey) {
  return `/projects/${projectId}${key === 'overview' ? '' : `/${key}`}`
}

/**
 * The sections a project has, with what is waiting in each. One list, read by
 * both the sidebar and the tabs on phones, so the two never disagree.
 */
export function projectSections(scope: Scope, project: Project): ProjectSection[] {
  const { db, allowed, canSeeFinance } = scope
  const build = hasUnits(db, project.id)
  const store = hasStore(db, project.id)
  const items = toWorkItems(narrow(allowed, project.id), db, canSeeFinance)
  const classicWork = items.filter((i) => !i.isDone && (i.kind === 'task' || i.kind === 'issue' || i.kind === 'rfi')).length
  let siteWork = 0
  if (build) {
    if (scope.user.role === 'site_engineer') {
      const ix = buildIndex(db, project.id)
      const plan = thisWeekPlan(db, project.id, scope.user.id)
      siteWork = plan?.lines.filter((line) => lineState(ix, line) !== 'done').length ?? 0
      siteWork += db.storeRequests.filter((r) => r.projectId === project.id && r.requestedById === scope.user.id && (r.status === 'open' || r.status === 'part_issued')).length
    } else if (scope.user.role === 'qc') {
      siteWork = db.inspections.filter((i) => i.projectId === project.id && i.inspectorId === scope.user.id && i.status === 'requested').length
    } else if (scope.user.role === 'stores') {
      siteWork = db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued')).length
    } else {
      siteWork = db.inspections.filter((i) => i.projectId === project.id && (i.status === 'requested' || i.status === 'rework')).length
        + db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued')).length
    }
  }
  const { user } = scope
  const openReq = (r: DB['storeRequests'][number]) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued')
  const myUnits = new Set(db.units.filter((u) => u.engineerId === user.id).map((u) => u.id))
  // Each count is what is waiting on this person: QC their checks, an engineer their rework and open asks
  const quality = !build ? undefined
    : user.role === 'qc' ? db.inspections.filter((i) => i.projectId === project.id && i.inspectorId === user.id && i.status === 'requested').length
    : user.role === 'site_engineer' ? db.inspections.filter((i) => i.projectId === project.id && myUnits.has(i.unitId) && i.status === 'rework').length
    : db.inspections.filter((i) => i.projectId === project.id && i.status === 'requested').length
  // A project manager runs the site through others: QC's queue and the store's queue are theirs to clear, not the PM's
  const quiet = user.role === 'project_manager' && build
  const counted = db.headcounts.some((h) => h.projectId === project.id && h.engineerId === user.id && h.date === todayIST())
  const counts: Partial<Record<SectionKey, number>> = quiet ? {} : {
    labour: user.role === 'site_engineer' && build && !counted ? 1 : undefined,
    work: classicWork + siteWork,
    quality,
    safety: (db.safetyInspections ?? []).filter((s) => s.projectId === project.id && (s.status === 'open' || s.status === 'action_required' || s.status === 'active')).length || undefined,
    ncrs: (db.ncrs ?? []).filter((n) => n.projectId === project.id && n.status !== 'closed' && n.status !== 'void').length || undefined,
    passes: (db.materialPasses ?? []).filter((p) => p.projectId === project.id && (p.status === 'pending_approval' || p.status === 'approved')).length || undefined,
    invoices: canSeeFinance ? ((db.invoices ?? []).filter((inv) => inv.projectId === project.id && inv.status !== 'paid' && inv.status !== 'void').length || undefined) : undefined,
    stores: !store ? undefined : db.storeRequests.filter((r) => openReq(r) && (user.role !== 'site_engineer' || r.requestedById === user.id)).length,
  }
  const words = unitWords(project.form)
  const role = roleSections(scope.user, build)
  const fits = SECTIONS.filter((s) => (!s.build || build) && (!s.store || store) && (!s.noStore || !store) && (!s.finance || canSeeFinance))
  const chosen = role ? role.keys.flatMap((k) => fits.filter((s) => s.value === k)) : fits
  return chosen.map((s) => ({
    ...s,
    ...(s.value === 'units' ? { label: words.Many, icon: project.form === 'villa' ? Houses : Building2 } : {}),
    ...(role?.labels[s.value] && !(s.value === 'units' && project.form !== 'villa') ? { label: role.labels[s.value]! } : {}),
    to: sectionPath(project.id, s.value),
    count: counts[s.value],
  }))
}

export function useProjectSections(scope: Scope, project: Project | undefined) {
  return useMemo(() => (project ? projectSections(scope, project) : []), [scope, project])
}

/** Which section a URL segment points at, falling back to the first one this person has */
export function activeSection(sections: ProjectSection[], segment: string | undefined): SectionKey {
  const wanted = OLD_SECTION[segment ?? ''] ?? segment
  // A section this person does not have opens their first one instead
  return (sections.some((s) => s.value === wanted) ? wanted : sections[0]?.value ?? 'overview') as SectionKey
}
