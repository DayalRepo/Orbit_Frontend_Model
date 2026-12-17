import { create } from 'zustand'
import type { FormKind, RecordRef } from '@/types'

export interface Toast {
  id: number
  text: string
  tone: 'default' | 'error'
  ref?: RecordRef
}

export interface FormRequest {
  kind: FormKind
  prefill?: Record<string, unknown>
  /** Task finished by submitting this form */
  completesTaskId?: string
  /** Insight handled by submitting this form */
  handlesInsightId?: string
}

interface UIState {
  toasts: Toast[]
  form: FormRequest | null
  searchOpen: boolean
  notificationsOpen: boolean
  toast: (text: string, opts?: { tone?: Toast['tone']; ref?: RecordRef }) => void
  dismissToast: (id: number) => void
  openForm: (form: FormRequest) => void
  closeForm: () => void
  setSearchOpen: (open: boolean) => void
  setNotificationsOpen: (open: boolean) => void
}

let nextToast = 1

export const useUI = create<UIState>((set, get) => ({
  toasts: [],
  form: null,
  searchOpen: false,
  notificationsOpen: false,
  toast: (text, opts) => {
    const id = nextToast++
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone: opts?.tone ?? 'default', ref: opts?.ref }] }))
    setTimeout(() => get().dismissToast(id), 4500)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openForm: (form) => set({ form }),
  closeForm: () => set({ form: null }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
}))

export const toast = (text: string, opts?: { tone?: Toast['tone']; ref?: RecordRef }) => useUI.getState().toast(text, opts)
export const openForm = (form: FormRequest) => useUI.getState().openForm(form)
