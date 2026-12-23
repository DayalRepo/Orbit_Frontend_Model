import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Progress } from '@/components/ui/display'
import { projectImage, projectImagePosition } from '@/data/stock'
import { useOrbit } from '@/store/useOrbitStore'
import { cn, fmtDate, inr } from '@/utils/format'
import { budgetText, finishText, moneyOf } from '@/utils/project'
import type { Project } from '@/types'
import type { WorkItem } from '@/utils/work-items'

/**
 * One project in one row: how far, when it finishes against the promise,
 * the money, and the one thing most worth knowing.
 */
export function ProjectRow({ project: p, blockers }: { project: Project; blockers: WorkItem[] }) {
  const setProject = useOrbit((s) => s.setProject)
  const money = moneyOf(p)
  const late = p.status !== 'on_track'
  const flag = blockers[0]
  return (
    <Link
      to={`/projects/${p.id}`}
      onClick={() => setProject(p.id)}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line px-4 py-3.5 last:border-b-0 hover:bg-hover"
    >
      <img src={projectImage(p.id)} alt="" loading="lazy" className="size-12 rounded-control object-cover sm:size-[60px]" style={{ objectPosition: projectImagePosition(p.id) }} />
      <span className="min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="line-clamp-2 text-body font-semibold leading-snug">{p.name}</span>
          <span className="shrink-0 text-label font-semibold tnum">{p.progress}%</span>
        </span>
        <Progress value={p.progress} className="mt-1.5" />
        <span className="mt-1.5 block text-meta leading-snug text-ink-2">
          Finish {fmtDate(p.plan.likelyFinish)} ·{' '}
          <span className={cn('font-semibold', p.status === 'delayed' ? 'text-accent' : p.status === 'at_risk' ? 'text-warn' : 'text-ok')}>{finishText(p)}</span>
        </span>
        {money && (
          <span className="mt-0.5 block text-meta leading-snug text-ink-2">
            {inr(money.spent)} spent of {inr(money.budget)} ·{' '}
            <span className={cn(money.overBy > 1_00_000 && 'font-semibold text-bad')}>{budgetText(money)}</span>
          </span>
        )}
        {flag ? (
          <span className="mt-0.5 line-clamp-2 text-meta leading-snug">
            <span className="font-semibold text-bad">{blockers.length === 1 ? 'Stopped: ' : `${blockers.length} stopped: `}</span>
            {flag.title}
          </span>
        ) : late ? null : (
          <span className="mt-0.5 block text-meta text-ink-3">No stopped work</span>
        )}
      </span>
      <ChevronRight size={15} className="mt-1 text-ink-3" />
    </Link>
  )
}
