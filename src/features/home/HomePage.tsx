import { useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronRight, FileText, Package, ShieldAlert, Truck } from 'lucide-react'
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
import { cn, dueLabel, fmtTime } from '@/utils/format'
import { can } from '@/utils/permissions'
import { useScope, type Scope } from '@/utils/scope'
import { isCriticalBlocker, myWork, rank, toWorkItems, type WorkItem } from '@/utils/work-items'
import { DaySummary, executiveSummary, managerSummary } from './DaySummary'
import { AgendaRow, InsightsSection } from './shared'
import { WeeklyReportSheet } from './WeeklyReport'
import { EngineerHome, QCHome } from '@/features/build/BuildHomes'
import { hasUnits, openInspection } from '@/features/build/model'
import { StoresHome } from '@/features/stores/StoresHome'
import { SafetyHome } from '@/features/safety/SafetyHome'
import { openStoreForm } from '@/features/stores/ui'
import { act } from '@/store/build'
import { decideStorePO, fmtQty, itemStats } from '@/store/stores'
import { toast } from '@/store/ui'
import { inr } from '@/utils/format'
import { VillaManagerHome } from './VillaManagerHome'

function useItems(scope: Scope) {
  return useMemo(() => toWorkItems(scope.view, scope.db, scope.canSeeFinance), [scope])
}

export function HomePage() {
  const scope = useScope()
  if (scope.user.role === 'executive') return <ExecutiveHome scope={scope} />
  if (scope.user.role === 'safety') return <SafetyHome scope={scope} />
  // Project Lead oversees all projects when "All projects" is selected, or drills into a specific site dashboard
  if (scope.user.role === 'project_lead') {
    if (scope.selection === 'all' || !scope.selected) return <ProjectLeadHome scope={scope} />
    return hasUnits(scope.db, scope.selected.id) ? <VillaManagerHome scope={scope} project={scope.selected} /> : <ManagerHome scope={scope} />
  }
  // Villa sites run unit by unit: the manager, QC and site engineers each get their part of it
  const build = scope.selected && hasUnits(scope.db, scope.selected.id) ? scope.selected : scope.allowed.projects.find((p) => hasUnits(scope.db, p.id))
  if (scope.user.role === 'project_manager') return build ? <VillaManagerHome scope={scope} project={build} /> : <ManagerHome scope={scope} />
  if (scope.user.role === 'qc' && build) return <QCHome scope={scope} project={build} />
  if (scope.user.role === 'stores' && build) return <StoresHome scope={scope} project={build} />
  if (scope.user.role === 'site_engineer' && build) return <EngineerHome scope={scope} project={build} />
  return <SiteHome scope={scope} />
}

function PageWrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 py-4 md:px-8 md:py-8">{children}</div>
}

function SeeAll({ to, count, shown }: { to: string; count: number; shown: number }) {
  if (count <= shown) return null
  return (
    <Link to={to} className="inline-flex min-h-8 items-center gap-0.5 rounded-control px-1.5 text-label font-semibold text-tint hover:bg-tint-soft">
      <span>See all {count}</span>
      <ChevronRight size={15} strokeWidth={2} />
    </Link>
  )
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

// ── Project Lead: all-projects operational oversight ─────────────

function ProjectLeadHome({ scope }: { scope: Scope }) {
  const { user, view, db } = scope
  const items = useItems(scope)
  const insights = useMemo(() => computeInsights(scope), [scope])
  const today = todayIST()

  const blockers = items.filter(isCriticalBlocker).length
  const approvals = items.filter((i) => i.kind === 'approval' && !i.isDone && i.responsibleId === user.id)
  const escalations = items.filter((i) => i.isEscalated && i.escalatedToId === user.id && !i.isDone)
  const decisions = myWork(items, user)
  const openIndents = db.indents.filter((i) => i.status === 'pending').sort((a, b) => a.neededBy.localeCompare(b.neededBy))
  const openNCRs = db.inspections.filter((i) => i.observations.some((o) => o.ncrCode && o.status !== 'closed'))
  const overdueRework = db.inspections.filter((i) => i.status === 'rework' && i.observations.some((o) => o.status === 'open' && o.fixBy < today))
  const shortMaterials = useMemo(
    () => db.boq.map((b) => itemStats(db, b)).filter((s) => s.short > 0),
    [db],
  )
  const needsTotal = decisions.length + openNCRs.length + openIndents.length

  return (
    <PageWrap>
      <div data-tour="lead-summary">
        <DaySummary
          sentences={executiveSummary({
            approvals: approvals.length,
            approvalValue: approvals.reduce((s, i) => s + (i.amount ?? 0), 0),
            escalations: escalations.length,
            blockers,
            lateDeliveries: view.deliveries.filter((d) => d.status === 'delayed').length,
            projects: view.projects,
          })}
        />
      </div>

      <Section
        tour="lead-needs"
        title={needsTotal ? `Needs you across projects · ${needsTotal}` : 'Needs you'}
        action={<SeeAll to="/work" count={needsTotal} shown={5} />}
      >
        <Panel>
          {needsTotal === 0 && <Empty illustration={<SkylineScene width={160} />} text="Nothing is waiting for you across active projects." />}
          {decisions.slice(0, 5).map((i) => <AgendaRow key={i.ref.id} item={i} />)}
          {openNCRs.slice(0, 3).map((insp) => {
            const proj = db.projects.find((p) => p.id === insp.projectId)
            const unit = db.units.find((u) => u.id === insp.unitId)
            const o = insp.observations.find((x) => x.ncrCode && x.status !== 'closed')!
            return (
              <div key={insp.id} className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-bad-soft text-bad sm:mt-0"><ShieldAlert size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold leading-snug text-ink">{o.ncrCode}: {unit?.name ?? 'Site'} · {proj?.shortName}</p>
                  <p className="mt-0.5 line-clamp-1 text-meta text-ink-2">{o.text}</p>
                </div>
                <Button size="sm" onClick={() => openInspection(insp.id)}>Open</Button>
              </div>
            )
          })}
          {openIndents.slice(0, 3).map((ind) => {
            const proj = db.projects.find((p) => p.id === ind.projectId)
            const it = db.boq.find((b) => b.id === ind.itemId)
            const due = dueLabel(ind.neededBy)
            return (
              <div key={ind.id} className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2 sm:mt-0"><Truck size={16} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold leading-snug text-ink">Order {it?.name ?? 'material'} · {it ? fmtQty(ind.qty, it.unit) : ind.qty}</p>
                  <p className="mt-0.5 truncate text-meta text-ink-2">{ind.code} · {proj?.shortName} · Needed {due.overdue ? due.text : due.text.toLowerCase()}</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'po', projectId: ind.projectId, indentIds: [ind.id] })}>Make PO</Button>
              </div>
            )
          })}
        </Panel>
      </Section>

      <ProjectsList scope={scope} items={items} title={`All projects · ${view.projects.length}`} />

      {(overdueRework.length > 0 || shortMaterials.length > 0) && (
        <Section
          title="Site holds & rework watch"
          action={<Link to="/work?flag=stopped" className="inline-flex items-center gap-1 text-label font-semibold text-tint hover:underline">Open Work <ArrowRight size={14} /></Link>}
        >
          <Panel>
            {overdueRework.slice(0, 3).map((insp) => {
              const proj = db.projects.find((p) => p.id === insp.projectId)
              const unit = db.units.find((u) => u.id === insp.unitId)
              const stage = db.sequences[insp.projectId]?.find((s) => s.id === insp.stageId)
              return (
                <div key={insp.id} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:px-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-ink">{unit?.name ?? 'Unit'} · {stage?.name ?? 'Rework'}</p>
                    <p className="mt-0.5 truncate text-meta text-accent">{proj?.shortName} · {insp.code} · Rework past fix date</p>
                  </div>
                  <Button size="sm" onClick={() => openInspection(insp.id)}>Review</Button>
                </div>
              )
            })}
            {shortMaterials.slice(0, 3).map((s) => {
              const proj = db.projects.find((p) => p.id === s.item.projectId)
              return (
                <Link key={s.item.id} to={`/projects/${s.item.projectId}/stores`} className="flex items-center gap-3 border-b border-line px-3.5 py-3 transition-colors last:border-b-0 hover:bg-hover sm:px-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-ink">{s.item.name} · {proj?.shortName}</p>
                    <p className="mt-0.5 truncate text-meta text-accent tnum">Short by {fmtQty(s.short, s.item.unit)} · {fmtQty(Math.max(0, s.stock), s.item.unit)} in store</p>
                  </div>
                  <ChevronRight size={15} className="shrink-0 text-ink-3" />
                </Link>
              )
            })}
          </Panel>
        </Section>
      )}

      <InsightsSection insights={insights} />
    </PageWrap>
  )
}

// ── Executive: decisions, then every project in one line ─────────

function ExecutiveHome({ scope }: { scope: Scope }) {
  const { user, view, db, selection } = scope
  const items = useItems(scope)
  const insights = useMemo(() => computeInsights(scope), [scope])

  const blockers = items.filter(isCriticalBlocker).length
  const approvals = items.filter((i) => i.kind === 'approval' && !i.isDone && i.responsibleId === user.id)
  const escalations = items.filter((i) => i.isEscalated && i.escalatedToId === user.id && !i.isDone)
  const decisions = myWork(items, user)
  const scopedIds = new Set(view.projects.map((p) => p.id))
  const pendingStorePOs = db.storePOs.filter((p) => scopedIds.has(p.projectId) && p.status === 'pending')
  const pendingInvoices = (view.invoices ?? []).filter((inv) => inv.status === 'submitted' || inv.status === 'pm_verified' || inv.status === 'commercial_checked')
  const pendingValue =
    approvals.reduce((s, i) => s + (i.amount ?? 0), 0) +
    pendingStorePOs.reduce((s, p) => s + p.lines.reduce((ls, l) => ls + l.qty * l.rate, 0), 0) +
    pendingInvoices.reduce((s, inv) => s + inv.netPayableInr, 0)
  const onTrackCount = view.projects.filter((p) => p.status === 'on_track').length
  const openNcrs = (view.ncrs ?? []).filter((n) => n.status !== 'closed' && n.status !== 'void').length
  const openSafetyHazards = view.issues.filter((i) => i.category === 'Safety' && i.status !== 'resolved').length
  const totalDecisions = decisions.length + pendingStorePOs.length

  return (
    <PageWrap>
      <div data-tour="exec-summary"><DaySummary
        sentences={executiveSummary({
          approvals: approvals.length + pendingStorePOs.length,
          approvalValue: pendingValue,
          escalations: escalations.length,
          blockers,
          lateDeliveries: view.deliveries.filter((d) => d.status === 'delayed').length,
          projects: view.projects,
        })}
      /></div>

      <Panel>
        <div className="grid grid-cols-4 divide-x divide-line">
          <Link to="/work" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', totalDecisions > 0 ? 'text-accent' : 'text-ink')}>{totalDecisions}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Decisions</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{pendingStorePOs.length ? `${pendingStorePOs.length} store POs` : 'Approvals'}</span>
          </Link>
          <Link to="/projects" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className="text-[19px] font-semibold leading-none tracking-[-0.02em] tnum text-ink sm:text-[22px]">{onTrackCount}/{view.projects.length}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">On track</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">Projects</span>
          </Link>
          <Link to="/work?flag=stopped" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', blockers + openNcrs > 0 ? 'text-accent' : 'text-ink')}>{blockers + openNcrs}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Blocked/NCR</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{openSafetyHazards ? `${openSafetyHazards} safety` : 'Portfolio'}</span>
          </Link>
          <Link to="/insights" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className="truncate text-[16px] font-semibold leading-none tracking-[-0.02em] tnum text-ink sm:text-[19px]">{inr(pendingValue)}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Pending INR</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{pendingInvoices.length} bills</span>
          </Link>
        </div>
      </Panel>

      <Section tour="exec-decide" title={totalDecisions ? `You need to decide · ${totalDecisions}` : 'You need to decide'} action={<SeeAll to="/work" count={totalDecisions} shown={6} />}>
        <Panel>
          {totalDecisions === 0 ? (
            <Empty illustration={<SkylineScene width={168} />} text={selection === 'all' ? 'Nothing for you today.' : 'Nothing is waiting for you here.'} />
          ) : (
            <>
              {decisions.slice(0, 5).map((i) => <AgendaRow key={i.ref.id} item={i} />)}
              {pendingStorePOs.slice(0, 3).map((po) => {
                const proj = db.projects.find((p) => p.id === po.projectId)
                const vendor = db.orgs.find((o) => o.id === po.vendorId)
                const total = po.lines.reduce((s, l) => s + l.qty * l.rate, 0)
                return (
                  <div key={po.id} className="flex flex-wrap items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:px-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink">{po.code} · {vendor?.name ?? 'Supplier'}</p>
                      <p className="mt-0.5 truncate text-meta text-ink-2 tnum">{proj?.shortName} · Store PO · {inr(total)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button size="sm" onClick={() => { act((draft, me) => decideStorePO(draft, me, po.id, 'rejected')); toast(`${po.code} turned down`) }}>Turn down</Button>
                      <Button size="sm" variant="primary" onClick={() => { act((draft, me) => decideStorePO(draft, me, po.id, 'approved')); toast(`${po.code} approved`) }}>Approve</Button>
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </Panel>
      </Section>

      <ProjectsList scope={scope} items={items} title={selection === 'all' ? `All projects · ${view.projects.length}` : 'This project'} />

      <div className="-mt-4 text-right"><Link to="/insights" className="text-label font-semibold text-tint hover:underline">See all insights →</Link></div>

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
  const openNcrs = (view.ncrs ?? []).filter((n) => n.status !== 'closed' && n.status !== 'void')

  return (
    <PageWrap>
      <h1 className="sr-only">Home</h1>
      <Panel>
        <div className="grid grid-cols-4 divide-x divide-line">
          <Link to="/work" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className="text-[19px] font-semibold leading-none tracking-[-0.02em] tnum text-ink sm:text-[22px]">{mine.length}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">My tasks</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{dueNow.length} due now</span>
          </Link>
          <Link to="/work?flag=stopped" className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', stopped.length > 0 ? 'text-accent' : 'text-ink')}>{stopped.length}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Stopped</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">Blockers</span>
          </Link>
          <Link to={selected ? `/projects/${selected.id}/ncrs` : '/work'} className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', openNcrs.length > 0 ? 'text-accent' : 'text-ink')}>{openNcrs.length}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Open NCRs</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">Rework</span>
          </Link>
          <Link to={selected ? `/projects/${selected.id}/materials` : '/work'} className="flex min-w-0 flex-col justify-between px-2 py-3 hover:bg-hover sm:px-3.5">
            <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', low.length > 0 ? 'text-accent' : 'text-ink')}>{low.length}</span>
            <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">Low stock</span>
            <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">≤3d cover</span>
          </Link>
        </div>
      </Panel>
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
