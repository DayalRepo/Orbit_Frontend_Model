import { useMemo, useState } from 'react'
import { ArrowRight, CalendarX2, ChevronRight, ShieldAlert, Truck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Section } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { BuildOverview } from '@/features/build/BuildOverview'
import { useBuildNumbers } from '@/features/build/ProgressSection'
import { InspectionRow } from '@/features/build/QualitySection'
import { EngineersTable, planCounts } from '@/features/build/WeekPlanSection'
import { hoursSince, openInspection, thisWeekPlan, useBuildIndex } from '@/features/build/model'
import { ProjectRow } from '@/features/projects/ProjectRow'
import { hasStore } from '@/features/projects/sections'
import { openStoreForm } from '@/features/stores/ui'
import { SiteHeadcountCard } from '@/features/labour/HeadcountCard'
import { MaterialUseCard } from '@/features/stores/MaterialUseSection'
import { fmtQty, itemStats } from '@/store/stores'
import { todayIST } from '@/data/clock'
import { dueLabel, fmtDate, num } from '@/utils/format'
import { can } from '@/utils/permissions'
import type { Scope } from '@/utils/scope'
import { isCriticalBlocker, myWork, rank, toWorkItems } from '@/utils/work-items'
import type { Project } from '@/types'
import { DaySummary } from './DaySummary'
import { AgendaRow } from './shared'
import { WeeklyReportSheet } from './WeeklyReport'

const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`

function ActionRow({ icon, title, detail, action }: { icon: React.ReactNode; title: string; detail: string; action: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2 sm:mt-0">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-ink">{title}</span>
        <span className="mt-0.5 line-clamp-2 text-meta leading-snug text-ink-2">{detail}</span>
      </span>
      <span className="shrink-0">{action}</span>
    </div>
  )
}

/**
 * A villa project manager runs one site through other people. Home answers:
 * what is waiting on me, is each engineer's week on track, what is holding
 * villas up (QC, rework, material), and how the project stands.
 */
export function VillaManagerHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, user, view, canSeeFinance } = scope
  const nav = useNavigate()
  const [report, setReport] = useState(false)
  const ix = useBuildIndex(db, project.id)!
  const n = useBuildNumbers(ix, ix.units)
  const base = `/projects/${project.id}`
  const today = todayIST()

  const items = useMemo(() => toWorkItems(view, db, canSeeFinance), [view, db, canSeeFinance])
  const mine = myWork(items, user).sort(rank)

  // Every engineer's Monday promise, and who has not made one
  const weeks = project.siteManagerIds.map((id) => {
    const plan = thisWeekPlan(db, project.id, id)
    return { engineer: db.users.find((u) => u.id === id)!, plan, c: planCounts(ix, plan) }
  })
  const noPlan = weeks.filter((w) => !w.plan)
  const planned = weeks.reduce((s, w) => s + w.c.total, 0)
  const approved = weeks.reduce((s, w) => s + w.c.done, 0)

  // What only the PM can move: indents to turn into orders, deliveries running late
  const store = hasStore(db, project.id)
  const indents = store ? db.indents.filter((i) => i.projectId === project.id && i.status === 'pending').sort((a, b) => a.neededBy.localeCompare(b.neededBy)) : []
  const short = useMemo(() => (store ? db.boq.filter((b) => b.projectId === project.id).map((b) => itemStats(db, b)).filter((s) => s.short > 0) : []), [db, project.id, store])
  const latePOs = db.storePOs.filter((p) => p.projectId === project.id && (p.status === 'approved' || p.status === 'part_received') && p.deliveryBy < today)
  const slowQC = n.waiting.filter((i) => hoursSince(i.requestedAt) >= 24)
  const orders = can(user, 'stores.order')
  // A major fault raised to an NCR needs the manager's decision, not just the engineer's fix
  const ncrs = ix.inspections.filter((i) => i.observations.some((o) => o.ncrCode && o.status !== 'closed'))

  const needs = mine.length + ncrs.length + (orders ? indents.length : 0) + noPlan.length

  // Each count links to where it can be dealt with
  type Piece = string | { text: string; tone: 'tint' | 'alert' | 'quiet'; to: string }
  const asks = ([
    mine.length ? [{ text: plural(mine.length, 'item'), tone: 'tint', to: '/work' }] : [],
    ncrs.length ? [{ text: plural(ncrs.length, 'NCR'), tone: 'alert', to: '/work' }, ' to decide'] : [],
    orders && indents.length ? [{ text: plural(indents.length, 'indent'), tone: 'tint', to: `${base}/stores?view=indents` }, ' to order'] : [],
    noPlan.length ? [{ text: plural(noPlan.length, 'engineer'), tone: 'alert', to: `${base}/plan` }, ' with no plan'] : [],
  ] as Piece[][]).filter((a) => a.length)
  const askList: Piece[] = asks.flatMap((a, i) => [...(i === 0 ? [] : [i === asks.length - 1 ? ' and ' : ', ']), ...a])
  const weekLine = `${num(approved)} of ${num(planned)} jobs in this week's plans are approved by QC.`
  const finish = project.status === 'delayed' ? 'late' : project.status === 'at_risk' ? 'may be late' : 'on time'

  const sentences = [
    needs ? ['Waiting for you: ', ...askList, `. ${weekLine}`] : [`Nothing is waiting for you. ${weekLine}`],
    [
      ...(n.overdue.length ? [{ text: plural(n.overdue.length, 'villa'), tone: 'alert', to: `${base}/quality?tab=rework` }, ` ${n.overdue.length === 1 ? 'has' : 'have'} rework past the fix date. `] : ['No rework is past its fix date. ']),
      ...(slowQC.length ? [{ text: plural(slowQC.length, 'inspection'), tone: 'alert', to: `${base}/quality` }, ' waited more than a day for QC.'] : ['QC is keeping up.']),
    ],
    [
      ...(short.length ? [{ text: plural(short.length, 'material'), tone: 'alert', to: `${base}/stores` }, ` ${short.length === 1 ? 'is' : 'are'} short for what site asked. `] : ['The store has what site asked for. ']),
      ...(latePOs.length ? [{ text: plural(latePOs.length, 'order'), tone: 'alert', to: `${base}/stores?view=orders` }, ` ${latePOs.length === 1 ? 'is' : 'are'} late.`] : []),
    ],
    [{ text: project.shortName, tone: 'quiet', to: base }, ` is ${project.progress}% done and ${finish}, likely finish ${fmtDate(project.plan.likelyFinish)}.`],
  ] as Piece[][]

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 py-4 md:px-8 md:py-8">
      <div data-tour="pm-summary"><DaySummary sentences={sentences} /></div>

      <Section
        tour="pm-needs"
        title={needs ? `Needs you · ${needs}` : 'Needs you'}
        action={mine.length > 5 ? <Link to="/work" className="inline-flex min-h-8 items-center gap-0.5 rounded-control px-1.5 text-label font-semibold text-tint hover:bg-tint-soft">See all {mine.length}<ChevronRight size={15} /></Link> : undefined}
      >
        <Panel>
          {needs === 0 && <Empty text="Nothing is waiting for you." illustration={<AllClearDoodle width={96} />} />}
          {mine.slice(0, 5).map((i) => <AgendaRow key={i.ref.id} item={i} />)}
          {ncrs.map((i) => {
            const unit = ix.units.find((u) => u.id === i.unitId)
            const stage = ix.stages.find((s) => s.id === i.stageId)
            const o = i.observations.find((x) => x.ncrCode && x.status !== 'closed')!
            const engineer = db.users.find((u) => u.id === unit?.engineerId)
            return (
              <ActionRow
                key={i.id}
                icon={<ShieldAlert size={16} className="text-bad" />}
                title={`${o.ncrCode}: ${unit?.name}, ${stage?.name}`}
                detail={`Major fault · ${engineer?.name ?? 'Site'} · ${o.text}`}
                action={<Button size="sm" onClick={() => openInspection(i.id)}>Open</Button>}
              />
            )
          })}
          {orders && indents.map((i) => {
            const it = db.boq.find((b) => b.id === i.itemId)
            const due = dueLabel(i.neededBy)
            return (
              <ActionRow
                key={i.id}
                icon={<Truck size={16} />}
                title={`Order ${it?.name ?? 'material'}, ${it ? fmtQty(i.qty, it.unit) : i.qty}`}
                detail={`${i.code} from the store · ${due.overdue ? `needed ${due.text}` : /^\d/.test(due.text) ? `needed by ${due.text}` : `needed ${due.text.toLowerCase()}`}`}
                action={<Button data-tour="pm-make-po" size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'po', projectId: project.id, indentIds: [i.id] })}>Make PO</Button>}
              />
            )
          })}
          {noPlan.map((w) => (
            <ActionRow
              key={w.engineer.id}
              icon={<CalendarX2 size={16} />}
              title={`${w.engineer.name} has no plan this week`}
              detail={`${ix.units.filter((u) => u.engineerId === w.engineer.id).length} villas with no targets since Monday`}
              action={<Button size="sm" onClick={() => nav(`${base}/plan?who=${w.engineer.id}`)}>Open</Button>}
            />
          ))}
        </Panel>
      </Section>

      <div data-tour="pm-headcount"><SiteHeadcountCard db={db} project={project} /></div>

      <Section tour="pm-engineers" title="This week, by site engineer" action={<Link to={`${base}/plan`} className="text-label font-medium text-tint hover:underline">Week plan</Link>}>
        <EngineersTable ix={ix} db={db} project={project} onPick={(id) => nav(`${base}/plan?who=${id}`)} />
      </Section>

      <div data-tour="pm-build"><BuildOverview ix={ix} base={base} /></div>

      {n.overdue.length > 0 && (
        <Section tour="pm-rework" title="Rework past the fix date" action={<Link to={`${base}/quality?tab=rework`} className="text-label font-medium text-tint hover:underline">See all {n.overdue.length}</Link>}>
          <Panel>{n.overdue.slice(0, 4).map((i) => <InspectionRow key={i.id} i={i} db={db} />)}</Panel>
        </Section>
      )}

      {store && (short.length > 0 || latePOs.length > 0) && (
        <Section tour="pm-material" title="Holding up material" action={<Link to={`${base}/stores`} className="inline-flex items-center gap-1 text-label font-medium text-tint hover:underline">Open store <ArrowRight size={14} /></Link>}>
          <Panel>
            {short.map((s) => (
              <div key={s.item.id} className="flex flex-col gap-1 border-b border-line px-3.5 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-label font-medium leading-snug">{s.item.name}</span>
                  <span className="mt-0.5 line-clamp-2 text-meta leading-snug text-accent">Short by {fmtQty(s.short, s.item.unit)} · {fmtQty(Math.max(0, s.stock), s.item.unit)} in store, site wants {fmtQty(s.wanted, s.item.unit)}</span>
                </span>
                <span className="shrink-0 text-meta text-ink-2 tnum">{s.ordered > s.received ? `${fmtQty(s.ordered - s.received, s.item.unit)} ordered` : s.indented ? 'Indent raised' : 'Nothing ordered'}</span>
              </div>
            ))}
            {latePOs.map((p) => {
              const vendor = db.orgs.find((o) => o.id === p.vendorId)
              const it = db.boq.find((b) => b.id === p.lines[0]?.itemId)
              return (
                <div key={p.id} className="flex flex-col gap-1 border-b border-line px-3.5 py-3 last:border-b-0 sm:flex-row sm:items-center sm:gap-3 sm:px-4">
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-label font-medium leading-snug">{p.code}, {vendor?.name}</span>
                    <span className="mt-0.5 line-clamp-2 text-meta leading-snug text-ink-2">{it?.name}{it ? `, ${fmtQty(p.lines[0].qty, it.unit)}` : ''}</span>
                  </span>
                  <span className="shrink-0 text-meta font-semibold text-accent">{dueLabel(p.deliveryBy).text}</span>
                </div>
              )
            })}
          </Panel>
        </Section>
      )}

      {store && <div data-tour="pm-usage"><MaterialUseCard db={db} projectId={project.id} money={canSeeFinance} /></div>}

      <Section tour="pm-project" title="The project" action={<button data-tour="pm-report" onClick={() => setReport(true)} className="text-label font-medium text-tint hover:underline">Weekly report</button>}>
        <Panel><ProjectRow project={project} blockers={items.filter((i) => isCriticalBlocker(i)).sort(rank)} /></Panel>
      </Section>
      {report && <WeeklyReportSheet projectIds={[project.id]} onClose={() => setReport(false)} />}
    </div>
  )
}
