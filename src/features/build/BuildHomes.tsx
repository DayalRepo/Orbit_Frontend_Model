import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronRight, ClipboardCheck, HardHat, House, Package, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, Empty, Panel, Section, Status } from '@/components/ui/display'
import { Segmented } from '@/components/ui/controls'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { todayIST } from '@/data/clock'
import { cn, fmtDate } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { Project } from '@/types'
import { useBuildNumbers } from './ProgressSection'
import { InspectionRow } from './QualitySection'
import { PlanList, planCounts } from './WeekPlanSection'
import { thisWeekPlan, useBuildIndex, wordsOf } from './model'
import { hasStore } from '@/features/projects/sections'
import { RequestRow } from '@/features/stores/StoresSection'
import { openStoreForm } from '@/features/stores/ui'
import { EngineerHeadcountCard } from '@/features/labour/HeadcountCard'
import { AccountForRows } from '@/features/stores/MaterialUse'
import { engineerHoldings } from '@/store/flow'
import { OrbitSummary } from '@/features/home/DaySummary'

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 py-4 md:px-8 md:py-8">{children}</div>
}

function More({ to, n, shown, label }: { to: string; n?: number; shown?: number; label?: string }) {
  if (n !== undefined && shown !== undefined && n <= shown) return null
  return (
    <Link to={to} className="inline-flex min-h-8 items-center gap-0.5 rounded-control px-1.5 text-label font-semibold text-tint hover:bg-tint-soft">
      <span>{label ?? `See all ${n}`}</span>
      <ChevronRight size={15} strokeWidth={2} />
    </Link>
  )
}

function KpiCell({ to, value, label, note, alert }: { to: string; value: number | string; label: string; note: string; alert?: boolean }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col justify-between px-2 py-3 transition-colors hover:bg-hover sm:px-3.5">
      <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', alert ? 'text-accent' : 'text-ink')}>{value}</span>
      <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">{label}</span>
      <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{note}</span>
    </Link>
  )
}

/** QA/QC Team & Quality Manager: personal queue + full-site QC workload, rework & NCR oversight */
export function QCHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, user } = scope
  const ix = useBuildIndex(db, project.id)!
  const today = todayIST()
  const isQualityManager = user.title.toLowerCase().includes('manager') || user.id === 'u-anitha'
  const [viewMode, setViewMode] = useState<'mine' | 'all'>(isQualityManager ? 'all' : 'mine')

  const pool = useMemo(
    () => (viewMode === 'mine' ? ix.inspections.filter((i) => i.inspectorId === user.id) : ix.inspections),
    [ix.inspections, viewMode, user.id],
  )
  const waiting = pool
    .filter((i) => i.status === 'requested')
    .sort((a, b) => (b.kind === 'before' ? 1 : 0) - (a.kind === 'before' ? 1 : 0) || a.requestedAt.localeCompare(b.requestedAt))
  const rework = pool.filter((i) => i.status === 'rework')
  const late = rework
    .filter((i) => i.observations.some((o) => o.status === 'open' && o.fixBy < today))
    .sort((a, b) => (a.observations[0]?.fixBy ?? '').localeCompare(b.observations[0]?.fixBy ?? ''))
  const openNcrs = (db.ncrs ?? []).filter((n) => n.projectId === project.id && n.status !== 'closed' && n.status !== 'void')
  const decided = pool.filter((i) => i.status === 'approved' || i.status === 'rework')
  const firstPass = pool.filter((i) => i.status === 'approved' && i.round === 1).length
  const passRate = decided.length > 0 ? Math.round((firstPass / decided.length) * 100) : 100

  const qcTeam = useMemo(
    () =>
      db.users
        .filter((u) => u.role === 'qc' && u.isActive !== false && u.projectIds.includes(project.id))
        .map((u) => ({
          u,
          waiting: ix.inspections.filter((i) => i.inspectorId === u.id && i.status === 'requested').length,
          rework: ix.inspections.filter((i) => i.inspectorId === u.id && i.status === 'rework').length,
        })),
    [db.users, ix.inspections, project.id],
  )
  const base = `/projects/${project.id}`

  return (
    <Wrap>
      <h1 className="sr-only">QA/QC Home</h1>
      <OrbitSummary projectId={project.id} />

      <Panel>
        <div className="flex items-center gap-3 border-b border-line px-3.5 py-3 sm:px-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2">
            <ClipboardCheck size={18} strokeWidth={1.85} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">{project.shortName} QA/QC</p>
            <p className="truncate text-meta text-ink-2 tnum">
              {user.title} · {rework.length} in rework · {openNcrs.length} open NCRs
            </p>
          </div>
          <Link
            to={`${base}/quality`}
            aria-label="Open inspections"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2.5 text-label font-semibold text-tint transition-colors hover:bg-tint-soft sm:min-h-9 sm:px-3"
          >
            <ClipboardCheck size={15} strokeWidth={1.9} />
            <span className="max-sm:sr-only">Inspections</span>
            <ArrowUpRight size={14} strokeWidth={2} />
          </Link>
        </div>
        <div className="grid grid-cols-4 divide-x divide-line">
          <KpiCell to={`${base}/quality`} value={waiting.length} label="Waiting QC" alert={waiting.length > 0} note={waiting.some((w) => w.kind === 'before') ? 'Hold points' : 'Queue'} />
          <KpiCell to={`${base}/quality?tab=rework`} value={late.length} label="Rework late" alert={late.length > 0} note={`${rework.length} total`} />
          <KpiCell to={`${base}/ncrs`} value={openNcrs.length} label="Open NCRs" alert={openNcrs.length > 0} note="Verify / CAPA" />
          <KpiCell to={`${base}/quality?tab=approved`} value={`${passRate}%`} label="Pass rate" note="First-time OK" />
        </div>
      </Panel>

      {qcTeam.length > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Segmented
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'mine', label: 'My queue' },
              { value: 'all', label: `All site QC (${ix.inspections.filter((i) => i.status === 'requested').length})` },
            ]}
          />
          <Link to={`${base}/units`} className="text-label font-semibold text-tint hover:underline">
            All {wordsOf(ix).many}
          </Link>
        </div>
      )}

      <Section tour="qc-waiting" title={`Waiting for inspection · ${waiting.length}`} action={<More to={`${base}/quality`} n={waiting.length} shown={6} />}>
        <Panel>
          {waiting.length === 0 ? <Empty text="Nothing waiting to inspect." illustration={<AllClearDoodle width={96} />} /> : waiting.slice(0, 6).map((i) => <InspectionRow key={i.id} i={i} db={db} />)}
        </Panel>
      </Section>

      <Section tour="qc-late" title={`Rework past fix date · ${late.length}`} action={<More to={`${base}/quality?tab=rework`} n={late.length} shown={5} />}>
        <Panel>
          {late.length === 0 ? <Empty text="All rework is within its fix date." /> : late.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} />)}
        </Panel>
      </Section>

      {openNcrs.length > 0 && (
        <Section title={`Open NCRs · ${openNcrs.length}`} action={<More to={`${base}/ncrs`} label="All NCRs" />}>
          <Panel>
            {openNcrs.slice(0, 4).map((ncr) => (
              <Link key={ncr.id} to={`${base}/ncrs`} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 hover:bg-hover sm:px-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-code text-meta font-semibold text-ink-2">{ncr.ncrCode}</span>
                    <Status tone={ncr.severity === 'critical' ? 'bad' : 'accent'}>{ncr.severity}</Status>
                    <Status tone={ncr.status === 'awaiting_qc' ? 'warn' : 'bad'}>{ncr.status.replace('_', ' ')}</Status>
                  </div>
                  <p className="mt-0.5 truncate text-[14px] font-semibold text-ink">{ncr.title}</p>
                  <p className="mt-0.5 truncate text-meta text-ink-2">{ncr.location} · Round {ncr.reworkRound} · Fix by {fmtDate(ncr.fixBy)}</p>
                </div>
                <ChevronRight size={15} className="shrink-0 text-ink-3" />
              </Link>
            ))}
          </Panel>
        </Section>
      )}

      {qcTeam.length > 0 && (
        <Section title="QC team workload" action={<More to={`${base}/quality`} label="Manage" />}>
          <Panel>
            {qcTeam.map(({ u, waiting: w, rework: rw }) => (
              <div key={u.id} className="flex items-center gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0 sm:px-4">
                <Avatar user={u} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-ink">{u.name}</p>
                  <p className="truncate text-meta text-ink-2">{u.title}</p>
                </div>
                <div className="shrink-0 text-right tnum">
                  <span className="block text-[14px] font-semibold text-ink">{w} waiting</span>
                  <span className="block text-meta text-ink-2">{rw} rework</span>
                </div>
              </div>
            ))}
          </Panel>
        </Section>
      )}
    </Wrap>
  )
}

/** Site engineer on villas: KPI glance, daily headcount, week plan, faults/NCRs, QC queue & store sync */
export function EngineerHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, user } = scope
  const ix = useBuildIndex(db, project.id)!
  const myUnits = useMemo(() => ix.units.filter((u) => u.engineerId === user.id), [ix, user.id])
  const ids = useMemo(() => new Set(myUnits.map((u) => u.id)), [myUnits])
  const plan = thisWeekPlan(db, project.id, user.id)
  const planStats = planCounts(ix, plan)
  const n = useBuildNumbers(ix, myUnits)
  const toFix = ix.inspections
    .filter((i) => ids.has(i.unitId) && i.status === 'rework')
    .sort((a, b) => (a.observations.find((o) => o.status === 'open')?.fixBy ?? '9').localeCompare(b.observations.find((o) => o.status === 'open')?.fixBy ?? '9'))
  const myNcrs = (db.ncrs ?? []).filter((ncr) => ncr.projectId === project.id && (ncr.assignedToId === user.id || (ncr.unitId && ids.has(ncr.unitId))) && ncr.status !== 'closed' && ncr.status !== 'void')
  const withQC = n.waiting
  const base = `/projects/${project.id}`
  const store = hasStore(db, project.id)
  const asked = db.storeRequests
    .filter((r) => r.projectId === project.id && r.requestedById === user.id && (r.status === 'open' || r.status === 'part_issued'))
    .sort((a, b) => a.neededBy.localeCompare(b.neededBy))
  const toAccount = store ? engineerHoldings(db, project.id, user.id).filter((b) => b.workDone) : []

  return (
    <Wrap>
      <h1 className="sr-only">Site Engineer Home</h1>
      <OrbitSummary projectId={project.id} />

      <Panel>
        <div className="flex items-center gap-3 border-b border-line px-3.5 py-3 sm:px-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2">
            <HardHat size={18} strokeWidth={1.85} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">{project.shortName} · Site Execution</p>
            <p className="truncate text-meta text-ink-2">{user.unitsLabel ?? `${myUnits.length} ${wordsOf(ix).many}`}</p>
          </div>
          <Link
            to={`${base}/units`}
            aria-label={`Open my ${wordsOf(ix).many}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2.5 text-label font-semibold text-tint transition-colors hover:bg-tint-soft sm:min-h-9 sm:px-3"
          >
            <House size={15} strokeWidth={1.9} />
            <span className="max-sm:sr-only">My {wordsOf(ix).many}</span>
            <ArrowUpRight size={14} strokeWidth={2} />
          </Link>
        </div>
        <div className="grid grid-cols-4 divide-x divide-line">
          <KpiCell to={`${base}/plan`} value={`${planStats.done}/${planStats.total}`} label="This week" note="QC approved" />
          <KpiCell to={`${base}/quality?tab=rework`} value={toFix.length + myNcrs.length} label="Faults / NCR" alert={toFix.length + myNcrs.length > 0} note={myNcrs.length ? `${myNcrs.length} NCRs` : 'To fix'} />
          <KpiCell to={`${base}/quality`} value={withQC.length} label="With QC" note="Inspecting" />
          <KpiCell to={`${base}/stores?view=requests`} value={asked.length} label="Store asks" note={toAccount.length ? `${toAccount.length} account` : 'Open'} />
        </div>
      </Panel>

      <div data-tour="home-headcount"><EngineerHeadcountCard db={db} project={project} engineerId={user.id} /></div>

      <Section tour="home-week" title="My week" action={<More to={`${base}/plan`} label="Open plan" />}>
        <PlanList ix={ix} plan={plan} engineer={user} editable compact />
      </Section>

      <Section tour="home-faults" title={`Faults & NCRs to fix · ${toFix.length + myNcrs.length}`} action={<More to={`${base}/quality?tab=rework`} n={toFix.length} shown={5} />}>
        <Panel>
          {toFix.length === 0 && myNcrs.length === 0 ? (
            <Empty text="No faults or NCRs to fix." illustration={<AllClearDoodle width={96} />} />
          ) : (
            <>
              {toFix.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} showWho={false} />)}
              {myNcrs.slice(0, 3).map((ncr) => (
                <Link key={ncr.id} to={`${base}/ncrs`} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 hover:bg-hover sm:px-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-code text-meta font-semibold text-ink-2">{ncr.ncrCode}</span>
                      <Status tone="bad">{ncr.severity}</Status>
                    </div>
                    <p className="mt-0.5 truncate text-[14px] font-semibold text-ink">{ncr.title}</p>
                    <p className="mt-0.5 truncate text-meta text-ink-2">{ncr.location} · Fix by {fmtDate(ncr.fixBy)}</p>
                  </div>
                  <ChevronRight size={15} className="shrink-0 text-ink-3" />
                </Link>
              ))}
            </>
          )}
        </Panel>
      </Section>

      <Section tour="home-qc" title={`With QC · ${withQC.length}`} action={<More to={`${base}/quality`} n={withQC.length} shown={5} />}>
        <Panel>
          {withQC.length === 0 ? <Empty text="Nothing waiting with QC." /> : withQC.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} showWho={false} />)}
        </Panel>
      </Section>

      {toAccount.length > 0 && (
        <Section tour="home-account" title={`Material to account for · ${toAccount.length}`} action={<More to={`${base}/stores?view=withme`} n={toAccount.length} shown={4} />}>
          <Panel><AccountForRows balances={toAccount.slice(0, 4)} /></Panel>
          <p className="mt-2 text-meta text-ink-2">QC approved these stages. Account for usage, waste, or send leftovers back to the warehouse.</p>
        </Section>
      )}

      {store && (
        <Section tour="home-store" title="From the warehouse" action={<More to={`${base}/stores?view=requests`} label="My requests" />}>
          <Panel>
            {asked.length === 0 ? (
              <Empty text="Nothing waiting at the store." />
            ) : (
              asked.slice(0, 4).map((r) => <RequestRow key={r.id} r={r} db={db} keeper={false} showWho={false} />)
            )}
            <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
              <button
                type="button"
                onClick={() => openStoreForm({ kind: 'request', projectId: project.id })}
                className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2.5 text-label font-semibold text-tint hover:bg-hover"
              >
                <Package size={15} /> Ask store
              </button>
              <button
                type="button"
                onClick={() => openStoreForm({ kind: 'return', projectId: project.id })}
                className="flex min-h-11 items-center justify-center gap-1.5 px-3 py-2.5 text-label font-semibold text-ink hover:bg-hover"
              >
                <Undo2 size={15} /> Return extra
              </button>
            </div>
          </Panel>
        </Section>
      )}
    </Wrap>
  )
}
