import { Check, ChevronDown } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArchMark } from '@/components/ui/ArchMark'
import { MenuItem, Popover } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { useScope } from '@/utils/scope'
import { cn } from '@/utils/format'
import { worksOnOneProject } from '@/utils/permissions'

/** Picks the project everything is shown for. `compact` is the one-line form used in the desktop breadcrumb. */
export function ProjectSelector({ fullWidth, compact }: { fullWidth?: boolean; compact?: boolean }) {
  const { allowed, selection, selected, user } = useScope()
  const setProject = useOrbit((s) => s.setProject)
  const nav = useNavigate()
  const { pathname } = useLocation()
  // Works on one project: a plain label, nothing to choose
  const isSite = worksOnOneProject(user)

  const tower = isSite ? selected?.towers.find((t) => user.towerIds?.includes(t.id)) : undefined
  const title = selected ? selected.name : user.role === 'executive' ? 'All projects' : 'All my projects'
  const sub = selected
    ? tower
      ? `${tower.name} · ${selected.location}`
      : `${selected.location} · ${selected.type}`
    : `${allowed.projects.length} projects`

  const choose = (id: string) => {
    setProject(id)
    // On a project page the selector moves to the same section of the other project
    if (pathname.startsWith('/projects')) {
      const [, , , section, unit] = pathname.split('/')
      const keep = section && !(section === 'units' && unit) ? `/${section}` : ''
      nav(id === 'all' ? '/projects' : `/projects/${id}${keep}`)
    }
  }

  if (compact && isSite) {
    return (
      <span className="flex min-w-0 items-center gap-2 px-1.5 text-label font-medium">
        <ArchMark project={selected} size={20} className="rounded-[5px]" />
        <span className="truncate">{tower ? `${tower.name} · ${selected?.shortName}` : selected?.shortName}</span>
      </span>
    )
  }

  if (isSite) {
    return (
      <div className={cn('flex min-w-0 items-center gap-2.5 py-1', fullWidth ? 'w-full' : 'max-w-[380px]')}>
        <ArchMark project={selected} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label font-semibold">{tower ? `${tower.name} · ${selected?.shortName}` : selected?.name}</span>
          <span className="block truncate text-meta text-ink-2">{selected?.location}</span>
        </span>
      </div>
    )
  }

  return (
    <Popover
      width={320}
      block={fullWidth}
      trigger={(props) =>
        compact ? (
          <button {...props} data-tour="scope" className="flex h-8 min-w-0 max-w-[260px] items-center gap-2 rounded-control px-1.5 text-label font-medium text-ink transition-colors hover:bg-hover" title="Change project">
            <ArchMark project={selected} size={20} className="rounded-[5px]" />
            <span className="truncate">{selected ? selected.shortName : title}</span>
            <ChevronDown size={13} className="shrink-0 text-ink-3" />
          </button>
        ) : (
        <button
          {...props}
          data-tour="scope"
          className={cn(
            'flex min-w-0 items-center gap-2.5 rounded-control py-1 pl-1 pr-2 text-left transition-colors hover:bg-hover',
            fullWidth ? 'w-full' : 'max-w-[380px]',
          )}
        >
          <ArchMark project={selected} size={32} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-label font-semibold leading-[18px]">{title}</span>
            <span className="block truncate text-micro text-ink-3">{sub}</span>
          </span>
          <ChevronDown size={14} className="shrink-0 text-ink-3" />
        </button>
        )
      }
    >
      {(close) => (
        <>
          {!isSite && (
            <MenuItem
              active={selection === 'all'}
              onClick={() => {
                choose('all')
                close()
              }}
            >
              <ArchMark size={30} />
              <span className="min-w-0 flex-1 font-medium">{user.role === 'executive' ? 'All projects' : 'All my projects'}</span>
              {selection === 'all' && <Check size={15} />}
            </MenuItem>
          )}
          {allowed.projects.map((p) => (
            <MenuItem
              key={p.id}
              active={selection === p.id}
              onClick={() => {
                choose(p.id)
                close()
              }}
            >
              <ArchMark project={p} size={30} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-meta text-ink-2">{isSite ? tower?.name ?? p.location : p.location}</span>
              </span>
              {selection === p.id && <Check size={15} />}
            </MenuItem>
          ))}
          {isSite && <p className="border-t border-line px-3 py-2 text-meta text-ink-2 mt-1">Your Project Manager sets this.</p>}
        </>
      )}
    </Popover>
  )
}
