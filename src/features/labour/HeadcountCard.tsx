import { useState } from 'react'
import { ArrowRight, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Panel } from '@/components/ui/display'
import { todayIST } from '@/data/clock'
import { contractorTotal, headcountTotal } from '@/store/flow'
import { fmtTime } from '@/utils/format'
import type { DB, ID, Project } from '@/types'
import { HeadcountSheet } from './HeadcountSheet'
import { byContractor, countsOn, shortOrg } from './HeadcountSection'

/** Site engineer's home: the morning count, asked for until it is in */
export function EngineerHeadcountCard({ db, project, engineerId }: { db: DB; project: Project; engineerId: ID }) {
  const [open, setOpen] = useState(false)
  const h = countsOn(db, project.id, todayIST(), engineerId)[0]
  return (
    <Panel>
      <div className="flex items-center gap-3 px-4 py-3">
        <span className={h ? 'flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2' : 'flex size-9 shrink-0 items-center justify-center rounded-control bg-tint-soft text-tint'}><Users size={18} strokeWidth={1.75} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{h ? `${headcountTotal(h)} workers on site today` : 'Take today’s headcount'}</span>
          <span className="block truncate text-meta text-ink-2">
            {h ? h.contractors.map((c) => `${shortOrg(db.orgs.find((o) => o.id === c.contractorId)?.name)} ${contractorTotal(c.teams)}`).join(' · ') + ` · at ${fmtTime(h.at)}` : 'By contractor and team. Their bills use it.'}
          </span>
        </span>
        <Button size="sm" variant={h ? 'ghost' : 'primary'} onClick={() => setOpen(true)}>{h ? 'Change' : 'Count'}</Button>
      </div>
      {open && <HeadcountSheet projectId={project.id} onClose={() => setOpen(false)} />}
    </Panel>
  )
}

/** Project manager's home: who is on site, and which engineers have not counted */
export function SiteHeadcountCard({ db, project }: { db: DB; project: Project }) {
  const counts = countsOn(db, project.id, todayIST())
  const total = counts.reduce((s, h) => s + headcountTotal(h), 0)
  const missing = project.siteManagerIds.filter((id) => !counts.some((h) => h.engineerId === id)).map((id) => db.users.find((u) => u.id === id)?.name.split(' ')[0])
  const top = byContractor(counts).slice(0, 4)
  return (
    <Panel>
      <Link to={`/projects/${project.id}/labour`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2"><Users size={18} strokeWidth={1.75} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold tnum">{total} workers on site today</span>
          <span className="block truncate text-meta text-ink-2 tnum">{top.map((c) => `${shortOrg(db.orgs.find((o) => o.id === c.contractorId)?.name)} ${c.total}`).join(' · ') || 'No counts yet'}</span>
          {missing.length > 0 && <span className="block truncate text-meta font-medium text-accent">Not counted yet: {missing.join(', ')}</span>}
        </span>
        <ArrowRight size={15} className="shrink-0 text-tint" />
      </Link>
    </Panel>
  )
}
