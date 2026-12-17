import { Fragment, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AskInline, OrbitByline } from '@/components/ui/orbit'
import { nowISO } from '@/data/clock'
import { openForm } from '@/store/ui'
import { cn, fmtTime, inr, num } from '@/utils/format'
import type { FormKind, Project } from '@/types'

/**
 * The top of Home: Orbit's briefing. Two or three plain sentences written
 * on-device from live data, with a place to ask a follow-up right under them.
 * Words that lead somewhere are underlined and tappable: blue for "you can act
 * on this", orange for urgency, ink when it's only a way in.
 */

type Tone = 'tint' | 'alert' | 'quiet'

interface Trigger {
  text: string
  tone?: Tone
  to?: string
  form?: FormKind
  prefill?: Record<string, unknown>
}

type Piece = string | Trigger
type Sentence = Piece[]

const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`
const verb = (n: number) => (n === 1 ? 'is' : 'are')

/** "A", "A and B", "A, B and C" */
function joined(items: Piece[]): Piece[] {
  return items.flatMap((item, i) => {
    if (i === 0) return [item]
    return [i === items.length - 1 ? ' and ' : ', ', item]
  })
}

const projectLink = (p: Project): Trigger => ({ text: p.shortName, tone: 'quiet', to: `/projects/${p.id}` })

/** Where the work stands, for one project or all of them */
function projectsSentence(projects: Project[]): Sentence {
  if (projects.length === 1) {
    const p = projects[0]
    const state = p.status === 'delayed' ? 'late' : p.status === 'at_risk' ? 'may be late' : 'on time'
    return [projectLink(p), ` is ${p.progress}% done and ${state}.`]
  }
  const late = projects.filter((p) => p.status === 'delayed').map(projectLink)
  const risky = projects.filter((p) => p.status === 'at_risk').map(projectLink)
  if (!late.length && !risky.length) return [`All ${projects.length} projects are on time.`]
  const lateIs = late.length === 1 ? 'is' : 'are'
  if (late.length && risky.length) return [...joined(late), ` ${lateIs} late. `, ...joined(risky), ' may be late.']
  if (late.length) return [...joined(late), ` ${lateIs} late.`]
  return [...joined(risky), ' may be late.']
}

export function executiveSummary(d: {
  approvals: number
  approvalValue: number
  escalations: number
  blockers: number
  lateDeliveries: number
  projects: Project[]
}): Sentence[] {
  const approvals: Trigger = { text: d.approvals ? plural(d.approvals, 'approval') : 'approvals', tone: d.approvals ? 'tint' : 'quiet', to: '/work?view=approvals' }
  const escalations: Trigger = { text: d.escalations ? plural(d.escalations, 'problem') : 'problems', tone: d.escalations ? 'tint' : 'quiet', to: '/work?flag=escalated' }
  const blockers: Trigger = { text: d.blockers ? plural(d.blockers, 'job') : 'jobs', tone: d.blockers ? 'alert' : 'quiet', to: '/work?flag=critical' }
  const deliveries: Trigger = { text: d.lateDeliveries ? plural(d.lateDeliveries, 'delivery', 'deliveries') : 'deliveries', tone: d.lateDeliveries ? 'alert' : 'quiet', to: '/work?flag=delayed' }
  const worth = d.approvalValue ? ` worth ${inr(d.approvalValue)}` : ''

  const decisions: Sentence =
    d.approvals && d.escalations
      ? [approvals, `${worth} ${verb(d.approvals)} waiting for you. `, escalations, ` sent to you ${verb(d.escalations)} also waiting.`]
      : d.approvals
        ? [approvals, `${worth} ${verb(d.approvals)} waiting for you. No `, escalations, ' sent to you.']
        : d.escalations
          ? [escalations, ` sent to you ${verb(d.escalations)} waiting. No `, approvals, ' to approve.']
          : ['Nothing is waiting for you. No ', approvals, ' or ', escalations, '.']

  const site: Sentence =
    d.blockers && d.lateDeliveries
      ? ['On site, ', blockers, ` ${verb(d.blockers)} stopped and `, deliveries, ` ${verb(d.lateDeliveries)} late.`]
      : d.blockers
        ? ['On site, ', blockers, ` ${verb(d.blockers)} stopped. All `, deliveries, ' are on time.']
        : d.lateDeliveries
          ? ['No ', blockers, ' are stopped on site. ', deliveries, ` ${verb(d.lateDeliveries)} late.`]
          : ['No ', blockers, ' are stopped on site. All ', deliveries, ' are on time.']

  return [decisions, site, projectsSentence(d.projects)]
}

export function managerSummary(d: {
  today: number
  approvals: number
  approvalValue: number
  dprsToReview: number
  overdueRFIs: number
  projects: Project[]
}): Sentence[] {
  const today: Trigger = { text: plural(d.today, 'task'), tone: 'tint', to: '/work' }
  const approvals: Trigger = { text: plural(d.approvals, 'approval'), tone: 'tint', to: '/work?view=approvals' }
  const dprs: Trigger = { text: plural(d.dprsToReview, 'daily report'), tone: 'tint', to: '/work?flag=reports' }
  const rfis: Trigger = { text: plural(d.overdueRFIs, 'late question'), tone: 'alert', to: '/work?flag=late&cat=rfis' }
  const worth = d.approvalValue ? ` worth ${inr(d.approvalValue)}` : ''

  const first: Sentence =
    d.today && d.approvals
      ? [today, ` ${d.today === 1 ? 'needs' : 'need'} you today. `, approvals, `${worth} ${verb(d.approvals)} waiting for you.`]
      : d.today
        ? [today, ` ${d.today === 1 ? 'needs' : 'need'} you today.`]
        : d.approvals
          ? ['You have ', approvals, `${worth} to approve.`]
          : ['Nothing is waiting for you today.']

  const second: Sentence =
    d.dprsToReview && d.overdueRFIs
      ? [dprs, ` ${verb(d.dprsToReview)} ready to check. `, rfis, ` ${verb(d.overdueRFIs)} waiting for an answer.`]
      : d.dprsToReview
        ? [dprs, ` ${verb(d.dprsToReview)} ready to check.`]
        : d.overdueRFIs
          ? [rfis, ` ${verb(d.overdueRFIs)} waiting for an answer.`]
          : []

  return [first, second, projectsSentence(d.projects)].filter((s) => s.length > 0)
}

function TriggerWord({ trigger }: { trigger: Trigger }) {
  const { text, tone = 'tint', to, form, prefill } = trigger
  const style = cn(
    'whitespace-nowrap font-medium underline decoration-[1.5px] underline-offset-[4px] transition-colors active:opacity-70',
    tone === 'tint' && 'text-tint decoration-tint/30 hover:decoration-tint',
    tone === 'alert' && 'text-accent decoration-accent/30 hover:decoration-accent',
    tone === 'quiet' && 'text-ink decoration-line-strong hover:decoration-ink',
  )
  if (to) return <Link to={to} className={style}>{text}</Link>
  return <button type="button" onClick={() => openForm({ kind: form!, prefill })} className={style}>{text}</button>
}

const weekday = () => new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date())

export function DaySummary({ sentences }: { sentences: Sentence[] }) {
  const [expanded, setExpanded] = useState(false)
  const renderSentence = (sentence: Sentence) => sentence.map((piece, j) => (typeof piece === 'string' ? <Fragment key={j}>{piece}</Fragment> : <TriggerWord key={j} trigger={piece} />))
  return (
    <section aria-label="Your day" className="animate-fade overflow-hidden rounded-panel bg-surface shadow-card">
      <h1 className="sr-only">Home</h1>
      <div>
        <div className="px-5 py-4 md:px-6 md:py-5">
          <OrbitByline note={`${weekday()} · ${fmtTime(nowISO())}`} className="mb-2" />
          <p className="max-w-[640px] text-pretty text-[16px] leading-[25px] text-ink-2 md:text-lead">
            {sentences[0] && renderSentence(sentences[0])}
          </p>
          {sentences.length > 1 && (
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="mt-3 inline-flex min-h-9 items-center gap-1.5 text-label font-medium text-tint hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tint">
              {expanded ? 'Hide briefing' : 'Full briefing'}<ChevronDown size={15} className={expanded ? 'rotate-180' : ''} />
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="border-t border-line px-5 py-4 md:px-6">
          <div className="max-w-[640px] space-y-2 text-body leading-6 text-ink-2">
            {sentences.slice(1).map((sentence, i) => <p key={i}>{renderSentence(sentence)}</p>)}
          </div>
          <AskInline placeholder="Ask a follow-up" className="mt-4" />
        </div>
      )}
    </section>
  )
}
