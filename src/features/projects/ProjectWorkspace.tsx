import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft, FileText } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '@/components/ui/controls'
import { ArchMark } from '@/components/ui/ArchMark'
import { OrbitNote } from '@/components/ui/orbit'
import { Avatar, DueText, Empty, Panel, Section, Status, Tabs } from '@/components/ui/display'
import { WorkRow } from '@/components/records/WorkRow'
import { useRecord } from '@/components/records/useRecord'
import { InsightsSection, PackageRow } from '@/features/home/shared'
import { WeeklyReportSheet } from '@/features/home/WeeklyReport'
import { Meter, StatTile } from '@/components/viz/charts'
import { D_LABEL, D_TONE } from '@/features/records/ProcurementDetails'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm } from '@/store/ui'
import { cn, daysBetween, fmtDate, inr, num } from '@/utils/format'
import { can, isSiteBound, worksOnOneProject } from '@/utils/permissions'
import { budgetText, finishText, floorsDone, moneyOf, timeUsedPct } from '@/utils/project'
import { narrow, useScope, type Scope, type ScopedData } from '@/utils/scope'
import { isCriticalBlocker, MR_STAGE_LABEL, rank, toWorkItems, type WorkItem } from '@/utils/work-items'
import { computeInsights } from '@/utils/insights'
import { todayIST } from '@/data/clock'
import type { Project } from '@/types'
import { FilesBrowser } from './FilesBrowser'
import { currentOf, hasUnits, isTowerSite, thisWeekPlan, useBuildIndex, type BuildIndex } from '@/features/build/model'
import { planCounts } from '@/features/build/WeekPlanSection'
import { InspectionRow } from '@/features/build/QualitySection'
import { ProgressSection } from '@/features/build/ProgressSection'
import { QualitySection } from '@/features/build/QualitySection'
import { WeekPlanSection } from '@/features/build/WeekPlanSection'
import { UnitsSection } from '@/features/build/UnitsSection'
import { StoresSection } from '@/features/stores/StoresSection'
import { MaterialUseSection } from '@/features/stores/MaterialUseSection'
import { HeadcountSection } from '@/features/labour/HeadcountSection'
import { PassesSection } from '@/features/passes/PassesSection'
import { InvoicesSection } from '@/features/invoices/InvoicesSection'
import { NCRSection } from '@/features/ncrs/NCRSection'
import { SafetySection } from '@/features/safety/SafetySection'
import { openStoreForm } from '@/features/stores/ui'
import { PROJECT_STATUS } from './status'

// three.js is heavy and only the executive's overview draws the model: load it when needed
const SiteModelCard = lazy(() => import('@/components/viz/SiteModel').then((m) => ({ default: m.SiteModelCard })))
import { activeSection, hasStore, useProjectSections } from './sections'
import { useShell } from '@/store/shell'
import { useRoleNav } from '@/components/layout/nav'
import { BuildOverview, UnitOverview } from '@/features/build/BuildOverview'
import { FromSite } from '@/features/build/FromSite'

export function ProjectWorkspace() {
  const { projectId, section } = useParams()
  const scope = useScope()
  const setProject = useOrbit((s) => s.setProject)
  const nav = useNavigate()
  const [report, setReport] = useState(false)
  const project = scope.allowed.projects.find((p) => p.id === projectId)

  // Keep the global selector in step with the project being viewed
  useEffect(() => {
    if (project && scope.selection !== project.id) setProject(project.id)
  }, [project, scope.selection, setProject])

  const data = useMemo(() => narrow(scope.allowed, projectId ?? ''), [scope.allowed, projectId])
  const ix = useBuildIndex(scope.db, project && hasUnits(scope.db, project.id) ? project.id : undefined)
  const items = useMemo(() => toWorkItems(data, scope.db, scope.canSeeFinance), [data, scope.db, scope.canSeeFinance])
  const sections = useProjectSections(scope, project)
  const { phone: phoneNav } = useRoleNav()
  // On a wide screen the sidebar lists the sections, so the tab row would say it twice
  const sidebarOpen = useShell((s) => !s.collapsed)

  if (!project) {
    return (
      <Empty
        className="pt-24"
        text="You cannot open this project."
        action={worksOnOneProject(scope.user) ? <Button onClick={() => nav('/home')}>Go home</Button> : <Button onClick={() => nav('/projects')}>Back to projects</Button>}
      />
    )
  }

  const active = activeSection(sections, section)
  const s = PROJECT_STATUS[project.status]
  const isSite = isSiteBound(scope.user)
  const current = sections.find((x) => x.value === active)
  const tower = isSite ? project.towers.find((t) => scope.user.towerIds?.includes(t.id)) : undefined
  // On a phone the tab bar holds most of a site person's sections; the row here carries the rest
  const phoneTabs = isSite ? sections.length > 1 && sections.some((x) => !phoneNav.some((n) => n.to === x.to)) : true

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-4 max-md:pb-28 md:px-8 md:py-7">
      {isSite ? (
        // Posted here: the page is the job, not the project, so it is titled by what it holds
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-title font-semibold leading-tight">{current?.label}</h1>
            <p className="mt-0.5 text-meta leading-snug text-ink-2">{tower ? `${tower.name} · ` : ''}{project.name}, {project.location}</p>
          </div>
        </div>
      ) : (
      <>
      <div className="flex items-start gap-2.5 sm:gap-3">
        {!worksOnOneProject(scope.user) && (
          <IconButton label="Back to projects" onClick={() => nav('/projects')} className="-ml-2 shrink-0 md:hidden">
            <ArrowLeft size={18} />
          </IconButton>
        )}
        <ArchMark project={project} size={44} className="max-md:hidden" />
        <div className="min-w-0 flex-1">
          <h1 className="text-title font-semibold leading-tight">
            {project.name}
            {sidebarOpen && current && active !== 'overview' && <span className="font-normal text-ink-3 max-md:hidden"> · {current.label}</span>}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-meta text-ink-2">
            <span>{project.location}</span>
            <span>·</span>
            <span>{project.type}</span>
            <span>·</span>
            <Status tone={s.tone}>{s.label}</Status>
          </p>
        </div>
        {!isSite && (
          <Button size="sm" icon={<FileText size={14} />} onClick={() => setReport(true)} className="shrink-0">
            <span className="max-md:hidden">Weekly report</span>
            <span className="md:hidden">Report</span>
          </Button>
        )}
      </div>

      <OrbitNote className="mt-4">
        {(() => {
          const stopped = items.filter(isCriticalBlocker).sort(rank)
          const fin = finishText(project)
          const units = ix?.units.filter((u) => scope.user.role !== 'site_engineer' || u.engineerId === scope.user.id) ?? []
          const states = units.map((u) => currentOf(ix!, u)?.state)
          const waiting = states.filter((state) => state === 'waiting').length
          const rework = states.filter((state) => state === 'rework' || state === 'ncr').length
          const unitName = (count: number) => project.form === 'villa' ? (count === 1 ? 'villa' : 'villas') : (count === 1 ? 'floor' : 'floors')
          const attention = [
            stopped.length ? `${stopped.length} ${stopped.length === 1 ? 'job is' : 'jobs are'} stopped. First: ${stopped[0].title}.` : '',
            waiting ? `${waiting} ${unitName(waiting)} waiting to start or resume.` : '',
            rework ? `${rework} ${unitName(rework)} ${rework === 1 ? 'needs' : 'need'} rework.` : '',
          ].filter(Boolean).join(' ')
          return [
            `${project.progress}% done. Likely finish ${fmtDate(project.plan.likelyFinish)}, ${fin === 'On time' ? 'on time' : fin}.`,
            attention || 'No work is stopped.',
          ].join(' ')
        })()}
      </OrbitNote>
      </>
      )}

      <Tabs
        className={cn('mt-4', sidebarOpen && 'md:hidden', !phoneTabs && 'max-md:hidden', isSite && !sidebarOpen && sections.length < 2 && 'hidden')}
        tabs={sections.map((t) => ({ value: t.value, label: t.label, count: t.count }))}
        value={active}
        onChange={(v) => nav(sections.find((x) => x.value === v)!.to)}
      />

      <div className={cn('mt-4', sidebarOpen && 'md:mt-6')}>
        {active === 'overview' && <Overview project={project} data={data} items={items} scope={scope} ix={ix} />}
        {active === 'units' && ix && <UnitsSection project={project} ix={ix} scope={scope} />}
        {active === 'stores' && <StoresSection projectId={project.id} scope={scope} />}
        {active === 'progress' && ix && <ProgressSection project={project} ix={ix} scope={scope} />}
        {active === 'quality' && ix && <QualitySection ix={ix} db={scope.db} me={scope.user.id} isQC={scope.user.role === 'qc'} />}
        {active === 'safety' && <SafetySection projectId={project.id} scope={scope} />}
        {active === 'ncrs' && <NCRSection projectId={project.id} scope={scope} />}
        {active === 'plan' && ix && <WeekPlanSection ix={ix} db={scope.db} project={project} user={scope.user} />}
        {active === 'work' && <WorkSection project={project} data={data} items={items} scope={scope} ix={ix} />}
        {active === 'passes' && <PassesSection projectId={project.id} scope={scope} />}
        {active === 'materials' && <MaterialsSection project={project} data={data} scope={scope} />}
        {active === 'invoices' && <InvoicesSection projectId={project.id} scope={scope} />}
        {active === 'labour' && <HeadcountSection project={project} scope={scope} />}
        {active === 'usage' && <MaterialUseSection projectId={project.id} scope={scope} />}
        {active === 'documents' && <FilesBrowser key={project.id} project={project} data={data} scope={scope} />}
      </div>
      {report && <WeeklyReportSheet projectIds={[project.id]} onClose={() => setReport(false)} />}
    </div>
  )
}

function Row({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-hover">
      {children}
    </button>
  )
}

/* ── Overview ─────────────────────────────────────────────────────── */

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Work done against time used: the simplest honest read of schedule health */
function DoneVsTime({ project }: { project: Project }) {
  const used = timeUsedPct(project)
  const behind = used - project.progress
  return (
    <div className="flex flex-col gap-3">
      <Meter label="Work done" detail={`${project.progress}%`} pct={project.progress} severity={behind > 8 ? 'warn' : 'ok'} />
      <Meter label="Time used" detail={`${used}%`} pct={used} severity="ok" />
      <p className="text-meta text-ink-2">
        {behind > 2 ? `Work is ${behind} points behind the time used.` : behind < -2 ? `Work is ${-behind} points ahead of the time used.` : 'Work is keeping up with time.'}
      </p>
    </div>
  )
}

function KeyNumbers({ project }: { project: Project }) {
  const late = project.status !== 'on_track'
  const soldPct = Math.round((project.homes.sold / project.homes.total) * 100)
  return (
    <Panel className="flex flex-col divide-y divide-line">
      <div className="p-4"><DoneVsTime project={project} /></div>
      <div className="grid grid-cols-2 divide-x divide-line">
        <div className="p-3 sm:p-4">
          <p className="text-meta font-medium text-ink-2">Likely finish</p>
          <p className="mt-0.5 text-[17px] font-semibold leading-6 tracking-[-0.01em] sm:text-[20px] sm:leading-7">{fmtDate(project.plan.likelyFinish)}</p>
          <p className={cn('text-meta font-semibold', project.status === 'delayed' ? 'text-accent' : late ? 'text-warn' : 'text-ok')}>{finishText(project)}</p>
          <p className="text-meta text-ink-2">Promised {fmtDate(project.plan.plannedFinish)}</p>
        </div>
        <div className="p-3 sm:p-4">
          <p className="text-meta font-medium text-ink-2">Homes sold</p>
          <p className="mt-0.5 text-[17px] font-semibold leading-6 tracking-[-0.01em] tnum sm:text-[20px] sm:leading-7">{num(project.homes.sold)} <span className="text-label font-medium text-ink-2 sm:text-body">of {num(project.homes.total)}</span></p>
          <p className="text-meta text-ink-2">{soldPct}% sold</p>
        </div>
      </div>
    </Panel>
  )
}

function MoneyPanel({ project }: { project: Project }) {
  const m = moneyOf(project)
  if (!m) return null
  const over = m.overBy > 1_00_000
  const freePct = Math.max(0, 100 - m.spentPct - m.committedPct)
  return (
    <Section tour="project-money" title="Money">
      <Panel className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-meta font-medium text-ink-2">Budget</span>
          <span className="text-body font-semibold tnum">{inr(m.budget)}</span>
        </div>
        <div className="mt-2 flex h-[10px] overflow-hidden rounded-[4px] bg-subtle" role="img" aria-label={`${m.spentPct}% spent, ${m.committedPct}% given in orders and contracts, ${freePct}% free`}>
          <span className="h-full bg-tint" style={{ width: `${m.spentPct}%` }} />
          <span className="h-full bg-tint/35" style={{ width: `${m.committedPct}%` }} />
        </div>
        <dl className="mt-3 flex flex-col gap-1.5 text-label">
          <div className="flex justify-between gap-3"><dt className="flex items-center gap-2"><span className="size-2 rounded-full bg-tint" />Spent</dt><dd className="tnum">{inr(m.spent)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="flex items-center gap-2"><span className="size-2 rounded-full bg-tint/35" />Given in orders</dt><dd className="tnum">{inr(m.committed)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="flex items-center gap-2"><span className="size-2 rounded-full bg-subtle ring-1 ring-line" />Not yet given</dt><dd className="tnum">{inr(m.free)}</dd></div>
        </dl>
        <div className="mt-3 border-t border-line pt-3 text-label">
          <div className="flex justify-between gap-3"><span className="text-ink-2">Likely final cost</span><span className="font-semibold tnum">{inr(m.likelyCost)}</span></div>
          <p className={cn('mt-0.5 text-right text-meta font-semibold', over ? 'text-bad' : 'text-ok')}>{budgetText(m)}</p>
          {m.billsWaiting > 0 && (
            <div className="mt-2 flex justify-between gap-3"><span className="text-ink-2">Contractor bills waiting</span><span className="font-semibold tnum">{inr(m.billsWaiting)}</span></div>
          )}
        </div>
      </Panel>
    </Section>
  )
}

/** Four facts about the site this week */
function OnSite({ project, data }: { project: Project; data: ScopedData }) {
  const workers = data.workPackages.reduce((n, w) => n + w.workforce, 0)
  const byDate = new Map<string, number>()
  data.dprs.filter((d) => d.status !== 'draft').forEach((d) => byDate.set(d.date, (byDate.get(d.date) ?? 0) + d.workforce))
  const trend = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-8).map(([, n]) => n)
  const last = data.dprs.filter((d) => d.status !== 'draft').sort((a, b) => b.date.localeCompare(a.date))[0]
  const quietDays = last ? daysBetween(last.date, todayIST()) : undefined
  // Floor speed only means something while floors are still going up
  const slowest = project.towers.filter((t) => t.cycle && (floorsDone(t) ?? project.floors) < project.floors).sort((a, b) => b.cycle!.actual - b.cycle!.plan - (a.cycle!.actual - a.cycle!.plan))[0]

  return (
    <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
      <StatTile label="Workers on site" value={num(workers)} trend={trend.length > 2 ? trend : undefined} />
      {slowest?.cycle ? (
        <StatTile
          label={`${slowest.name}: days a floor`}
          value={slowest.cycle.actual}
          delta={slowest.cycle.actual > slowest.cycle.plan ? `Plan is ${slowest.cycle.plan}` : 'Same as plan'}
          deltaGood={slowest.cycle.actual <= slowest.cycle.plan}
        />
      ) : (
        <StatTile label="Stage" value={<span className="block truncate text-[17px] leading-8">{project.stage}</span>} />
      )}
      <StatTile
        label="Last daily report"
        value={quietDays === undefined ? 'None' : quietDays === 0 ? 'Today' : quietDays === 1 ? 'Yesterday' : `${quietDays} days ago`}
        delta={quietDays === undefined || quietDays > 1 ? 'Ask the site' : undefined}
      />
      <StatTile label="Days without accident" value={project.safeDays} />
    </div>
  )
}

function Targets({ project, data }: { project: Project; data: ScopedData }) {
  const { open } = useRecord()
  const milestones = data.milestones.filter((m) => m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5)
  return (
    <Section title="Targets">
      <Panel>
        <div className="flex items-center gap-3 border-b border-line bg-canvas/60 px-4 py-3">
          <span className="min-w-0 flex-1 text-label font-semibold">Giving homes to buyers</span>
          <span className="shrink-0 text-right text-meta">
            <span className="block text-ink-2">Promised {fmtDate(project.plan.plannedFinish)}</span>
            <span className={cn('block font-semibold', project.status === 'on_track' ? 'text-ok' : project.status === 'delayed' ? 'text-accent' : 'text-warn')}>Likely {fmtDate(project.plan.likelyFinish)}</span>
          </span>
        </div>
        {milestones.length === 0 && <Empty text="No targets coming up." className="py-8" />}
        {milestones.map((m) => (
          <Row key={m.id} onClick={m.workPackageId ? () => open({ kind: 'work_package', id: m.workPackageId! }) : undefined}>
            <span className="min-w-0 flex-1 text-label">{m.name}</span>
            {m.status === 'delayed' ? <span className="shrink-0 text-meta font-medium text-accent">{days(m.delayDays ?? 0)} late</span> : <DueText date={m.due} />}
          </Row>
        ))}
      </Panel>
    </Section>
  )
}

/** Who runs the project, with a way to reach them */
function Team({ project, scope }: { project: Project; scope: Scope }) {
  const { db, user } = scope
  const nav = useNavigate()
  const createConversation = useOrbit((s) => s.createConversation)
  const roleOrder: Record<string, number> = {
    project_manager: 0,
    project_lead: 1,
    site_engineer: 2,
    qc: 3,
    safety: 4,
    stores: 5,
    executive: 6,
  }
  const seen = new Set<string>()
  const people = [
    ...[project.pmId, ...project.siteManagerIds].map((id) => db.users.find((u) => u.id === id)),
    ...db.users.filter((u) => u.isActive !== false && u.projectIds.includes(project.id) && ['project_lead', 'qc', 'safety', 'stores'].includes(u.role)),
  ]
    .filter((u): u is NonNullable<typeof u> => {
      if (!u || seen.has(u.id)) return false
      seen.add(u.id)
      return true
    })
    .sort((a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9) || a.name.localeCompare(b.name))
  const contractors = db.orgs.filter((o) => o.type === 'contractor' && project.orgIds.includes(o.id))
  const message = (id: string) => {
    const u = db.users.find((x) => x.id === id)
    const c = createConversation({ kind: 'dm', name: `${user.name} and ${u?.name}`, projectId: project.id, memberIds: [id] })
    nav(`/chat/${c.id}`)
  }
  return (
    <Section title={`People · ${people.length}`}>
      <Panel>
        {people.map((u) => (
          <div key={u.id} className="flex items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0 sm:px-4">
            <Avatar user={u} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold leading-snug text-ink">{u.name}</span>
              <span className="block truncate text-meta leading-snug text-ink-2">{u.unitsLabel ? `${u.title} · ${u.unitsLabel}` : u.title}</span>
            </span>
            {u.id !== user.id && <Button size="sm" onClick={() => message(u.id)}>Chat</Button>}
          </div>
        ))}
        {contractors.length > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-meta text-ink-2">
            <span className="font-semibold text-ink">Contractors: </span>
            {contractors.map((o) => o.name).join(', ')}
          </p>
        )}
      </Panel>
    </Section>
  )
}

function Overview({ project, data, items, scope, ix }: { project: Project; data: ScopedData; items: WorkItem[]; scope: Scope; ix?: BuildIndex }) {
  const blockers = items.filter(isCriticalBlocker).sort(rank)
  const insights = useMemo(() => computeInsights({ ...scope, view: data, selection: project.id }), [scope, data, project.id])
  const showModel = scope.user.role === 'executive' || scope.user.role === 'project_manager' || scope.user.role === 'project_lead'
  const nav = useNavigate()
  const hasTargets = data.milestones.some((m) => m.status !== 'done')

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        {showModel && (
          <div data-tour="project-model"><Suspense fallback={<div className={cn('animate-pulse rounded-panel bg-subtle', ix ? 'h-[420px]' : 'h-[320px]')} />}>
            <SiteModelCard project={project} ix={ix} height={ix ? 420 : 320} onUnit={(id) => nav(`/projects/${project.id}/units/${id}`)} />
          </Suspense></div>
        )}
        {/* Villa sites are read villa by villa; tower sites by workers and floors */}
        {ix && !isTowerSite(ix) ? <BuildOverview ix={ix} base={`/projects/${project.id}`} /> : <OnSite project={project} data={data} />}
        {ix && !isTowerSite(ix) && <UnitOverview ix={ix} base={`/projects/${project.id}`} />}
        <FromSite
          ix={ix}
          projectId={project.id}
          action={<Link to={`/projects/${project.id}/${ix ? 'quality' : 'documents'}`} className="text-label font-semibold text-tint hover:underline">{ix ? 'Open QC & files' : 'All files'}</Link>}
        />
        {/* The Orbit note already says when nothing is stopped */}
        {blockers.length > 0 && (
          <Section title="Stopped work">
            <Panel>{blockers.slice(0, 5).map((i) => <WorkRow key={`${i.kind}-${i.ref.id}`} item={i} showProject={false} />)}</Panel>
          </Section>
        )}
        {hasTargets && <Targets project={project} data={data} />}
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <KeyNumbers project={project} />
        <MoneyPanel project={project} />
        <InsightsSection insights={insights} />
        <Team project={project} scope={scope} />
      </div>
    </div>
  )
}

/* ── Work: everything to do on this project, worst first ─────────── */

function SiteWork({ project, ix, scope }: { project: Project; ix: BuildIndex; scope: Scope }) {
  const { db, user } = scope
  const base = `/projects/${project.id}`
  const engineer = user.role === 'site_engineer'
  const qc = user.role === 'qc'
  const keeper = user.role === 'stores'
  const myUnits = ix.units.filter((u) => u.engineerId === user.id)
  const myUnitIds = new Set(myUnits.map((u) => u.id))
  const plan = engineer ? thisWeekPlan(db, project.id, user.id) : undefined
  const planTotal = plan ? planCounts(ix, plan) : undefined
  const attention = myUnits.map((unit) => ({ unit, current: currentOf(ix, unit) }))
    .filter(({ current }) => current && ['waiting', 'rework', 'ncr'].includes(current.state))
    .sort((a, b) => {
      const order = { waiting: 0, ncr: 1, rework: 2 }
      return order[a.current!.state as keyof typeof order] - order[b.current!.state as keyof typeof order]
    })
    .slice(0, 5)
  const inspections = ix.inspections.filter((i) => i.status === 'requested' && (!qc || i.inspectorId === user.id))
  const myInspections = ix.inspections.filter((i) => myUnitIds.has(i.unitId) && i.status === 'requested')
  const rework = ix.inspections.filter((i) => i.status === 'rework' && (!engineer || myUnitIds.has(i.unitId)))
  const requests = db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued') && (!engineer || r.requestedById === user.id))

  if (qc) return (
    <Section title={`Inspections waiting for me, ${inspections.length}`} action={<Link to={`${base}/quality`} className="text-label font-medium text-tint hover:underline">Open QC</Link>}>
      <Panel>
        {inspections.length ? inspections.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} />) : <Empty text="No inspections are waiting for you." className="py-6" />}
        {inspections.length > 5 && <Link to={`${base}/quality`} className="block px-4 py-3 text-label font-medium text-tint hover:bg-hover">View all {inspections.length} inspections</Link>}
      </Panel>
    </Section>
  )

  if (keeper) return (
    <Section title={`Store requests waiting, ${requests.length}`} action={<Link to={`${base}/stores?view=requests`} className="text-label font-medium text-tint hover:underline">Open requests</Link>}>
      <Panel>
        {requests.length ? requests.slice(0, 5).map((r) => {
          const material = db.boq.find((b) => b.id === r.itemId)
          const unit = db.units.find((u) => u.id === r.unitId)
          return <Row key={r.id} onClick={() => openStoreForm({ kind: 'issue', requestId: r.id })}><span className="min-w-0 flex-1 text-label font-medium">{material?.name ?? r.code}<span className="block text-meta font-normal text-ink-2">{r.code} · {unit?.name ?? 'Site'} · {r.status === 'part_issued' ? 'Part issued' : 'Waiting to issue'}</span></span><DueText date={r.neededBy} /></Row>
        }) : <Empty text="No material requests are waiting to be issued." className="py-6" />}
        {requests.length > 5 && <Link to={`${base}/stores?view=requests`} className="block px-4 py-3 text-label font-medium text-tint hover:bg-hover">View all {requests.length} requests</Link>}
      </Panel>
    </Section>
  )

  if (engineer) return (
    <Section title="My site work" action={<Link to={`${base}/plan`} className="text-label font-medium text-tint hover:underline">Open week plan</Link>}>
      <Panel>
        <Link to={`${base}/plan`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 hover:bg-hover">
          <span className="text-label font-medium">This week's plan<span className="block text-meta font-normal text-ink-2">{planTotal ? `${planTotal.done} of ${planTotal.total} approved by QC` : 'No plan posted this week'}</span></span>
          <span className="text-meta font-medium text-tint">{planTotal ? 'View plan' : 'Make plan'}</span>
        </Link>
        {attention.map(({ unit, current }) => <Link key={unit.id} to={`${base}/units/${unit.id}`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 hover:bg-hover"><span className="text-label font-medium">{unit.name}<span className="block text-meta font-normal text-ink-2">{ix.stages[current!.index]?.name}</span></span><Status tone={current!.state === 'waiting' ? 'accent' : 'bad'}>{current!.state === 'waiting' ? 'Waiting' : current!.state === 'ncr' ? 'NCR open' : 'Rework'}</Status></Link>)}
        {rework.length > 0 && <Link to={`${base}/quality?tab=rework`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-label hover:bg-hover"><span>Rework to fix</span><span className="font-semibold text-bad tnum">{rework.length}</span></Link>}
        {myInspections.length > 0 && <Link to={`${base}/quality`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-label hover:bg-hover"><span>Waiting for QC</span><span className="font-semibold tnum">{myInspections.length}</span></Link>}
        {hasStore(db, project.id) && requests.length > 0 && <Link to={`${base}/stores?view=requests`} className="flex items-center justify-between gap-3 px-4 py-3 text-label hover:bg-hover"><span>Material requests waiting</span><span className="font-semibold tnum">{requests.length}</span></Link>}
      </Panel>
    </Section>
  )

  const livePlans = db.weekPlans.filter((p) => p.projectId === project.id && thisWeekPlan(db, project.id, p.engineerId)?.id === p.id)
  const openLines = livePlans.reduce((n, p) => { const c = planCounts(ix, p); return n + c.total - c.done }, 0)
  return (
    <Section title="Site work">
      <Panel>
        <Link to={`${base}/plan`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-label hover:bg-hover"><span>This week's work to finish</span><span className="font-semibold tnum">{openLines}</span></Link>
        <Link to={`${base}/quality`} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-label hover:bg-hover"><span>Waiting for QC</span><span className="font-semibold tnum">{inspections.length}</span></Link>
        <Link to={`${base}/quality?tab=rework`} className={cn('flex items-center justify-between gap-3 px-4 py-3 text-label hover:bg-hover', hasStore(db, project.id) && 'border-b border-line')}><span>Rework to fix</span><span className="font-semibold tnum">{rework.length}</span></Link>
        {hasStore(db, project.id) && <Link to={`${base}/stores?view=requests`} className="flex items-center justify-between gap-3 px-4 py-3 text-label hover:bg-hover"><span>Store requests waiting</span><span className="font-semibold tnum">{requests.length}</span></Link>}
      </Panel>
    </Section>
  )
}

function WorkSection({ project, data, items, scope, ix }: { project: Project; data: ScopedData; items: WorkItem[]; scope: Scope; ix?: BuildIndex }) {
  const [showDone, setShowDone] = useState(false)
  const today = todayIST()
  const { allowed } = scope
  const open = items.filter((i) => !i.isDone && (i.kind === 'task' || i.kind === 'issue' || i.kind === 'rfi')).sort(rank)
  const done = items.filter((i) => i.isDone && (i.kind === 'task' || i.kind === 'issue' || i.kind === 'rfi')).sort((a, b) => b.sortAt.localeCompare(a.sortAt))
  const age = (i: WorkItem) => {
    const from = i.kind === 'issue' ? allowed.issues.find((x) => x.id === i.ref.id)?.createdAt.slice(0, 10) : allowed.rfis.find((x) => x.id === i.ref.id)?.raisedOn
    const n = from ? daysBetween(from, today) : 0
    return `Open for ${days(n)}${i.meta ? ` · ${i.meta}` : ''}`
  }
  const packages = [...data.workPackages].sort((a, b) => {
    const r = { blocked: 0, delayed: 1, at_risk: 2, on_track: 3, not_started: 4 }
    return r[a.status] - r[b.status]
  })

  const actions = [
    { label: 'New task', kind: 'task', allowed: can(scope.user, 'task.create') },
    { label: 'Report problem', kind: 'issue', allowed: can(scope.user, 'issue.create') },
    { label: 'Ask design team', kind: 'rfi', allowed: can(scope.user, 'rfi.create') },
  ].filter((a) => a.allowed)

  return (
    <div className="flex flex-col gap-6">
      {ix && <SiteWork project={project} ix={ix} scope={scope} />}
      <div className={cn('grid grid-cols-1 gap-6', packages.length > 0 && 'lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8')}>
      <div className="flex min-w-0 flex-col gap-4">
        {(open.length > 0 || done.length > 0 || actions.length > 0) && <Section title={`Open tasks, problems and questions, ${open.length}`}>
          <Panel>
            {open.length === 0 && <Empty text="No open tasks, problems or questions on this project." className="py-6" action={actions.length ? <div className="flex flex-wrap justify-center gap-2">{actions.map((a) => <Button key={a.kind} size="sm" onClick={() => openForm({ kind: a.kind as 'task' | 'issue' | 'rfi', prefill: { projectId: project.id } })}>{a.label}</Button>)}</div> : undefined} />}
            {open.map((i) => <WorkRow key={i.ref.id} item={i} showProject={false} showKind meta={i.kind === 'task' ? undefined : age(i)} />)}
          </Panel>
        </Section>}
        {open.length > 0 && actions.length > 0 && <div className="flex flex-wrap gap-2">{actions.map((a) => <Button key={a.kind} size="sm" onClick={() => openForm({ kind: a.kind as 'task' | 'issue' | 'rfi', prefill: { projectId: project.id } })}>{a.label}</Button>)}</div>}
        {done.length > 0 && (
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="self-start text-label font-semibold text-tint">
            {showDone ? 'Hide done' : `Show done, ${done.length}`}
          </button>
        )}
        {showDone && (
          <Panel>
            {done.map((i) => <WorkRow key={i.ref.id} item={i} showProject={false} />)}
          </Panel>
        )}
      </div>
      {packages.length > 0 && <Section title="Work types">
        <Panel>
          {packages.map((w) => <PackageRow key={w.id} wp={w} />)}
        </Panel>
      </Section>}
      </div>
    </div>
  )
}

/* ── Material ─────────────────────────────────────────────────────── */

function MaterialsSection({ project, data, scope }: { project: Project; data: ScopedData; scope: Scope }) {
  const { open } = useRecord()
  const { db, user, canSeeFinance } = scope
  void project
  const requests = [...data.materialRequests].sort((a, b) => (a.stage === 'fulfilled' ? 1 : 0) - (b.stage === 'fulfilled' ? 1 : 0) || a.requiredBy.localeCompare(b.requiredBy))
  const deliveries = [...data.deliveries].sort((a, b) => (a.status === 'received' ? 1 : 0) - (b.status === 'received' ? 1 : 0) || a.expected.localeCompare(b.expected))
  const shortages = data.stock
    .map((s) => ({ ...s, runway: s.dailyBurn ? Math.floor(s.onHand / s.dailyBurn) : 99 }))
    .sort((a, b) => a.runway - b.runway)

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
        <Section title="Stock">
          <Panel>
            {shortages.length === 0 && <Empty text="No stock added." className="py-8" />}
            {shortages.map((s) => (
              <div key={s.id} className="border-b border-line px-4 py-3 last:border-b-0">
                <Meter
                  label={s.material}
                  detail={s.runway === 0 ? 'Less than 1 day' : `${s.runway} ${s.runway === 1 ? 'day' : 'days'} left`}
                  pct={Math.min(100, (s.runway / 14) * 100)}
                  severity={s.runway <= 2 ? 'bad' : s.runway <= 5 ? 'warn' : 'ok'}
                />
                <div className="mt-1 flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-meta text-ink-2">{s.spec} · {num(s.onHand)} {s.unit} in stock · uses {num(s.dailyBurn)} per day</span>
                  {s.runway <= 5 && can(user, 'mr.create') && (
                    <button
                      onClick={() => openForm({ kind: 'material_request', prefill: { projectId: project.id, material: s.material, spec: s.spec, unit: s.unit, urgency: s.runway <= 2 ? 'critical' : 'urgent', reason: `${s.material} will last ${s.runway === 0 ? 'less than 1 day' : `${s.runway} days`}.` } })}
                      className="shrink-0 text-meta font-semibold text-tint"
                    >
                      Ask
                    </button>
                  )}
                </div>
              </div>
            ))}
          </Panel>
        </Section>
        <Section title="Deliveries">
          <Panel>
            {deliveries.length === 0 && <Empty text="No deliveries." className="py-8" />}
            {deliveries.map((d) => (
              <Row key={d.id} onClick={() => open({ kind: 'delivery', id: d.id })}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{d.material}</span>
                  <span className="block truncate text-meta text-ink-2">{d.code} · {db.orgs.find((o) => o.id === d.vendorId)?.name} · {num(d.qty)} {d.unit}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <Status tone={D_TONE[d.status]}>{D_LABEL[d.status]}</Status>
                  {d.status !== 'received' && <DueText date={d.expected} />}
                </span>
              </Row>
            ))}
          </Panel>
        </Section>
        <Section title="Material requests">
          <Panel>
            {requests.length === 0 && <Empty text="No material requests." className="py-8" />}
            {requests.map((m) => (
              <Row key={m.id} onClick={() => open({ kind: 'material_request', id: m.id })}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{m.material}, {num(m.qty)} {m.unit}</span>
                  <span className="block truncate text-meta text-ink-2">{m.code} · {m.spec}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <Status tone={m.stage === 'fulfilled' ? 'ok' : m.stage === 'rejected' ? 'bad' : 'neutral'}>{MR_STAGE_LABEL[m.stage]}</Status>
                  {m.stage !== 'fulfilled' && <DueText date={m.requiredBy} />}
                </span>
              </Row>
            ))}
          </Panel>
        </Section>
        <Section title="Orders">
          <Panel>
            {data.purchaseOrders.length === 0 && <Empty text="No orders." className="py-8" />}
            {data.purchaseOrders.map((p) => (
              <Row key={p.id} onClick={() => open({ kind: 'purchase_order', id: p.id })}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{p.code}, {db.orgs.find((o) => o.id === p.vendorId)?.name}</span>
                  <span className="block truncate text-meta text-ink-2">{p.lines[0]?.material} · comes {fmtDate(p.deliveryDate)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  {canSeeFinance && p.total !== undefined && <span className="text-label font-medium tnum">{inr(p.total)}</span>}
                  <Status tone={p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'bad' : 'neutral'}>{p.status === 'pending' ? 'Waiting for approval' : p.status === 'approved' ? 'Approved' : p.status === 'rejected' ? 'Rejected' : 'Changes needed'}</Status>
                </span>
              </Row>
            ))}
          </Panel>
        </Section>
      </div>
    </>
  )
}
