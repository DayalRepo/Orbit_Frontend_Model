import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button, Input } from '@/components/ui/controls'
import { Empty, Panel, Section, Status } from '@/components/ui/display'
import { act } from '@/store/build'
import { fmtQty, moveReconciliation, reconContractors, reconcile, RECOVERY_HANDLING, saveReconciliation } from '@/store/stores'
import { toast } from '@/store/ui'
import { cn, fmtDate, fmtTime, inr } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { DB, ID, ReconLine, ReconStatus, Reconciliation } from '@/types'
import { storeRoles } from './StoresSection'

const STATUS: Record<ReconStatus, { label: string; tone: 'neutral' | 'warn' | 'ok' | 'bad' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  shared: { label: 'With contractor', tone: 'warn' },
  agreed: { label: 'Agreed', tone: 'ok' },
  disputed: { label: 'Disputed', tone: 'bad' },
  to_billing: { label: 'With billing', tone: 'ok' },
}

const total = (lines: ReconLine[]) => lines.reduce((s, l) => s + l.recovery, 0)

/** One material: what approved work used, the wastage and work-in-hand allowances, and what is over */
function LineBar({ l, unit }: { l: ReconLine; unit: string }) {
  const allowed = l.due * (1 + l.wastagePct / 100) + l.inHand
  const max = Math.max(l.issued, allowed) || 1
  const pct = (n: number) => `${(n / max) * 100}%`
  return (
    <div>
      <span className="flex h-[10px] overflow-hidden rounded-[3px] bg-subtle" role="img" aria-label={`Issued ${fmtQty(l.issued, unit)}. Allowed ${fmtQty(allowed, unit)}. Over ${fmtQty(l.over, unit)}.`}>
        <span className="h-full bg-ok/75" style={{ width: pct(Math.min(l.issued, l.due)) }} />
        <span className="h-full bg-ok/35" style={{ width: pct(Math.max(0, Math.min(l.issued, l.due * (1 + l.wastagePct / 100)) - l.due)) }} />
        <span className="h-full bg-ink-3/45" style={{ width: pct(Math.max(0, Math.min(l.issued - l.due * (1 + l.wastagePct / 100), l.inHand))) }} />
        <span className="h-full bg-bad/80" style={{ width: pct(l.over) }} />
      </span>
    </div>
  )
}

function Lines({ lines, db, money }: { lines: ReconLine[]; db: DB; money: boolean }) {
  const sorted = [...lines].sort((a, b) => b.recovery - a.recovery || b.over - a.over)
  return (
    <>
      <div className="hidden grid-cols-[minmax(0,1.5fr)_repeat(5,minmax(0,1fr))] gap-3 border-b border-line px-4 py-2 text-micro font-medium text-ink-3 lg:grid">
        <span>Material</span><span className="text-right">Issued</span><span className="text-right">Approved work used</span><span className="text-right">Wastage allowed</span><span className="text-right">Work going on</span><span className="text-right">Over</span>
      </div>
      {sorted.map((l) => {
        const it = db.boq.find((b) => b.id === l.itemId)
        if (!it) return null
        return (
          <div key={l.itemId} className="border-b border-line px-4 py-3 last:border-b-0">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 lg:grid-cols-[minmax(0,1.5fr)_repeat(5,minmax(0,1fr))] lg:items-baseline">
              <span className="col-span-2 min-w-0 lg:col-span-1">
                <span className="block truncate text-label font-semibold">{it.name}</span>
                <span className="block text-meta text-ink-2">Approved work on {l.units} villas</span>
              </span>
              <Num label="Issued" v={fmtQty(l.issued, it.unit)} />
              <Num label="Approved work used" v={fmtQty(l.due, it.unit)} />
              <Num label="Wastage allowed" v={`${l.wastagePct}%, ${fmtQty((l.due * l.wastagePct) / 100, it.unit)}`} />
              <Num label="Work going on" v={fmtQty(l.inHand, it.unit)} />
              <Num label="Over" v={l.over > 0 ? fmtQty(l.over, it.unit) : 'None'} tone={l.recoverQty > 0 ? 'text-bad' : l.over > 0 ? undefined : 'text-ok'} sub={l.recoverQty > 0 && money ? `${inr(l.recovery)} to recover` : l.recoverQty > 0 ? `${fmtQty(l.recoverQty, it.unit)} to recover` : undefined} note={l.recovered > 0 ? `${fmtQty(l.recovered, it.unit)} recovered before` : undefined} />
            </div>
            <div className="mt-2"><LineBar l={l} unit={it.unit} /></div>
          </div>
        )
      })}
    </>
  )
}

function Num({ label, v, tone, sub, note }: { label: string; v: string; tone?: string; sub?: string; note?: string }) {
  return (
    <span className="min-w-0 lg:text-right">
      <span className="block text-meta text-ink-3 lg:hidden">{label}</span>
      <span className={cn('block text-label font-medium tnum', tone)}>{v}</span>
      {note && <span className="block text-meta text-ink-2 tnum">{note}</span>}
      {sub && <span className="block text-meta font-semibold text-bad tnum">{sub}</span>}
    </span>
  )
}

function SavedRec({ r, db, scope }: { r: Reconciliation; db: DB; scope: Scope }) {
  const roles = storeRoles(scope)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [disputing, setDisputing] = useState(false)
  const money = scope.canSeeFinance
  const over = r.lines.filter((l) => l.recoverQty > 0).length
  const go = (to: ReconStatus, msg: string, n?: string) => { act((db, me) => moveReconciliation(db, me, r.id, to, n)); toast(msg) }

  return (
    <div className="border-b border-line last:border-b-0">
      <div className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-3">
        <button onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronDown size={15} className={cn('shrink-0 text-ink-3 transition-transform', !open && '-rotate-90')} />
          <span className="min-w-0">
            <span className="block truncate text-label font-medium">{r.code}, up to {fmtDate(r.asOf)}</span>
            <span className="block truncate text-meta text-ink-2">{over ? `${over} ${over === 1 ? 'item' : 'items'} to recover` : 'Nothing to recover'}{money && over ? ` · ${inr(total(r.lines))}` : ''}</span>
          </span>
        </button>
        <div className="flex shrink-0 items-center justify-end gap-2">
          {r.status === 'draft' && roles.keeper && <Button size="sm" variant="primary" onClick={() => go('shared', `${r.code} shared with the contractor`)}>Share with contractor</Button>}
          {(r.status === 'shared' || r.status === 'disputed') && roles.keeper && (
            <>
              {r.status === 'shared' && <Button size="sm" onClick={() => setDisputing(true)}>Disputed</Button>}
              <Button size="sm" variant="primary" onClick={() => go('agreed', `${r.code} agreed`)}>Agreed</Button>
            </>
          )}
          {r.status === 'agreed' && roles.orders && <Button size="sm" variant="primary" onClick={() => go('to_billing', `${r.code} sent to billing`)}>Send to billing</Button>}
          {!(r.status === 'draft' && roles.keeper) && !((r.status === 'shared' || r.status === 'disputed') && roles.keeper) && !(r.status === 'agreed' && roles.orders) && <Status tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Status>}
        </div>
      </div>
      {disputing && (
        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          <Input autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="What does the contractor say?" className="min-w-[220px] flex-1" />
          <Button size="sm" onClick={() => setDisputing(false)}>Cancel</Button>
          <Button size="sm" variant="primary" disabled={!note.trim()} onClick={() => { go('disputed', `${r.code} marked disputed`, note.trim()); setDisputing(false) }}>Save</Button>
        </div>
      )}
      {open && (
        <div className="border-t border-line bg-canvas/50">
          {r.note && <p className="px-4 pt-3 text-meta">Contractor: “{r.note}”</p>}
          <Lines lines={r.lines} db={db} money={money} />
          <ol className="border-t border-line px-4 py-3 text-meta text-ink-2">
            {r.history.map((h, i) => <li key={i}>{fmtDate(h.at)}, {fmtTime(h.at)} · {db.users.find((u) => u.id === h.byId)?.name}: {h.text}</li>)}
          </ol>
        </div>
      )}
    </div>
  )
}

export function ReconciliationView({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const { db, canSeeFinance: money } = scope
  const roles = storeRoles(scope)
  const live = useMemo(
    () => reconContractors(db, projectId).map((id) => ({ org: db.orgs.find((o) => o.id === id)!, lines: reconcile(db, projectId, id) })).filter((x) => x.org).sort((a, b) => total(b.lines) - total(a.lines)),
    [db, projectId],
  )
  const [pick, setPick] = useState<ID | null>(null)
  const sel = live.find((x) => x.org.id === pick) ?? live[0]
  const saved = db.reconciliations.filter((r) => r.projectId === projectId && r.contractorId === sel?.org.id)

  if (!sel) return <Panel><Empty text="No contractor has drawn material yet." /></Panel>

  return (
    <div data-tour="store-contractors" className="flex flex-col gap-5">
      <p className="text-meta text-ink-2">
        Material issued to each contractor, against what QC-approved work should have used by the BOQ quantity per villa. Beyond the wastage allowance and the work going on, it is charged back at the BOQ rate plus {Math.round(RECOVERY_HANDLING * 100)}% handling.
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {live.map(({ org, lines }) => {
          const over = lines.filter((l) => l.recoverQty > 0).length
          const last = db.reconciliations.find((r) => r.projectId === projectId && r.contractorId === org.id)
          return (
            <button key={org.id} onClick={() => setPick(org.id)} className={cn('rounded-panel bg-surface p-3.5 text-left shadow-card transition-colors hover:bg-hover', sel.org.id === org.id && 'shadow-[0_0_0_1.5px_var(--color-tint)]')}>
              <span className="block truncate text-label font-semibold">{org.name}</span>
              <span className="block truncate text-meta text-ink-2">{org.discipline}</span>
              <span className={cn('mt-2 block text-[20px] font-semibold leading-7 tnum', over ? 'text-bad' : 'text-ok')}>
                {money ? (over ? inr(total(lines)) : 'Nothing to recover') : over ? `${over} ${over === 1 ? 'item' : 'items'} to recover` : 'Nothing to recover'}
              </span>
              <span className="block text-meta text-ink-2">{last ? `${last.code}: ${STATUS[last.status].label.toLowerCase()}` : 'Not reconciled yet'}</span>
            </button>
          )
        })}
      </div>

      <Section
        title={`${sel.org.name}, as of today`}
        action={roles.keeper ? <Button size="sm" variant="primary" onClick={() => { const c = act((db, me) => saveReconciliation(db, me, projectId, sel.org.id)); toast(`${c} saved as a draft`) }}>Save reconciliation</Button> : undefined}
      >
        <Panel><Lines lines={sel.lines} db={db} money={money} /></Panel>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta text-ink-2">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ok/75" />Used by approved work</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ok/35" />Wastage allowed</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-ink-3/45" />Held for work going on</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-bad/80" />Over, to recover</span>
        </div>
      </Section>

      <Section title="Saved reconciliations">
        <Panel>{saved.length ? saved.map((r) => <SavedRec key={r.id} r={r} db={db} scope={scope} />) : <Empty text="None saved for this contractor yet." />}</Panel>
      </Section>
    </div>
  )
}
