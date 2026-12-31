import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CornerDownLeft, FileText, FolderKanban, MessageSquare } from 'lucide-react'
import { OrbitMark } from '@/components/ui/orbit'
import { useOrbit } from '@/store/useOrbitStore'
import { AI_PROMPT_SUGGESTIONS } from '@/config/aiPrompts'
import { cn } from '@/utils/format'
import { useNavigate } from 'react-router-dom'
import { useRecord } from '@/components/records/useRecord'
import { useUI } from '@/store/ui'
import { useScope } from '@/utils/scope'
import { KIND_LABEL } from '@/utils/records'
import { registerBackHandler } from '@/platform/backButton'
import type { RecordRef } from '@/types'

interface Hit {
  key: string
  title: string
  sub: string
  ref?: RecordRef
  to?: string
}

export function SearchPalette() {
  const open = useUI((s) => s.searchOpen)
  const setOpen = useUI((s) => s.setSearchOpen)
  if (!open) return null
  return <Palette onClose={() => setOpen(false)} />
}

function Palette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('')
  const { allowed, db, conversations } = useScope()
  const { open } = useRecord()
  const nav = useNavigate()
  const persona = useOrbit((s) => s.persona)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', fn)
    const unreg = registerBackHandler(onClose)
    return () => {
      window.removeEventListener('keydown', fn)
      unreg()
    }
  }, [onClose])

  const hits = useMemo<Hit[]>(() => {
    const term = q.trim().toLowerCase()
    if (term.length < 2) return []
    const name = (id: string) => db.projects.find((p) => p.id === id)?.shortName ?? ''
    const rows: Hit[] = [
      ...allowed.projects.map((p) => ({ key: p.id, title: p.name, sub: `Project · ${p.location}`, to: `/projects/${p.id}` })),
      ...allowed.tasks.map((t) => ({ key: t.id, title: t.title, sub: `${KIND_LABEL.task} ${t.code} · ${name(t.projectId)}`, ref: { kind: 'task' as const, id: t.id } })),
      ...allowed.approvals.map((a) => ({ key: a.id, title: a.title, sub: `${KIND_LABEL.approval} ${a.code} · ${name(a.projectId)}`, ref: { kind: 'approval' as const, id: a.id } })),
      ...allowed.issues.map((i) => ({ key: i.id, title: i.title, sub: `${KIND_LABEL.issue} ${i.code} · ${name(i.projectId)}`, ref: { kind: 'issue' as const, id: i.id } })),
      ...allowed.rfis.map((r) => ({ key: r.id, title: r.subject, sub: `${r.code} · ${name(r.projectId)}`, ref: { kind: 'rfi' as const, id: r.id } })),
      ...allowed.materialRequests.map((m) => ({ key: m.id, title: `${m.material}, ${m.spec}`, sub: `${m.code} · ${name(m.projectId)}`, ref: { kind: 'material_request' as const, id: m.id } })),
      ...allowed.purchaseOrders.map((p) => ({ key: p.id, title: `${p.code} ${db.orgs.find((o) => o.id === p.vendorId)?.name ?? ''}`, sub: `${KIND_LABEL.purchase_order} · ${name(p.projectId)}`, ref: { kind: 'purchase_order' as const, id: p.id } })),
      ...allowed.deliveries.map((d) => ({ key: d.id, title: `${d.code} ${d.material}`, sub: `${KIND_LABEL.delivery} · ${name(d.projectId)}`, ref: { kind: 'delivery' as const, id: d.id } })),
      ...allowed.documents.map((d) => ({ key: d.id, title: d.name, sub: `${d.category} · ${name(d.projectId)}`, ref: { kind: 'document' as const, id: d.id } })),
      ...allowed.dprs.map((d) => ({ key: d.id, title: `${d.code} daily report, ${d.location}`, sub: `${KIND_LABEL.dpr} · ${name(d.projectId)}`, ref: { kind: 'dpr' as const, id: d.id } })),
      ...conversations.map((c) => ({ key: c.id, title: c.name, sub: c.kind === 'dm' ? 'Chat with one person' : 'Group chat', to: `/chat/${c.id}` })),
    ]
    return rows.filter((r) => `${r.title} ${r.sub}`.toLowerCase().includes(term)).slice(0, 30)
  }, [q, allowed, db, conversations])

  const term = q.trim()
  const asking = term.length >= 2
  const suggestions = AI_PROMPT_SUGGESTIONS[persona] ?? AI_PROMPT_SUGGESTIONS.executive
  // Row 0 is always "Ask Orbit" once there is a question; records follow
  const total = asking ? hits.length + 1 : suggestions.length
  useEffect(() => setActive(0), [q])

  const ask = (text = term) => {
    onClose()
    nav(`/ask?q=${encodeURIComponent(text)}`)
  }

  const choose = (h: Hit) => {
    onClose()
    if (h.ref) open(h.ref)
    else if (h.to) nav(h.to)
  }

  const pick = (i: number) => {
    if (!asking) return ask(suggestions[i])
    if (i === 0) return ask()
    choose(hits[i - 1])
  }

  const row = (i: number) =>
    cn('flex w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left transition-colors max-md:py-3', active === i ? 'bg-subtle' : 'hover:bg-hover')

  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-fade justify-center bg-scrim md:items-start md:p-[12vh_24px_24px]" role="dialog" aria-modal="true" aria-label="Ask Orbit or search" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full flex-col bg-surface md:h-auto md:max-h-[64vh] md:max-w-[620px] md:animate-pop md:rounded-sheet md:shadow-float">
        <div className="flex items-center gap-2.5 border-b border-line px-4 pt-[var(--safe-top)]">
          <OrbitMark size={18} className="text-ink" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((a) => Math.min(total - 1, a + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((a) => Math.max(0, a - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                pick(active)
              }
            }}
            placeholder="Ask Orbit, or search for anything"
            className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3 focus:outline-none"
          />
          <button onClick={onClose} className="text-label font-medium text-ink-2 md:hidden">
            Cancel
          </button>
          <kbd className="hidden rounded-[5px] px-1.5 font-sans text-micro text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line)] md:block">Esc</kbd>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {asking ? (
            <>
              <button onMouseEnter={() => setActive(0)} onClick={() => ask()} className={row(0)}>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-ai-soft shadow-[inset_0_0_0_1px_var(--color-ai-line)]">
                  <OrbitMark size={15} className="text-ink" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">Ask Orbit: “{term}”</span>
                  <span className="block truncate text-meta text-ink-3">Answers from your project items, with where they came from</span>
                </span>
                {active === 0 && <CornerDownLeft size={14} className="shrink-0 text-ink-3" />}
              </button>
              {hits.length > 0 && <p className="px-3 pb-1 pt-3 text-micro font-medium text-ink-3">Items</p>}
              {hits.map((h, n) => {
                const Icon = h.to?.startsWith('/chat') ? MessageSquare : h.to?.startsWith('/projects') ? FolderKanban : FileText
                return (
                  <button key={h.key} onMouseEnter={() => setActive(n + 1)} onClick={() => choose(h)} className={row(n + 1)}>
                    <span className="flex size-7 shrink-0 items-center justify-center text-ink-3"><Icon size={15} strokeWidth={1.75} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-label font-medium">{h.title}</span>
                      <span className="block truncate text-meta text-ink-3">{h.sub}</span>
                    </span>
                    {active === n + 1 && <CornerDownLeft size={14} className="shrink-0 text-ink-3" />}
                  </button>
                )
              })}
              {hits.length === 0 && <p className="px-3 py-3 text-label text-ink-3">No items match. Press Enter to ask Orbit.</p>}
            </>
          ) : (
            <>
              <p className="px-3 pb-1 pt-2 text-micro font-medium text-ink-3">Try asking</p>
              {suggestions.map((sug, i) => (
                <button key={sug} onMouseEnter={() => setActive(i)} onClick={() => ask(sug)} className={row(i)}>
                  <span className="flex size-7 shrink-0 items-center justify-center text-ink-3"><ArrowRight size={14} /></span>
                  <span className="min-w-0 flex-1 truncate text-label text-ink">{sug}</span>
                  {active === i && <CornerDownLeft size={14} className="shrink-0 text-ink-3" />}
                </button>
              ))}
              <p className="px-3 pb-2 pt-3 text-meta text-ink-3">Or type a code, material, unit, or project name.</p>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
