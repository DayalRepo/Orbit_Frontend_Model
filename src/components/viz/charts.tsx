import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/utils/format'

/**
 * Hand-rolled chart kit, following the house data-viz method:
 * thin marks, 4px rounded data-ends (square at the baseline), 2px lines,
 * ≥8px end markers with a surface ring, 10% area washes, hairline solid
 * gridlines, text in text tokens (never the series colour), selective
 * direct labels, and a hover layer on anything with a plot.
 */

const SERIES_1 = 'var(--color-tint)' // the single sequential/series hue, follows the theme

/* ── Sparkline: 12-point trend inside a stat tile ─────────────────── */

export function Sparkline({ points, width = 92, height = 30, className }: { points: number[]; width?: number; height?: number; className?: string }) {
  const { path, area, ex, ey } = useMemo(() => {
    const min = Math.min(...points)
    const max = Math.max(...points)
    const span = max - min || 1
    const px = (i: number) => 5 + (i / (points.length - 1)) * (width - 10)
    const py = (v: number) => 5 + (1 - (v - min) / span) * (height - 10)
    const d = points.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join(' ')
    const a = `${d} L${px(points.length - 1).toFixed(1)} ${height - 2} L${px(0).toFixed(1)} ${height - 2} Z`
    return { path: d, area: a, ex: px(points.length - 1), ey: py(points[points.length - 1]) }
  }, [points, width, height])
  return (
    <svg width={width} height={height} aria-hidden className={cn('block shrink-0', className)}>
      <path d={area} fill={SERIES_1} opacity={0.1} />
      <path d={path} fill="none" stroke={SERIES_1} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={ex} cy={ey} r={4} fill={SERIES_1} stroke="var(--color-surface)" strokeWidth={2} />
    </svg>
  )
}

/* ── Horizontal bar list: magnitude in one hue ────────────────────── */

export interface BarRow {
  label: string
  value: number
  /** 0–100 when max omitted */
  max?: number
  /** right-hand printed value, defaults to `${value}%` */
  display?: string
  meta?: ReactNode
  to?: string
  /** urgency only: paints THIS bar with the status colour */
  tone?: 'ok' | 'warn' | 'bad' | 'accent'
}

const BAR_TONE: Record<NonNullable<BarRow['tone']>, string> = {
  ok: 'var(--color-ok)',
  warn: 'var(--color-warn)',
  bad: 'var(--color-bad)',
  accent: 'var(--color-accent)',
}

export function BarList({ rows, thick = 10 }: { rows: BarRow[]; thick?: number }) {
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => {
        const pct = Math.max(0, Math.min(100, (r.value / (r.max ?? 100)) * 100))
        const inner = (
          <>
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-label font-semibold text-ink">{r.label}</span>
              <span className="shrink-0 text-label font-semibold tnum text-ink">{r.display ?? `${r.value}%`}</span>
            </span>
            <span className="mt-1.5 block overflow-hidden rounded-r-[4px] bg-subtle" style={{ height: thick }}>
              <span
                className="block h-full rounded-r-[4px] transition-[width] duration-300"
                style={{ width: `${pct}%`, background: r.tone ? BAR_TONE[r.tone] : SERIES_1 }}
              />
            </span>
            {r.meta && <span className="mt-1 block truncate text-meta text-ink-2">{r.meta}</span>}
          </>
        )
        return r.to ? (
          <Link key={r.label} to={r.to} className="block min-w-0 rounded-[8px] px-1 py-0.5 -mx-1 transition-colors hover:bg-hover">
            {inner}
          </Link>
        ) : (
          <div key={r.label} className="min-w-0 px-1 -mx-1">{inner}</div>
        )
      })}
    </div>
  )
}

/* ── Meter: severity fill on a same-ramp track ────────────────────── */

export function Meter({ label, detail, pct, severity }: { label: string; detail: string; pct: number; severity: 'ok' | 'warn' | 'bad' }) {
  const fill = BAR_TONE[severity]
  const track = severity === 'ok' ? 'var(--color-ok-soft)' : severity === 'warn' ? 'var(--color-warn-soft)' : 'var(--color-bad-soft)'
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-label font-semibold">{label}</span>
        <span className={cn('shrink-0 text-label font-semibold tnum', severity === 'bad' ? 'text-bad' : severity === 'warn' ? 'text-warn' : 'text-ink-2')}>{detail}</span>
      </div>
      <div className="mt-1.5 h-[8px] overflow-hidden rounded-r-[4px]" style={{ background: track }}>
        <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max(3, Math.min(100, pct))}%`, background: fill }} />
      </div>
    </div>
  )
}

/* ── Stat tile ────────────────────────────────────────────────────── */

export interface StatItem {
  label: string
  value: ReactNode
  note?: string
  tone?: 'ok' | 'accent' | 'neutral'
  to?: string
}

/**
 * Four numbers in one band. Short labels and one line of context each, so it
 * stays a single row on a phone instead of four tall cards.
 */
export function StatStrip({ items, className }: { items: StatItem[]; className?: string }) {
  return (
    <div className={cn('grid divide-x divide-line overflow-hidden rounded-panel bg-surface shadow-card', className)} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => {
        const body = (
          <>
            <span className="block truncate text-micro font-medium text-ink-2 md:text-meta">{it.label}</span>
            <span className="block text-[19px] font-semibold leading-7 tracking-[-0.02em] text-ink tnum md:text-[24px] md:leading-8">{it.value}</span>
            {it.note && <span className={cn('line-clamp-2 block text-micro font-medium leading-[14px] md:truncate md:text-meta md:leading-4', it.tone === 'ok' ? 'text-ok' : it.tone === 'accent' ? 'text-accent' : 'text-ink-3')}>{it.note}</span>}
          </>
        )
        const cls = 'min-w-0 px-2.5 py-2.5 md:px-4 md:py-3'
        return it.to ? (
          <Link key={it.label} to={it.to} className={cn(cls, 'transition-colors hover:bg-hover')}>{body}</Link>
        ) : (
          <div key={it.label} className={cls}>{body}</div>
        )
      })}
    </div>
  )
}

export function StatTile({ label, value, delta, deltaGood, trend, to }: {
  label: string
  value: ReactNode
  delta?: string
  deltaGood?: boolean
  trend?: number[]
  to?: string
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="block text-meta font-medium text-ink-2">{label}</span>
          <span className="mt-0.5 block text-[26px] font-semibold leading-8 tracking-[-0.02em] text-ink">{value}</span>
          {delta && <span className={cn('block text-meta font-semibold', deltaGood ? 'text-ok' : 'text-accent')}>{delta}</span>}
        </span>
        {trend && <Sparkline points={trend} />}
      </span>
    </>
  )
  return to ? (
    <Link to={to} className="block rounded-panel bg-surface p-3.5 shadow-card transition-colors hover:bg-hover">{body}</Link>
  ) : (
    <div className="rounded-panel bg-surface p-3.5 shadow-card">{body}</div>
  )
}
