import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { ID, RecordRef } from '@/types'
import { EMBED, memoryStorage } from '@/app/embed'

/** Something the person opened, so they can get back to it in one click */
export type RecentEntry =
  | { type: 'record'; ref: RecordRef; at: number }
  | { type: 'unit'; id: ID; projectId: ID; at: number }

export type SidebarGroup = 'projects' | 'chats' | 'recent' | 'store'

interface ShellState {
  /** Desktop sidebar folded down to an icon rail */
  collapsed: boolean
  /** Sidebar groups the person has folded away */
  closed: SidebarGroup[]
  /** Projects opened up in the sidebar, besides the one in view */
  expanded: ID[]
  /** Last few items opened, per persona, newest first */
  recent: Record<string, RecentEntry[]>
  createOpen: boolean
  shortcutsOpen: boolean
  toggleCollapsed: () => void
  toggleGroup: (g: SidebarGroup) => void
  toggleProject: (id: ID) => void
  remember: (persona: string, e: RecentEntry) => void
  setCreateOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
}

const same = (a: RecentEntry, b: RecentEntry) =>
  a.type === 'record' && b.type === 'record' ? a.ref.kind === b.ref.kind && a.ref.id === b.ref.id : a.type === 'unit' && b.type === 'unit' && a.id === b.id

/** Layout choices that belong to this device, not to the demo data */
export const useShell = create<ShellState>()(
  persist(
    (set) => ({
      collapsed: false,
      closed: [],
      expanded: [],
      recent: {},
      createOpen: false,
      shortcutsOpen: false,
      toggleCollapsed: () => set((s) => ({ collapsed: !s.collapsed })),
      toggleGroup: (g) => set((s) => ({ closed: s.closed.includes(g) ? s.closed.filter((x) => x !== g) : [...s.closed, g] })),
      toggleProject: (id) => set((s) => ({ expanded: s.expanded.includes(id) ? s.expanded.filter((x) => x !== id) : [...s.expanded, id] })),
      remember: (persona, e) =>
        set((s) => {
          const list = s.recent[persona] ?? []
          if (list[0] && same(list[0], e)) return s
          return { recent: { ...s.recent, [persona]: [e, ...list.filter((x) => !same(x, e))].slice(0, 8) } }
        }),
      setCreateOpen: (createOpen) => set({ createOpen }),
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
    }),
    {
      name: 'orbit-shell',
      storage: createJSONStorage(() => {
        if (EMBED) return memoryStorage()
        try {
          localStorage.setItem('orbit-shell-probe', '1')
          localStorage.removeItem('orbit-shell-probe')
          return localStorage
        } catch {
          // Private mode: keep the layout for this visit only
          const mem = new Map<string, string>()
          return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) }
        }
      }),
      partialize: (s) => ({ collapsed: s.collapsed, closed: s.closed, expanded: s.expanded, recent: s.recent }) as ShellState,
    },
  ),
)
