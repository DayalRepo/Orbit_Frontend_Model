import { create } from 'zustand'
import type { PersonaId } from '@/types'

/** map: the week as a flow · step: a lit-up part of the app · end: what to remember */
export type TourPhase = 'map' | 'step' | 'end'

interface TourState {
  persona: PersonaId | null
  phase: TourPhase
  chapter: number
  step: number
  /** Only one page's chapter, from that page's help button */
  single: boolean
  /** Which way the person is moving, so a skipped step skips the right way */
  dir: 1 | -1
  start: (persona: PersonaId, opts?: { chapter?: number; step?: number; single?: boolean; phase?: TourPhase }) => void
  go: (chapter: number, step?: number) => void
  setPhase: (phase: TourPhase) => void
  move: (to: { chapter: number; step: number; dir: 1 | -1 }) => void
  end: () => void
}

const SEEN = 'orbit-tour-seen'

export function tourSeen(persona: PersonaId): boolean {
  try {
    return (JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[]).includes(persona)
  } catch {
    return false
  }
}

function markSeen(persona: PersonaId) {
  try {
    const seen = new Set(JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[])
    seen.add(persona)
    localStorage.setItem(SEEN, JSON.stringify([...seen]))
  } catch {
    // Private mode: the tour simply offers itself again next time
  }
}

export const useTour = create<TourState>((set, get) => ({
  persona: null,
  phase: 'map',
  chapter: 0,
  step: 0,
  single: false,
  dir: 1,
  start: (persona, opts = {}) =>
    set({
      persona,
      phase: opts.phase ?? (opts.chapter === undefined ? 'map' : 'step'),
      chapter: opts.chapter ?? 0,
      step: opts.step ?? 0,
      single: !!opts.single,
      dir: 1,
    }),
  go: (chapter, step = 0) => set({ phase: 'step', chapter, step, single: false, dir: 1 }),
  setPhase: (phase) => set({ phase }),
  move: ({ chapter, step, dir }) => set({ chapter, step, dir }),
  end: () => {
    const p = get().persona
    if (p) markSeen(p)
    set({ persona: null, phase: 'map', chapter: 0, step: 0, single: false })
  },
}))

export const startTour = (persona: PersonaId, opts?: Parameters<TourState['start']>[1]) => useTour.getState().start(persona, opts)
