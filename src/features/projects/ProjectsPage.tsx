import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { Chip, Empty, Panel } from '@/components/ui/display'
import { OrbitNote } from '@/components/ui/orbit'
import { useOrbit } from '@/store/useOrbitStore'
import { isSiteBound, worksOnOneProject } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import { isCriticalBlocker, rank, toWorkItems } from '@/utils/work-items'
import type { ProjectStatus } from '@/types'
import { ProjectRow } from './ProjectRow'
import { PROJECT_STATUS } from './status'

export function ProjectsPage() {
  const { allowed, db, canSeeFinance, selection, user } = useScope()
  const setProject = useOrbit((s) => s.setProject)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<ProjectStatus | 'all'>('all')

  const items = useMemo(() => toWorkItems(allowed, db, canSeeFinance), [allowed, db, canSeeFinance])
  // Engineers, QC and the store keeper are posted to one site: there is no list to show, so go home
  if (isSiteBound(user)) return <Navigate to="/home" replace />
  // A project manager runs one project: the list is that project
  if (worksOnOneProject(user) && allowed.projects[0]) return <Navigate to={`/projects/${allowed.projects[0].id}`} replace />
  const term = q.trim().toLowerCase()
  const count = (s: ProjectStatus) => allowed.projects.filter((p) => p.status === s).length

  const projects = allowed.projects.filter(
    (p) => (status === 'all' || p.status === status) && (!term || `${p.name} ${p.location} ${p.type} ${p.stage}`.toLowerCase().includes(term)),
  )

  const late = allowed.projects.filter((p) => p.status === 'delayed')
  const risky = allowed.projects.filter((p) => p.status === 'at_risk')
  const worst = [...allowed.projects]
    .map((p) => ({ p, n: items.filter((i) => i.projectId === p.id && isCriticalBlocker(i)).length }))
    .sort((a, b) => b.n - a.n)[0]
  const names = (ps: typeof late) => ps.map((p) => p.shortName).join(', ')
  const note = [
    late.length || risky.length
      ? [late.length ? `${names(late)} ${late.length === 1 ? 'is' : 'are'} late.` : '', risky.length ? `${names(risky)} may be late.` : ''].filter(Boolean).join(' ')
      : `All ${allowed.projects.length} projects are on time.`,
    worst?.n ? `${worst.p.shortName} has the most stopped work (${worst.n}).` : '',
  ].filter(Boolean).join(' ')

  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-4 md:px-8 md:py-7">
      <h1 className="mb-3 text-title font-semibold max-md:sr-only">Projects</h1>
      {allowed.projects.length > 1 && <OrbitNote className="mb-4">{note}</OrbitNote>}
      <div className="flex flex-wrap items-center gap-2">
        {allowed.projects.length > 4 && (
          <div className="relative w-full md:max-w-xs md:flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search projects"
              aria-label="Search projects"
              className="h-8 w-full rounded-control bg-surface pl-8 pr-3 text-body shadow-[0_0_0_1px_var(--color-line-strong)] outline-none transition-shadow placeholder:text-ink-3 focus:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)] max-md:h-11"
            />
          </div>
        )}
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
          <Chip active={status === 'all'} onClick={() => setStatus('all')}>All</Chip>
          {(Object.keys(PROJECT_STATUS) as ProjectStatus[]).filter((s) => count(s) > 0).map((s) => (
            <Chip key={s} active={status === s} count={count(s)} onClick={() => setStatus(status === s ? 'all' : s)}>{PROJECT_STATUS[s].label}</Chip>
          ))}
        </div>
        {selection !== 'all' && allowed.projects.length > 1 && (
          <button className="ml-auto text-meta font-medium text-ink-2 hover:text-ink" onClick={() => setProject('all')}>
            Home shows one project. Show all
          </button>
        )}
      </div>

      <Panel tour="projects-list" className="mt-3">
        {projects.length === 0 && <Empty text="No projects match." />}
        {projects.map((p) => (
          <ProjectRow key={p.id} project={p} blockers={items.filter((i) => i.projectId === p.id && isCriticalBlocker(i)).sort(rank)} />
        ))}
      </Panel>
    </div>
  )
}
