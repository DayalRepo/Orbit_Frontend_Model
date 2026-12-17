import { Fragment } from 'react'
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { cn } from '@/utils/format'
import type { FlowLane, FlowNode, Tour } from './types'

const TONE: Record<NonNullable<FlowNode['tone']>, { box: string; icon: string }> = {
  plain: { box: 'bg-surface', icon: 'bg-subtle text-ink-2' },
  warn: { box: 'bg-warn-soft', icon: 'bg-surface text-warn' },
  ok: { box: 'bg-ok-soft', icon: 'bg-surface text-ok' },
  bad: { box: 'bg-bad-soft', icon: 'bg-surface text-bad' },
}

function Box({ node, onPick }: { node: FlowNode; onPick: (n: FlowNode) => void }) {
  const tone = TONE[node.tone ?? 'plain']
  const Icon = node.icon
  return (
    <button
      type="button"
      onClick={() => onPick(node)}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-panel p-2.5 text-left shadow-card transition-[box-shadow,transform] hover:shadow-[0_0_0_1.5px_var(--color-tint)] active:scale-[0.98] md:h-full md:flex-col md:items-start md:gap-2 md:p-3',
        tone.box,
      )}
    >
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-control', tone.icon)}><Icon size={16} strokeWidth={1.9} /></span>
      <span className="min-w-0">
        <span className="block text-label font-semibold leading-[18px] text-ink">{node.title}</span>
        <span className="mt-0.5 block text-meta text-ink-2">{node.sub}</span>
      </span>
    </button>
  )
}

const Across = () => <span className="flex items-center justify-center text-ink-3" aria-hidden><ArrowRight size={16} /></span>
const Down = () => <span className="flex justify-center py-0.5 text-ink-3" aria-hidden><ArrowDown size={15} /></span>

/** Wide screens: boxes in a row with arrows, side paths in a row under them */
function WideLane({ lane, onPick }: { lane: FlowLane; onPick: (n: FlowNode) => void }) {
  const n = lane.nodes.length
  const cols = lane.loose ? `repeat(${n}, minmax(0, 1fr))` : Array.from({ length: n }, () => 'minmax(0,1fr)').join(' 24px ')
  const grid = { gridTemplateColumns: cols, maxWidth: n * 214 }
  const below = lane.nodes.some((x) => x.below)
  return (
    <div>
      <div className={cn('grid items-stretch', lane.loose && 'gap-2')} style={grid}>
        {lane.nodes.map((node, i) => (
          <Fragment key={node.title}>
            {i > 0 && !lane.loose && <Across />}
            <Box node={node} onPick={onPick} />
          </Fragment>
        ))}
      </div>
      {below && (
        <>
          <div className="grid text-micro font-medium text-ink-3" style={grid}>
            {lane.nodes.map((node, i) => (
              <Fragment key={node.title}>
                {i > 0 && !lane.loose && <span />}
                <span className="flex items-center justify-center gap-3 py-1.5">
                  {node.below?.down && <span className="flex items-center gap-0.5"><ArrowDown size={13} /> {node.below.down}</span>}
                  {node.below?.up && <span className="flex items-center gap-0.5"><ArrowUp size={13} /> {node.below.up}</span>}
                </span>
              </Fragment>
            ))}
          </div>
          <div className="grid" style={grid}>
            {lane.nodes.map((node, i) => (
              <Fragment key={node.title}>
                {i > 0 && !lane.loose && <span />}
                {node.below ? <Box node={node.below.node} onPick={onPick} /> : <span />}
              </Fragment>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** Phones: one line down, each side path tucked under the box it leaves from */
function PhoneLane({ lane, onPick }: { lane: FlowLane; onPick: (n: FlowNode) => void }) {
  return (
    <div className={cn('flex flex-col', lane.loose && 'gap-2')}>
      {lane.nodes.map((node, i) => (
        <Fragment key={node.title}>
          {i > 0 && !lane.loose && <Down />}
          <Box node={node} onPick={onPick} />
          {node.below && (
            <div className="ml-5 mt-1 border-l-2 border-dashed border-line-strong py-1 pl-4">
              <p className="mb-1 text-micro font-medium text-ink-3">{node.below.down ?? node.below.up}</p>
              <Box node={node.below.node} onPick={onPick} />
            </div>
          )}
        </Fragment>
      ))}
    </div>
  )
}

/** The role's work as one picture. Every box opens the part of the tour that shows it. */
export function FlowMap({ tour, onPick }: { tour: Tour; onPick: (chapter: number, step: number) => void }) {
  const pick = (node: FlowNode) => {
    const [key, target] = node.go
    const chapter = Math.max(0, tour.chapters.findIndex((c) => c.key === key))
    const step = target ? Math.max(0, tour.chapters[chapter].steps.findIndex((s) => s.target === target)) : 0
    onPick(chapter, step)
  }
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {tour.flow.map((lane) => (
        <div key={lane.when} className="grid gap-2 md:grid-cols-[104px_minmax(0,1fr)] md:gap-4">
          <p className="pt-0.5 text-meta font-semibold text-ink-3 md:pt-3.5">{lane.when}</p>
          <div className="min-w-0">
            <div className="hidden md:block"><WideLane lane={lane} onPick={pick} /></div>
            <div className="md:hidden"><PhoneLane lane={lane} onPick={pick} /></div>
          </div>
        </div>
      ))}
    </div>
  )
}
