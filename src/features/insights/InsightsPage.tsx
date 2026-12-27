import { useMemo, useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useRecord } from '@/components/records/useRecord'
import { Avatar } from '@/components/ui/display'
import { todayIST } from '@/data/clock'
import { useOrbit } from '@/store/useOrbitStore'
import type { RecordRef, User } from '@/types'
import { cn, fmtDate, inr, num } from '@/utils/format'
import { executiveStats, type FlowKind, type PersonStats } from '@/utils/executive-stats'
import { useScope } from '@/utils/scope'
import { isRoleActive } from '@/config/roles'
import './insights.css'

type Stats = ReturnType<typeof executiveStats>
type Pulse = Stats['projects'][number]
type Group = 'all' | 'projects' | 'site' | 'quality' | 'other'

const GROUPS: { id: Group; label: string }[] = [
  { id: 'all', label: 'Everyone' }, { id: 'projects', label: 'Projects' },
  { id: 'site', label: 'Site & Store' }, { id: 'quality', label: 'Quality & Safety' },
  { id: 'other', label: 'Leadership' },
]

function groupOf(user: User): Group {
  if (user.role === 'project_manager' || user.role === 'project_lead') return 'projects'
  if (user.role === 'site_engineer' || user.role === 'stores') return 'site'
  if (user.role === 'qc' || user.role === 'safety') return 'quality'
  return 'other'
}

function RecordLink({ record, children }: { record: RecordRef; children: React.ReactNode }) {
  const { open } = useRecord()
  return <button type="button" onClick={() => open(record)} className="insight-link">{children}<ArrowRight size={15} aria-hidden /></button>
}

function FinishChart({ stats, activeId, select }: { stats: Stats; activeId?: string; select: (id: string) => void }) {
  const projects = [...stats.projects].sort((a, b) => b.slip - a.slip)
  const min = Math.min(-10, Math.floor(Math.min(...projects.map((p) => p.slip), 0) / 10) * 10)
  const max = Math.max(10, Math.ceil(Math.max(...projects.map((p) => p.slip), 0) / 10) * 10)
  const pct = (value: number) => (value - min) / (max - min) * 100
  const zero = pct(0)
  return <div className="finish-chart" role="group" aria-label="Expected finish relative to the promised date for each project">
    <div className="finish-chart-head"><span>Project</span><div className="finish-axis"><span style={{ left: `${zero}%` }}>Promised date</span></div><span>Outlook</span></div>
    {projects.map((pulse) => {
      const value = pct(pulse.slip)
      const left = Math.min(zero, value)
      const width = Math.abs(value - zero)
      return <button key={pulse.project.id} type="button" className={cn('finish-row', activeId === pulse.project.id && 'is-active')} onClick={() => select(pulse.project.id)} aria-pressed={activeId === pulse.project.id} aria-label={`${pulse.project.shortName}: likely ${Math.abs(pulse.slip)} days ${pulse.slip < 0 ? 'early' : pulse.slip > 0 ? 'late' : 'on time'}`}>
        <span className="finish-name">{pulse.project.shortName}</span>
        <span className="finish-track">
          <span className="finish-zero" style={{ left: `${zero}%` }} />
          <span className="finish-stem" style={{ left: `${left}%`, width: `${width}%` }} />
          <span className={cn('finish-dot', pulse.slip > 0 ? 'is-late' : pulse.slip < 0 ? 'is-early' : 'is-zero')} style={{ left: `${value}%` }} />
        </span>
        <span className={cn('finish-value', pulse.slip > 0 && 'is-late')}>{pulse.slip > 0 ? `+${pulse.slip}d` : pulse.slip < 0 ? `${pulse.slip}d` : 'On time'}</span>
      </button>
    })}
    <div className="finish-chart-foot"><span /><div><span>{min}d</span><span>{max > 0 ? `+${max}d` : `${max}d`}</span></div><span /></div>
  </div>
}

function ProjectReadout({ pulse }: { pulse: Pulse }) {
  const setProject = useOrbit((s) => s.setProject)
  if (!pulse) return null
  const p = pulse.project
  return <aside className="project-readout" aria-label={`${p.shortName} detail`}>
    <div className="readout-top"><span className="readout-name">{p.shortName}</span><span className={cn('readout-state', p.status === 'delayed' ? 'is-late' : p.status === 'at_risk' ? 'is-risk' : 'is-good')}>{p.status === 'delayed' ? 'Late' : p.status === 'at_risk' ? 'At risk' : 'On time'}</span></div>
    <div className="readout-main"><strong className={cn(pulse.slip > 0 && 'is-late')}>{pulse.slip > 0 ? `+${pulse.slip}` : pulse.slip}</strong><span>{pulse.slip === 0 ? 'days from promise' : pulse.slip > 0 ? 'days beyond promise' : 'days ahead of promise'}</span></div>
    <div className="readout-dates"><span><small>Promised</small>{fmtDate(p.plan.plannedFinish)}</span><ArrowRight size={16} aria-hidden /><span><small>Likely</small>{fmtDate(p.plan.likelyFinish)}</span></div>
    <div className="readout-facts">
      <div><span>Progress / time used</span><strong>{p.progress}% <i>/</i> {pulse.timeUsed}%</strong></div>
      <div><span>Stopped work</span><strong className={cn(pulse.stopped > 0 && 'is-late')}>{pulse.stopped} {pulse.stopped === 1 ? 'task' : 'tasks'}</strong></div>
      {p.money && <div><span>Likely cost</span><strong className={cn(pulse.budgetOver > 0 && 'is-late')}>{pulse.budgetOver > 0 ? `${inr(pulse.budgetOver)} over` : 'Within budget'}</strong></div>}
    </div>
    {pulse.slip <= 0 && pulse.stopped > 0 && pulse.stoppedRef && <div className="readout-note"><span>Schedule looks safe, but work is stopped.</span><RecordLink record={{ kind: 'task', id: pulse.stoppedRef }}>See task</RecordLink></div>}
    <Link to={`/projects/${p.id}`} onClick={() => setProject(p.id)} className="insight-link readout-project">Open project <ArrowRight size={15} aria-hidden /></Link>
  </aside>
}

function WaitChart({ stats }: { stats: Stats }) {
  const [selected, select] = useState<string>()
  const causes = [...stats.delayCauses].sort((a, b) => b.waitDays - a.waitDays || b.count - a.count)
  const active = causes.find((c) => c.label === selected) ?? causes[0]
  const max = Math.max(1, ...causes.map((c) => c.waitDays))
  return <section className="insight-section wait-section">
    <div className="insight-section-head"><h2>Where work waits</h2><span>{stats.stopped.length} stopped tasks</span></div>
    {causes.length ? <>
      <p className="chart-explain">Right means a longer wait · Circle size shows tasks affected</p>
      <div className="wait-chart" role="group" aria-label="Linked reasons for stopped work, by age and affected tasks">
        {causes.map((cause) => <button key={cause.label} type="button" className={cn('wait-row', active?.label === cause.label && 'is-active')} onClick={() => select(cause.label)} aria-pressed={active?.label === cause.label} aria-label={`${cause.label}: ${cause.count} stopped ${cause.count === 1 ? 'task' : 'tasks'}, oldest linked source ${cause.waitDays} ${cause.waitDays === 1 ? 'day' : 'days'} old`}>
          <span>{cause.label}</span><span className="wait-track"><span className="wait-dot" style={{ left: `${cause.waitDays / max * 100}%`, width: `${12 + Math.min(cause.count, 5) * 5}px`, height: `${12 + Math.min(cause.count, 5) * 5}px` }} /></span><strong>{cause.waitDays}d</strong>
        </button>)}
        <div className="wait-foot"><span /><div><span>0 days</span><span>{max} days</span></div><span /></div>
      </div>
      {active && <div className="wait-readout"><span><strong>{active.label}</strong> holds {active.count} {active.count === 1 ? 'task' : 'tasks'} across {active.projects} {active.projects === 1 ? 'project' : 'projects'}.</span><RecordLink record={active.oldestSource ?? active.examples[0].ref}>See cause</RecordLink></div>}
      <p className="insight-method">Wait age starts when the linked request opened or a delivery missed its original date.</p>
    </> : <p className="insight-empty">No work is marked stopped.</p>}
  </section>
}

function PaceChart({ stats }: { stats: Stats }) {
  const [kind, setKind] = useState<FlowKind>('checks')
  const options: { id: FlowKind; label: string; singular: string }[] = [
    { id: 'checks', label: 'QC passed', singular: 'QC checks passed' },
    { id: 'tasks', label: 'Tasks done', singular: 'tasks done' },
    { id: 'reports', label: 'Reports sent', singular: 'reports sent' },
  ]
  const days = stats.flow.slice(0, 14)
  const before = days.slice(0, 7).reduce((sum, day) => sum + day[kind], 0)
  const recent = days.slice(7).reduce((sum, day) => sum + day[kind], 0)
  const peak = Math.max(1, ...days.map((day) => day[kind]))
  const contribution = stats.projects.map((project) => ({ project: project.project, count: kind === 'checks' ? project.checksApproved : kind === 'tasks' ? project.doneRecently : stats.recentReports.filter((report) => report.projectId === project.project.id).length }))
  const winner = [...contribution].sort((a, b) => b.count - a.count)[0]
  const totalContribution = contribution.reduce((sum, item) => sum + item.count, 0)
  const setProject = useOrbit((s) => s.setProject)
  const label = options.find((o) => o.id === kind)!
  return <section className="insight-section pace-section">
    <div className="insight-section-head"><h2>What is moving</h2><span>Two complete weeks</span></div>
    <div className="pace-switch" role="group" aria-label="Activity type">{options.map((option) => <button key={option.id} type="button" onClick={() => setKind(option.id)} aria-pressed={kind === option.id} className={cn(kind === option.id && 'is-active')}>{option.label}</button>)}</div>
    <div className="pace-totals"><span><strong>{num(before)}</strong><small>Previous 7 days</small></span><span className="pace-change" aria-label={recent > before ? 'Increased' : recent < before ? 'Decreased' : 'Unchanged'}>{recent > before ? '↗' : recent < before ? '↘' : '→'}</span><span><strong>{num(recent)}</strong><small>Last 7 days</small></span></div>
    <div className="pace-chart" role="img" aria-label={`${before} ${label.singular} in the previous seven days and ${recent} in the latest seven complete days`}>
      {days.map((day, index) => <span key={day.date} className={cn('pace-day', index >= 7 && 'is-current')} title={`${fmtDate(day.date)}: ${day[kind]} ${label.singular}`}><span style={{ height: `${Math.max(3, day[kind] / peak * 100)}%` }} /></span>)}
    </div>
    <div className="pace-foot"><span>{fmtDate(days[0]?.date).slice(0, 6)}</span><span>{fmtDate(days[7]?.date).slice(0, 6)}</span><span>Yesterday</span></div>
    {stats.projects.length > 1 && winner && winner.count > 0 && <div className="pace-contribution"><div><span>{Math.round(winner.count / totalContribution * 100)}% of {label.label.toLowerCase()} in 30 days</span><Link to={`/projects/${winner.project.id}`} onClick={() => setProject(winner.project.id)}>{winner.project.shortName}<ArrowRight size={14} aria-hidden /></Link></div><div className="pace-contribution-track"><span style={{ width: `${winner.count / totalContribution * 100}%` }} /></div></div>}
  </section>
}

function Overview({ stats }: { stats: Stats }) {
  const [activeId, select] = useState<string>()
  const active = stats.projects.find((p) => p.project.id === activeId) ?? [...stats.projects].sort((a, b) => b.slip - a.slip)[0]
  const late = stats.projects.filter((p) => p.slip > 0).length
  const hidden = stats.projects.find((p) => p.slip <= 0 && p.stopped > 0)
  return <div className="insight-view">
    <div className="insight-story"><h2>{late ? `${late} of ${stats.projects.length} ${stats.projects.length === 1 ? 'project' : 'projects'} may miss the promised finish.` : 'Projects are on track against promised finish.'}</h2>{hidden && <button type="button" onClick={() => select(hidden.project.id)} className="insight-story-link">{hidden.project.shortName} has stopped work despite an on-time outlook <ArrowRight size={15} aria-hidden /></button>}</div>
    <section className="insight-section finish-section"><div className="insight-section-head"><h2>Finish outlook</h2><span>Likely vs promised date</span></div><div className="finish-layout"><FinishChart stats={stats} activeId={active?.project.id} select={select} />{active && <ProjectReadout pulse={active} />}</div></section>
    <div className="insight-lower"><WaitChart stats={stats} /><PaceChart stats={stats} /></div>
  </div>
}

function PersonReadout({ person, all }: { person: PersonStats; all: PersonStats[] }) {
  const peers = all.filter((p) => p.user.role === person.user.role)
  const highest = Math.max(1, ...peers.map((p) => p.moved))
  return <aside className="person-readout" aria-label={`${person.user.name} activity`}>
    <div className="person-identity"><Avatar user={person.user} size={44} /><div><strong>{person.user.name}</strong><span>{person.user.title}</span></div></div>
    <div className="person-main"><strong>{person.moved}</strong><span>recorded actions in 30 days</span></div>
    {peers.length > 1 && <div className="person-scale"><span style={{ width: `${person.moved / highest * 100}%` }} /></div>}
    <p className="person-comparison">{peers.length > 1 ? `Compared with ${peers.length} people in the same role. ` : 'Only person in this role. '}Actions measure recorded activity, not work quality or hours.</p>
    <div className="person-breakdown">
      <div><span>Completed work</span><strong>{person.done}</strong></div>
      <div><span>QC checks</span><strong>{person.checks}</strong></div>
      <div><span>Reports</span><strong>{person.reports}</strong></div>
      <div><span>Site actions</span><strong>{person.siteActions}</strong></div>
    </div>
    <div className="person-open"><span><strong className={cn(person.late > 0 && 'is-late')}>{person.late} late</strong> · {person.open} open</span>{person.firstOpen && <RecordLink record={person.firstOpen.ref}>Open assigned work</RecordLink>}</div>
  </aside>
}

function People({ stats }: { stats: Stats }) {
  const [group, setGroup] = useState<Group>('all')
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [order, setOrder] = useState<'attention' | 'activity'>('attention')
  const [selectedId, select] = useState<string>()
  const activePeople = stats.people.filter((p) => isRoleActive(p.user.role))
  const people = activePeople.filter((p) => (group === 'all' || groupOf(p.user) === group) && `${p.user.name} ${p.user.title}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => order === 'attention' ? b.late - a.late || b.moved - a.moved : b.moved - a.moved || b.late - a.late)
  const visible = showAll || group !== 'all' || search ? people : people.slice(0, 9)
  const active = people.find((p) => p.user.id === selectedId) ?? people[0]
  const maxByRole = (p: PersonStats) => Math.max(1, ...stats.people.filter((x) => x.user.role === p.user.role).map((x) => x.moved))
  return <div className="insight-view people-view">
    <div className="insight-story"><h2>See who is moving work, and who needs help.</h2><p>Actions are compared within the same role. Late work stays visible alongside activity.</p></div>
    <div className="people-tools"><div className="people-groups" role="group" aria-label="Filter people by team">{GROUPS.map((option) => <button key={option.id} type="button" onClick={() => { setGroup(option.id); select(undefined) }} aria-pressed={group === option.id} className={cn(group === option.id && 'is-active')}>{option.label}</button>)}</div><label className="people-search"><Search size={16} aria-hidden /><span className="sr-only">Find a person</span><input value={search} onChange={(event) => { setSearch(event.target.value); select(undefined) }} placeholder="Find a person" /></label></div>
    <div className="people-layout"><section className="people-list" aria-label="Recorded activity by person"><div className="people-list-head"><span>People · 30 days</span><div role="group" aria-label="Sort people"><button type="button" onClick={() => { setOrder('attention'); select(undefined) }} aria-pressed={order === 'attention'}>Late work</button><button type="button" onClick={() => { setOrder('activity'); select(undefined) }} aria-pressed={order === 'activity'}>Activity</button></div></div>{visible.length ? visible.map((person) => <button key={person.user.id} type="button" className={cn('person-row', active?.user.id === person.user.id && 'is-active')} onClick={() => select(person.user.id)} aria-pressed={active?.user.id === person.user.id}>
      <span className="person-row-name"><span>{person.user.name}</span><small>{person.user.title}</small></span><span className={cn('person-row-meter', stats.people.filter((p) => p.user.role === person.user.role).length === 1 && 'is-solo')}><span style={{ width: stats.people.filter((p) => p.user.role === person.user.role).length === 1 ? '0%' : `${person.moved / maxByRole(person) * 100}%` }} /></span><strong>{person.moved}</strong>{person.late > 0 && <span className="person-row-late">{person.late} late</span>}
    </button>) : <p className="insight-empty">No one matches this search.</p>}{!showAll && !search && group === 'all' && people.length > visible.length && <button type="button" className="people-more" onClick={() => setShowAll(true)}>See all {people.length} people <ArrowRight size={15} aria-hidden /></button>}</section>{active && <PersonReadout person={active} all={stats.people} />}</div>
  </div>
}

export function InsightsPage() {
  const scope = useScope()
  const stats = useMemo(() => executiveStats(scope), [scope])
  const [tab, setTab] = useState<'overview' | 'people'>('overview')
  if (scope.user.role !== 'executive') return <Navigate to="/home" replace />
  return <main className="insights-page"><header className="insights-header"><div><h1>Insights</h1><p>{scope.selection === 'all' ? 'All projects' : scope.selected?.name} · {fmtDate(todayIST())}</p></div><nav className="insights-tabs" data-tour="insights-tabs" aria-label="Insights views"><button type="button" onClick={() => setTab('overview')} aria-current={tab === 'overview' ? 'page' : undefined}>Overview</button><button type="button" onClick={() => setTab('people')} aria-current={tab === 'people' ? 'page' : undefined}>People <span>{stats.people.length}</span></button></nav></header><div data-tour="insights-body">{tab === 'overview' ? <Overview stats={stats} /> : <People stats={stats} />}</div></main>
}
