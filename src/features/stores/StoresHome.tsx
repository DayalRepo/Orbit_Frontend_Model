import { useMemo } from 'react'
import { ArrowRight, ArrowUpRight, ChevronRight, Plus, Store, Warehouse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Section, Status } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { fmtQty, itemStats, type ItemStats } from '@/store/stores'
import { cn, dueLabel } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { DB, Project, StorePO } from '@/types'
import { PORow, RequestRow, storeRoles } from './StoresSection'
import { ReturnRow } from './MaterialUse'
import { openStoreForm } from './ui'
import { OrbitSummary } from '@/features/home/DaySummary'

const DAY = 86_400_000
/** The cover bar is full at two weeks: past that, a material is not a worry this week */
const FULL_COVER = 14

type Level = 'out' | 'low' | 'watch' | 'ok' | 'idle'

interface StockLine {
  s: ItemStats
  /** Issued over the last seven days */
  week: number
  /** Days the store lasts at last week's pace; Infinity when nothing went out */
  days: number
  coming: number
  next?: StorePO
  level: Level
}

const BAR: Record<Level, string> = { out: 'bg-accent/85', low: 'bg-accent/80', watch: 'bg-warn/75', ok: 'bg-ok/75', idle: 'bg-ink-3/40' }
const RANK: Record<Level, number> = { out: 0, low: 1, watch: 2, ok: 3, idle: 4 }
const LEVEL_BADGE: Record<Level, { label: string; tone: 'accent' | 'warn' | 'ok' | 'neutral' }> = {
  out: { label: 'Out', tone: 'accent' },
  low: { label: 'Low', tone: 'accent' },
  watch: { label: 'Watch', tone: 'warn' },
  ok: { label: 'Healthy', tone: 'ok' },
  idle: { label: 'Idle', tone: 'neutral' },
}

/** Each BOQ line with how long it lasts at last week's issues, and what is on its way */
function stockLines(db: DB, projectId: string, open: StorePO[]): StockLine[] {
  const since = Date.now() - 7 * DAY
  const week = new Map<string, number>()
  for (const n of db.issueNotes) {
    if (n.projectId === projectId && Date.parse(n.at) >= since) week.set(n.itemId, (week.get(n.itemId) ?? 0) + n.qty)
  }
  return db.boq
    .filter((b) => b.projectId === projectId)
    .map((b) => {
      const s = itemStats(db, b)
      const used = week.get(b.id) ?? 0
      const days = used > 0 ? s.stock / (used / 7) : Infinity
      const next = open.filter((p) => p.lines.some((l) => l.itemId === b.id)).sort((a, z) => a.deliveryBy.localeCompare(z.deliveryBy))[0]
      const level: Level = s.short > 0 || (s.stock <= 0 && used > 0) ? 'out' : days < 3 ? 'low' : days < 7 ? 'watch' : used > 0 ? 'ok' : 'idle'
      return { s, week: used, days, coming: Math.max(0, s.ordered - s.received), next, level }
    })
    .sort((a, b) => RANK[a.level] - RANK[b.level] || a.days - b.days || a.s.item.name.localeCompare(b.s.item.name))
}

/** "today", "in 3 days", "2 days late", "by 28 Nov": reads inside a sentence */
function when(date: string) {
  const d = dueLabel(date)
  return /^\d/.test(d.text) && !d.overdue ? `by ${d.text}` : d.overdue ? d.text : d.text.toLowerCase()
}

function lastsText(l: StockLine) {
  if (l.s.short > 0) return `Short by ${fmtQty(l.s.short, l.s.item.unit)} for open requests`
  if (l.level === 'out') return 'Nothing left in warehouse'
  if (l.days === Infinity) return 'No issues in last 7 days'
  const d = Math.floor(l.days)
  return d < 1 ? 'Runs out today at current pace' : `Covers about ${d} ${d === 1 ? 'day' : 'days'}`
}

function StockLineRow({ l, keeper }: { l: StockLine; keeper: boolean }) {
  const { s, level } = l
  const it = s.item
  const badge = LEVEL_BADGE[level]
  // Short: the bar is how much of what site asked for is on the shelf. Otherwise, days of cover against two weeks.
  const pct = s.short > 0 ? (Math.max(0, s.stock) / s.wanted) * 100 : l.days === Infinity ? (s.stock > 0 ? 100 : 0) : Math.min(100, (l.days / FULL_COVER) * 100)
  const urgent = level === 'out' || level === 'low'
  // Only offer an indent when nothing is already on its way and the BOQ has room
  const canIndent = keeper && urgent && !l.next && s.balance > 0
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4 md:grid-cols-[minmax(0,1.15fr)_minmax(140px,1fr)_auto]">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[14px] font-semibold leading-snug text-ink">{it.name}</p>
          <Status tone={badge.tone} className="shrink-0">{badge.label}</Status>
        </div>
        <p className={cn('mt-0.5 line-clamp-1 text-meta leading-snug', urgent ? 'font-medium text-accent' : level === 'watch' ? 'text-warn' : 'text-ink-2')}>{lastsText(l)}</p>
      </div>
      <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
        <span className="block h-[6px] overflow-hidden rounded-full bg-subtle" role="img" aria-label={`${it.name}: ${lastsText(l)}`}>
          <span className={cn('block h-full rounded-full', BAR[level])} style={{ width: `${Math.max(pct, s.stock > 0 ? 3 : 0)}%` }} />
        </span>
        <p className="mt-1 truncate text-meta leading-snug text-ink-2 tnum">
          {l.week > 0 ? `${fmtQty(l.week, it.unit)} issued (7d)` : 'Not issued this week'}
          {l.next ? ` · ${fmtQty(l.coming, it.unit)} coming ${when(l.next.deliveryBy)}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-2.5 justify-self-end">
        <span className="text-right">
          <span className={cn('block text-[14px] font-semibold leading-snug tnum', urgent ? 'text-accent' : 'text-ink')}>{fmtQty(Math.max(0, s.stock), it.unit)}</span>
          <span className="block text-micro text-ink-3">in store</span>
        </span>
        {canIndent && <Button data-tour="stock-indent" size="sm" onClick={() => openStoreForm({ kind: 'indent', projectId: it.projectId, itemId: it.id })}>Indent</Button>}
      </div>
    </div>
  )
}

function Glance({ to, value, label, note, alert }: { to: string; value: number; label: string; note: string; alert?: boolean }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col justify-between px-2 py-3 transition-colors hover:bg-hover sm:px-3.5">
      <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', alert && value > 0 ? 'text-accent' : 'text-ink')}>{value}</span>
      <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">{label}</span>
      <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{note}</span>
    </Link>
  )
}

function SeeAllLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex min-h-8 items-center gap-0.5 rounded-control px-1.5 text-label font-semibold text-tint transition-colors hover:bg-tint-soft">
      <span>{label}</span>
      <ChevronRight size={15} strokeWidth={2} />
    </Link>
  )
}

/**
 * Site warehouse dashboard: single-line KPI overview, what to issue first,
 * extra site materials coming back from tasks/issues/villas, warehouse stock
 * status, and incoming procurement deliveries.
 */
export function StoresHome({ scope, project }: { scope: Scope; project: Project }) {
  const { db, canSeeFinance } = scope
  const roles = storeRoles(scope)
  const base = `/projects/${project.id}/stores`
  const open = db.storeRequests.filter((r) => r.projectId === project.id && (r.status === 'open' || r.status === 'part_issued')).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
  const coming = useMemo(() => db.storePOs.filter((p) => p.projectId === project.id && (p.status === 'approved' || p.status === 'part_received' || p.status === 'pending')).sort((a, b) => a.deliveryBy.localeCompare(b.deliveryBy)), [db, project.id])
  const lines = useMemo(() => stockLines(db, project.id, coming), [db, project.id, coming])
  const indents = db.indents.filter((i) => i.projectId === project.id && i.status === 'pending').length
  const returns = db.materialReturns.filter((r) => r.projectId === project.id && r.status === 'pending')

  const urgent = lines.filter((l) => l.level === 'out' || l.level === 'low')
  const thisWeek = lines.filter((l) => l.level !== 'ok' && l.level !== 'idle')
  const late = coming.filter((p) => p.status !== 'pending' && dueLabel(p.deliveryBy).overdue).length
  const nextIn = coming.find((p) => p.status !== 'pending')
  // Everything that needs a look, and at least a handful so the list reads as the store
  const shown = lines.slice(0, Math.max(5, thisWeek.length))

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 py-4 md:px-8 md:py-8">
      <h1 className="sr-only">Warehouse Home</h1>
      <OrbitSummary projectId={project.id} />

      {/* Warehouse header with compact icon+arrow pill & single-line 4-KPI strip */}
      <Panel tour="store-glance">
        <div className="flex items-center gap-3 border-b border-line px-3.5 py-3 sm:px-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2">
            <Warehouse size={18} strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">{project.shortName} Warehouse</p>
            <p className="truncate text-meta text-ink-2 tnum">
              {lines.length} BOQ items · {indents} {indents === 1 ? 'indent' : 'indents'} with PM
            </p>
          </div>
          <Link
            to={base}
            aria-label="Open store"
            title="Open store"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2.5 text-label font-semibold text-tint transition-colors hover:bg-tint-soft sm:min-h-9 sm:px-3"
          >
            <Store size={15} strokeWidth={1.9} />
            <span className="max-sm:sr-only">Open store</span>
            <ArrowUpRight size={14} strokeWidth={2} />
          </Link>
        </div>
        <div className="grid grid-cols-4 divide-x divide-line">
          <Glance to={`${base}?view=requests`} value={open.length} label="To issue" alert={open.length > 0} note={open.length ? 'Site asks' : 'All clear'} />
          <Glance to={`${base}?view=stock`} value={thisWeek.length} label="Low stock" alert={urgent.length > 0} note={urgent.length ? `${urgent.length} critical` : '7d cover'} />
          <Glance to={`${base}?view=orders`} value={coming.length} label="Coming in" alert={late > 0} note={late ? `${late} late` : nextIn ? when(nextIn.deliveryBy) : 'No POs'} />
          <Glance to={`${base}?view=returns`} value={returns.length} label="Returns" alert={returns.length > 0} note={returns.length ? 'Check in' : 'None'} />
        </div>
      </Panel>

      <Section
        tour="store-to-issue"
        title={open.length ? `To issue · ${open.length}` : 'To issue'}
        action={<SeeAllLink to={`${base}?view=requests`} label={open.length > 5 ? `See all ${open.length}` : 'See all'} />}
      >
        <Panel>{open.length ? open.slice(0, 5).map((r) => <RequestRow key={r.id} r={r} db={db} keeper />) : <Empty text="All site material requests are issued." illustration={<AllClearDoodle width={96} />} />}</Panel>
      </Section>

      <Section
        tour="store-returns"
        title={returns.length ? `Coming back from site · ${returns.length}` : 'Coming back from site'}
        action={
          <div className="flex items-center gap-2">
            {roles.keeper && (
              <Button size="sm" icon={<Plus size={13} />} onClick={() => openStoreForm({ kind: 'return', projectId: project.id })}>
                Log return
              </Button>
            )}
            <SeeAllLink to={`${base}?view=returns`} label="See all" />
          </div>
        }
      >
        <Panel>
          {returns.length ? (
            returns.slice(0, 5).map((r) => <ReturnRow key={r.id} r={r} keeper={roles.keeper} />)
          ) : (
            <Empty text="No extra site materials pending check-in." />
          )}
        </Panel>
        <p className="mt-2 text-meta text-ink-2">Extra materials allocated to tasks, issues, or villas returning to warehouse stock.</p>
      </Section>

      <Section tour="store-left" title="What is left" action={<SeeAllLink to={`${base}?view=stock`} label="All stock" />}>
        <Panel>
          {shown.map((l) => <StockLineRow key={l.s.item.id} l={l} keeper={roles.keeper} />)}
          {lines.length > shown.length && (
            <Link to={`${base}?view=stock`} className="flex items-center justify-between px-4 py-3 text-label font-semibold text-tint hover:bg-hover">
              See all {lines.length} materials <ArrowRight size={14} />
            </Link>
          )}
        </Panel>
        <p className="mt-2 text-meta text-ink-2">Warehouse status and days of cover calculated from the last 7 days of site issues.</p>
      </Section>

      <Section
        tour="store-coming"
        title={coming.length ? `Coming in · ${coming.length}` : 'Coming in'}
        action={<SeeAllLink to={`${base}?view=orders`} label="All orders" />}
      >
        <Panel>{coming.length ? coming.map((p) => <PORow key={p.id} po={p} db={db} roles={roles} money={canSeeFinance} />) : <Empty text="No incoming procurement orders." />}</Panel>
        <p className="mt-2 text-meta text-ink-2">New procurement purchase orders scheduled to arrive at the warehouse.</p>
      </Section>
    </div>
  )
}

