import { addDays, todayIST } from '@/data/clock'
import { buildIndex, currentOf, hasUnits, latestInspection, lineState, thisWeekPlan } from '@/features/build/model'
import type { ID, ISODate, Priority } from '@/types'
import type { Scope } from '@/utils/scope'
import { fmtQty } from '@/store/stores'
import type { WorkCategory, WorkView } from '@/utils/work-items'

export type WorkTarget =
  | { kind: 'unit'; id: ID }
  | { kind: 'inspection'; id: ID }
  | { kind: 'request'; id: ID; projectId: ID }
  | { kind: 'plan'; projectId: ID; planId?: ID; lineId?: ID; canComplete?: boolean }
  | { kind: 'receipt'; id: ID }
  | { kind: 'stores'; projectId: ID; view: 'orders' | 'receipts' | 'indents' }
  | { kind: 'safety'; projectId: ID }

export interface OperationalItem {
  id: string
  projectId: ID
  view: WorkView
  category: WorkCategory
  title: string
  code: string
  detail: string
  status: string
  priority: Priority
  due?: ISODate
  sortAt: string
  target: WorkTarget
  isBlocked: boolean
  isOverdue: boolean
}

/** Real site records presented as work, with one destination for each row. */
export function operationalItems(scope: Scope): OperationalItem[] {
  const { db, user, view } = scope
  const today = todayIST()
  const items: OperationalItem[] = []
  const add = (item: Omit<OperationalItem, 'isOverdue'>) => items.push({ ...item, isOverdue: item.view !== 'completed' && !!item.due && item.due < today })

  for (const project of view.projects) {
    if (user.role === 'site_engineer' && hasUnits(db, project.id)) {
      const ix = buildIndex(db, project.id)
      const plan = thisWeekPlan(db, project.id, user.id)
      const planned = new Set<string>()

      for (const line of plan?.lines ?? []) {
        const unit = ix.units.find((u) => u.id === line.unitId)
        if (unit && line.stageId) planned.add(`${unit.id}|${line.stageId}`)
        const stage = ix.stages.find((s) => s.id === line.stageId)
        const state = lineState(ix, line)
        const record = unit && line.stageId ? ix.byUnit.get(unit.id)?.get(line.stageId) : undefined
        const inspection = record ? latestInspection(ix, record) : undefined
        const waiting = state === 'qc' || state === 'waiting'
        const done = state === 'done'
        const status = state === 'rework' ? 'Rework' : state === 'qc' ? 'With QC' : state === 'waiting' ? 'Waiting' : state === 'in_progress' ? 'Going on' : done ? 'Done' : 'Ready to start'
        add({
          id: `plan-${line.id}`, projectId: project.id, view: done ? 'completed' : waiting ? 'assigned' : 'my', category: 'site',
          title: line.text ?? `${unit?.name ?? 'Villa'}, ${stage?.name ?? 'Stage'}`,
          code: 'Week plan',
          detail: [project.shortName, line.waitingFor ?? record?.waitingFor ?? (state === 'qc' ? 'Waiting for QC' : 'This week')].join(' · '),
          status, priority: state === 'rework' ? 'high' : state === 'waiting' ? 'high' : 'medium',
          due: done ? undefined : addDays(plan!.weekOf, 6), sortAt: plan!.postedAt,
          target: unit ? state === 'qc' && inspection ? { kind: 'inspection', id: inspection.id } : { kind: 'unit', id: unit.id } : { kind: 'plan', projectId: project.id, planId: plan!.id, lineId: line.id, canComplete: !!line.text && !done },
          isBlocked: state === 'waiting' || state === 'rework',
        })
      }

      // Unplanned exceptions still belong in Work; they cannot wait until next Monday.
      for (const unit of ix.units.filter((u) => u.engineerId === user.id)) {
        const current = currentOf(ix, unit)
        if (!current || !['rework', 'ncr', 'waiting'].includes(current.state)) continue
        const stage = ix.stages[current.index]
        if (planned.has(`${unit.id}|${stage.id}`)) continue
        const inspection = current.record ? latestInspection(ix, current.record) : undefined
        const due = inspection?.observations.filter((o) => o.status === 'open').map((o) => o.fixBy).sort()[0]
        add({
          id: `unit-${unit.id}-${stage.id}`, projectId: project.id, view: current.state === 'waiting' ? 'assigned' : 'my', category: 'site',
          title: `${unit.name}, ${stage.name}`, code: 'Site work',
          detail: [project.shortName, current.record?.waitingFor ?? (current.state === 'waiting' ? 'Waiting to start' : 'QC sent back')].join(' · '),
          status: current.state === 'ncr' ? 'NCR open' : current.state === 'waiting' ? 'Waiting' : 'Rework',
          priority: current.state === 'ncr' ? 'critical' : 'high', due, sortAt: current.record?.startedAt ?? '',
          target: { kind: 'unit', id: unit.id }, isBlocked: true,
        })
      }

      const plannedInspections = new Set(items.flatMap((i) => i.target.kind === 'inspection' ? [i.target.id] : []))
      for (const inspection of ix.inspections.filter((i) => i.status === 'requested' && i.requestedById === user.id && !plannedInspections.has(i.id))) {
        const unit = ix.units.find((u) => u.id === inspection.unitId)
        const stage = ix.stages.find((s) => s.id === inspection.stageId)
        add({ id: `inspection-${inspection.id}`, projectId: project.id, view: 'assigned', category: 'site',
          title: `${unit?.name ?? 'Villa'}, ${stage?.name ?? 'stage'}`, code: inspection.code, detail: `${project.shortName} · With QC`,
          status: 'With QC', priority: 'medium', sortAt: inspection.requestedAt, target: { kind: 'inspection', id: inspection.id }, isBlocked: false })
      }

      for (const request of db.storeRequests.filter((r) => r.projectId === project.id && r.requestedById === user.id)) {
        const material = db.boq.find((b) => b.id === request.itemId)
        const unit = ix.units.find((u) => u.id === request.unitId)
        add({ id: `request-${request.id}`, projectId: project.id, view: request.status === 'issued' || request.status === 'rejected' ? 'completed' : 'assigned', category: 'material',
          title: `${material?.name ?? 'Material'} for ${unit?.name ?? 'site'}`, code: request.code,
          detail: `${project.shortName} · ${request.issuedQty} of ${request.qty} ${material?.unit ?? ''} issued`,
          status: request.status === 'issued' ? 'Issued' : request.status === 'rejected' ? 'Turned down' : request.status === 'part_issued' ? 'Part issued' : 'With store',
          priority: 'medium', due: request.neededBy, sortAt: request.requestedAt,
          target: { kind: 'request', id: request.id, projectId: project.id }, isBlocked: false })
      }
    }

    if (user.role === 'qc' && hasUnits(db, project.id)) {
      const ix = buildIndex(db, project.id)
      for (const inspection of ix.inspections.filter((i) => i.inspectorId === user.id)) {
        const unit = ix.units.find((u) => u.id === inspection.unitId)
        const stage = ix.stages.find((s) => s.id === inspection.stageId)
        const openFaults = inspection.observations.filter((o) => o.status === 'open')
        add({ id: `inspection-${inspection.id}`, projectId: project.id, view: inspection.status === 'requested' ? 'my' : inspection.status === 'rework' ? 'assigned' : 'completed', category: 'site',
          title: `${unit?.name ?? 'Villa'}, ${stage?.name ?? 'stage'}`, code: inspection.code,
          detail: `${project.shortName} · ${inspection.kind === 'before' ? 'Check before start' : 'Inspection'}${openFaults.length ? ` · ${openFaults.length} faults` : ''}`,
          status: inspection.status === 'requested' ? 'Inspect' : inspection.status === 'rework' ? 'With site' : 'Approved',
          priority: inspection.kind === 'before' || openFaults.some((o) => o.severity === 'major') ? 'high' : 'medium',
          due: openFaults.map((o) => o.fixBy).sort()[0], sortAt: inspection.decidedAt ?? inspection.requestedAt,
          target: { kind: 'inspection', id: inspection.id }, isBlocked: inspection.status === 'rework' })
      }
    }

    // The project manager and project lead: what they can move, and what they are chasing others for
    if ((user.role === 'project_manager' || user.role === 'project_lead') && hasUnits(db, project.id)) {
      const ix = buildIndex(db, project.id)
      for (const indent of db.indents.filter((i) => i.projectId === project.id && i.status === 'pending')) {
        const material = db.boq.find((b) => b.id === indent.itemId)
        add({ id: `indent-${indent.id}`, projectId: project.id, view: 'my', category: 'material',
          title: `Order ${material?.name ?? 'material'}${material ? `, ${fmtQty(indent.qty, material.unit)}` : ''}`, code: indent.code,
          detail: `${project.shortName} · indent from the store`, status: 'Make PO',
          priority: indent.neededBy <= addDays(today, 2) ? 'high' : 'medium', due: indent.neededBy, sortAt: indent.raisedAt,
          target: { kind: 'stores', projectId: project.id, view: 'indents' }, isBlocked: false })
      }
      for (const id of project.siteManagerIds) {
        if (thisWeekPlan(db, project.id, id)) continue
        const engineer = db.users.find((u) => u.id === id)
        add({ id: `noplan-${id}`, projectId: project.id, view: 'my', category: 'site',
          title: `${engineer?.name ?? 'Engineer'} has no week plan`, code: 'Week plan',
          detail: `${project.shortName} · ${ix.units.filter((u) => u.engineerId === id).length} villas with no targets`, status: 'No plan',
          priority: 'high', sortAt: '', target: { kind: 'plan', projectId: project.id }, isBlocked: false })
      }
      for (const inspection of ix.inspections) {
        const unit = ix.units.find((u) => u.id === inspection.unitId)
        const stage = ix.stages.find((s) => s.id === inspection.stageId)
        const engineer = db.users.find((u) => u.id === unit?.engineerId)
        const ncr = inspection.observations.find((o) => o.ncrCode && o.status !== 'closed')
        const lateFix = inspection.status === 'rework' ? inspection.observations.filter((o) => o.status === 'open' && o.fixBy < today).map((o) => o.fixBy).sort()[0] : undefined
        if (!ncr && !lateFix) continue
        // An NCR needs the manager's decision; late rework is the engineer's to fix and the manager's to chase
        add({ id: `pm-insp-${inspection.id}`, projectId: project.id, view: ncr ? 'my' : 'assigned', category: 'site',
          title: `${unit?.name ?? 'Villa'}, ${stage?.name ?? 'stage'}`, code: ncr?.ncrCode ?? inspection.code,
          detail: `${project.shortName} · ${engineer?.name ?? 'Site'} · ${ncr ? 'major fault, NCR open' : 'rework past the fix date'}`,
          status: ncr ? 'NCR open' : 'Rework', priority: ncr ? 'critical' : 'high', due: ncr ? undefined : lateFix,
          sortAt: inspection.decidedAt ?? inspection.requestedAt, target: { kind: 'inspection', id: inspection.id }, isBlocked: true })
      }
      for (const order of db.storePOs.filter((p) => p.projectId === project.id && (p.status === 'approved' || p.status === 'part_received') && p.deliveryBy < today)) {
        const vendor = db.orgs.find((o) => o.id === order.vendorId)
        add({ id: `pm-po-${order.id}`, projectId: project.id, view: 'assigned', category: 'material',
          title: `Late delivery from ${vendor?.name ?? 'supplier'}`, code: order.code, detail: `${project.shortName} · goods not all in`,
          status: 'Late', priority: 'high', due: order.deliveryBy, sortAt: order.createdAt,
          target: { kind: 'stores', projectId: project.id, view: 'orders' }, isBlocked: true })
      }
    }

    if (user.role === 'safety') {
      for (const rec of (db.safetyInspections ?? []).filter((s) => s.projectId === project.id)) {
        const done = rec.status === 'closed' || rec.status === 'revoked'
        add({
          id: `safety-${rec.id}`,
          projectId: project.id,
          view: done ? 'completed' : 'my',
          category: 'site',
          title: rec.title,
          code: rec.code,
          detail: `${project.shortName} · ${rec.location || 'Site'} · ${rec.permitType || rec.kind.replace('_', ' ')}`,
          status: rec.status.replace('_', ' '),
          priority: rec.severity,
          due: rec.permitValidUntil,
          sortAt: rec.updatedAt ?? rec.createdAt,
          target: { kind: 'safety', projectId: project.id },
          isBlocked: rec.status === 'action_required',
        })
      }
    }

    if (user.role === 'stores') {
      for (const request of db.storeRequests.filter((r) => r.projectId === project.id)) {
        const material = db.boq.find((b) => b.id === request.itemId)
        const unit = db.units.find((u) => u.id === request.unitId)
        add({ id: `request-${request.id}`, projectId: project.id, view: request.status === 'open' || request.status === 'part_issued' ? 'my' : 'completed', category: 'material',
          title: `${material?.name ?? 'Material'} for ${unit?.name ?? 'site'}`, code: request.code,
          detail: `${project.shortName} · ${request.issuedQty} of ${request.qty} ${material?.unit ?? ''} issued`,
          status: request.status === 'issued' ? 'Issued' : request.status === 'rejected' ? 'Turned down' : request.status === 'part_issued' ? 'Part issued' : 'Issue material',
          priority: request.neededBy < today ? 'high' : 'medium', due: request.neededBy, sortAt: request.requestedAt,
          target: { kind: 'request', id: request.id, projectId: project.id }, isBlocked: false })
      }
      for (const order of db.storePOs.filter((p) => p.projectId === project.id && (p.status === 'approved' || p.status === 'part_received' || p.status === 'pending'))) {
        const vendor = db.orgs.find((o) => o.id === order.vendorId)
        add({ id: `store-po-${order.id}`, projectId: project.id, view: order.status === 'pending' ? 'assigned' : 'my', category: 'material',
          title: order.status === 'pending' ? `Order from ${vendor?.name ?? 'supplier'} awaiting approval` : `Receive order from ${vendor?.name ?? 'supplier'}`, code: order.code,
          detail: `${project.shortName} · ${order.status === 'pending' ? 'Waiting for approval' : 'Goods expected'}`,
          status: order.status === 'pending' ? 'With head office' : 'Receive goods', priority: 'medium', due: order.deliveryBy, sortAt: order.createdAt,
          target: order.status === 'pending' ? { kind: 'stores', projectId: project.id, view: 'orders' } : { kind: 'receipt', id: order.id }, isBlocked: false })
      }
    }
  }

  return items
}
