import { CheckCircle2, ChevronRight, Circle } from 'lucide-react'
import { DueText, PriorityMark, Status } from '@/components/ui/display'
import { useRecord } from './useRecord'
import { useScope } from '@/utils/scope'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { cn, inr } from '@/utils/format'
import { actionTitle, type WorkItem } from '@/utils/work-items'
import type { FormKind } from '@/types'

const KIND_SHORT: Record<WorkItem['kind'], string> = {
  task: 'Task',
  approval: 'Approval',
  rfi: 'Question',
  issue: 'Problem',
  material_request: 'Material',
  purchase_order: 'Order',
  delivery: 'Delivery',
  dpr: 'Daily report',
  site_update: 'Site news',
  document: 'Document',
  work_package: 'Work type',
  inspection: 'QC check',
  store_request: 'Store request',
}

export function WorkRow({
  item,
  showProject = true,
  showKind,
  showStatus = true,
  checkable,
  meta,
  asAction,
}: {
  item: WorkItem
  showProject?: boolean
  showKind?: boolean
  showStatus?: boolean
  /** Show a tap target that finishes the work directly */
  checkable?: boolean
  meta?: string
  /** Personal list: lead with the verb, and say where rather than who */
  asAction?: boolean
}) {
  const { open } = useRecord()
  const { db, user } = useScope()
  const completeTask = useOrbit((s) => s.completeTask)
  const project = db.projects.find((p) => p.id === item.projectId)
  const person = db.users.find((u) => u.id === item.responsibleId)
  const tower = project?.towers.find((t) => t.id === item.towerId)?.name
  const workPackage = db.workPackages.find((w) => w.id === item.workPackageId)?.name
  const mine = person?.id === user.id
  const line = [
    showKind ? `${KIND_SHORT[item.kind]} ${item.code}` : null,
    showProject ? project?.shortName : null,
    asAction && mine ? tower : null,
    asAction && mine ? workPackage : null,
    person && !(asAction && mine) ? (mine ? 'You' : person.name) : null,
    meta ?? (asAction && item.kind === 'issue' ? item.status : item.meta),
  ].filter(Boolean)
  const title = asAction ? actionTitle(item) : item.title

  const finish = () => {
    if (item.formAction) {
      openForm({ kind: item.formAction.form as FormKind, prefill: item.formAction.prefill, completesTaskId: item.ref.id })
    } else if (item.kind === 'task') {
      completeTask(item.ref.id)
      toast(`Completed: ${item.title}`, { ref: item.ref })
    }
  }
  const canFinish = checkable && item.kind === 'task' && !item.isBlocked

  return (
    <div className="group relative flex items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-hover">
      {canFinish ? (
        <button
          onClick={finish}
          aria-label={item.isDone ? 'Done' : item.formAction ? `Start: ${item.title}` : `Mark done: ${item.title}`}
          disabled={item.isDone}
          className="relative z-10 -ml-1 flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-ink max-md:size-10"
        >
          {item.isDone ? <CheckCircle2 size={20} className="text-ok" /> : <Circle size={20} strokeWidth={1.5} />}
        </button>
      ) : null}
      <button onClick={() => open(item.ref)} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left max-md:py-3.5">
        <span className="min-w-0 flex-1">
          <span className="flex items-start gap-1.5 md:items-center">
            <span className="empty:hidden max-md:mt-[3px]"><PriorityMark priority={item.priority} /></span>
            <span className={cn('text-body font-medium max-md:line-clamp-2 md:truncate', item.isDone && !checkable ? 'text-ink-2' : 'text-ink')}>{title}</span>
          </span>
          <span className="mt-0.5 block truncate font-code text-meta text-ink-2">{line.join(' · ')}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className="flex items-center gap-2">
            {item.amount ? <span className="text-label font-medium tnum text-ink">{inr(item.amount)}</span> : null}
            <DueText date={item.due} done={item.isDone} />
          </span>
          {showStatus && <Status tone={item.tone}>{item.status}</Status>}
        </span>
        <ChevronRight size={15} className="shrink-0 text-ink-3 max-md:hidden" />
      </button>
    </div>
  )
}
