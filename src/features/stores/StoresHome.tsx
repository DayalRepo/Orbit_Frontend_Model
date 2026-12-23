import { useMemo } from 'react'
import { ArrowRight, Warehouse } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Section } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { fmtQty, itemStats, type ItemStats } from '@/store/stores'
import { cn, dueLabel } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { DB, Project, StorePO } from '@/types'
import { PORow, RequestRow, storeRoles } from './StoresSection'
import { ReturnRow } from './MaterialUse'
import { openStoreForm } from './ui'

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

const BAR: Record<Level, string> = { out: 'bg-accent/80', low: 'bg-accent/80', watch: 'bg-warn/70', ok: 'bg-ok/70', idle: 'bg-ink-3/40' }
const RANK: Record<Level, number> = { out: 0, low: 1, watch: 2, ok: 3, idle: 4 }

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
  if (l.level === 'out') return 'Nothing in store'
  if (l.days === Infinity) return 'None issued this week'
  const d = Math.floor(l.days)
  return d < 1 ? 'Runs out today at this pace' : `Lasts about ${d} ${d === 1 ? 'day' : 'days'}`
}

function StockLineRow({ l, keeper }: { l: StockLine; keeper: boolean }) {
  const { s, level } = l
  const it = s.item
  // Short: the bar is how much of what site asked for is on the shelf. Otherwise, days of cover against two weeks.
  const pct = s.short > 0 ? (Math.max(0, s.stock) / s.wanted) * 100 : l.days === Infinity ? (s.stock > 0 ? 100 : 0) : Math.min(100, (l.days / FULL_COVER) * 100)
  const urgent = level === 'out' || level === 'low'
  // Only offer an indent when nothing is already on its way and the BOQ has room
  const canIndent = keeper && urgent && !l.next && s.balance > 0
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4 md:grid-cols-[minmax(0,1.1fr)_minmax(140px,1fr)_auto]">
      <div className="min-w-0">
        <p className="line-clamp-2 text-label font-medium leading-snug">{it.name}</p>
        <p className={cn('mt-0.5 line-clamp-2 text-meta leading-snug', urgent ? 'font-medium text-accent' : level === 'watch' ? 'text-warn' : 'text-ink-2')}>{lastsText(l)}</p>
      </div>
      <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
        <span className="block h-[6px] overflow-hidden rounded-full bg-subtle" role="img" aria-label={`${it.name}: ${lastsText(l)}`}>
          <span className={cn('block h-full rounded-full', BAR[level])} style={{ width: `${Math.max(pct, s.stock > 0 ? 3 : 0)}%` }} />
        </span>
        <p className="mt-1 line-clamp-2 text-meta leading-snug text-ink-2 tnum">
          {l.week > 0 ? `${fmtQty(l.week, it.unit)} issued this week` : 'Not issued this week'}
          {l.next ? ` · ${fmtQty(l.coming, it.unit)} coming ${when(l.next.deliveryBy)}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-2.5 justify-self-end">
        <span className="text-right">
          <span className={cn('block text-label font-semibold tnum', urgent && 'text-accent')}>{fmtQty(Math.max(0, s.stock), it.unit)}</span>
          <span className="block text-meta text-ink-3">in store</span>
        </span>
        {canIndent && <Button data-tour="stock-indent" size="sm" onClick={() => openStoreForm({ kind: 'indent', projectId: it.projectId, itemId: it.id })}>Indent</Button>}
      </div>
    </div>
  )
}

function Glance({ to, value, label, note, alert }: { to: string; value: number; label: string; note: string; alert?: boolean }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col px-2.5 py-3 transition-colors hover:bg-hover sm:px-4">
      <span className={cn('text-[20px] font-semibold leading-6 tracking-[-0.02em] tnum sm:text-[22px] sm:leading-7', alert && value > 0 ? 'text-accent' : 'text-ink')}>{value}</span>
      <span className="mt-0.5 text-[12px] font-medium leading-tight text-ink sm:text-label">{label}</span>
      <span className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-2 sm:text-meta">{note}</span>
    </Link>
  )
}

/**
 * Site store: what to hand out first, then how long the store lasts and what is
 * on its way, with the whole store one click away.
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
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-8 px-4 py-4 md:px-8 md:py-8">
      <h1 className="sr-only">Home</h1>

      {/* The store at a glance, and the door into it */}
      <Panel tour="store-glance">
        <Link to={base} className="flex items-center gap-3 border-b border-line px-4 py-3 transition-colors hover:bg-hover">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2"><Warehouse size={18} strokeWidth={1.75} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-body font-semibold">{project.shortName} store</span>
            <span className="block truncate text-meta text-ink-2">{lines.length} materials · {open.length} {open.length === 1 ? 'request' : 'requests'} to issue</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-label font-medium text-tint">Open store <ArrowRight size={14} /></span>
        </Link>
        <div className="grid grid-cols-3 divide-x divide-line">
          <Glance to={`${base}?view=stock`} value={thisWeek.length} label="Run out this week" alert note={urgent.length ? `${urgent.length} in under 3 days` : 'At last week\'s pace'} />
          <Glance to={`${base}?view=orders`} value={coming.length} label="Orders coming" alert={late > 0} note={late ? `${late} late` : nextIn ? `Next ${when(nextIn.deliveryBy)}` : 'None due'} />
          <Glance to={`${base}?view=indents`} value={indents} label="With PM" note="Indents to order" />
        </div>
      </Panel>

      <Section tour="store-to-issue" title="To issue" action={<Link to={`${base}?view=requests`} className="text-label font-medium text-tint hover:underline">{open.length > 5 ? `See all ${open.length}` : 'All requests'}</Link>}>
        <Panel>{open.length ? open.slice(0, 5).map((r) => <RequestRow key={r.id} r={r} db={db} keeper />) : <Empty text="Nothing to issue." illustration={<AllClearDoodle width={96} />} />}</Panel>
      </Section>

      {returns.length > 0 && (
        <Section tour="store-returns" title="Coming back from site" action={<Link to={`${base}?view=returns`} className="text-label font-medium text-tint hover:underline">All returns</Link>}>
          <Panel>{returns.slice(0, 5).map((r) => <ReturnRow key={r.id} r={r} keeper={roles.keeper} />)}</Panel>
          <p className="mt-2 text-meta text-ink-2">Leftovers engineers are sending back. Count them in so the stock is right.</p>
        </Section>
      )}

      <Section tour="store-left" title="What is left" action={<Link to={`${base}?view=stock`} className="text-label font-medium text-tint hover:underline">All stock</Link>}>
        <Panel>
          {shown.map((l) => <StockLineRow key={l.s.item.id} l={l} keeper={roles.keeper} />)}
          {lines.length > shown.length && (
            <Link to={`${base}?view=stock`} className="flex items-center justify-between px-4 py-3 text-label font-medium text-tint hover:bg-hover">
              See all {lines.length} materials <ArrowRight size={14} />
            </Link>
          )}
        </Panel>
        <p className="mt-2 text-meta text-ink-2">Days left are worked out from what went out of the store in the last 7 days.</p>
      </Section>

      <Section tour="store-coming" title="Coming in" action={<Link to={`${base}?view=orders`} className="text-label font-medium text-tint hover:underline">All orders</Link>}>
        <Panel>{coming.length ? coming.map((p) => <PORow key={p.id} po={p} db={db} roles={roles} money={canSeeFinance} />) : <Empty text="No orders open." />}</Panel>
      </Section>
    </div>
  )
}

