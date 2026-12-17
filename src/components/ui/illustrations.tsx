import { cn } from '@/utils/format'

/**
 * Crafted line-art illustrations. One family: 1.6px round strokes in ink tones,
 * with a single blue (tint) or orange (accent) element carrying the meaning.
 * Decorative only — every one is aria-hidden.
 */

type Props = { className?: string; width?: number }

const stroke = {
  fill: 'none' as const,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/** Tower crane lifting a panel — site work in motion. */
export function CraneScene({ className, width = 200 }: Props) {
  return (
    <svg viewBox="0 0 200 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-3)">
        {/* ground */}
        <path d="M8 112h184" />
        {/* building under construction */}
        <path d="M128 112V58h52v54M128 76h52M128 94h52M141 58v54M167 58v54" />
        <path d="M136 50h36l8 8h-52z" />
        {/* scaffolding hints */}
        <path d="M118 112V84m0 0 10 10m-10 0 10-10" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-2)">
        {/* crane mast and jib */}
        <path d="M44 112V22m-10 90V32m10 70-10-8m10-12-10-8m10-12-10-8m10-12-10-8" />
        <path d="M24 22h92M44 14l-10 8h20zM24 22l10 10M58 22l-8 10" />
        {/* counterweight */}
        <path d="M24 22v10h8V22" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-tint)">
        {/* hook, cable and lifted panel */}
        <path d="M96 22v38m0 0c0 3 2.4 5 5 5" />
        <rect x="84" y="68" width="24" height="16" rx="2" />
        <path d="M96 60l-10 8m10-8 10 8" />
      </g>
    </svg>
  )
}

/** City skyline with a rising sun — the portfolio view. */
export function SkylineScene({ className, width = 200 }: Props) {
  return (
    <svg viewBox="0 0 200 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-accent)">
        <circle cx="158" cy="34" r="12" />
        <path d="M158 14v-6m14 26h6m-34-20 4-4m32 32 4 4" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-2)">
        <path d="M8 112h184" />
        <path d="M24 112V48h30v64M24 64h30M24 80h30M24 96h30M39 48v64" />
        <path d="M66 112V28h26v84M66 44h26M66 60h26M66 76h26M66 92h26M79 28v84M72 28v-8h14v8" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-3)">
        <path d="M104 112V68h24v44M104 82h24M104 96h24" />
        <path d="M140 112V78h22v34M140 92h22" />
        <path d="M174 112V88h16v24" />
      </g>
    </svg>
  )
}

/** Blueprint, pencil and set square — planning work. */
export function BlueprintScene({ className, width = 200 }: Props) {
  return (
    <svg viewBox="0 0 200 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-2)">
        <rect x="28" y="22" width="112" height="78" rx="6" />
        <path d="M28 42h112M48 22v78" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-ink-3)">
        <path d="M60 58h28v28H60zM74 58v28M60 72h28" />
        <path d="M100 58h26m-26 10h18m-18 10h26m-26 10h12" />
      </g>
      <g {...stroke} strokeWidth="1.6" stroke="var(--color-tint)">
        <path d="M156 96 176 36l14 4-20 60-10 8z" />
        <path d="M170 54l14 5" />
      </g>
    </svg>
  )
}

/** Hard hat over a tidy checklist — the day is handled. */
export function AllClearDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-3)">
        <rect x="26" y="34" width="68" height="72" rx="8" />
        <path d="M44 56h32M44 74h24M44 92h28" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ok)">
        <circle cx="86" cy="88" r="16" fill="var(--color-ok-soft)" />
        <path d="M79 88l5 5 9-10" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-2)">
        <path d="M42 30c0-10 8-18 18-18s18 8 18 18" />
        <path d="M36 30h48v6H36z" />
        <path d="M56 12h8v8h-8z" />
      </g>
    </svg>
  )
}

/** Binoculars sweeping — nothing found / searching. */
export function LookoutDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-2)">
        <circle cx="42" cy="74" r="16" />
        <circle cx="78" cy="74" r="16" />
        <path d="M56 70h8M46 58l4-18h4l2 10M74 58l-4-18h-4l-2 10" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-tint)">
        <path d="M96 34c6-2 12-2 16 2m-14-12c8-3 16-2 22 3" />
      </g>
    </svg>
  )
}

/** Two chat bubbles and a hard hat — site talk. */
export function ChatDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-3)">
        <path d="M18 34c0-6 4-10 10-10h34c6 0 10 4 10 10v16c0 6-4 10-10 10H42l-14 11V60c-6 0-10-4-10-10z" />
        <path d="M32 38h32M32 48h20" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-tint)">
        <path d="M102 60c0-6-4-10-10-10H62c-6 0-10 4-10 10v14c0 6 4 10 10 10h26l14 11V84c0-2 0-24 0-24z" fill="var(--color-tint-soft)" />
        <path d="M64 68h26M64 78h16" />
      </g>
    </svg>
  )
}

/** Camera with a site photo — visual updates. */
export function PhotoDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-2)">
        <rect x="18" y="38" width="84" height="58" rx="10" />
        <path d="M42 38l6-10h24l6 10" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-tint)">
        <circle cx="60" cy="66" r="17" />
        <circle cx="60" cy="66" r="7" />
      </g>
      <circle cx="90" cy="50" r="3" fill="var(--color-accent)" />
    </svg>
  )
}

/** Delivery truck — materials on the move. */
export function TruckDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-2)">
        <rect x="10" y="42" width="56" height="34" rx="4" />
        <path d="M66 52h22l14 14v10H66z" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-3)">
        <path d="M6 88h12m18 0h40m18 0h4" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-tint)">
        <circle cx="27" cy="86" r="8" />
        <circle cx="87" cy="86" r="8" />
      </g>
      <path {...stroke} strokeWidth="1.8" stroke="var(--color-accent)" d="M22 56h20m-20 8h12" />
    </svg>
  )
}

/** Raised flag — an alert worth attention. */
export function AlertDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-2)">
        <path d="M44 104V20m-12 84h24" />
      </g>
      <path {...stroke} strokeWidth="1.8" stroke="var(--color-accent)" fill="var(--color-accent-soft)" d="M44 24c10-6 20 4 32-2v26c-12 6-22-4-32 2z" />
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-3)">
        <path d="M86 96c4-2 8-2 12 0m-16-10c6-3 14-3 20 0" />
      </g>
    </svg>
  )
}

/** Sparkle constellation — Ask Orbit. */
export function SparkDoodle({ className, width = 120 }: Props) {
  return (
    <svg viewBox="0 0 120 120" width={width} aria-hidden className={cn('block', className)}>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-tint)">
        <path d="M60 24c2 14 8 20 22 22-14 2-20 8-22 22-2-14-8-20-22-22 14-2 20-8 22-22z" fill="var(--color-tint-soft)" />
      </g>
      <g {...stroke} strokeWidth="1.8" stroke="var(--color-ink-3)">
        <path d="M90 70c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z" />
        <path d="M34 78c.8 5 3 7.5 8 8-5 .8-7.2 3-8 8-.8-5-3-7.2-8-8 5-.8 7.2-3 8-8z" />
      </g>
    </svg>
  )
}
