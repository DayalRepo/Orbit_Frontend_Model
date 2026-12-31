import { useState, type ReactNode } from 'react'
import { ArrowUp } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useOrbit } from '@/store/useOrbitStore'
import { cn } from '@/utils/format'
import { AI_PROMPT_SUGGESTIONS } from '@/config/aiPrompts'

/**
 * Orbit's mark: a ring with a moon. It sits beside every line Orbit wrote
 * itself, so people can tell machine-written words from what a person wrote.
 * It is never a button on its own.
 */
export function OrbitMark({ size = 16, className, live }: { size?: number; className?: string; live?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className={cn('shrink-0', className)}>
      <circle cx="9.25" cy="10.75" r="6" fill="none" stroke="currentColor" strokeWidth="1.9" />
      <g className={live ? 'origin-[9.25px_10.75px] animate-spin [animation-duration:1.4s]' : undefined}>
        <circle cx="15" cy="5" r="3.9" fill="var(--color-surface)" />
        <circle cx="15" cy="5" r="2.9" fill="var(--color-ai)" />
      </g>
    </svg>
  )
}

/** "Orbit" label with its mark, plus a quiet note (when it was written, what it read) */
export function OrbitByline({ note, className }: { note?: ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-center gap-1.5 text-meta text-ink-3', className)}>
      <OrbitMark size={14} className="text-ink" />
      <span className="font-semibold text-ink">Orbit</span>
      {note && <span className="truncate">· {note}</span>}
    </p>
  )
}

/**
 * One line Orbit wrote about the list below it. Shows on Work, Projects and the
 * site home so every screen opens with the point, not the pile.
 */
export function OrbitNote({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start gap-2.5 rounded-panel bg-ai-soft/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_var(--color-ai-line)]', className)}>
      <OrbitMark size={16} className="mt-[2.5px] text-ink" />
      <p className="min-w-0 flex-1 text-label text-ink">{children}</p>
      {action && <span className="shrink-0">{action}</span>}
    </div>
  )
}

/**
 * Ask Orbit, typed right where you are. Sends the question to the Ask page.
 * Two example questions sit underneath for people who don't know what to ask.
 */
export function AskInline({ placeholder = 'Ask Orbit about today', examples = 2, className }: { placeholder?: string; examples?: number; className?: string }) {
  const [q, setQ] = useState('')
  const persona = useOrbit((s) => s.persona)
  const nav = useNavigate()
  const go = (text: string) => text.trim() && nav(`/ask?q=${encodeURIComponent(text.trim())}`)
  const shown = (AI_PROMPT_SUGGESTIONS[persona] ?? AI_PROMPT_SUGGESTIONS.executive).slice(0, examples)
  return (
    <div className={className}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          go(q)
        }}
        className="flex items-center gap-2 rounded-[10px] bg-surface py-1 pl-3 pr-1 shadow-[0_0_0_1px_var(--color-line-strong)] transition-shadow focus-within:shadow-[0_0_0_1px_var(--color-tint),0_0_0_4px_var(--color-tint-soft)]"
      >
        <OrbitMark size={16} className="text-ink-2" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-8 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3 focus:outline-none max-md:h-10"
        />
        <button
          type="submit"
          disabled={!q.trim()}
          aria-label="Ask"
          className="flex size-8 shrink-0 items-center justify-center rounded-[7px] bg-tint text-on-tint transition-all active:scale-95 disabled:bg-subtle disabled:text-ink-3 max-md:size-9"
        >
          <ArrowUp size={16} strokeWidth={2.2} />
        </button>
      </form>
      {shown.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {shown.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => go(s)}
              className="rounded-full px-2.5 py-1 text-meta text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover hover:text-ink max-md:py-1.5"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
