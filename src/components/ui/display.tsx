import type { ReactNode } from 'react'
import { AlertTriangle, ArrowUp } from 'lucide-react'
import { dueLabel, cn } from '@/utils/format'
import type { ISODate, Priority, User } from '@/types'
import type { Tone } from '@/utils/work-items'

/** Deterministic hue per person (0–5), so faces and sender names differ at a glance */
export function personHue(name = '?') {
  return name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 6
}

type Portrait = { sheet: string; index: number; count: number }
const PORTRAITS: Record<string, Portrait> = {
  'u-arvind': { sheet: 'personas', index: 0, count: 5 },
  'u-karthik': { sheet: 'personas', index: 1, count: 5 },
  'u-mahesh': { sheet: 'personas', index: 2, count: 5 },
  'u-anitha': { sheet: 'personas', index: 3, count: 5 },
  'u-naresh': { sheet: 'personas', index: 4, count: 5 },
  'u-ravi': { sheet: 'chat-colleagues', index: 0, count: 4 },
  'u-priya': { sheet: 'chat-colleagues', index: 1, count: 4 },
  'u-imran': { sheet: 'chat-colleagues', index: 2, count: 4 },
  'u-meena': { sheet: 'chat-colleagues', index: 3, count: 4 },
  'u-vikram': { sheet: 'vikram', index: 0, count: 1 },
  'u-nikhil': { sheet: 'personas', index: 1, count: 5 },
  'u-swathi': { sheet: 'chat-colleagues', index: 1, count: 4 },
  'u-sanjay': { sheet: 'chat-colleagues', index: 0, count: 4 },
  'u-ritu': { sheet: 'chat-colleagues', index: 3, count: 4 },
}

const TEAM_SHEETS: Record<string, string[]> = {
  'team-a': ['u-sneha', 'u-lakshmi', 'u-anil', 'u-deepa', 'u-rahul', 'u-suresh'],
  'team-b': ['u-farhan', 'u-naveen', 'u-kavya', 'u-sandeep', 'u-harish', 'u-srinivas'],
  'team-c': ['u-ajay', 'u-praveen', 'u-saiteja', 'u-farida', 'u-kiran', 'u-rajesh'],
  'team-d': ['u-bhaskar', 'u-venkat', 'u-mohan', 'u-gopal', 'u-rafiq', 'u-dinesh'],
  'team-e': ['u-shalini', 'u-ramesh', 'u-tara'],
}
for (const [sheet, ids] of Object.entries(TEAM_SHEETS)) {
  ids.forEach((id, index) => { PORTRAITS[id] = { sheet, index, count: ids.length } })
}

export type AvatarSize = 'xs' | 'sm' | 'md' | 'base' | 'lg' | 'xl' | '2xl' | 'hero' | number

export const AVATAR_PX: Record<Exclude<AvatarSize, number>, number> = {
  xs: 20,
  sm: 24,
  md: 28,
  base: 32,
  lg: 38,
  xl: 44,
  '2xl': 52,
  hero: 72,
}

export function Avatar({ user, size = 'md' }: { user?: Pick<User, 'id' | 'initials' | 'name'> & { avatarUrl?: string }; size?: AvatarSize }) {
  const px = typeof size === 'number' ? size : AVATAR_PX[size]
  const hue = personHue(user?.name)
  const customUrl = user?.avatarUrl
  const portrait = !customUrl && user ? PORTRAITS[user.id] : undefined
  return (
    <span
      title={user?.name}
      role="img"
      aria-label={user?.name ?? 'Unknown person'}
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-medium tracking-[-0.015em] ring-1 ring-inset ring-black/5 dark:ring-white/10"
      style={{
        width: px,
        height: px,
        fontSize: Math.max(10, Math.round(px * 0.36)),
        background: customUrl
          ? `url(${customUrl}) center / cover no-repeat`
          : portrait
            ? `url(/people/${portrait.sheet}.jpg) ${portrait.count === 1 ? 50 : (portrait.index / (portrait.count - 1)) * 100}% 50% / ${portrait.count === 1 ? 'cover' : `${portrait.count * 100}% auto`} no-repeat`
            : user ? `var(--av-${hue}-bg)` : 'var(--color-subtle)',
        color: user ? `var(--av-${hue}-fg)` : 'var(--color-ink-2)',
      }}
    >
      {!customUrl && !portrait && (user?.initials ?? '?')}
    </span>
  )
}

export type StatusTone = Tone | 'tint' | 'ai'

const TONE_PILL: Record<StatusTone, string> = {
  neutral: 'bg-subtle text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]',
  bad: 'bg-bad-soft text-bad',
  warn: 'bg-warn-soft text-warn',
  ok: 'bg-ok-soft text-ok',
  accent: 'bg-accent-soft text-accent',
  tint: 'bg-tint-soft text-tint',
  ai: 'bg-ai-soft text-ai',
}

const TONE_DOT: Record<StatusTone, string> = {
  neutral: 'bg-ink-3',
  bad: 'bg-bad',
  warn: 'bg-warn',
  ok: 'bg-ok',
  accent: 'bg-accent',
  tint: 'bg-tint',
  ai: 'bg-ai',
}

/** Tinted tag with a dot: the colour and the word say the same thing */
export function Status({ tone = 'neutral', children, className }: { tone?: StatusTone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-[6px] pl-1.5 pr-2 text-meta font-medium', TONE_PILL[tone], className)}>
      <span className={cn('size-1.5 shrink-0 rounded-full', TONE_DOT[tone])} aria-hidden />
      {children}
    </span>
  )
}

/** Very urgent and Urgent get a mark. Normal and Low stay quiet. */
export function PriorityMark({ priority, withLabel }: { priority: Priority; withLabel?: boolean }) {
  if (priority === 'critical') {
    return (
      <span className="inline-flex items-center gap-1 text-meta font-semibold text-accent" title="Very urgent">
        <AlertTriangle size={13} strokeWidth={2.2} />
        {withLabel && 'Very urgent'}
      </span>
    )
  }
  if (priority === 'high') {
    return (
      <span className="inline-flex items-center gap-1 text-meta font-semibold text-ink" title="Urgent">
        <ArrowUp size={13} strokeWidth={2.4} />
        {withLabel && 'Urgent'}
      </span>
    )
  }
  return withLabel ? <span className="text-meta text-ink-2">{priority === 'medium' ? 'Normal' : 'Low'}</span> : null
}

export function DueText({ date, done, className }: { date?: ISODate; done?: boolean; className?: string }) {
  if (!date) return null
  const d = dueLabel(date)
  return (
    <span className={cn('text-meta tnum whitespace-nowrap', !done && d.overdue ? 'font-semibold text-accent' : !done && d.today ? 'font-medium text-ink' : 'text-ink-2', className)}>
      {done ? d.overdue ? 'Was late' : d.text : d.text}
    </span>
  )
}

export function Progress({ value, tone = 'ink', className }: { value: number; tone?: 'ink' | 'bad'; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-1 w-full overflow-hidden rounded-full bg-subtle shadow-[inset_0_0_0_1px_var(--color-line)]', className)}
    >
      <div className={cn('h-full rounded-full transition-[width] duration-500', tone === 'bad' ? 'bg-bad' : 'bg-ink/70')} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  )
}

export function Section({
  title,
  action,
  children,
  className,
  tour,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  className?: string
  /** Anchor for the guided tour */
  tour?: string
}) {
  return (
    <section className={className} data-tour={tour}>
      <div className="mb-2 flex min-h-7 items-end justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Panel({ children, className, tour }: { children: ReactNode; className?: string; tour?: string }) {
  return <div className={cn('overflow-hidden rounded-panel bg-surface shadow-card', className)} data-tour={tour}>{children}</div>
}

export function Empty({ text, action, illustration, className }: { text: string; action?: ReactNode; illustration?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-10 text-center', className)}>
      {illustration}
      <p className="max-w-[280px] text-label text-ink-2">{text}</p>
      {action}
    </div>
  )
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: { value: T; label: string; count?: number }[]
  value: T
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div role="tablist" className={cn('no-scrollbar -mx-4 flex gap-5 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0', className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            '-mb-px flex shrink-0 items-center gap-1.5 border-b-[1.5px] pb-2.5 pt-1 text-label font-medium transition-colors max-md:pb-3',
            value === t.value ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink',
          )}
        >
          {t.label}
          {t.count !== undefined && t.count > 0 && <span className="text-meta font-medium tnum text-ink-3">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Chip({
  active,
  onClick,
  children,
  count,
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  count?: number
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-label font-medium transition-all active:scale-[0.98] max-md:h-9 max-md:px-3.5',
        active ? 'bg-inverse text-on-inverse' : 'bg-surface text-ink-2 shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-subtle hover:text-ink',
      )}
    >
      {children}
      {count !== undefined && <span className={cn('tnum', active ? 'opacity-60' : 'text-ink-3')}>{count}</span>}
    </button>
  )
}

export function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta text-ink-3">{label}</dt>
      <dd className="mt-1 min-w-0 text-label text-ink">{children}</dd>
    </div>
  )
}
