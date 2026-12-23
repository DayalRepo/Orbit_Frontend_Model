import type { DB, RecordKind, RecordRef } from '@/types'
import { findIn, type ScopedData } from './scope'
import { num } from './format'

export const KIND_LABEL: Record<RecordKind, string> = {
  task: 'Task',
  approval: 'Approval',
  rfi: 'Question',
  issue: 'Problem',
  material_request: 'Material request',
  purchase_order: 'Order',
  delivery: 'Delivery',
  dpr: 'Daily report',
  site_update: 'Site news',
  document: 'Document',
  work_package: 'Work type',
  inspection: 'QC check',
  store_request: 'Store request',
  ncr: 'NCR',
  material_pass: 'Material pass',
  invoice: 'Invoice',
}

export interface RecordSummary {
  code: string
  title: string
  kindLabel: string
  projectId?: string
}

/** Name of any record the viewer may see. Returns null when it is out of scope. */
export function summarise(data: ScopedData, db: DB, ref: RecordRef): RecordSummary | null {
  const kindLabel = KIND_LABEL[ref.kind]
  const r = findIn(data, ref)
  if (!r) return null
  switch (ref.kind) {
    case 'task': {
      const x = r as ScopedData['tasks'][number]
      return { code: x.code, title: x.title, kindLabel, projectId: x.projectId }
    }
    case 'issue': {
      const x = r as ScopedData['issues'][number]
      return { code: x.code, title: x.title, kindLabel, projectId: x.projectId }
    }
    case 'rfi': {
      const x = r as ScopedData['rfis'][number]
      return { code: x.code, title: x.subject, kindLabel, projectId: x.projectId }
    }
    case 'approval': {
      const x = r as ScopedData['approvals'][number]
      return { code: x.code, title: x.title, kindLabel, projectId: x.projectId }
    }
    case 'material_request': {
      const x = r as ScopedData['materialRequests'][number]
      return { code: x.code, title: `${x.material}, ${num(x.qty)} ${x.unit}`, kindLabel, projectId: x.projectId }
    }
    case 'purchase_order': {
      const x = r as ScopedData['purchaseOrders'][number]
      const vendor = db.orgs.find((o) => o.id === x.vendorId)?.name ?? 'Supplier'
      return { code: x.code, title: vendor, kindLabel, projectId: x.projectId }
    }
    case 'delivery': {
      const x = r as ScopedData['deliveries'][number]
      return { code: x.code, title: x.material, kindLabel, projectId: x.projectId }
    }
    case 'dpr': {
      const x = r as ScopedData['dprs'][number]
      return { code: x.code, title: `Daily report, ${x.location}`, kindLabel, projectId: x.projectId }
    }
    case 'site_update': {
      const x = r as ScopedData['siteUpdates'][number]
      return { code: x.code, title: x.title, kindLabel, projectId: x.projectId }
    }
    case 'document': {
      const x = r as ScopedData['documents'][number]
      return { code: x.revision ?? 'Doc', title: x.name, kindLabel, projectId: x.projectId }
    }
    case 'work_package': {
      const x = r as ScopedData['workPackages'][number]
      const p = db.projects.find((q) => q.id === x.projectId)
      return { code: 'Package', title: `${x.name}, ${p?.shortName ?? ''}`, kindLabel, projectId: x.projectId }
    }
    case 'inspection': {
      const x = r as ScopedData['inspections'][number]
      const unit = db.units.find((u) => u.id === x.unitId)
      const stage = db.sequences[x.projectId]?.find((s) => s.id === x.stageId)
      return { code: x.code, title: `${unit?.name ?? 'Site'}, ${stage?.name ?? 'inspection'}`, kindLabel, projectId: x.projectId }
    }
    case 'store_request': {
      const x = r as ScopedData['storeRequests'][number]
      const item = db.boq.find((b) => b.id === x.itemId)
      const unit = db.units.find((u) => u.id === x.unitId)
      return { code: x.code, title: `${item?.name ?? 'Material'}, ${x.qty} ${item?.unit ?? ''}${unit ? ` for ${unit.name}` : ''}`, kindLabel, projectId: x.projectId }
    }
    case 'ncr': {
      const ncr = db.ncrs?.find((x) => x.id === ref.id)
      return ncr ? { code: ncr.ncrCode, title: ncr.title, kindLabel, projectId: ncr.projectId } : null
    }
    case 'material_pass': {
      const p = db.materialPasses?.find((x) => x.id === ref.id)
      return p ? { code: p.passCode, title: p.title, kindLabel, projectId: p.projectId } : null
    }
    case 'invoice': {
      const inv = db.invoices?.find((x) => x.id === ref.id)
      return inv ? { code: inv.invoiceCode, title: inv.title, kindLabel, projectId: inv.projectId } : null
    }
  }
}
