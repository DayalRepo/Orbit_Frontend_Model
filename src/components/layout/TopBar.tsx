import { Fragment, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Bell, ChevronDown, Plus } from 'lucide-react'
import { Link, useLocation, useMatch } from 'react-router-dom'
import { IconButton } from '@/components/ui/controls'
import { OrbitMark } from '@/components/ui/orbit'
import { activeSection, useProjectSections } from '@/features/projects/sections'
import { useShell } from '@/store/shell'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { useCreateActions } from './create'
import { ProjectSelector } from './ProjectSelector'
import { useBadges } from './nav'

const PAGE: Record<string, string> = {
  home: 'Home',
  work: 'Work',
  insights: 'Insights',
  chat: 'Chat',
  ask: 'Ask Orbit AI',
  projects: 'Projects',
  admin: 'Team & Organizations',
  'super-admin': 'Super-Admin Onboarding',
}

function Sep() {
  return <span className="select-none px-0.5 text-ink-3" aria-hidden>/</span>
}

function Crumb({ to, children, current }: { to?: string; children: ReactNode; current?: boolean }) {
  if (!to || current) return <span className={cn('flex min-w-0 items-center gap-2 truncate px-1.5 text-label', current ? 'font-medium text-ink' : 'text-ink-2')} aria-current={current ? 'page' : undefined}>{children}</span>
  return (
    <Link to={to} className="flex h-8 min-w-0 items-center gap-2 truncate rounded-control px-1.5 text-label text-ink-2 transition-colors hover:bg-hover hover:text-ink">
      {children}
    </Link>
  )
}

/** Where you are, and the way back up. The project in the trail can be swapped in place. */
function Breadcrumbs() {
  const scope = useScope()
  const { pathname } = useLocation()
  const unitMatch = useMatch('/projects/:projectId/units/:unitId')
  const projectMatch = useMatch('/projects/:projectId/:section?')
  const pid = unitMatch?.params.projectId ?? projectMatch?.params.projectId
  const project = scope.allowed.projects.find((p) => p.id === pid)
  const sections = useProjectSections(scope, project)
  const many = scope.allowed.projects.length > 1

  const trail: ReactNode[] = []
  if (project) {
    if (many) trail.push(<Crumb key="all" to="/projects">Projects</Crumb>)
    trail.push(<ProjectSelector key="p" compact />)
    if (unitMatch) {
      const unit = scope.db.units.find((u) => u.id === unitMatch.params.unitId)
      trail.push(<Crumb key="s" to={`/projects/${project.id}/units`}>{sections.find((s) => s.value === 'units')?.label ?? 'Units'}</Crumb>)
      if (unit) trail.push(<Crumb key="u" current>{unit.name}</Crumb>)
    } else {
      const key = activeSection(sections, projectMatch?.params.section)
      const section = sections.find((s) => s.value === key)
      if (section && key !== 'overview') trail.push(<Crumb key="s" current>{section.label}</Crumb>)
    }
  } else {
    const page = pathname.split('/')[1]
    if (page === 'projects') trail.push(<Crumb key="p" current>Projects</Crumb>)
    else {
      trail.push(<ProjectSelector key="scope" compact />)
      if (PAGE[page]) trail.push(<Crumb key="page" current>{PAGE[page]}</Crumb>)
    }
  }

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
      {trail.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && <Sep />}
          {c}
        </Fragment>
      ))}
    </nav>
  )
}

/** "New" as a menu under its button. C opens it from anywhere; arrows and Enter work. */
function CreateMenu() {
  const open = useShell((s) => s.createOpen)
  const setOpen = useShell((s) => s.setCreateOpen)
  const { title, actions } = useCreateActions()
  const box = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState(0)

  useEffect(() => {
    if (!open) return
    setFocus(0)
    const down = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', down)
    requestAnimationFrame(() => box.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus())
    return () => document.removeEventListener('mousedown', down)
  }, [open, setOpen])

  if (!actions.length) return null

  const onKey = (e: ReactKeyboardEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])]
    if (e.key === 'Escape') {
      setOpen(false)
      box.current?.querySelector<HTMLButtonElement>('[aria-haspopup]')?.focus()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = (focus + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      setFocus(next)
      items[next]?.focus()
    } else if (/^[1-9]$/.test(e.key) && items[Number(e.key) - 1]) {
      items[Number(e.key) - 1].click()
    }
  }

  return (
    <div ref={box} className="relative" onKeyDown={onKey}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        data-tour="new"
        aria-haspopup="menu"
        aria-expanded={open}
        title="New  C"
        className="flex h-8 items-center gap-1 rounded-control bg-tint pl-2.5 pr-2 text-label font-semibold text-on-tint shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] transition-all hover:bg-tint-press active:scale-[0.98]"
      >
        <Plus size={15} strokeWidth={2.2} /> New
        <ChevronDown size={13} className={cn('ml-0.5 opacity-70 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" aria-label={title} className="absolute right-0 top-full z-50 mt-1.5 w-[300px] animate-pop rounded-menu bg-raised p-1 shadow-float">
          <p className="px-2.5 pb-1 pt-1.5 text-meta font-medium text-ink-3">{title}</p>
          {actions.map((a, i) => (
            <button
              key={a.label}
              type="button"
              role="menuitem"
              tabIndex={i === focus ? 0 : -1}
              onClick={() => {
                setOpen(false)
                a.onClick()
              }}
              onMouseEnter={() => setFocus(i)}
              className="flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left outline-none transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-subtle text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]">{a.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-medium text-ink">{a.label}</span>
                {a.hint && <span className="block truncate text-meta text-ink-3">{a.hint}</span>}
              </span>
              {i < 9 && <kbd className="font-sans text-micro text-ink-3 tnum">{i + 1}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function BellButton() {
  const badges = useBadges()
  const setOpen = useUI((s) => s.setNotificationsOpen)
  return (
    <IconButton label={`What's new${badges.notifications ? `, ${badges.notifications} not read` : ''}`} onClick={() => setOpen(true)}>
      <Bell size={18} strokeWidth={1.75} />
      {badges.notifications > 0 && <span className="absolute right-[7px] top-[7px] size-[7px] rounded-full bg-bad ring-2 ring-canvas max-md:right-3 max-md:top-3" />}
    </IconButton>
  )
}

export function DesktopTopBar() {
  const setSearch = useUI((s) => s.setSearchOpen)
  return (
    <div className="sticky top-0 z-20 hidden h-14 items-center gap-3 border-b border-line bg-canvas/80 px-4 backdrop-blur-xl md:flex lg:px-6">
      <Breadcrumbs />
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <button
          onClick={() => setSearch(true)}
          data-tour="search"
          aria-label="Search or ask Orbit"
          className="mr-1 flex h-8 w-64 items-center gap-2 rounded-control bg-surface px-2.5 text-label text-ink-3 shadow-[0_0_0_1px_var(--color-line-strong)] transition-colors hover:text-ink-2 max-lg:w-auto"
        >
          <OrbitMark size={15} className="text-ink-2" />
          <span className="truncate max-lg:hidden">Search or ask Orbit</span>
          <kbd className="ml-auto rounded-[5px] px-1.5 font-sans text-micro text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line)]">⌘K</kbd>
        </button>
        <CreateMenu />
        <BellButton />
      </div>
    </div>
  )
}

