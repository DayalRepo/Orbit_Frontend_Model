import { useMemo, useState } from 'react'
import { Check, FileText, Package } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Section } from '@/components/ui/display'
import { AllClearDoodle, SkylineScene } from '@/components/ui/illustrations'
import { WorkRow } from '@/components/records/WorkRow'
import { useRecord } from '@/components/records/useRecord'
import { ProjectRow } from '@/features/projects/ProjectRow'
import { openForm } from '@/store/ui'
import { todayIST } from '@/data/clock'
import { computeInsights } from '@/utils/insights'
import { cn, fmtTime } from '@/utils/format'
import { can } from '@/utils/permissions'
import { useScope, type Scope } from '@/utils/scope'
import { isCriticalBlocker, myWork, rank, toWorkItems, type WorkItem } from '@/utils/work-items'
import { DaySummary, executiveSummary, managerSummary } from './DaySummary'
import { AgendaRow, InsightsSection } from './shared'
import { WeeklyReportSheet } from './WeeklyReport'
import { EngineerHome, QCHome } from '@/features/build/BuildHomes'
import { hasUnits } from '@/features/build/model'
import { StoresHome } from '@/features/stores/StoresHome'
import { VillaManagerHome } from './VillaManagerHome'

function useItems(scope: Scope) {
  return useMemo(() => toWorkItems(scope.view, scope.db, scope.canSeeFinance), [scope])
}

export function HomePage() {
  const scope = useScope()
  if (scope.user.role === 'executive') return <ExecutiveHome scope={scope} />
  // Villa sites run unit by unit: the manager, QC and site engineers each get their part of it
  const build = scope.selected && hasUnits(scope.db, scope.selected.id) ? scope.selected : scope.allowed.projects.find((p) => hasUnits(scope.db, p.id))
  if (scope.user.role === 'project_manager') return build ? <VillaManagerHome scope={scope} project={build} /> : <ManagerHome scope={scope} />
  if (scope.user.role === 'qc' && build) return <QCHome scope={scope} project={build} />
  if (scope.user.role === 'stores' && build) return <StoresHome scope={scope} project={build} />
  if (scope.user.role === 'site_engineer' && build) return <EngineerHome scope={scope} project={build} />
  return <SiteHome scope={scope} />
}

function PageWrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[820px] flex-col gap-8 px-4 py-4 md:px-8 md:py-8">{children}</div>
}

function SeeAll({ to, count, shown }: { to: string; count: number; shown: number }) {
  if (count <= shown) return null
  return <Link to={to} className="text-label font-medium text-tint hover:underline">See all {count}</Link>
}

/** Every project in view, one row each, with its first stopped job */
function ProjectsList({ scope, items, title }: { scope: Scope; items: WorkItem[]; title: string }) {
  const [report, setReport] = useState(false)
  const projects = scope.view.projects
  return (
    <Section
      tour="exec-projects"
      title={title}
      action={<button data-tour="weekly-report" onClick={() => setReport(true)} className="text-label font-medium text-tint hover:underline">Weekly report</button>}
    >
      <Panel>
        {projects.map((p) => (
          <ProjectRow key={p.id} project={p} blockers={items.filter((i) => i.projectId === p.id && isCriticalBlocker(i)).sort(rank)} />
        ))}
      </Panel>
      {report && <WeeklyReportSheet projectIds={projects.map((p) => p.id)} onClose={() => setReport(false)} />}
    </Section>
  )
}

// ── Executive: decisions, then every project in one line ─────────

function ExecutiveHome({ scope }: { scope: Scope }) {
  const { user, view, selection } = scope
  const items = useItems(scope)
  const insights = useMemo(() => computeInsights(scope), [scope])

  const blockers = items.filter(isCriticalBlocker).length
  const approvals = items.filter((i) => i.kind === 'approval' && !i.isDone && i.responsibleId === user.id)
  const escalations = items.filter((i) => i.isEscalated && i.escalatedToId === user.id && !i.isDone)
  const decisions = myWork(items, user)

  return (
    <PageWrap>
      <div data-tour="exec-summary"><DaySummary
        sentences={executiveSummary({
          approvals: approvals.length,
          approvalValue: approvals.reduce((s, i) => s + (i.amount ?? 0), 0),
          escalations: escalations.length,
          blockers,
          lateDeliveries: view.deliveries.filter((d) => d.status === 'delayed').length,
          projects: view.projects,
        })}
      /></div>

      <Section tour="exec-decide" title="You need to decide" action={<SeeAll to="/work" count={decisions.length} shown={6} />}>
        <Panel>
          {decisions.length === 0 ? (
            <Empty illustration={<SkylineScene width={168} />} text={selection === 'all' ? 'Nothing for you today.' : 'Nothing is waiting for you here.'} />
          ) : (
            decisions.slice(0, 6).map((i) => <AgendaRow key={i.ref.id} item={i} />)
          )}
        </Panel>
      </Section>

      <ProjectsList scope={scope} items={items} title={selection === 'all' ? 'All projects' : 'This project'} />

      <div className="-mt-5 text-right"><Link to="/insights" className="text-label font-medium text-tint hover:underline">See all insights →</Link></div>

      <div data-tour="exec-insights"><InsightsSection insights={insights} /></div>
    </PageWrap>
  )
}

// ── Project Manager: today, what is stopped, what to check ───────

function ManagerHome({ scope }: { scope: Scope }) {
  const { user, view } = scope
  const items = useItems(scope)
  const insights = useMemo(() => computeInsights(scope), [scope])

  const approvals = items.filter((i) => i.kind === 'approval' && !i.isDone && i.responsibleId === user.id).sort(rank)
  const reports = items.filter((i) => i.kind === 'dpr' && i.status === 'Waiting for check')
  const overdueRFIs = items.filter((i) => i.kind === 'rfi' && i.isOverdue && !i.isDone).length
  const stopped = items.filter((i) => !i.isDone && i.isBlocked && (i.kind === 'task' || i.kind === 'issue' || i.kind === 'material_request')).sort(rank)
  // Stopped work has its own list, so it is not repeated under Today
  const today = myWork(items, user).filter((i) => !i.isBlocked && i.kind !== 'approval' && i.kind !== 'dpr' && (i.isOverdue || !i.due || i.due <= todayIST() || i.priority === 'critical'))

  return (
    <PageWrap>
      <DaySummary
        sentences={managerSummary({
          today: today.length,
          approvals: approvals.length,
          approvalValue: approvals.reduce((s, i) => s + (i.amount ?? 0), 0),
          dprsToReview: reports.length,
          overdueRFIs,
          projects: view.projects,
        })}
      />

      <Section title="Today" action={<SeeAll to="/work" count={today.length} shown={5} />}>
        <Panel>
          {today.length === 0 ? (
            <Empty text="Nothing for you today." illustration={<AllClearDoodle width={96} />} />
          ) : (
            today.slice(0, 5).map((i) => <WorkRow key={i.ref.id} item={i} showProject={view.projects.length > 1} showStatus={false} asAction />)
          )}
        </Panel>
      </Section>

      {stopped.length > 0 && (
        <Section title="Stopped work" action={<SeeAll to="/work?flag=stopped" count={stopped.length} shown={4} />}>
          <Panel>
            {stopped.slice(0, 4).map((i) => <WorkRow key={i.ref.id} item={i} showProject={view.projects.length > 1} showStatus={false} />)}
          </Panel>
        </Section>
      )}

      {(approvals.length > 0 || reports.length > 0) && (
        <Section title="To check">
          <Panel>
            {approvals.slice(0, 5).map((i) => <AgendaRow key={i.ref.id} item={i} />)}
            {reports.length > 0 && (
              <Link to="/work?flag=reports" className="flex items-center gap-3 px-4 py-3 hover:bg-hover">
                <FileText size={17} className="shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1 text-body font-medium">{reports.length} daily {reports.length === 1 ? 'report' : 'reports'} to check</span>
                <span className="text-label font-medium text-tint">Open</span>
              </Link>
            )}
          </Panel>
        </Section>
      )}

      <ProjectsList scope={scope} items={items} title={view.projects.length === 1 ? 'Your project' : 'Your projects'} />

      <InsightsSection insights={insights} />
    </PageWrap>
  )
}

// ── Site Engineer: the report, my tasks, what is stopped, what is running out ──

function istHour() {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()))
}

function ReportCard({ scope }: { scope: Scope }) {
  const { user, allowed, selected } = scope
  const { open } = useRecord()
  const today = todayIST()
  const towerId = user.towerIds?.[0]
  const sent = allowed.dprs.find((d) => d.status !== 'draft' && d.createdById === user.id && d.date === today)
  const draft = allowed.dprs.find((d) => d.status === 'draft' && d.createdById === user.id)
  const lateInDay = istHour() >= 18
  const prefill = { projectId: selected?.id, towerId, location: 'Floor 12', ...(draft ? { draftId: draft.id } : {}) }

  if (sent) {
    return (
      <Panel className="flex items-center gap-3 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-ok-soft text-ok"><Check size={18} strokeWidth={2.4} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Today's report is sent</span>
          <span className="block text-meta text-ink-2">{sent.submittedAt ? `At ${fmtTime(sent.submittedAt)}` : 'Sent'} · {sent.workforce} workers</span>
        </span>
        <Button size="sm" onClick={() => open({ kind: 'dpr', id: sent.id })}>View</Button>
      </Panel>
    )
  }
  return (
    <Panel className="p-4">
      <div className="flex items-start gap-3">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-control', lateInDay ? 'bg-accent-soft text-accent' : 'bg-subtle text-ink')}>
          <FileText size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">Today's report is not sent</span>
          <span className={cn('block text-meta', lateInDay ? 'font-semibold text-accent' : 'text-ink-2')}>
            {draft ? 'Saved, not sent yet. ' : ''}{lateInDay ? 'Please send before 7 pm.' : 'Send it before 7 pm.'}
          </span>
        </span>
      </div>
      <Button variant="primary" className="mt-3 w-full" onClick={() => openForm({ kind: 'dpr', prefill })}>
        {draft ? 'Finish report' : 'Send report'}
      </Button>
    </Panel>
  )
}

function SiteHome({ scope }: { scope: Scope }) {
  const { user, view, selected } = scope
  const items = useItems(scope)
  const today = todayIST()
  const towerId = user.towerIds?.[0]

  const mine = myWork(items, user).filter((i) => !(i.kind === 'task' && i.formAction?.form === 'dpr'))
  const dueNow = mine.filter((i) => !i.due || i.due <= today || i.isOverdue)
  const list = dueNow.length ? dueNow : mine
  const stopped = items.filter((i) => !i.isDone && (i.isBlocked || (i.kind === 'issue' && i.priority === 'critical'))).sort(rank)
  const low = view.stock
    .map((s) => ({ ...s, runway: s.dailyBurn ? Math.floor(s.onHand / s.dailyBurn) : 99 }))
    .filter((s) => s.runway <= 3)
    .sort((a, b) => a.runway - b.runway)

  return (
    <PageWrap>
      <h1 className="sr-only">Home</h1>
      <ReportCard scope={scope} />

      <Section title={dueNow.length ? 'My tasks today' : 'My tasks'} action={<SeeAll to="/work" count={mine.length} shown={Math.min(6, list.length)} />}>
        <Panel>
          {list.length === 0 ? (
            <Empty text="Nothing for you today." illustration={<AllClearDoodle width={96} />} />
          ) : (
            list.slice(0, 6).map((i) => <WorkRow key={i.ref.id} item={i} showProject={false} showStatus={false} checkable asAction />)
          )}
        </Panel>
      </Section>

      {stopped.length > 0 && (
        <Section title="Stopped work">
          <Panel>
            {stopped.slice(0, 4).map((i) => <WorkRow key={i.ref.id} item={i} showProject={false} showStatus={false} />)}
          </Panel>
        </Section>
      )}

      {low.length > 0 && can(user, 'mr.create') && (
        <Section title="Running low">
          <Panel>
            {low.map((s) => (
              <div key={s.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <Package size={17} className="shrink-0 text-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{s.material} · {s.spec}</span>
                  <span className="block text-meta font-semibold text-accent">{s.runway === 0 ? 'Less than 1 day left' : `${s.runway} ${s.runway === 1 ? 'day' : 'days'} left`}</span>
                </span>
                <Button
                  size="sm"
                  onClick={() => openForm({ kind: 'material_request', prefill: { projectId: selected?.id, towerId, material: s.material, spec: s.spec, unit: s.unit, urgency: s.runway <= 1 ? 'critical' : 'urgent', reason: `${s.material} will last ${s.runway === 0 ? 'less than 1 day' : `${s.runway} days`}.` } })}
                >
                  Ask for more
                </Button>
              </div>
            ))}
          </Panel>
        </Section>
      )}
    </PageWrap>
  )
}
