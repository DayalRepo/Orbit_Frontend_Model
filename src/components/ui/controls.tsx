import { forwardRef, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Check, ChevronDown, Loader2, Minus, Plus } from 'lucide-react'
import { cn } from '@/utils/format'
import { hapticLight, hapticSelection } from '@/platform/haptics'
import { getPlatformIconSpec } from './Icon'

type Variant = 'primary' | 'secondary' | 'ghost' | 'critical' | 'danger'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  loading?: boolean
  icon?: ReactNode
}

const VARIANT: Record<Variant, string> = {
  primary: 'bg-tint text-on-tint shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] hover:bg-tint-press disabled:bg-subtle disabled:text-ink-3 disabled:shadow-none',
  secondary: 'bg-surface text-ink shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-subtle disabled:text-ink-3',
  ghost: 'text-tint hover:bg-tint-soft disabled:text-ink-3',
  critical: 'bg-bad text-on-tint hover:brightness-95 disabled:opacity-60',
  danger: 'bg-bad text-on-tint hover:brightness-95 disabled:opacity-60',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, children, className, disabled, type = 'button', onClick, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      onClick={(e) => {
        if (variant === 'primary' || variant === 'critical' || variant === 'danger') hapticLight()
        onClick?.(e)
      }}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-control font-semibold transition-[background-color,box-shadow,transform] duration-150 select-none active:scale-[0.98]',
        size === 'sm' ? 'h-8 px-3 text-label max-md:h-10 max-md:px-3.5' : 'h-9 px-4 text-label max-md:h-11 max-md:px-5 max-md:text-body',
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : icon}
      {children}
    </button>
  )
})

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string }>(function IconButton(
  { label, className, children, type = 'button', ...rest },
  ref,
) {
  const isAndroid = getPlatformIconSpec().platform === 'android'
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex size-8 items-center justify-center rounded-control text-ink-2 transition-colors hover:bg-hover hover:text-ink',
        isAndroid ? 'max-md:size-12' : 'max-md:size-11',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})

export function Field({
  label,
  error,
  hint,
  required,
  children,
  className,
}: {
  label: string
  error?: string
  hint?: string
  required?: boolean
  children: (id: string) => ReactNode
  className?: string
}) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-label font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-ink-3">*</span>}
      </label>
      {children(id)}
      {error ? (
        <p className="mt-1.5 text-meta font-medium text-bad" role="alert">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-meta text-ink-2">{hint}</p>
      ) : null}
    </div>
  )
}

const inputBase =
  'w-full rounded-control border border-line-strong bg-surface px-3 text-body text-ink placeholder:text-ink-3 outline-none transition-[border-color,box-shadow] hover:border-ink-3 focus:border-tint focus:shadow-[0_0_0_3px_var(--color-tint-soft)] disabled:bg-subtle disabled:text-ink-2'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputBase, 'h-9 max-md:h-12', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(inputBase, 'resize-y py-2.5', className)} {...rest} />
})

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative', className)}>
      <select className={cn(inputBase, 'h-9 appearance-none pr-8 max-md:h-12')} {...rest}>
        {children}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
    </div>
  )
}

/** Compact select used for inline filters and property rows */
export function InlineSelect({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative inline-flex max-w-full', className)}>
      <select
        className="h-8 max-w-full appearance-none truncate rounded-control bg-surface pl-2.5 pr-7 text-label font-medium text-ink shadow-[0_0_0_1px_var(--color-line-strong)] outline-none hover:bg-subtle focus:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)] disabled:bg-transparent disabled:pl-0 disabled:shadow-none max-md:h-10"
        {...rest}
      >
        {children}
      </select>
      {!rest.disabled && <ChevronDown size={12} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-3" />}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  className?: string
}) {
  return (
    <div role="radiogroup" className={cn('inline-flex w-full rounded-control bg-subtle p-[3px]', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => {
            hapticSelection()
            onChange(o.value)
          }}
          className={cn(
            'min-w-0 flex-1 truncate rounded-[6px] px-2.5 py-1 text-label font-medium transition-all max-md:py-2',
            value === o.value ? 'bg-raised text-ink shadow-[0_0_0_1px_var(--color-line-strong),0_1px_2px_rgb(0_0_0/0.06)]' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ── Form choice controls: chips replace dropdowns ───────────────── */

export interface Choice<T extends string = string> {
  value: T
  label: string
  /** Optional second line / qualifier shown after the label, muted */
  meta?: string
  icon?: ReactNode
  tone?: 'default' | 'urgent'
}

/** Single-select chip group. The tap-first replacement for <select>. */
export function ChoiceGroup<T extends string>({
  value,
  onChange,
  options,
  columns,
  allowEmpty,
  className,
}: {
  value: T | ''
  onChange: (v: T) => void
  options: Choice<T>[]
  /** Fixed grid (e.g. 2 or 3 columns) instead of wrapping pills */
  columns?: 2 | 3
  /** Tapping the active chip clears it */
  allowEmpty?: boolean
  className?: string
}) {
  return (
    <div role="radiogroup" className={cn(columns ? cn('grid gap-2', columns === 2 ? 'grid-cols-2' : 'grid-cols-3') : 'flex flex-wrap gap-2', className)}>
      {options.map((o) => {
        const active = value === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              hapticSelection()
              onChange(allowEmpty && active ? ('' as T) : o.value)
            }}
            className={cn(
              'flex min-h-9 items-center justify-center gap-1.5 rounded-control border px-3 py-1.5 text-label font-medium transition-all active:scale-[0.98] max-md:min-h-11',
              active
                ? o.tone === 'urgent'
                  ? 'border-accent bg-accent-soft font-semibold text-accent'
                  : 'border-tint bg-tint-soft font-semibold text-tint'
                : 'border-line-strong bg-surface text-ink hover:bg-subtle',
              !columns && 'justify-start',
            )}
          >
            {o.icon}
            <span className="min-w-0 truncate">{o.label}</span>
            {o.meta && <span className={cn('truncate text-meta font-normal', active ? 'opacity-70' : 'text-ink-3')}>{o.meta}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Multi-select chip group with check marks. */
export function MultiChoiceGroup<T extends string>({
  values,
  onChange,
  options,
  className,
}: {
  values: T[]
  onChange: (v: T[]) => void
  options: Choice<T>[]
  className?: string
}) {
  const toggle = (v: T) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {options.map((o) => {
        const active = values.includes(o.value)
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => toggle(o.value)}
            className={cn(
              'flex min-h-9 items-center gap-1.5 rounded-control border px-3 py-1.5 text-label font-medium transition-all active:scale-[0.98] max-md:min-h-11',
              active ? 'border-tint bg-tint-soft font-semibold text-tint' : 'border-line-strong bg-surface text-ink hover:bg-subtle',
            )}
          >
            {active && <Check size={14} strokeWidth={2.5} />}
            <span className="min-w-0 truncate">{o.label}</span>
            {o.meta && <span className={cn('truncate text-meta font-normal', active ? 'opacity-70' : 'text-ink-3')}>{o.meta}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Large-target number input: minus / value / plus, with direct typing. */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 9999,
  unit,
  className,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  unit?: string
  className?: string
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  return (
    <div className={cn('inline-flex h-10 items-stretch overflow-hidden rounded-control border border-line-strong bg-surface max-md:h-11', className)}>
      <button
        type="button"
        aria-label="Decrease"
        onClick={() => {
          hapticLight()
          onChange(clamp(value - step))
        }}
        disabled={value <= min}
        className="flex w-10 items-center justify-center text-ink transition-colors hover:bg-hover active:bg-subtle disabled:text-ink-3 max-md:w-11"
      >
        <Minus size={16} strokeWidth={2.2} />
      </button>
      <div className="flex items-center gap-1 border-x border-line px-1">
        <input
          inputMode="numeric"
          aria-label="Value"
          value={String(value)}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, '') || 0)
            onChange(clamp(n))
          }}
          className="w-14 bg-transparent text-center text-body font-semibold tnum outline-none"
        />
        {unit && <span className="pr-1.5 text-meta font-medium text-ink-2">{unit}</span>}
      </div>
      <button
        type="button"
        aria-label="Increase"
        onClick={() => {
          hapticLight()
          onChange(clamp(value + step))
        }}
        disabled={value >= max}
        className="flex w-10 items-center justify-center text-ink transition-colors hover:bg-hover active:bg-subtle disabled:text-ink-3 max-md:w-11"
      >
        <Plus size={16} strokeWidth={2.2} />
      </button>
    </div>
  )
}
