import { useMemo, useState } from 'react'
import { AlertTriangle, FileDown, FileUp, Package, Plus, Search } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button, Input } from '@/components/ui/controls'
import { Chip, Empty, Panel, Section, Status } from '@/components/ui/display'
import { act } from '@/store/build'
import { decideStorePO, fmtQty, itemStats, receivedAgainst, rejectIndent, rejectRequest, type ItemStats } from '@/store/stores'
import { toast } from '@/store/ui'
import { cn, dueLabel, fmtDate, fmtTime, inr, timeAgo } from '@/utils/format'
import { can } from '@/utils/permissions'
import type { Scope } from '@/utils/scope'
import type { DB, ID, IndentStatus, StorePO, StoreRequest, StoreRequestStatus, StorePOStatus } from '@/types'
import { openUnit } from '@/features/build/model'
import { openStoreForm } from './ui'
import { ReconciliationView } from './Reconciliation'
import { ReturnsView, WithMeView } from './MaterialUse'
import { engineerHoldings } from '@/store/flow'
import { printPO } from './poDoc'

export const REQ: Record<StoreRequestStatus, { label: string; tone: 'warn' | 'ok' | 'bad' | 'neutral' }> = {
  open: { label: 'To issue', tone: 'warn' },
  part_issued: { label: 'Part issued', tone: 'warn' },
  issued: { label: 'Issued', tone: 'ok' },
  rejected: { label: 'Turned down', tone: 'bad' },
}
const IND: Record<IndentStatus, { label: string; tone: 'warn' | 'ok' | 'bad' }> = {
  pending: { label: 'With project manager', tone: 'warn' },
  ordered: { label: 'Ordered', tone: 'ok' },
  rejected: { label: 'Turned down', tone: 'bad' },
}
export const PO: Record<StorePOStatus, { label: string; tone: 'warn' | 'ok' | 'bad' | 'neutral' }> = {
  pending: { label: 'Waiting for approval', tone: 'warn' },
  approved: { label: 'Coming', tone: 'neutral' },
  part_received: { label: 'Part received', tone: 'warn' },
  received: { label: 'Received', tone: 'ok' },
  rejected: { label: 'Turned down', tone: 'bad' },
}

export function storeRoles(scope: Scope) {
  const { user } = scope
  return {
    keeper: can(user, 'stores.act') || user.role === 'executive',
    orders: can(user, 'stores.order'),
    approves: can(user, 'stores.approve'),
  }
}

function stockPhoto(name: string, group: string) {
  const text = `${name} ${group}`.toLowerCase()
  if (text.includes('steel')) return '/stock/rebar-slab-sm.jpg'
  if (text.includes('cement')) return '/stock/store-cement-sm.jpg'
  if (text.includes('concrete') || text.includes('aggregate')) return '/stock/concrete-pour-sm.jpg'
  if (text.includes('block')) return '/stock/blockwork-sm.jpg'
  if (text.includes('tile')) return '/stock/tiling-sm.jpg'
  if (text.includes('sand') || text.includes('putty') || text.includes('primer') || text.includes('waterproof')) return '/stock/plaster-sm.jpg'
  return '/stock/bare-room-sm.jpg'
}

/** BOQ line: what it allows, and where all of it has gone */
function StockRow({ s, keeper, money, engineer }: { s: ItemStats; keeper: boolean; money: boolean; engineer?: boolean }) {
  const { item: it } = s
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / it.boqQty) * 100))}%`
  const coming = Math.max(0, s.ordered - s.received)
  const usedPct = Math.round((s.ordered / it.boqQty) * 100)
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 gap-y-2 border-b border-line px-3 py-3 last:border-b-0 md:grid-cols-[72px_minmax(0,1.15fr)_minmax(180px,1.2fr)_minmax(170px,.9fr)] md:items-center md:gap-x-4 md:px-4">
      <img
        src={stockPhoto(it.name, it.group)}
        alt=""
        className="row-span-2 h-16 w-16 rounded-control object-cover saturate-[.78] md:row-span-1 md:h-[52px] md:w-[72px]"
      />
      <div className="min-w-0 self-center">
        <div className="flex items-center gap-2">
          <p className="truncate text-label font-semibold">{it.name}</p>
          {s.short > 0 && <Status tone="accent" className="shrink-0">Short</Status>}
        </div>
        <p className="truncate text-meta text-ink-2 tnum">{it.code} · Cost list {fmtQty(it.boqQty, it.unit)}{money ? ` at ${inr(it.rate)}` : ''}</p>
      </div>
      <div className="col-span-2 min-w-0 md:col-span-1">
        <span className="flex h-[10px] overflow-hidden rounded-[3px] bg-subtle" role="img" aria-label={`${it.name}: issued ${s.issued}, in store ${s.stock}, coming ${coming}, of BOQ ${it.boqQty}`}>
          <span className="h-full bg-ink-3/55" style={{ width: pct(s.issued) }} />
          <span className={cn('h-full', s.short ? 'bg-accent/80' : 'bg-ok/75')} style={{ width: pct(s.stock) }} />
          <span className="h-full bg-tint/40" style={{ width: pct(coming) }} />
          <span className="h-full bg-warn/40" style={{ width: pct(s.indented) }} />
        </span>
        {/* Engineers ask what they can draw; how much of the BOQ is ordered is the store's and head office's concern */}
        <p className="mt-1 text-meta text-ink-2 tnum">{engineer ? (coming ? `${fmtQty(coming, it.unit)} on its way` : 'Nothing on order') : `${usedPct}% of cost list ordered${usedPct >= 95 ? ', nearly all used' : ''}`}</p>
      </div>
      <div className="col-span-2 flex items-center justify-between gap-3 md:col-span-1 md:justify-end">
        <span className="text-right">
          <span className={cn('block text-label font-semibold tnum', s.short ? 'text-accent' : '')}>{fmtQty(s.stock, it.unit)} in store</span>
          <span className="block text-meta text-ink-2 tnum">{s.short ? `Short by ${fmtQty(s.short, it.unit)}` : s.wanted ? `${fmtQty(s.wanted, it.unit)} to issue` : coming ? `${fmtQty(coming, it.unit)} coming` : engineer ? 'Available' : `${fmtQty(Math.max(0, s.balance), it.unit)} left to order`}</span>
        </span>
        {keeper && (s.short > 0 || s.stock === 0) && s.balance > 0 && (
          <Button size="sm" onClick={() => openStoreForm({ kind: 'indent', projectId: it.projectId, itemId: it.id })}>Indent</Button>
        )}
      </div>
    </div>
  )
}

export function RequestRow({ r, db, keeper, showWho = true }: { r: StoreRequest; db: DB; keeper: boolean; showWho?: boolean }) {
  const it = db.boq.find((b) => b.id === r.itemId)!
  const unit = db.units.find((u) => u.id === r.unitId)
  const stage = r.stageId ? db.sequences[r.projectId]?.find((s) => s.id === r.stageId) : undefined
  const by = db.users.find((u) => u.id === r.requestedById)
  const stock = itemStats(db, it).stock
  const remaining = Math.max(0, r.qty - r.issuedQty)
  const due = dueLabel(r.neededBy)
  const live = r.status === 'open' || r.status === 'part_issued'
  return (
    <div className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold leading-snug text-ink">{it.name} · {fmtQty(r.qty, it.unit)}</p>
        <p className="mt-0.5 truncate text-meta text-ink-2">
          {r.code} ·{' '}
          {unit ? <button onClick={() => openUnit(unit.id)} className="font-medium text-ink hover:text-tint hover:underline">{unit.name}</button> : 'Site'}
          {stage ? ` (${stage.name})` : ''}
          {showWho && by ? ` · ${by.name}` : ''} · {timeAgo(r.requestedAt)}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta tnum">
          {live && (
            <span className={cn('font-medium', stock <= 0 ? 'text-accent' : stock < remaining ? 'text-warn' : 'text-ok')}>
              In store: {fmtQty(Math.max(0, stock), it.unit)}
            </span>
          )}
          {live && (
            <span className={cn(due.overdue ? 'font-medium text-accent' : 'text-ink-3')}>
              · Need {due.overdue ? due.text : due.text.toLowerCase()}
            </span>
          )}
          {r.status === 'part_issued' && <span className="text-ink-2">· {fmtQty(r.issuedQty, it.unit)} issued</span>}
          {r.note && <span className="truncate text-ink-3">· “{r.note}”</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2 pt-0.5 sm:pt-0">
        {keeper && live ? (
          <>
            <button onClick={() => act((db, me) => rejectRequest(db, me, r.id, ''))} className="text-meta font-medium text-ink-2 hover:text-bad max-md:hidden">Turn down</button>
            {stock <= 0 ? (
              <Button size="sm" variant="secondary" onClick={() => openStoreForm({ kind: 'indent', projectId: r.projectId, itemId: it.id })}>
                Indent
              </Button>
            ) : (
              <Button data-tour="req-issue" size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'issue', requestId: r.id })}>
                Issue
              </Button>
            )}
          </>
        ) : (
          // The person who asked reads it from their side: it is with the store, not "to issue"
          <Status tone={REQ[r.status].tone}>{!showWho && r.status === 'open' ? 'With store' : REQ[r.status].label}</Status>
        )}
      </div>
    </div>
  )
}

function POActions({ po, roles }: { po: StorePO; roles: ReturnType<typeof storeRoles> }) {
  if (po.status === 'pending' && roles.approves) {
    return (
      <>
        <Button size="sm" onClick={() => { act((db, me) => decideStorePO(db, me, po.id, 'rejected')); toast(`${po.code} turned down`) }}>Turn down</Button>
        <Button data-tour="po-approve" size="sm" variant="primary" onClick={() => { act((db, me) => decideStorePO(db, me, po.id, 'approved')); toast(`${po.code} approved`) }}>Approve</Button>
      </>
    )
  }
  if ((po.status === 'approved' || po.status === 'part_received') && roles.keeper) {
    return <Button data-tour="po-grn" size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'grn', poId: po.id })}>Goods received</Button>
  }
  return <Status tone={PO[po.status].tone}>{PO[po.status].label}</Status>
}

export function PORow({ po, db, roles, money }: { po: StorePO; db: DB; roles: ReturnType<typeof storeRoles>; money: boolean }) {
  const vendor = db.orgs.find((o) => o.id === po.vendorId)
  const total = po.lines.reduce((s, l) => s + l.qty * l.rate, 0)
  const first = db.boq.find((b) => b.id === po.lines[0]?.itemId)
  const got = first ? receivedAgainst(db, po.id, first.id) : 0
  const over = po.lines.some((l) => l.rate > (db.boq.find((b) => b.id === l.itemId)?.rate ?? Infinity))
  return (
    <div className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0 md:flex-row md:items-center md:gap-3">
      <div className="min-w-0 md:flex-1">
        <p className="truncate text-label font-medium">{po.code}, {vendor?.name}</p>
        <p className="truncate text-meta text-ink-2">
          {first?.name}, {first && fmtQty(po.lines[0].qty, first.unit)}
          {po.status === 'part_received' && first && ` · ${fmtQty(got, first.unit)} in`}
          {po.status !== 'received' && po.status !== 'rejected' && ` · due ${fmtDate(po.deliveryBy)}`}
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 md:shrink-0 md:justify-end">
        {money ? (
          <span className="md:text-right">
            <span className="block text-label font-semibold tnum">{inr(total)}</span>
            {over && <span className="block text-meta font-medium text-accent">Above BOQ rate</span>}
          </span>
        ) : <span />}
        <div className="flex shrink-0 items-center gap-2">
          {po.status !== 'rejected' && (
            <button
              type="button"
              aria-label={`Download ${po.code}`}
              title="Purchase order as PDF"
              onClick={async () => {
                const ok = await printPO(db, po, money)
                if (!ok) toast('Allow pop-ups to save the order', { tone: 'error' })
              }}
              className="flex size-8 items-center justify-center rounded-control text-ink-2 hover:bg-hover hover:text-ink max-md:size-10"
            >
              <FileDown size={15} />
            </button>
          )}
          <POActions po={po} roles={roles} />
        </div>
      </div>
    </div>
  )
}

type View = 'stock' | 'requests' | 'withme' | 'returns' | 'indents' | 'orders' | 'receipts' | 'issues' | 'contractors'

export function StoresSection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const { db, user, canSeeFinance } = scope
  const roles = storeRoles(scope)
  const [params, setParams] = useSearchParams()
  const [stockQuery, setStockQuery] = useState('')
  const isEngineer = user.role === 'site_engineer'
  const asked = (params.get('view') as View) || 'stock'
  // An old link into the store's own books opens the stock for an engineer
  const view: View = isEngineer && (asked === 'indents' || asked === 'receipts' || asked === 'contractors' || asked === 'returns') ? 'stock' : !isEngineer && asked === 'withme' ? 'stock' : asked
  const setView = (v: View) => setParams({ view: v }, { replace: true })

  const stats = useMemo(() => db.boq.filter((b) => b.projectId === projectId).map((b) => itemStats(db, b)), [db, projectId])
  const requests = db.storeRequests.filter((r) => r.projectId === projectId && (!isEngineer || r.requestedById === user.id))
  const openReq = requests.filter((r) => r.status === 'open' || r.status === 'part_issued').sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
  const indents = db.indents.filter((i) => i.projectId === projectId)
  const pos = db.storePOs.filter((p) => p.projectId === projectId)
  const grns = db.grns.filter((g) => g.projectId === projectId)
  const issues = db.issueNotes.filter((n) => n.projectId === projectId && (!isEngineer || db.units.find((u) => u.id === n.unitId)?.engineerId === user.id))
  const imp = db.realxImports.find((i) => i.projectId === projectId)
  const groups = [...new Set(stats.map((s) => s.item.group))]
  const short = stats.filter((s) => s.short > 0)
  const coming = stats.filter((s) => s.ordered > s.received)
  const filteredStats = stats.filter((s) => `${s.item.name} ${s.item.code} ${s.item.group}`.toLowerCase().includes(stockQuery.trim().toLowerCase()))
  const visibleGroups = groups.filter((g) => filteredStats.some((s) => s.item.group === g))

  const chips: { v: View; label: string; n?: number }[] = [
    { v: 'stock', label: 'Stock', n: short.length || undefined },
    { v: 'requests', label: isEngineer ? 'My requests' : 'Requests', n: openReq.length },
    // Engineers say where issued material went; the store checks in what comes back
    ...(isEngineer
      ? [{ v: 'withme' as View, label: 'With me', n: engineerHoldings(db, projectId, user.id).filter((b) => b.workDone).length || undefined }]
      : [{ v: 'returns' as View, label: 'Returns', n: db.materialReturns.filter((r) => r.projectId === projectId && r.status === 'pending').length || undefined }]),
    { v: 'issues', label: 'Issued' },
    // An engineer needs what is in store, what they asked for and what is on its way; indents, receipts and contractor recovery are the store's own books
    ...(isEngineer ? [] : [{ v: 'indents' as View, label: 'Indents', n: indents.filter((i) => i.status === 'pending').length }]),
    { v: 'orders', label: isEngineer ? 'Coming in' : 'Orders', n: pos.filter((p) => p.status === 'pending' || p.status === 'approved' || p.status === 'part_received').length },
    ...(isEngineer ? [] : [{ v: 'receipts' as View, label: 'Receipts' }, { v: 'contractors' as View, label: 'Contractors' }]),
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div data-tour="store-tabs" className="no-scrollbar -mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {chips.map((c) => <Chip key={c.v} active={view === c.v} onClick={() => setView(c.v)} count={c.n}>{c.label}</Chip>)}
        </div>
        {isEngineer && <Button data-tour="store-ask" size="sm" variant="primary" icon={<Package size={14} />} onClick={() => openStoreForm({ kind: 'request', projectId })}>Ask for material</Button>}
        {roles.keeper && !isEngineer && <Button size="sm" icon={<Plus size={14} />} onClick={() => openStoreForm({ kind: 'indent', projectId })}>Indent</Button>}
      </div>

      {view === 'stock' && (
        <>
          <Panel tour="store-summary" className="grid md:grid-cols-[minmax(0,1fr)_220px]">
            <div className="flex flex-col justify-center gap-3 p-4 md:p-5">
              <div>
                <h2 className="text-[17px] font-semibold text-ink">Store stock</h2>
                <p className="mt-1 text-body text-ink-2">
                  {stats.length} materials in the cost list. {short.length ? `${short.length} needs action.` : 'Nothing is short.'} {coming.length ? `${coming.length} ${coming.length === 1 ? 'order is' : 'orders are'} coming.` : ''}
                </p>
              </div>
              <div className="relative max-w-xl">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-3" />
                <Input
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                  placeholder="Find material or code"
                  aria-label="Find stock"
                  className="pl-9"
                />
              </div>
              {short.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-label">
                  <AlertTriangle size={15} className="shrink-0 text-accent" />
                  <span className="font-medium text-ink">{short.map((s) => s.item.name).join(', ')} is short.</span>
                  {roles.keeper && !isEngineer && (
                    <button className="font-semibold text-tint hover:underline" onClick={() => openStoreForm({ kind: 'indent', projectId, itemId: short[0].item.id })}>Make indent</button>
                  )}
                </div>
              )}
            </div>
            <figure className="relative hidden min-h-[164px] overflow-hidden border-l border-line md:block">
              <img src="/stock/store-cement-sm.jpg" alt="Stacked cement bags in a covered store" className="absolute inset-0 size-full object-cover saturate-[.78]" />
              <figcaption className="absolute bottom-2 right-2 rounded-[6px] bg-inverse/90 px-2 py-1 text-micro text-on-inverse">Illustrative photo</figcaption>
            </figure>
          </Panel>

          {visibleGroups.map((g) => (
            <Section key={g} title={g}>
              <Panel>{filteredStats.filter((s) => s.item.group === g).map((s) => <StockRow key={s.item.id} s={s} keeper={roles.keeper && !isEngineer} money={canSeeFinance} engineer={isEngineer} />)}</Panel>
            </Section>
          ))}
          {filteredStats.length === 0 && <Panel><Empty text={`No material matches “${stockQuery}”.`} /></Panel>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-ink-2">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ink-3/55" />Issued to site</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ok/75" />In store</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-tint/40" />Ordered, coming</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-warn/40" />Indent with project manager</span>
            <span>The full bar is the cost list.</span>
          </div>
        </>
      )}

      {view !== 'stock' && imp && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-panel bg-surface px-4 py-2.5 shadow-card">
          <FileUp size={15} className="shrink-0 text-ink-3" />
          <p className="min-w-0 flex-1 text-meta text-ink-2">
            <span className="font-semibold text-ink">Moved from RealX</span> on {fmtDate(imp.at)}, {imp.rows} cost list lines with their ordered, received and issued totals. Everything since is in Orbit.
          </p>
          {roles.keeper && <Button size="sm" variant="ghost" onClick={() => openStoreForm({ kind: 'import', projectId })}>Import again</Button>}
        </div>
      )}

      {view === 'requests' && (
        <>
          <Section tour="store-requests" title={`Waiting to be issued, ${openReq.length}`}>
            <Panel>{openReq.length ? openReq.map((r) => <RequestRow key={r.id} r={r} db={db} keeper={roles.keeper && !isEngineer} showWho={!isEngineer} />) : <Empty text="Nothing waiting." />}</Panel>
          </Section>
          <Section title="Done">
            <Panel>
              {requests.filter((r) => r.status === 'issued' || r.status === 'rejected').slice(0, 30).map((r) => <RequestRow key={r.id} r={r} db={db} keeper={false} showWho={!isEngineer} />)}
            </Panel>
          </Section>
        </>
      )}

      {view === 'issues' && (
        <Panel>
          {issues.length === 0 && <Empty text="Nothing issued yet." />}
          {issues.slice(0, 60).map((n) => {
            const it = db.boq.find((b) => b.id === n.itemId)!
            const unit = db.units.find((u) => u.id === n.unitId)
            return (
              <div key={n.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium">{it.name}, {fmtQty(n.qty, it.unit)}</p>
                  <p className="truncate text-meta text-ink-2">{n.code} · {unit ? <button onClick={() => openUnit(unit.id)} className="hover:text-tint hover:underline">{unit.name}</button> : 'Site'} · taken by {n.takenBy}</p>
                </div>
                <span className="shrink-0 text-meta text-ink-2">{fmtDate(n.at)}, {fmtTime(n.at)}</span>
              </div>
            )
          })}
        </Panel>
      )}

      {view === 'indents' && (
        <Panel tour="store-indents">
          {indents.length === 0 && <Empty text="No indents." />}
          {indents.map((i) => {
            const it = db.boq.find((b) => b.id === i.itemId)!
            const po = pos.find((p) => p.id === i.poId)
            return (
              <div key={i.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium">{it.name}, {fmtQty(i.qty, it.unit)}</p>
                  <p className="text-meta text-ink-2">{i.code} · from {db.users.find((u) => u.id === i.raisedById)?.name ?? 'store'} · needed {fmtDate(i.neededBy)}{po ? ` · ${po.code}` : ''}</p>
                  <p className="mt-0.5 text-meta text-ink-2">{i.reason}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {i.status === 'pending' && roles.orders ? (
                    <>
                      <button onClick={() => act((db, me) => rejectIndent(db, me, i.id))} className="text-meta font-medium text-ink-2 hover:text-bad">Turn down</button>
                      <Button data-tour="indent-po" size="sm" variant="primary" onClick={() => openStoreForm({ kind: 'po', projectId, indentIds: [i.id] })}>Make PO</Button>
                    </>
                  ) : (
                    <Status tone={IND[i.status].tone}>{IND[i.status].label}</Status>
                  )}
                </div>
              </div>
            )
          })}
        </Panel>
      )}

      {view === 'orders' && (
        <Panel tour="store-orders">
          {pos.length === 0 && <Empty text="No orders." />}
          {pos.map((p) => <PORow key={p.id} po={p} db={db} roles={roles} money={canSeeFinance} />)}
        </Panel>
      )}

      {view === 'contractors' && !isEngineer && <ReconciliationView projectId={projectId} scope={scope} />}
      {view === 'withme' && isEngineer && <WithMeView projectId={projectId} />}
      {view === 'returns' && !isEngineer && <ReturnsView projectId={projectId} keeper={roles.keeper} />}

      {view === 'receipts' && (
        <Panel tour="store-receipts">
          {grns.length === 0 && <Empty text="Nothing received yet." />}
          {grns.map((g) => {
            const po = pos.find((p) => p.id === g.poId)
            const l = g.lines[0]
            const it = db.boq.find((b) => b.id === l.itemId)!
            return (
              <div key={g.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-medium">{it.name}, {fmtQty(l.accepted, it.unit)} accepted</p>
                  <p className="truncate text-meta text-ink-2">{g.code} · {po?.code} · challan {g.challan}{g.vehicle ? ` · ${g.vehicle}` : ''}{l.received > l.accepted ? ` · ${fmtQty(l.received - l.accepted, it.unit)} sent back` : ''}</p>
                </div>
                <span className="shrink-0 text-meta text-ink-2">{fmtDate(g.at)}</span>
              </div>
            )
          })}
        </Panel>
      )}
    </div>
  )
}
