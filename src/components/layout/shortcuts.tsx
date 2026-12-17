import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '@/components/ui/overlays'
import { useShell } from '@/store/shell'
import { useUI } from '@/store/ui'
import { useRoleNav } from './nav'


function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** Keys that save a trip to the mouse. None fire while typing or while a sheet is open. */
export function useShortcuts() {
  const nav = useNavigate()
  const pendingG = useRef(0)
  const { items, phone, sections } = useRoleNav()
  // G then a letter goes where this role's navigation goes, and nowhere it does not
  const go = useRef<Record<string, string>>({})
  go.current = Object.fromEntries([...items, ...phone, ...sections, { key: 'A', to: '/ask' }].map((i) => [i.key.toLowerCase(), i.to]))

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      const ui = useUI.getState()
      const shell = useShell.getState()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        ui.setSearchOpen(true)
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        shell.toggleCollapsed()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
      // Something modal is up: leave the keys to it
      if (ui.searchOpen || ui.form || ui.notificationsOpen || shell.createOpen || document.querySelector('[aria-modal="true"]')) return

      const k = e.key.toLowerCase()
      if (Date.now() - pendingG.current < 1200 && go.current[k]) {
        e.preventDefault()
        pendingG.current = 0
        nav(go.current[k])
        return
      }
      pendingG.current = 0
      if (k === 'g') pendingG.current = Date.now()
      else if (k === 'c' || k === 'n') {
        e.preventDefault()
        shell.setCreateOpen(true)
      } else if (k === '/') {
        e.preventDefault()
        ui.setSearchOpen(true)
      } else if (e.key === '[') shell.toggleCollapsed()
      else if (e.key === '?') shell.setShortcutsOpen(true)
    }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [nav])
}

const HEAD: { keys: string[]; label: string }[] = [
  { keys: ['⌘', 'K'], label: 'Search or ask Orbit' },
  { keys: ['C'], label: 'Add something new' },
]
const TAIL: { keys: string[]; label: string }[] = [
  { keys: ['G', 'A'], label: 'Go to Ask Orbit' },
  { keys: ['['], label: 'Open or close the sidebar' },
  { keys: ['Esc'], label: 'Close what is open' },
  { keys: ['?'], label: 'Show these keys' },
]

export function ShortcutsSheet() {
  const open = useShell((s) => s.shortcutsOpen)
  const setOpen = useShell((s) => s.setShortcutsOpen)
  const { items, phone, sections } = useRoleNav()
  if (!open) return null
  const seen = new Set<string>()
  const go = [...items, ...phone, ...sections].filter((i) => !seen.has(i.key) && seen.add(i.key)).map((i) => ({ keys: ['G', i.key], label: `Go to ${i.label}` }))
  const LIST = [...HEAD, ...go, ...TAIL]
  return (
    <Sheet title="Keyboard shortcuts" subtitle="Work faster on a computer" onClose={() => setOpen(false)}>
      <dl className="divide-y divide-line">
        {LIST.map((s) => (
          <div key={s.label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-label text-ink">{s.label}</dt>
            <dd className="flex shrink-0 items-center gap-1">
              {s.keys.map((k, i) => (
                <kbd key={i} className="flex h-6 min-w-6 items-center justify-center rounded-[6px] bg-subtle px-1.5 font-sans text-meta font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
                  {k}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Sheet>
  )
}
