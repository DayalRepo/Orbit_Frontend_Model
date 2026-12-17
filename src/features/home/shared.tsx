import { useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { DueText, Empty, PriorityMark, Progress, Status } from '@/components/ui/display'
import { LookoutDoodle } from '@/components/ui/illustrations'
import { OrbitMark } from '@/components/ui/orbit'
import { useRecord } from '@/components/records/useRecord'
import { todayIST } from '@/data/clock'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { actionKey, type Insight, type InsightAction } from '@/utils/insights'
import { cn, inr } from '@/utils/format'
import { summarise } from '@/utils/records'
import { useScope } from '@/utils/scope'
import { actionTitle, type WorkItem } from '@/utils/work-items'
import { WP_STATUS } from '@/features/records/SiteDetails'
import type { RecordRef, WorkPackage } from '@/types'
import { canDecide } from '@/utils/permissions'

/* ── Insights: one line each, detail on demand ────────────────────── */

function useInsightRunner() {
  const createTask = useOrbit((s) => s.createTask)
  const escalateRFI = useOrbit((s) => s.escalateRFI)
  const requestDPRs = useOrbit((s) => s.requestDPRs)
  const sendMessage = useOrbit((s) => s.sendMessage)
  const markHandled = useOrbit((s) => s.markInsightHandled)
  const { open } = useRecord()
  const nav = useNavigate()

  return (insight: Insight, action: InsightAction) => {
    const key = actionKey(insight.id, action.label)
    switch (action.type) {
      case 'form':
        openForm({ kind: action.form, prefill: action.prefill, handlesInsightId: key })
        break
      case 'followup': {
        const t = createTask({
          title: action.title, description: action.description, projectId: action.projectId, towerId: action.towerId,
          workPackageId: action.workPackageId, assigneeId: action.assigneeId, due: todayIST(), priority: 'high', related: action.related,
        })
        markHandled(key)
        toast(action.done, { ref: { kind: 'task', id: t.id } })
        break
      }
      case 'escalate_rfi':
        escalateRFI(action.rfiId, action.note, action.toId)
        toast(action.done, { ref: { kind: 'rfi', id: action.rfiId } })
        break
      case 'request_dprs':
        requestDPRs(action.projectIds)
        toast(action.done)
        break
      case 'notify_pm':
        sendMessage({ conversationId: action.conversationId, body: action.body, links: action.links })
        markHandled(key)
        toast(action.done)
        break
      case 'open_chat':
        nav(`/chat/${action.conversationId}`)
        break
      case 'open_record':
        open(action.ref)
        break
    }
  }
}

export function SourceLinks({ refs }: { refs: RecordRef[] }) {
  const { allowed, db } = useScope()
  const { open } = useRecord()
  const items = refs.map((ref) => ({ ref, s: summarise(allowed, db, ref) })).filter((x) => x.s)
  if (!items.length) return null
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-meta text-ink-3">
      <OrbitMark size={12} className="text-ink-3" />
      Orbit read:{' '}
      {items.map(({ ref, s }, i) => (
        <span key={`${ref.kind}-${ref.id}`}>
          {i > 0 && ', '}
          <button onClick={() => open(ref)} className="font-medium text-tint hover:underline">
            {ref.kind === 'work_package' ? s!.title : s!.code}
          </button>
        </span>
      ))}
    </p>
  )
}

function InsightRow({ insight }: { insight: Insight }) {
  const run = useInsightRunner()
  const handled = useOrbit((s) => s.db.handledInsights)
  const [open, setOpen] = useState(false)
  const first = insight.actions[0]
  const firstDone = first && handled.includes(actionKey(insight.id, first.label))
  const critical = insight.severity === 'critical'

  return (
    <div className="border-b border-line last:border-b-0">
      <div className="flex items-start gap-3 px-4 py-3">
        <span className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', critical ? 'bg-accent' : 'bg-ink-3')} aria-hidden />
        <button onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <span className="block text-body font-medium text-ink">{insight.finding}</span>
          <span className="mt-0.5 block text-label text-ink-2">{insight.suggestion}</span>
        </button>
        {first && (
          <Button
            size="sm"
            disabled={firstDone}
            icon={firstDone ? <Check size={13} className="text-ok" /> : undefined}
            onClick={() => run(insight, first)}
            className="shrink-0"
          >
            {firstDone ? 'Done' : first.label}
          </Button>
        )}
      </div>
      {open && (
        <div className="animate-fade px-4 pb-3 pl-[34px]">
          {insight.actions.length > 1 && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {insight.actions.slice(1).map((a) => {
                const done = handled.includes(actionKey(insight.id, a.label))
                return (
                  <Button key={a.label} size="sm" variant="ghost" disabled={done} icon={done ? <Check size={13} /> : undefined} onClick={() => run(insight, a)}>
                    {a.label}
                  </Button>
                )
              })}
            </div>
          )}
          <SourceLinks refs={insight.sources} />
        </div>
      )}
    </div>
  )
}

/** At most three. Anything more is noise on a home screen. Orbit wrote these, so they carry its mark. */
export function InsightsSection({ insights, limit = 3 }: { insights: Insight[]; limit?: number }) {
  if (insights.length === 0) return null
  return (
    <section>
      <div className="mb-2 flex min-h-7 items-end gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <OrbitMark size={16} />
          Things to check
        </h2>
        <span className="pb-px text-meta text-ink-3">Orbit found these in your items</span>
      </div>
      <div className="overflow-hidden rounded-panel bg-surface shadow-[0_0_0_1px_var(--color-ai-line)]">
        {insights.slice(0, limit).map((i) => <InsightRow key={i.id} insight={i} />)}
      </div>
    </section>
  )
}

/** The calm fallback when a list has nothing to say */
export function NothingHere({ text }: { text: string }) {
  return <Empty text={text} illustration={<LookoutDoodle width={80} />} className="py-8" />
}

/* ── Rows ─────────────────────────────────────────────────────────── */

/**
 * A decision with the people, money and date it needs. Approvals can be
 * decided right here: tap Approve, then tap again to confirm.
 */
export function AgendaRow({ item }: { item: WorkItem }) {
  const { open } = useRecord()
  const { db, user, allowed } = useScope()
  const decide = useOrbit((s) => s.decideApproval)
  const [confirm, setConfirm] = useState(false)
  const project = db.projects.find((p) => p.id === item.projectId)
  const requester = db.users.find((u) => u.id === item.creatorId)
  const approval = item.kind === 'approval' ? allowed.approvals.find((a) => a.id === item.ref.id) : undefined
  const checksLeft = approval?.checklist?.filter((c) => !c.done).length ?? 0
  const quick = approval && canDecide(user, approval) && checksLeft === 0
  const sub = [project?.shortName, requester?.name, checksLeft ? `${checksLeft} ${checksLeft === 1 ? 'check' : 'checks'} left` : null].filter(Boolean).join(' · ')

  return (
    <div className="flex items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-hover">
      <button data-tour="agenda-open" onClick={() => open(item.ref)} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left max-md:py-3.5">
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5 md:items-center">
            <span className="empty:hidden max-md:mt-[3px]"><PriorityMark priority={item.priority} /></span>
            <span className="text-body font-semibold max-md:line-clamp-2 md:truncate">{actionTitle(item)}</span>
          </span>
          <span className={cn('mt-0.5 block truncate text-meta', checksLeft ? 'text-warn' : 'text-ink-2')}>{sub}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          {item.amount ? <span className="text-label font-semibold tnum">{inr(item.amount)}</span> : null}
          <DueText date={item.due} />
        </span>
      </button>
      {quick ? (
        <Button
          data-tour="agenda-approve"
          size="sm"
          variant={confirm ? 'primary' : 'secondary'}
          icon={confirm ? <Check size={13} /> : undefined}
          onBlur={() => setConfirm(false)}
          onClick={() => {
            if (!confirm) return setConfirm(true)
            decide(item.ref.id, 'approved', '')
            toast(`Approved: ${item.title.replace(/^Approve /, '')}`, { ref: item.ref })
          }}
          className="shrink-0"
        >
          {confirm ? 'Sure?' : 'Approve'}
        </Button>
      ) : (
        <ChevronRight size={15} className="shrink-0 text-ink-3 max-md:hidden" />
      )}
    </div>
  )
}

export function usePackageStats(wp: WorkPackage) {
  const { allowed } = useScope()
  const pending = allowed.tasks.filter((t) => t.workPackageId === wp.id && t.status !== 'done').length
  const blockers =
    allowed.tasks.filter((t) => t.workPackageId === wp.id && t.status === 'blocked').length +
    allowed.issues.filter((i) => i.workPackageId === wp.id && (i.status === 'blocked' || (i.priority === 'critical' && i.status !== 'resolved'))).length
  const next = allowed.milestones.filter((m) => m.workPackageId === wp.id && m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due))[0]
  return { pending, blockers, next }
}

export function PackageRow({ wp, showProject }: { wp: WorkPackage; showProject?: boolean }) {
  const { open } = useRecord()
  const { db } = useScope()
  const { pending, blockers, next } = usePackageStats(wp)
  const contractor = db.orgs.find((o) => o.id === wp.contractorId)
  const manager = db.users.find((u) => u.id === wp.managerId)
  const project = db.projects.find((p) => p.id === wp.projectId)
  const s = WP_STATUS[wp.status]
  return (
    <button onClick={() => open({ kind: 'work_package', id: wp.id })} className="block w-full border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-hover">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body font-semibold">
          {wp.name}
          {showProject && <span className="font-normal text-ink-2"> · {project?.shortName}</span>}
        </span>
        <Status tone={s.tone}>{s.label}</Status>
      </span>
      <span className="mt-0.5 block truncate text-meta text-ink-2">
        {manager?.name} · {contractor?.name}
      </span>
      <span className="mt-2 flex items-center gap-2.5">
        <Progress value={wp.progress} tone={wp.status === 'blocked' ? 'bad' : 'ink'} className="flex-1" />
        <span className="w-8 text-right text-meta tnum text-ink-2">{wp.progress}%</span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-meta text-ink-2">
        <span>{pending} not done</span>
        <span className={blockers ? 'font-semibold text-bad' : ''}>{blockers} {blockers === 1 ? 'job stopped' : 'jobs stopped'}</span>
        {next && (
          <span className="min-w-0 truncate">
            Next: {next.name.replace(/^[^:]+: /, '')}, <DueText date={next.due} className="!text-ink-2" />
          </span>
        )}
      </span>
    </button>
  )
}
