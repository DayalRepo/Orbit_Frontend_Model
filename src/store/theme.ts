import { create } from 'zustand'
import { syncStatusBarTheme } from '@/platform/runtime'

export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'orbit-theme'
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function apply(pref: ThemePref) {
  const dark = pref === 'dark' || (pref === 'system' && !!media?.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  void syncStatusBarTheme(dark)
}

interface ThemeState {
  pref: ThemePref
  setPref: (p: ThemePref) => void
}

export const useTheme = create<ThemeState>((set) => ({
  pref: read(),
  setPref: (pref) => {
    try {
      if (pref === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, pref)
    } catch {
      /* private mode: the choice lasts for this visit */
    }
    apply(pref)
    set({ pref })
  },
}))

/** Follow the phone or computer setting while the choice is "system" */
media?.addEventListener('change', () => {
  if (useTheme.getState().pref === 'system') apply('system')
})
apply(read())

/** True when the page is drawn dark right now */
export const isDark = () => document.documentElement.dataset.theme === 'dark'
