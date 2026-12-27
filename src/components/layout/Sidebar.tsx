import { useMemo, type ReactNode } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, ChevronRight, ChevronsUpDown, ClipboardCheck, FileText, HelpCircle, House, ListChecks, Package,
  HardHat, PanelLeftClose, PanelLeftOpen, ShieldAlert, Truck, type LucideIcon,
} from 'lucide-react'
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { ArchMark, OrbitLogo } from '@/components/ui/ArchMark'
import { Avatar } from '@/components/ui/display'
import { OrbitMark } from '@/components/ui/orbit'
import { useRecord } from '@/components/records/useRecord'
import { ROLE_LABELS } from '@/config/roles'
import { dismissTransientOverlays } from './AppShell'
import { PROJECT_STATUS } from '@/features/projects/status'
import { activeSection, projectSections } from '@/features/projects/sections'
import { useOrbit } from '@/store/useOrbitStore'
import { useShell, type RecentEntry, type SidebarGroup } from '@/store/shell'
import { cn } from '@/utils/format'
import { summarise } from '@/utils/records'
import { useScope, type Scope } from '@/utils/scope'
import type { Project, RecordKind } from '@/types'
import { AccountMenu } from './AccountMenu'
import { navTour, useRoleNav, type NavItem } from './nav'

export { useBadges } from './nav'

const STATUS_DOT: Record<Project['status'], string> = { on_track: 'bg-ok', at_risk: 'bg-warn', delayed: 'bg-accent' }

/* ── Building blocks ──────────────────────────────────────────────── */

const rowBase = 'group flex h-8 w-full items-center gap-2.5 rounded-control px-2 text-label transition-colors'
const rowIdle = 'text-ink-2 hover:bg-hover hover:text-ink'
const rowActive = 'bg-surface font-medium text-ink shadow-card'

function Count({ n, strong }: { n?: number; strong?: boolean }) {
  if (!n) return null
  return strong ? (
    <span className="min-w-[18px] rounded-full bg-tint px-1.5 text-center text-[11px] font-semibold leading-[18px] text-on-tint tnum">{n > 99 ? '99+' : n}</span>
  ) : (
    <span className="text-meta tnum text-ink-3">{n}</span>
  )
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-[4px] px-1 font-sans text-[10px] font-medium leading-4 text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">{children}</kbd>
}

function Group({ id, title, to, children }: { id: SidebarGroup; title: string; to?: string; children: ReactNode }) {
  const closed = useShell((s) => s.closed.includes(id))
  const toggle = useShell((s) => s.toggleGroup)
  return (
    <section className="mt-5">
      <div className="group/h flex h-6 items-center gap-1 px-2">
        <button
          type="button"
          onClick={() => toggle(id)}
          aria-expanded={!closed}
          className="flex min-w-0 flex-1 items-center gap-1 text-meta font-medium text-ink-3 transition-colors hover:text-ink-2"
        >
          {title}
          <ChevronRight size={12} className={cn('opacity-0 transition-[transform,opacity] group-hover/h:opacity-100', !closed && 'rotate-90')} />
        </button>
        {to && (
          <Link to={to} className="text-meta font-medium text-ink-2 transition-colors hover:text-tint">
            View all
          </Link>
        )}
      </div>
      {!closed && <div className="mt-1 flex flex-col gap-px">{children}</div>}
    </section>
  )
}

/* ── Projects: each one opens to its sections, with what is waiting ── */

function ProjectItem({ project, scope, open, here, onPick }: { project: Project; scope: Scope; open: boolean; here: boolean; onPick: () => void }) {
  const toggle = useShell((s) => s.toggleProject)
  const { pathname } = useLocation()
  const segment = pathname.split('/')[3]
  const onProject = pathname.startsWith(`/projects/${project.id}`)
  const sections = useMemo(() => (open ? projectSections(scope, project) : []), [open, scope, project])
  const active = onProject ? activeSection(sections, segment === 'units' && pathname.split('/')[4] ? 'units' : segment) : undefined
  const status = PROJECT_STATUS[project.status]

  return (
    <div>
      <div className={cn(rowBase, 'pr-1', here ? 'font-medium text-ink hover:bg-hover' : rowIdle)}>
        <Link
          to={`/projects/${project.id}`}
          onClick={onPick}
          className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch"
          title={`${project.name} · ${status.label} · ${project.progress}% done`}
        >
          <span className="relative shrink-0">
            <ArchMark project={project} size={20} className="rounded-[5px]" />
            <span className={cn('absolute -bottom-0.5 -right-0.5 size-[7px] rounded-full ring-2 ring-canvas', STATUS_DOT[project.status])} aria-hidden />
          </span>
          <span className="min-w-0 flex-1 truncate">{project.shortName}</span>
          <span className="text-meta tnum text-ink-3">{project.progress}%</span>
        </Link>
        <button
          type="button"
          onClick={() => toggle(project.id)}
          aria-label={open ? `Hide ${project.shortName} sections` : `Show ${project.shortName} sections`}
          aria-expanded={open}
          className="flex size-6 shrink-0 items-center justify-center rounded-[6px] text-ink-3 hover:bg-hover hover:text-ink"
        >
          <ChevronRight size={13} className={cn('transition-transform', open && 'rotate-90')} />
        </button>
      </div>
      {open && (
        <div className="relative ml-[17px] mt-px flex flex-col gap-px border-l border-line pl-2">
          {sections.map((s) => (
            <Link key={s.value} to={s.to} onClick={onPick} className={cn(rowBase, 'h-7', active === s.value ? rowActive : rowIdle)}>
              <s.icon size={14} strokeWidth={1.75} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <Count n={s.count} />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function Projects({ scope }: { scope: Scope }) {
  const { allowed, selected } = scope
  const expanded = useShell((s) => s.expanded)
  const setProject = useOrbit((s) => s.setProject)
  const routeProject = useMatch('/projects/:projectId/*')?.params.projectId
  const here = routeProject ?? selected?.id
  const urgency = { delayed: 0, at_risk: 1, on_track: 2 }
  const ordered = [...allowed.projects].sort((a, b) => Number(b.id === here) - Number(a.id === here) || urgency[a.status] - urgency[b.status])
  const visible = allowed.projects.length > 4 ? ordered.slice(0, 4) : ordered
  return (
    <Group id="projects" title={allowed.projects.length === 1 ? 'Project' : 'Projects'} to={allowed.projects.length > 1 ? '/projects' : undefined}>
      {visible.map((p) => (
        <ProjectItem
          key={p.id}
          project={p}
          scope={scope}
          here={p.id === here}
          // The project in view is always open; others open when asked
          open={p.id === here || expanded.includes(p.id) || allowed.projects.length === 1}
          onPick={() => setProject(p.id)}
        />
      ))}
    </Group>
  )
}

/* ── Recent: what you opened lately, one click back ───────────────── */

const KIND_ICON: Partial<Record<RecordKind, LucideIcon>> = {
  task: ListChecks,
  issue: ShieldAlert,
  rfi: HelpCircle,
  approval: ClipboardCheck,
  material_request: Package,
  purchase_order: FileText,
  delivery: Truck,
  dpr: FileText,
}

function Recent({ scope }: { scope: Scope }) {
  const persona = useOrbit((s) => s.persona)
  const recent = useShell((s) => s.recent[persona])
  const { open, current } = useRecord()
  const nav = useNavigate()
  const { pathname } = useLocation()
  const rows = useMemo(() => {
    const out: { key: string; icon: LucideIcon; title: string; meta: string; active: boolean; go: () => void }[] = []
    for (const e of recent ?? []) {
      if (out.length >= 5) break
      const row = describe(e, scope)
      if (!row) continue
      out.push({
        key: e.type === 'record' ? `${e.ref.kind}:${e.ref.id}` : `unit:${e.id}`,
        ...row,
        active: e.type === 'record' ? current?.kind === e.ref.kind && current.id === e.ref.id : pathname.endsWith(`/units/${e.id}`),
        go: () => (e.type === 'record' ? open(e.ref) : nav(`/projects/${e.projectId}/units/${e.id}`)),
      })
    }
    return out
  }, [recent, scope, current, pathname, open, nav])
  if (!rows.length) return null
  return (
    <Group id="recent" title="Recent">
      {rows.map((r) => (
        <button key={r.key} type="button" onClick={r.go} title={`${r.title} · ${r.meta}`} className={cn(rowBase, 'text-left', r.active ? rowActive : rowIdle)}>
          <r.icon size={14} strokeWidth={1.75} className="shrink-0 text-ink-3" />
          <span className="min-w-0 flex-1 truncate">{r.title}</span>
          <span className="max-w-[72px] shrink-0 truncate text-meta tnum text-ink-3">{r.meta}</span>
        </button>
      ))}
    </Group>
  )
}

function describe(e: RecentEntry, scope: Scope): { icon: LucideIcon; title: string; meta: string } | null {
  if (e.type === 'unit') {
    const u = scope.db.units.find((x) => x.id === e.id)
    if (!u || !scope.allowed.projects.some((p) => p.id === e.projectId)) return null
    return { icon: House, title: u.name, meta: u.typology }
  }
  const s = summarise(scope.allowed, scope.db, e.ref)
  return s ? { icon: KIND_ICON[e.ref.kind] ?? FileText, title: s.title, meta: s.code } : null
}

/* ── The sidebar ──────────────────────────────────────────────────── */

function Account({ rail }: { rail?: boolean }) {
  const { user } = useScope()
  return (
    <AccountMenu
      align="left"
      block={!rail}
      trigger={(p) => (
        <button
          {...p}
          aria-label="Profile and role"
          className={cn('flex items-center gap-2.5 rounded-control text-left hover:bg-hover', rail ? 'size-10 justify-center' : 'w-full p-1.5')}
        >
          <Avatar user={user} size={28} />
          {!rail && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-medium">{user.name}</span>
                <span className="block truncate text-meta text-ink-2">{ROLE_LABELS[user.role] ?? user.title}</span>
              </span>
              <ChevronsUpDown size={13} className="shrink-0 text-ink-3" />
            </>
          )}
        </button>
      )}
    />
  )
}

function Brand({ collapsed, site }: { collapsed: boolean; site?: Project }) {
  const company = useOrbit((s) => s.db.company)
  const toggle = useShell((s) => s.toggleCollapsed)
  if (collapsed) {
    return (
      <button type="button" onClick={toggle} title="Open sidebar  [" aria-label="Open sidebar" className="group/brand relative flex size-10 items-center justify-center rounded-control hover:bg-hover">
        <span className="transition-opacity group-hover/brand:opacity-0"><OrbitLogo size={22} /></span>
        <PanelLeftOpen size={17} className="absolute text-ink-2 opacity-0 transition-opacity group-hover/brand:opacity-100" />
      </button>
    )
  }
  return (
    <div className="flex h-10 items-center gap-2.5 pl-2">
      <OrbitLogo size={22} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-5 tracking-[-0.02em]">Orbit</span>
        <span className="block truncate text-micro text-ink-3">{site ? `${site.shortName} · ${site.location.split(',')[0]}` : company.name}</span>
      </span>
      <button type="button" onClick={toggle} title="Close sidebar  [" aria-label="Close sidebar" className="flex size-8 items-center justify-center rounded-control text-ink-3 transition-colors hover:bg-hover hover:text-ink">
        <PanelLeftClose size={16} strokeWidth={1.75} />
      </button>
    </div>
  )
}

/** The store keeper's day is the store: each part of it one click from anywhere */
// Same names, same order as the filters on the store page
const STORE_VIEWS = [
  { view: 'stock', label: 'Stock', icon: Package },
  { view: 'requests', label: 'Requests', icon: ClipboardCheck },
  { view: 'issues', label: 'Issued', icon: ArrowUpRight },
  { view: 'indents', label: 'Indents', icon: FileText },
  { view: 'orders', label: 'Orders', icon: Truck },
  { view: 'receipts', label: 'Receipts', icon: ArrowDownLeft },
  { view: 'contractors', label: 'Contractors', icon: HardHat },
] as const

function StoreViews({ site, scope }: { site: Project; scope: Scope }) {
  const { pathname, search } = useLocation()
  const base = `/projects/${site.id}/stores`
  const here = pathname === base ? new URLSearchParams(search).get('view') ?? 'stock' : ''
  const { db } = scope
  const counts: Record<string, number> = {
    requests: db.storeRequests.filter((r) => r.projectId === site.id && (r.status === 'open' || r.status === 'part_issued')).length,
    orders: db.storePOs.filter((p) => p.projectId === site.id && (p.status === 'pending' || p.status === 'approved' || p.status === 'part_received')).length,
    indents: db.indents.filter((i) => i.projectId === site.id && i.status === 'pending').length,
  }
  return (
    <Group id="store" title="In the store">
      {STORE_VIEWS.map((v) => (
        <Link key={v.view} to={`${base}?view=${v.view}`} data-tour={`nav-store-${v.view}`} className={cn(rowBase, here === v.view ? rowActive : rowIdle)}>
          <v.icon size={14} strokeWidth={1.75} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{v.label}</span>
          <Count n={counts[v.view]} />
        </Link>
      ))}
    </Group>
  )
}

function NavRow({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon
  return (
    <Link to={item.to} onClick={dismissTransientOverlays} data-tour={navTour(item.to)} title={`${item.label}  G then ${item.key}`} aria-current={active ? 'page' : undefined} className={cn(rowBase, active ? rowActive : rowIdle)}>
      <Icon size={16} strokeWidth={1.75} className="shrink-0" />
      <span className="flex-1">{item.label}</span>
      <Count n={item.count} strong={item.strong} />
    </Link>
  )
}

/** A nav item is current when the page is it, or a page inside it (a villa under Villas) */
function useActive() {
  const { pathname } = useLocation()
  return (to: string, exact = false) => {
    const path = to.split('?')[0]
    return pathname === path || (!exact && pathname.startsWith(`${path}/`))
  }
}

/** The project a manager runs, every part of it one click away */
function ProjectParts({ site, sections }: { site: Project; sections: NavItem[] }) {
  const isActive = useActive()
  const base = `/projects/${site.id}`
  return (
    <Group id="projects" title={site.shortName}>
      {sections.map((s) => (
        <Link key={s.to} to={s.to} data-tour={navTour(s.to)} title={`${s.label}  G then ${s.key}`} className={cn(rowBase, isActive(s.to, s.to === base) ? rowActive : rowIdle)}>
          <s.icon size={14} strokeWidth={1.75} className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">{s.label}</span>
          <Count n={s.count} />
        </Link>
      ))}
    </Group>
  )
}

export function Sidebar() {
  const scope = useScope()
  const { items, site, siteBound, sections } = useRoleNav()
  const oneProject = !!site
  const collapsed = useShell((s) => s.collapsed)
  const setProject = useOrbit((s) => s.setProject)
  const routeProject = useMatch('/projects/:projectId/*')?.params.projectId
  const isActive = useActive()
  const askActive = isActive('/ask')

  if (collapsed) {
    return (
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[60px] flex-col items-center gap-1 border-r border-line bg-canvas py-2 md:flex" aria-label="Sidebar">
        <Brand collapsed />
        <nav className="mt-2 flex flex-col items-center gap-1" aria-label="Primary">
          {items.map(({ to, label, icon: Icon, count, strong }) => (
            <Link key={to} to={to} data-tour={navTour(to)} title={label} aria-label={label} className={cn('relative flex size-10 items-center justify-center rounded-control transition-colors', isActive(to) ? rowActive : rowIdle)}>
              <Icon size={17} strokeWidth={1.75} />
              {!!count && <span className={cn('absolute right-2 top-2 size-[7px] rounded-full ring-2 ring-canvas', strong ? 'bg-tint' : 'bg-ink-3')} />}
            </Link>
          ))}
          <Link to="/ask" title="Ask Orbit" aria-label="Ask Orbit" className={cn('flex size-10 items-center justify-center rounded-control transition-colors', askActive ? rowActive : rowIdle)}>
            <OrbitMark size={17} />
          </Link>
        </nav>
        <div className="my-2 h-px w-8 bg-line" />
        <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto">
          {oneProject && sections.map((s) => (
            <Link key={s.to} to={s.to} data-tour={navTour(s.to)} title={s.label} aria-label={s.label} className={cn('flex size-10 items-center justify-center rounded-control transition-colors', isActive(s.to, s.to === `/projects/${site!.id}`) ? rowActive : rowIdle)}>
              <s.icon size={16} strokeWidth={1.75} />
            </Link>
          ))}
          {!oneProject && scope.allowed.projects.map((p) => {
            const here = p.id === (routeProject ?? scope.selected?.id)
            return (
              <Link key={p.id} to={`/projects/${p.id}`} onClick={() => setProject(p.id)} title={`${p.name} · ${PROJECT_STATUS[p.status].label}`} className={cn('relative flex size-10 items-center justify-center rounded-control', here ? 'bg-surface shadow-card' : 'hover:bg-hover')}>
                <ArchMark project={p} size={26} />
                <span className={cn('absolute bottom-1.5 right-1.5 size-[7px] rounded-full ring-2 ring-canvas', STATUS_DOT[p.status])} aria-hidden />
              </Link>
            )
          })}
        </div>
        <Account rail />
      </aside>
    )
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-canvas md:flex" aria-label="Sidebar">
      <div className="px-2.5 pt-2">
        <Brand collapsed={false} site={siteBound ? site : undefined} />
        <nav className="mt-3 flex flex-col gap-px" aria-label="Primary">
          {items.map((item) => <NavRow key={item.to} item={item} active={isActive(item.to)} />)}
          <Link to="/ask" data-tour="nav-ask" title="Ask Orbit  G then A" aria-current={askActive ? 'page' : undefined} className={cn(rowBase, askActive ? rowActive : rowIdle)}>
            <OrbitMark size={16} className="text-ink-2" />
            <span className="flex-1">Ask Orbit</span>
          </Link>
        </nav>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4 [scrollbar-width:thin]">
        {site && !siteBound ? <ProjectParts site={site} sections={sections} /> : !site && <Projects scope={scope} />}
        {site && scope.user.role === 'stores' && scope.db.boq.some((b) => b.projectId === site.id) && <StoreViews site={site} scope={scope} />}
        <Recent scope={scope} />
      </div>

      <div className="border-t border-line px-2.5 py-2">
        <Account />
      </div>
    </aside>
  )
}

export { Kbd }
