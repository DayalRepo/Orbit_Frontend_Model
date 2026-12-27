import { useMemo, useState } from 'react'
import { ChevronRight, Circle, ListFilter, Search, X } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Chip, DueText, Empty, Panel, PriorityMark, Status, Tabs } from '@/components/ui/display'
import { WorkRow } from '@/components/records/WorkRow'
import { openInspection, openUnit } from '@/features/build/model'
import { openStoreForm } from '@/features/stores/ui'
import { act, togglePlanLine } from '@/store/build'
import { toast } from '@/store/ui'
import { useScope } from '@/utils/scope'
import { CATEGORY_LABEL, inView, isCriticalBlocker, MR_STAGE_LABEL, toWorkItems, VIEW_LABEL, type WorkCategory, type WorkItem, type WorkView } from '@/utils/work-items'
import { operationalItems, type OperationalItem, type WorkTarget } from './operational'

const VIEWS: WorkView[] = ['my', 'assigned', 'completed']
/** Old links that pointed at tabs which are now filters */
const LEGACY: Record<string, { flag?: string; cat?: WorkCategory }> = {
  approvals: { cat: 'approvals' },
  blocked: { flag: 'stopped' },
  overdue: { flag: 'late' },
  all: { flag: 'all' },
}
const CATS: WorkCategory[] = ['tasks', 'approvals', 'rfis', 'issues', 'material', 'site']

const FLAGS: Record<string, { label: string; test: (i: WorkItem, userId: string) => boolean }> = {
  critical: { label: 'Very urgent stopped work', test: (i) => isCriticalBlocker(i) },
  delayed: { label: 'Late deliveries', test: (i) => i.hasDelayedDelivery },
  escalated: { label: 'Sent to you', test: (i, u) => i.isEscalated && i.escalatedToId === u },
  issues: { label: 'Urgent site problems', test: (i) => i.kind === 'issue' && !i.isDone && (i.priority === 'critical' || i.priority === 'high') },
  procurement: { label: 'With purchase team', test: (i) => i.kind === 'material_request' && (i.status === MR_STAGE_LABEL.procurement || i.status === MR_STAGE_LABEL.vendor_confirmed) },
  stopped: { label: 'Stopped work', test: (i) => !i.isDone && i.isBlocked },
  late: { label: 'Late', test: (i) => !i.isDone && i.isOverdue },
  reports: { label: 'Daily reports to check', test: (i) => i.kind === 'dpr' && i.status === 'Waiting for check' },
  all: { label: 'Everything', test: () => true },
}

type QueueEntry = { source: 'record'; item: WorkItem } | { source: 'site'; item: OperationalItem }

const PRIORITY = { critical: 0, high: 1, medium: 2, low: 3 }
function queueRank(a: QueueEntry, b: QueueEntry) {
  const score = (entry: QueueEntry) => PRIORITY[entry.item.priority] * 2 - Number(entry.item.isBlocked) - Number(entry.item.isOverdue)
  return score(a) - score(b) || (a.item.due ?? '9999').localeCompare(b.item.due ?? '9999') || b.item.sortAt.localeCompare(a.item.sortAt)
}

function SiteRow({ item, userRole, showProject }: { item: OperationalItem; userRole: string; showProject: boolean }) {
  const nav = useNavigate()
  const target = item.target
  const open = () => {
    switch (target.kind) {
      case 'unit': openUnit(target.id); break
      case 'inspection': openInspection(target.id); break
      case 'request':
        if (userRole === 'stores' && item.view === 'my') openStoreForm({ kind: 'issue', requestId: target.id })
        else nav(`/projects/${target.projectId}/stores?view=requests`)
        break
      case 'plan': nav(`/projects/${target.projectId}/plan`); break
      case 'receipt': openStoreForm({ kind: 'grn', poId: target.id }); break
      case 'stores': nav(`/projects/${target.projectId}/stores?view=${target.view}`); break
      case 'safety': nav(`/projects/${target.projectId}/safety`); break
    }
  }
  const complete = (t: Extract<WorkTarget, { kind: 'plan' }>) => {
    if (!t.planId || !t.lineId) return
    act((db, me) => togglePlanLine(db, me, t.planId!, t.lineId!))
    toast(`Completed: ${item.title}`)
  }
  const tone = item.view === 'completed' ? 'ok' : item.status === 'Rework' || item.status === 'NCR open' ? 'bad' : item.isBlocked || item.isOverdue ? 'warn' : 'neutral'
  const detail = showProject ? item.detail : item.detail.split(' · ').slice(1).join(' · ')
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-hover">
      {target.kind === 'plan' && target.canComplete && <button type="button" aria-label={`Mark done: ${item.title}`} onClick={() => complete(target)} className="-ml-1 flex size-10 shrink-0 items-center justify-center rounded-full text-ink-3 hover:text-ink"><Circle size={20} strokeWidth={1.5} /></button>}
      <button type="button" onClick={open} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5"><span className="mt-0.5 empty:hidden"><PriorityMark priority={item.priority} /></span><span className="text-body font-medium text-ink">{item.title}</span></span>
          <span className="mt-0.5 block truncate text-meta text-ink-2">{item.code} · {detail}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1"><DueText date={item.due} done={item.view === 'completed'} /><Status tone={tone}>{item.status}</Status></span>
        <ChevronRight size={15} className="shrink-0 text-ink-3 max-md:hidden" />
      </button>
    </div>
  )
}

export function WorkPage() {
  const scope = useScope()
  const { user, view: data, db, canSeeFinance, selection } = scope
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [limit, setLimit] = useState(80)

  const rawView = params.get('view') ?? ''
  const legacy = LEGACY[rawView]
  const flag = params.get('flag') ?? legacy?.flag
  const view: WorkView = VIEWS.includes(rawView as WorkView) ? (rawView as WorkView) : 'my'
  const cat = (params.get('cat') as WorkCategory | null) ?? legacy?.cat ?? null

  const setParam = (patch: Record<string, string | null>) =>
    setParams((p) => {
      const next = new URLSearchParams(p)
      Object.entries(patch).forEach(([k, v]) => (v === null ? next.delete(k) : next.set(k, v)))
      return next
    })

  const items = useMemo(() => toWorkItems(data, db, canSeeFinance), [data, db, canSeeFinance])
  const siteItems = useMemo(() => operationalItems(scope), [scope])
  const all: QueueEntry[] = useMemo(() => [
    ...items.map((item): QueueEntry => ({ source: 'record', item })),
    ...siteItems.map((item): QueueEntry => ({ source: 'site', item })),
  ], [items, siteItems])

  const base = useMemo(() => {
    if (flag && FLAGS[flag]) return all.filter((entry) => entry.source === 'record' ? FLAGS[flag].test(entry.item, user.id) : flag === 'all' ? true : flag === 'stopped' ? entry.item.isBlocked : flag === 'late' ? entry.item.isOverdue : flag === 'critical' ? entry.item.isBlocked && entry.item.priority === 'critical' : false)
    return all.filter((entry) => entry.source === 'record' ? inView(entry.item, view, user) : entry.item.view === view)
  }, [all, view, flag, user])

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v, all.filter((entry) => entry.source === 'record' ? inView(entry.item, v, user) : entry.item.view === v).length])) as Record<WorkView, number>, [all, user])
  const catCounts = useMemo(() => Object.fromEntries(CATS.map((c) => [c, base.filter((entry) => entry.item.category === c).length])) as Record<WorkCategory, number>, [base])

  const term = q.trim().toLowerCase()
  const shown = base
    .filter((entry) => !cat || entry.item.category === cat)
    .filter((entry) => {
      if (!term) return true
      if (entry.source === 'site') return `${entry.item.title} ${entry.item.code} ${entry.item.detail} ${entry.item.status}`.toLowerCase().includes(term)
      const i = entry.item
      const person = db.users.find((u) => u.id === i.responsibleId)?.name ?? ''
      return `${i.title} ${i.code} ${i.meta ?? ''} ${person}`.toLowerCase().includes(term)
    })
    .sort(view === 'completed' && !flag ? (a, b) => b.item.sortAt.localeCompare(a.item.sortAt) : queueRank)

  const emptyText: Record<WorkView, string> = {
    my: 'Nothing is waiting for you.',
    assigned: 'Nobody is working on something you gave.',
    completed: 'Nothing is done yet.',
  }
  const emptyAction = view === 'my' && user.role === 'site_engineer' && selection !== 'all' && !term && !flag
    ? <Link to={`/projects/${selection}/plan`} className="inline-flex min-h-11 items-center rounded-control px-3 text-label font-medium text-tint hover:bg-tint-soft">Open week plan</Link>
    : undefined

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-4 md:px-8 md:py-7">
      <h1 className="mb-4 text-title font-semibold">Work</h1>
      <div className="flex items-center gap-3">
        <div className="relative min-w-0 flex-1 md:max-w-sm">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search this list"
            aria-label="Search work"
            className="h-8 w-full rounded-control bg-surface pl-8 pr-3 text-body shadow-[0_0_0_1px_var(--color-line-strong)] outline-none transition-shadow placeholder:text-ink-3 focus:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)] max-md:h-11"
          />
        </div>
        <button type="button" data-tour="work-filter" onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen || !!cat} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-3 text-label font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] transition-colors hover:text-ink md:h-8">
          <ListFilter size={16} strokeWidth={1.8} /> {cat ? CATEGORY_LABEL[cat] : 'Filter'}
        </button>
      </div>

      <div data-tour="work-tabs"><Tabs
        className="mt-3"
        tabs={VIEWS.map((v) => ({ value: v, label: VIEW_LABEL[v], count: v === 'completed' ? undefined : counts[v] }))}
        value={flag ? ('' as WorkView) : view}
        onChange={(v) => setParam({ view: v, flag: null, cat: null })}
      /></div>

      {flag && FLAGS[flag] && (
        <div className="mt-3 flex items-center gap-2">
          <button onClick={() => setParam({ flag: null, view: null })} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-inverse pl-3 pr-2 text-label font-medium text-on-inverse max-md:h-9">
            {FLAGS[flag].label} <X size={13} />
          </button>
        </div>
      )}

      {(filtersOpen || !!cat) && <div className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        <Chip active={!cat} onClick={() => setParam({ cat: null })}>All</Chip>
        {CATS.filter((c) => catCounts[c] > 0 || cat === c).map((c) => (
          <Chip key={c} active={cat === c} count={catCounts[c]} onClick={() => setParam({ cat: cat === c ? null : c })}>
            {CATEGORY_LABEL[c]}
          </Chip>
        ))}
      </div>}

      <Panel tour="work-list" className="mt-3">
        {shown.length === 0 ? (
          <Empty
            text={term ? `Nothing found for "${q}".` : flag ? `Nothing in ${FLAGS[flag]?.label.toLowerCase()}.` : emptyText[view]}
            action={emptyAction}
          />
        ) : (
          shown.slice(0, limit).map((entry) => entry.source === 'record'
            ? <WorkRow key={`${entry.item.kind}-${entry.item.ref.id}`} item={entry.item} showProject={selection === 'all'} showKind checkable={view === 'my' && !flag} />
            : <SiteRow key={entry.item.id} item={entry.item} userRole={user.role} showProject={selection === 'all'} />)
        )}
      </Panel>
      {shown.length > limit && <button type="button" onClick={() => setLimit((n) => n + 80)} className="mt-3 flex min-h-11 w-full items-center justify-center rounded-control text-label font-medium text-tint hover:bg-tint-soft">Show more · {shown.length - limit} remaining</button>}
    </div>
  )
}
