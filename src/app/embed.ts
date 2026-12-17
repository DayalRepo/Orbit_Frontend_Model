import type { PersonaId } from '@/types'

const PERSONAS: PersonaId[] = ['executive', 'project_manager', 'site_engineer', 'qc', 'stores']

/**
 * The app running inside the developer video (`/home?embed=qc`): a fresh copy of the
 * demo held in memory, signed in as one persona. It never reads or writes the demo
 * saved in this browser, so the video can't disturb it and always shows the same data.
 */
export const EMBED: PersonaId | null = (() => {
  if (typeof window === 'undefined') return null
  const p = new URLSearchParams(window.location.search).get('embed')
  return PERSONAS.includes(p as PersonaId) ? (p as PersonaId) : null
})()

/** Storage that lasts only as long as the page */
export function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
