import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Avatar, Chip, Empty, Panel, Status } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { todayIST } from '@/data/clock'
import { cn, fmtDate } from '@/utils/format'
import type { DB, ID, Inspection } from '@/types'
import { KIND_LABEL, hoursSince, openInspection, overdueFaults, waitText, type BuildIndex } from './model'

export function InspectionRow({ i, db, showWho = true }: { i: Inspection; db: DB; showWho?: boolean }) {
  const unit = db.units.find((u) => u.id === i.unitId)
  const stage = db.sequences[i.projectId]?.find((s) => s.id === i.stageId)
  const by = db.users.find((u) => u.id === i.requestedById)
  const qc = db.users.find((u) => u.id === i.inspectorId)
  const open = i.observations.filter((o) => o.status === 'open')
  const fixed = i.observations.filter((o) => o.status === 'fixed')
  const late = overdueFaults(i)
  const ncr = i.observations.find((o) => o.ncrCode && o.status !== 'closed')
  const nextFix = open.map((o) => o.fixBy).sort()[0]
  const slow = i.status === 'requested' && hoursSince(i.requestedAt) >= 24
  const photo = i.photos.find((p) => p.thumb)?.thumb

  return (
    <button onClick={() => openInspection(i.id)} className="flex w-full items-start gap-3 border-b border-line px-3.5 py-3 text-left last:border-b-0 hover:bg-hover sm:items-center sm:px-4">
      {photo && <img src={photo} alt="" loading="lazy" className="size-11 shrink-0 rounded-control object-cover sm:size-14" />}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="line-clamp-2 text-body font-medium leading-snug">{unit?.name}, {stage?.name}</span>
          {i.kind === 'before' && <span className="shrink-0 rounded-[5px] bg-warn-soft px-1.5 py-px text-micro font-semibold text-warn">Before start</span>}
          {i.round > 1 && <span className="shrink-0 rounded-[5px] bg-subtle px-1.5 py-px text-micro font-semibold text-ink-2">Round {i.round}</span>}
        </span>
        <span className="mt-0.5 line-clamp-2 text-meta leading-snug text-ink-2">
          {i.code} · {KIND_LABEL[i.kind]}
          {showWho && ` · ${i.status === 'requested' ? by?.name : qc?.name}`}
          {i.status === 'rework' && ` · ${open.length ? `${open.length} to fix` : `${fixed.length} fixed, not sent yet`}`}
          {i.status === 'requested' && fixed.length > 0 && ` · ${fixed.length} fixed, to check`}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {i.status === 'requested' && <span className={cn('text-meta tnum', slow ? 'font-semibold text-accent' : 'text-ink-2')}>{waitText(i.requestedAt)}</span>}
        {i.status === 'rework' && (ncr ? <Status tone="bad">{ncr.ncrCode}</Status> : <Status tone="bad">Rework</Status>)}
        {i.status === 'rework' && nextFix && <span className={cn('text-meta tnum', late.length ? 'font-semibold text-accent' : 'text-ink-2')}>{late.length ? 'Fix date passed' : `Fix by ${fmtDate(nextFix)}`}</span>}
        {i.status === 'approved' && <Status tone="ok">{i.kind === 'before' ? 'Cleared' : 'Approved'}</Status>}
      </span>
    </button>
  )
}

type Tab = 'waiting' | 'rework' | 'ncr' | 'approved'

export function QualitySection({ ix, db, me, isQC }: { ix: BuildIndex; db: DB; me: ID; isQC: boolean }) {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'waiting'
  const setTab = (t: Tab) => setParams(t === 'waiting' ? {} : { tab: t }, { replace: true })
  const [mineOnly, setMineOnly] = useState(isQC)
  const engineerVillas = useMemo(() => new Set(ix.units.filter((u) => u.engineerId === me).map((u) => u.id)), [ix, me])
  const isEngineer = engineerVillas.size > 0

  const pool = ix.inspections.filter((i) => !mineOnly || (isQC ? i.inspectorId === me : engineerVillas.has(i.unitId)))
  const today = todayIST()
  const lists: Record<Tab, Inspection[]> = {
    waiting: pool.filter((i) => i.status === 'requested').sort((a, b) => (b.kind === 'before' ? 1 : 0) - (a.kind === 'before' ? 1 : 0) || a.requestedAt.localeCompare(b.requestedAt)),
    rework: pool.filter((i) => i.status === 'rework').sort((a, b) => (overdueFaults(b).length ? 1 : 0) - (overdueFaults(a).length ? 1 : 0) || (a.observations[0]?.fixBy ?? '').localeCompare(b.observations[0]?.fixBy ?? '')),
    ncr: pool.filter((i) => i.observations.some((o) => o.ncrCode && o.status !== 'closed')),
    approved: pool.filter((i) => i.status === 'approved' && i.decidedAt && hoursSince(i.decidedAt) <= 24 * 7).sort((a, b) => b.decidedAt!.localeCompare(a.decidedAt!)),
  }
  const list = lists[tab]
  const lateCount = lists.rework.filter((i) => i.observations.some((o) => o.status === 'open' && o.fixBy < today)).length

  // Load by inspector, for the PM and executive
  const load = useMemo(() => {
    const qc = db.users.filter((u) => u.role === 'qc' && u.projectIds.includes(ix.projectId))
    return qc.map((u) => ({ u, n: ix.inspections.filter((i) => i.inspectorId === u.id && i.status === 'requested').length }))
  }, [db.users, ix])

  const tabs: { v: Tab; label: string }[] = [
    { v: 'waiting', label: 'Waiting for QC' },
    { v: 'rework', label: 'Rework' },
    { v: 'ncr', label: 'NCRs' },
    { v: 'approved', label: 'Approved this week' },
  ]

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-3">
        <div data-tour="quality-tabs" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {tabs.map((t) => <Chip key={t.v} active={tab === t.v} onClick={() => setTab(t.v)} count={lists[t.v].length}>{t.label}</Chip>)}
        </div>
        {(isQC || isEngineer) && (
          <label data-tour="quality-mine" className="flex items-center gap-2 self-start text-label text-ink-2">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="size-4 accent-[var(--color-tint)]" />
            {isQC ? 'Only inspections given to me' : 'Only my villas'}
          </label>
        )}
        {tab === 'rework' && lateCount > 0 && <p className="text-meta font-medium text-accent">{lateCount} past the fix date</p>}
        <Panel>
          {list.length === 0 ? (
            <Empty text={tab === 'waiting' ? 'Nothing waiting for QC.' : tab === 'rework' ? 'No rework open.' : tab === 'ncr' ? 'No NCRs open.' : 'Nothing approved this week yet.'} illustration={<AllClearDoodle width={88} />} />
          ) : (
            list.slice(0, 80).map((i) => <InspectionRow key={i.id} i={i} db={db} />)
          )}
        </Panel>
        {list.length > 80 && <p className="text-meta text-ink-2">Showing the first 80 of {list.length}.</p>}
      </div>
      <div className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold">QC team</h2>
        <Panel>
          {load.map(({ u, n }) => (
            <div key={u.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
              <Avatar user={u} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-label font-semibold">{u.name}</span>
                <span className="block truncate text-meta text-ink-2">{u.title}</span>
              </span>
              <span className="text-right text-meta text-ink-2"><span className="block text-label font-semibold text-ink tnum">{n}</span>waiting</span>
            </div>
          ))}
        </Panel>
        <p className="text-meta text-ink-2">Minor faults get 2 days to fix. Major faults raise an NCR and get a week. Billing sees a stage only once QC approves it.</p>
      </div>
    </div>
  )
}
