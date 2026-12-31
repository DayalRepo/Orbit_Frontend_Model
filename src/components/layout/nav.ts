import { useMemo } from 'react'
import { Building2, ChartNoAxesCombined, FileBadge2, FolderKanban, HardHat, House, LayoutDashboard, ListChecks, MessageSquare, ShieldAlert, Sparkles, Warehouse, type LucideIcon } from 'lucide-react'
import { projectSections, type SectionKey } from '@/features/projects/sections'
import { isSiteBound, worksOnOneProject } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import { myWork, toWorkItems } from '@/utils/work-items'
import { operationalItems } from '@/features/work/operational'
import type { Project } from '@/types'

export interface NavItem {
  to: string
  label: string
  /** Shorter name for the phone tab bar */
  short?: string
  icon: LucideIcon
  /** G then this key jumps here */
  key: string
  count?: number
  /** A count someone should act on, drawn as a filled badge */
  strong?: boolean
}

/** Counts the sidebar, the phone tab bar and the bell all show */
export function useBadges() {
  const scope = useScope()
  return useMemo(() => {
    const items = toWorkItems(scope.allowed, scope.db, scope.canSeeFinance)
    const unread = scope.messages.filter((m) => !m.readBy.includes(scope.user.id)).length
    return {
      // Records given to you, plus site work that is yours to move (an indent to order, an NCR)
      '/work': myWork(items, scope.user).length + operationalItems(scope).filter((i) => i.view === 'my').length,
      '/chat': unread,
      notifications: scope.notifications.filter((n) => !n.read).length,
    } as Record<string, number>
  }, [scope])
}

/** Tour anchor for a nav link: the last part of its path, e.g. nav-plan, nav-chat */
export function navTour(to: string) {
  if (/^\/projects\/[^/]+$/.test(to)) return 'nav-overview'
  return `nav-${to.split('?')[0].split('/').filter(Boolean).pop() ?? 'home'}`
}

const SECTION_KEY: Partial<Record<SectionKey, string>> = {
  overview: 'O', plan: 'P', units: 'V', progress: 'R', quality: 'Q', stores: 'S', documents: 'D', work: 'W', materials: 'M', labour: 'L', usage: 'U',
}
const SHORT: Partial<Record<SectionKey, string>> = { plan: 'Plan', units: 'Villas' }

/**
 * What each role keeps in its main navigation.
 *
 * Executives and project managers look across projects, so they get Work,
 * Projects and, for the executive, Insights. Site engineers, QC and the store
 * keeper are posted to one site: a project list would only ever hold one row,
 * so their navigation is the parts of that site they work in.
 */
export function useRoleNav(): {
  items: NavItem[]
  phone: NavItem[]
  /** The one project this person works on, if they work on one */
  site?: Project
  /** That project's sections, listed under it in the sidebar (project managers) */
  sections: NavItem[]
  siteBound: boolean
} {
  const scope = useScope()
  const badges = useBadges()
  return useMemo(() => {
    const { user, allowed, selected } = scope
    const home: NavItem = { to: '/home', label: 'Home', icon: House, key: 'H' }
    const chat: NavItem = { to: '/chat', label: 'Chat', icon: MessageSquare, key: 'C', count: badges['/chat'], strong: true }
    const work: NavItem = { to: '/work', label: 'Work', icon: ListChecks, key: 'W', count: badges['/work'] }

    const site = worksOnOneProject(user) ? selected ?? allowed.projects[0] : undefined
    const sectionItems: NavItem[] = (site ? projectSections(scope, site) : []).map((s) => ({
      to: s.to,
      label: s.label,
      short: SHORT[s.value],
      icon: s.icon,
      key: SECTION_KEY[s.value] ?? s.label[0],
      count: s.count,
      strong: (s.value === 'quality' || s.value === 'stores' || s.value === 'labour') && !!s.count && isSiteBound(user),
    }))

    if (user.role === 'super_admin') {
      const superNav: NavItem = { to: '/super-admin', label: 'Onboarding', icon: Building2, key: 'S' }
      const aiNav: NavItem = { to: '/ask', label: 'Orbit AI', icon: Sparkles, key: 'A' }
      return { items: [superNav, aiNav], phone: [superNav, aiNav], site: undefined, sections: [], siteBound: false }
    }

    if (user.role === 'safety') {
      const safetyProjectId = selected?.id ?? allowed.projects[0]?.id ?? user.projectIds[0] ?? 'p-meadows'
      const openSafety = (scope.db.safetyInspections ?? []).filter(
        (s) => s.projectId === safetyProjectId && (s.status === 'open' || s.status === 'action_required'),
      ).length
      const openNcrs = (scope.db.ncrs ?? []).filter(
        (n) => n.projectId === safetyProjectId && n.status !== 'closed' && n.status !== 'void',
      ).length
      const safetyNav: NavItem = { to: `/projects/${safetyProjectId}/safety`, label: 'Safety', icon: HardHat, key: 'S', count: openSafety || undefined, strong: openSafety > 0 }
      const ncrNav: NavItem = { to: `/projects/${safetyProjectId}/ncrs`, label: 'NCRs', icon: ShieldAlert, key: 'N', count: openNcrs || undefined }
      const all = [home, safetyNav, ncrNav, work, chat]
      return { items: all, phone: all, site, sections: [], siteBound: false }
    }

    if (user.role === 'stores') {
      const storeProjectId = site?.id ?? allowed.projects[0]?.id ?? user.projectIds[0] ?? 'p-meadows'
      const openReqs = scope.db.storeRequests.filter(
        (r) => r.projectId === storeProjectId && (r.status === 'open' || r.status === 'part_issued'),
      ).length
      const openPasses = (scope.db.materialPasses ?? []).filter(
        (p) => p.projectId === storeProjectId && p.status !== 'completed' && p.status !== 'void',
      ).length
      const storeNav: NavItem = { to: `/projects/${storeProjectId}/stores`, label: 'Store', icon: Warehouse, key: 'S', count: openReqs || undefined, strong: openReqs > 0 }
      const passesNav: NavItem = { to: `/projects/${storeProjectId}/passes`, label: 'Passes', icon: FileBadge2, key: 'M', count: openPasses || undefined }
      const all = [home, storeNav, passesNav, chat]
      return { items: all, phone: all, site, sections: [], siteBound: true }
    }

    if (isSiteBound(user)) {
      const items = sectionItems
      const all = [home, ...items, chat]
      // Five tabs fit a phone. Engineers keep plan, villas and store; inspections and drawings open from inside the site.
      const phone = all.length <= 5 ? all : [home, ...items.filter((i) => !/\/(quality|documents|labour)$/.test(i.to)).slice(0, 3), chat]
      return { items: all, phone, site, sections: [], siteBound: true }
    }

    // A project manager: their own queue on top, the project they run below it
    if (site) {
      const project: NavItem = { to: `/projects/${site.id}`, label: 'Project', icon: LayoutDashboard, key: 'O' }
      return { items: [home, work, chat], phone: [home, work, project, chat], site, sections: sectionItems, siteBound: false }
    }

    const projects: NavItem = { to: '/projects', label: 'Projects', icon: FolderKanban, key: 'P' }
    if (user.role === 'executive') {
      const insights: NavItem = { to: '/insights', label: 'Insights', icon: ChartNoAxesCombined, key: 'I' }
      return { items: [home, work, insights, chat], phone: [home, work, insights, projects, chat], sections: [], siteBound: false }
    }
    if (user.role === 'project_lead') {
      return { items: [home, work, projects, chat], phone: [home, work, projects, chat], sections: [], siteBound: false }
    }
    return { items: [home, work, chat], phone: [home, work, projects, chat], sections: [], siteBound: false }
  }, [scope, badges])
}
