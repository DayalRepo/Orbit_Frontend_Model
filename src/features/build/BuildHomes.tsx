import { useMemo } from 'react'
import { Package } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Empty, Panel, Section } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { todayIST } from '@/data/clock'
import type { Scope } from '@/utils/scope'
import type { Project } from '@/types'
import { useBuildNumbers } from './ProgressSection'
import { InspectionRow } from './QualitySection'
import { PlanList } from './WeekPlanSection'
import { thisWeekPlan, useBuildIndex, wordsOf } from './model'
import { hasStore } from '@/features/projects/sections'
import { RequestRow } from '@/features/stores/StoresSection'
import { openStoreForm } from '@/features/stores/ui'
import { EngineerHeadcountCard } from '@/features/labour/HeadcountCard'
import { AccountForRows } from '@/features/stores/MaterialUse'
import { engineerHoldings } from '@/store/flow'

function Wrap({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[820px] flex-col gap-8 px-4 py-4 md:px-8 md:py-8">{children}</div>
}

function More({ to, n, shown }: { to: string; n: number; shown: number }) {
  if (n <= shown) return null
  return <Link to={to} className="text-label font-medium text-tint hover:underline">See all {n}</Link>
}

/** QC: what is waiting, oldest first, with work held until a check is cleared */
export function QCHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, user } = scope
  const ix = useBuildIndex(db, project.id)!
  const today = todayIST()
  const mine = ix.inspections.filter((i) => i.inspectorId === user.id)
  const waiting = mine.filter((i) => i.status === 'requested').sort((a, b) => (b.kind === 'before' ? 1 : 0) - (a.kind === 'before' ? 1 : 0) || a.requestedAt.localeCompare(b.requestedAt))
  const rework = mine.filter((i) => i.status === 'rework')
  const late = rework.filter((i) => i.observations.some((o) => o.status === 'open' && o.fixBy < today)).sort((a, b) => a.observations[0].fixBy.localeCompare(b.observations[0].fixBy))
  const ncrs = mine.flatMap((i) => i.observations.filter((o) => o.ncrCode && o.status !== 'closed'))
  const base = `/projects/${project.id}`

  return (
    <Wrap>
      <h1 className="sr-only">Home</h1>
      <Section tour="qc-waiting" title="Waiting for you" action={<More to={`${base}/quality`} n={waiting.length} shown={8} />}>
        <Panel>
          {waiting.length === 0 ? <Empty text="Nothing to inspect." illustration={<AllClearDoodle width={96} />} /> : waiting.slice(0, 8).map((i) => <InspectionRow key={i.id} i={i} db={db} />)}
        </Panel>
      </Section>
      <Section tour="qc-late" title="Rework past the fix date" action={<More to={`${base}/quality?tab=rework`} n={late.length} shown={5} />}>
        <Panel>
          {late.length === 0 ? <Empty text="All rework is within its date." /> : late.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} />)}
        </Panel>
      </Section>
      <p data-tour="qc-counts" className="-mt-4 text-meta text-ink-2">
        {rework.length} sent back and waiting for the site · {ncrs.length} NCRs open ·{' '}
        <Link to={base + '/units'} className="font-medium text-tint hover:underline">See every {wordsOf(ix).one}</Link>
      </p>
    </Wrap>
  )
}

/** Site engineer on villas: the week's list, faults to fix, and what is with QC */
export function EngineerHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, user } = scope
  const ix = useBuildIndex(db, project.id)!
  const myUnits = useMemo(() => ix.units.filter((u) => u.engineerId === user.id), [ix, user.id])
  const ids = useMemo(() => new Set(myUnits.map((u) => u.id)), [myUnits])
  const plan = thisWeekPlan(db, project.id, user.id)
  const n = useBuildNumbers(ix, myUnits)
  const toFix = ix.inspections
    .filter((i) => ids.has(i.unitId) && i.status === 'rework')
    .sort((a, b) => (a.observations.find((o) => o.status === 'open')?.fixBy ?? '9').localeCompare(b.observations.find((o) => o.status === 'open')?.fixBy ?? '9'))
  const withQC = n.waiting
  const base = `/projects/${project.id}`
  // Material the engineer asked for and is still waiting on, oldest first
  const store = hasStore(db, project.id)
  const asked = db.storeRequests
    .filter((r) => r.projectId === project.id && r.requestedById === user.id && (r.status === 'open' || r.status === 'part_issued'))
    .sort((a, b) => a.neededBy.localeCompare(b.neededBy))

  // Material at villas whose work QC has approved: the engineer should say where it went
  const toAccount = store ? engineerHoldings(db, project.id, user.id).filter((b) => b.workDone) : []

  return (
    <Wrap>
      <h1 className="sr-only">Home</h1>
      <div data-tour="home-headcount"><EngineerHeadcountCard db={db} project={project} engineerId={user.id} /></div>
      <Section tour="home-week" title="My week" action={<Link to={`${base}/plan`} className="text-label font-medium text-tint hover:underline">Open plan</Link>}>
        <PlanList ix={ix} plan={plan} engineer={user} editable compact />
      </Section>
      <Section tour="home-faults" title="Faults to fix" action={<More to={`${base}/quality?tab=rework`} n={toFix.length} shown={5} />}>
        <Panel>
          {toFix.length === 0 ? <Empty text="No faults to fix." illustration={<AllClearDoodle width={96} />} /> : toFix.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} showWho={false} />)}
        </Panel>
      </Section>
      <Section tour="home-qc" title="With QC" action={<More to={`${base}/quality`} n={withQC.length} shown={5} />}>
        <Panel>
          {withQC.length === 0 ? <Empty text="Nothing with QC." /> : withQC.slice(0, 5).map((i) => <InspectionRow key={i.id} i={i} db={db} showWho={false} />)}
        </Panel>
      </Section>
      {toAccount.length > 0 && (
        <Section tour="home-account" title="Material to account for" action={<More to={`${base}/stores?view=withme`} n={toAccount.length} shown={4} />}>
          <Panel><AccountForRows balances={toAccount.slice(0, 4)} /></Panel>
          <p className="mt-2 text-meta text-ink-2">QC has approved the work these were issued for. Say how much went in, was wasted, or goes back to the store.</p>
        </Section>
      )}
      {store && (
        <Section tour="home-store" title="From the store" action={<Link to={`${base}/stores?view=requests`} className="text-label font-medium text-tint hover:underline">My requests</Link>}>
          <Panel>
            {asked.length === 0 ? (
              <Empty text="Nothing waiting at the store." />
            ) : (
              asked.slice(0, 4).map((r) => <RequestRow key={r.id} r={r} db={db} keeper={false} showWho={false} />)
            )}
            <button type="button" onClick={() => openStoreForm({ kind: 'request', projectId: project.id })} className="flex w-full items-center gap-2 border-t border-line px-4 py-3 text-left text-label font-medium text-tint hover:bg-hover">
              <Package size={15} /> Ask for material
            </button>
          </Panel>
        </Section>
      )}
      <Link to={`${base}/units`} className="-mt-4 self-start text-label font-medium text-tint hover:underline">See all {myUnits.length} of my {wordsOf(ix).many}</Link>
    </Wrap>
  )
}
