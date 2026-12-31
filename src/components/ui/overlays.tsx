import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { registerBackHandler } from '@/platform/backButton'
import { getPlatform } from '@/platform/runtime'
import { IconButton } from './controls'
import { useRecord } from '@/components/records/useRecord'

function useBackClose(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    return registerBackHandler(onClose)
  }, [onClose, active])
}

function useEscape(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [onClose, active])
}

function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [active])
}

/** Centred on desktop, bottom sheet with a grabber on mobile. Footer stays pinned. */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEscape(onClose)
  useBackClose(onClose)
  useScrollLock()
  return createPortal(
    <div
      className="fixed inset-x-0 top-0 bottom-[var(--kb-overlay-offset,0px)] z-50 flex items-end justify-center md:inset-0 md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="absolute inset-0 animate-fade bg-scrim" onClick={onClose} />
      <div
        data-tour="sheet"
        className={cn(
          'relative flex max-h-[calc(var(--vv-height,100%)-16px)] w-full animate-rise flex-col rounded-t-sheet bg-surface shadow-float md:max-h-[86dvh] md:rounded-sheet',
          wide ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
      >
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3 md:pt-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold leading-6">{title}</h2>
            {subtitle && <p className="mt-0.5 text-meta text-ink-2">{subtitle}</p>}
          </div>
          <IconButton label="Close" onClick={onClose} className="-my-1 -mr-2 shrink-0 max-md:!size-10">
            <X size={16} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-1">{children}</div>
        {footer && <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-canvas/50 px-5 py-3 pb-[max(12px,var(--safe-bottom-active))] md:rounded-b-sheet">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** iOS-style action sheet: stacked options from the bottom, with a separate cancel. */
export function ActionSheet({
  title,
  onClose,
  actions,
}: {
  title?: string
  onClose: () => void
  actions: { label: string; icon?: ReactNode; hint?: string; disabled?: boolean; destructive?: boolean; onClick: () => void }[]
}) {
  useEscape(onClose)
  useBackClose(onClose)
  useScrollLock()
  const isAndroid = getPlatform() === 'android'
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title ?? 'Actions'}>
      <div className="absolute inset-0 animate-fade bg-scrim" onClick={onClose} />
      <div className={cn('relative w-full animate-rise md:max-w-sm md:animate-pop md:pb-0', isAndroid ? 'px-0 pb-0' : 'max-w-sm px-2 pb-[max(10px,var(--safe-bottom-active))]')}>
        <div className={cn('overflow-hidden bg-surface shadow-float', isAndroid ? 'rounded-t-sheet p-2 pb-[max(16px,var(--safe-bottom-active))]' : 'rounded-sheet p-1.5')}>
          {isAndroid && <div className="mx-auto mb-2 mt-1 h-1 w-9 rounded-full bg-line-strong md:hidden" aria-hidden />}
          {title && <p className="px-3 pb-1.5 pt-2 text-meta font-medium text-ink-3">{title}</p>}
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              disabled={a.disabled}
              title={a.hint}
              onClick={() => {
                onClose()
                a.onClick()
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-[9px] px-3 py-2.5 text-left text-body font-medium transition-colors hover:bg-hover active:bg-subtle max-md:py-3.5 max-md:text-[16px]',
                a.disabled ? 'text-ink-3' : a.destructive ? 'text-bad' : 'text-ink',
              )}
            >
              {a.icon && <span className={cn('flex size-5 shrink-0 items-center justify-center', a.destructive ? 'text-bad' : 'text-ink-2')}>{a.icon}</span>}
              <span className="min-w-0 flex-1">{a.label}</span>
            </button>
          ))}
        </div>
        {!isAndroid && (
          <button
            type="button"
            onClick={onClose}
            className="mt-2 w-full rounded-sheet bg-surface px-4 py-3.5 text-center text-[16px] font-semibold text-ink shadow-float active:bg-subtle md:hidden"
          >
            Cancel
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Side panel on desktop, full screen on mobile */
export function Drawer({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  useEscape(onClose)
  useBackClose(onClose)
  useScrollLock()
  return createPortal(
    <div className="fixed inset-x-0 top-0 bottom-[var(--kb-overlay-offset,0px)] z-40 md:inset-0" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 hidden animate-fade bg-scrim md:block" onClick={onClose} />
      <div data-tour="drawer" className="absolute inset-0 flex animate-slide flex-col bg-surface shadow-float md:inset-y-2 md:left-auto md:right-2 md:w-[560px] md:overflow-hidden md:rounded-sheet">{children}</div>
    </div>,
    document.body,
  )
}

interface MenuPos {
  top?: number
  bottom?: number
  left?: number
  right?: number
  width?: number
  maxHeight: number
}

/** Popover anchored to its trigger. Flips upward near the bottom of the viewport. */
export function Popover({
  trigger,
  children,
  align = 'left',
  width = 280,
  block,
}: {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': true }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  width?: number
  /** Trigger takes the full width of its container */
  block?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<MenuPos | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)
  useEscape(close, open)

  useLayoutEffect(() => {
    if (!open || !anchor.current) return
    const r = anchor.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(width, vw - 24)
    const below = vh - r.bottom - 12
    const above = r.top - 12
    const up = below < 240 && above > below
    const left = align === 'left' ? Math.min(Math.max(12, r.left), vw - w - 12) : Math.max(12, r.right - w)
    setPos({ width: w, left, maxHeight: Math.max(160, up ? above : below), ...(up ? { bottom: vh - r.top + 6 } : { top: r.bottom + 6 }) })
  }, [open, align, width])

  useEffect(() => {
    if (!open) return
    const fn = (e: MouseEvent) => {
      const t = e.target as Node
      if (!pop.current?.contains(t) && !anchor.current?.contains(t)) close()
    }
    document.addEventListener('mousedown', fn)
    return () => document.removeEventListener('mousedown', fn)
  }, [open])

  return (
    <>
      <div ref={anchor} className={cn('min-w-0 max-w-full', block ? 'flex w-full' : 'inline-flex')}>
        {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': true })}
      </div>
      {open &&
        pos &&
        createPortal(
          <div
            ref={pop}
            role="menu"
            className="fixed z-50 animate-pop overflow-y-auto rounded-menu bg-raised py-1 shadow-float"
            style={pos}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  )
}

export function MenuItem({
  children,
  onClick,
  active,
  disabled,
  hint,
}: {
  children: ReactNode
  onClick?: () => void
  active?: boolean
  disabled?: boolean
  hint?: string
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      title={hint}
      className={cn(
        'mx-1 flex w-[calc(100%-8px)] items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-label font-medium transition-colors max-md:py-3',
        disabled ? 'text-ink-3' : 'text-ink hover:bg-hover',
        active && 'bg-subtle',
      )}
    >
      {children}
    </button>
  )
}

export function Toaster() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismissToast)
  const { open } = useRecord()
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-nav-h)+14px)] z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            'pointer-events-auto flex max-w-[440px] animate-rise items-center gap-3 rounded-[10px] py-2.5 pl-3.5 pr-3.5 text-label font-medium shadow-float',
            t.tone === 'error' ? 'bg-bad text-on-tint' : 'bg-inverse text-on-inverse',
          )}
        >
          <span>{t.text}</span>
          {t.ref && (
            <button
              className="shrink-0 font-semibold underline decoration-current/40 underline-offset-2 hover:decoration-current"
              onClick={() => {
                open(t.ref!)
                dismiss(t.id)
              }}
            >
              View
            </button>
          )}
        </div>
      ))}
    </div>,
    document.body,
  )
}
