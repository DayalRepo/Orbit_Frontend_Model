import { create } from 'zustand'
import type { ID, MessageSource } from '@/types'

export type StoreForm =
  | { kind: 'request'; projectId: ID; unitId?: ID; stageId?: ID; itemId?: ID; note?: string; source?: MessageSource }
  | { kind: 'issue'; requestId: ID }
  | { kind: 'indent'; projectId: ID; itemId?: ID }
  | { kind: 'po'; projectId: ID; indentIds: ID[] }
  | { kind: 'grn'; poId: ID }
  | { kind: 'import'; projectId: ID }
  | { kind: 'use'; unitId: ID; itemId: ID }
  | { kind: 'takeback'; returnId: ID }
  | { kind: 'return'; projectId: ID; itemId?: ID; unitId?: ID; linkedTaskId?: ID; linkedIssueId?: ID }

export const useStoresUI = create<{ form: StoreForm | null; open: (f: StoreForm) => void; close: () => void }>((set) => ({
  form: null,
  open: (form) => set({ form }),
  close: () => set({ form: null }),
}))

export const openStoreForm = (f: StoreForm) => useStoresUI.getState().open(f)
export const openMaterialRequest = (f: { projectId: ID; unitId?: ID; stageId?: ID; itemId?: ID }) => openStoreForm({ kind: 'request', ...f })
