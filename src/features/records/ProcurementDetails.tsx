import { Check } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { PriorityMark, PropertyRow, Status } from '@/components/ui/display'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { cn, daysBetween, fmtDate, inr, inrFull, num } from '@/utils/format'
import { can, canAdvanceMR, canDecide } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import { MR_STAGE_LABEL } from '@/utils/work-items'
import { todayIST, addDays } from '@/data/clock'
import type { DeliveryStatus, MRStage, RecordRef } from '@/types'
import { Description, DetailSection, Header, Person, Properties, RecordFooter, RecordLink, WorkPackageProperty } from './common'

const STEPS: { stage: MRStage | 'submitted'; label: string }[] = [
  { stage: 'submitted', label: 'Request sent' },
  { stage: 'pm_review', label: 'Project manager checks' },
  { stage: 'procurement', label: 'Purchase team' },
  { stage: 'vendor_confirmed', label: 'Supplier and date fixed' },
  { stage: 'po_created', label: 'Order made' },
  { stage: 'delivery', label: 'Material came' },
  { stage: 'fulfilled', label: 'All done' },
]
/** Index of the step in progress at each stage. Steps before it are complete. */
const CURRENT_STEP: Record<MRStage, number> = {
  pm_review: 1,
  changes_requested: 1,
  rejected: 1,
  procurement: 2,
  vendor_confirmed: 4,
  po_created: 5,
  delivery: 5,
  fulfilled: 7,
}

/** What the site needs to know: asked, ordered, arrived. The purchase steps in between are not their job. */
const SIMPLE_STEPS: { stage: MRStage | 'submitted'; label: string }[] = [
  { stage: 'submitted', label: 'Asked' },
  { stage: 'po_created', label: 'Ordered' },
  { stage: 'fulfilled', label: 'Arrived' },
]
const SIMPLE_CURRENT: Record<MRStage, number> = {
  pm_review: 1, changes_requested: 1, rejected: 1, procurement: 1, vendor_confirmed: 1, po_created: 2, delivery: 2, fulfilled: 3,
}

function Stepper({ stage, times, simple }: { stage: MRStage; times: Partial<Record<MRStage | 'submitted', string>>; simple?: boolean }) {
  const STEPS_SHOWN = simple ? SIMPLE_STEPS : STEPS
  const currentStep = simple ? SIMPLE_CURRENT[stage] : CURRENT_STEP[stage]
  const finishedAt = (s: MRStage | 'submitted') =>
    s === 'pm_review' ? times.procurement : s === 'procurement' ? times.vendor_confirmed : s === 'delivery' ? times.delivery ?? times.fulfilled : times[s]
  return (
    <ol className="flex flex-col">
      {STEPS_SHOWN.map((s, i) => {
        const done = i < currentStep
        const current = i === currentStep
        const halted = current && (stage === 'changes_requested' || stage === 'rejected')
        const at = finishedAt(s.stage)
        return (
          <li key={s.stage} className="relative flex gap-3 pb-3 last:pb-0">
            {i < STEPS_SHOWN.length - 1 && <span className={cn('absolute left-[8.5px] top-5 h-[calc(100%-16px)] w-px', done ? 'bg-tint' : 'bg-line')} />}
            <span className={cn('z-10 mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border', done ? 'border-tint bg-tint text-on-tint' : current ? 'border-tint bg-surface' : 'border-line bg-surface')}>
              {done ? <Check size={11} strokeWidth={3} /> : current ? <span className="size-1.5 rounded-full bg-tint" /> : null}
            </span>
            <span className="min-w-0">
              <span className={cn('block text-label', done || current ? 'font-medium text-ink' : 'text-ink-3')}>
                {s.label}
                {halted && <span className={stage === 'rejected' ? 'text-bad' : 'text-warn'}> · {MR_STAGE_LABEL[stage]}</span>}
              </span>
              {done && at && <span className="block text-meta text-ink-2">{fmtDate(at)}</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function MaterialRequestDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const m = allowed.materialRequests.find((x) => x.id === id)!
  const project = allowed.projects.find((p) => p.id === m.projectId)
  const { open } = useRecord()
  const ref: RecordRef = { kind: 'material_request', id }
  const vendor = db.orgs.find((o) => o.id === m.vendorId)
  const approval = allowed.approvals.find((a) => a.subject?.kind === 'material_request' && a.subject.id === id && a.status === 'pending')
  const act = canAdvanceMR(user, project)
  const deliveries = allowed.deliveries.filter((d) => m.deliveryIds.includes(d.id))
  const pendingPO = allowed.purchaseOrders.find((p) => m.poIds.includes(p.id) && p.status === 'pending')
  const openDelivery = deliveries.find((d) => d.status === 'expected' || d.status === 'delayed' || d.status === 'partial')
  const delayed = deliveries.some((d) => d.status === 'delayed')
  const urgency = m.urgency === 'critical' ? 'critical' : m.urgency === 'urgent' ? 'high' : 'medium'

  return (
    <>
      <Header
        title={`${m.material}, ${num(m.qty)} ${m.unit}`}
        status={
          <>
            <Status tone={delayed ? 'accent' : m.stage === 'fulfilled' ? 'ok' : m.stage === 'rejected' ? 'bad' : m.stage === 'changes_requested' ? 'warn' : 'neutral'}>
              {delayed ? 'Delivery late' : MR_STAGE_LABEL[m.stage]}
            </Status>
            <PriorityMark priority={urgency} withLabel />
          </>
        }
      >
        {approval && canDecide(user, approval) && <Button variant="primary" onClick={() => open({ kind: 'approval', id: approval.id })}>Check request</Button>}
        {m.stage === 'procurement' && act && (
          <Button variant="primary" onClick={() => openForm({ kind: 'assign_vendor', prefill: { mrId: id } })}>Add supplier</Button>
        )}
        {m.stage === 'vendor_confirmed' && can(user, 'po.create') && (
          <Button
            variant="primary"
            onClick={() =>
              openForm({
                kind: 'purchase_order',
                prefill: { mrId: id, projectId: m.projectId, towerId: m.towerId, vendorId: m.vendorId, material: m.material, spec: m.spec, qty: m.qty, unit: m.unit, deliveryDate: m.expectedDelivery ?? addDays(todayIST(), 7) },
              })
            }
          >
            Make order
          </Button>
        )}
        {pendingPO && <Button onClick={() => open({ kind: 'purchase_order', id: pendingPO.id })}>{pendingPO.code} needs approval</Button>}
        {openDelivery && can(user, 'delivery.log') && (
          <Button variant={m.stage === 'po_created' || m.stage === 'delivery' ? 'primary' : 'secondary'} onClick={() => openForm({ kind: 'delivery', prefill: { deliveryId: openDelivery.id } })}>
            Save delivery
          </Button>
        )}
        {m.stage === 'changes_requested' && m.createdById === user.id && (
          <Button
            variant="primary"
            onClick={() =>
              openForm({
                kind: 'material_request',
                prefill: { projectId: m.projectId, towerId: m.towerId, workPackageId: m.workPackageId, material: m.material, spec: m.spec, qty: m.qty, unit: m.unit, urgency: m.urgency, reason: m.reason, requiredBy: m.requiredBy },
              })
            }
          >
            Send request again
          </Button>
        )}
      </Header>
      {act && (m.stage === 'procurement' || m.stage === 'vendor_confirmed') && (
        <p className="-mt-2 px-5 pb-3 text-meta text-ink-2">You are doing this step for {db.users.find((u) => u.id === m.procurementId)?.name}.</p>
      )}
      <Description>{m.reason}</Description>

      <DetailSection title="Steps">
        <Stepper stage={m.stage} times={m.stageTimes} simple={user.role === 'site_engineer'} />
      </DetailSection>

      <Properties>
        <PropertyRow label="Needed by">{fmtDate(m.requiredBy)}</PropertyRow>
        <PropertyRow label="Received">{num(m.receivedQty)} of {num(m.qty)} {m.unit}</PropertyRow>
        <PropertyRow label="Supplier">{vendor?.name ?? 'Not chosen yet'}</PropertyRow>
        <PropertyRow label="Will come on">{m.expectedDelivery ? fmtDate(m.expectedDelivery) : 'Not known yet'}</PropertyRow>
        <PropertyRow label="Type">{m.spec}</PropertyRow>
        <PropertyRow label="Asked by"><Person id={m.createdById} /></PropertyRow>
        <PropertyRow label="Purchase team"><Person id={m.procurementId} /></PropertyRow>
        {m.workPackageId && <WorkPackageProperty id={m.workPackageId} />}
      </Properties>

      <RecordFooter
        refTo={ref}
        projectId={m.projectId}
        towerId={m.towerId}
        source={m.source}
        related={[
          ...m.poIds.map((pid) => ({ kind: 'purchase_order' as const, id: pid })),
          ...m.deliveryIds.map((d) => ({ kind: 'delivery' as const, id: d })),
          ...m.related,
        ]}
      />
    </>
  )
}

export function PurchaseOrderDetail({ id }: { id: string }) {
  const { allowed, user, db, canSeeFinance } = useScope()
  const { open } = useRecord()
  const po = allowed.purchaseOrders.find((x) => x.id === id)!
  const ref: RecordRef = { kind: 'purchase_order', id }
  const vendor = db.orgs.find((o) => o.id === po.vendorId)
  const approval = allowed.approvals.find((a) => a.subject?.kind === 'purchase_order' && a.subject.id === id)

  return (
    <>
      <Header
        title={`${po.code}, ${vendor?.name ?? ''}`}
        status={
          <Status tone={po.status === 'approved' ? 'ok' : po.status === 'rejected' ? 'bad' : po.status === 'changes_requested' ? 'warn' : 'neutral'}>
            {po.status === 'pending' ? 'Needs approval' : po.status === 'approved' ? 'Approved' : po.status === 'rejected' ? 'Not approved' : 'Changes needed'}
          </Status>
        }
      >
        {approval && canDecide(user, approval) && <Button variant="primary" onClick={() => open({ kind: 'approval', id: approval.id })}>Check approval</Button>}
      </Header>
      {canSeeFinance && po.total !== undefined && (
        <p className="px-5 pb-2 text-display font-semibold tnum tracking-[-0.02em]">{inr(po.total)}</p>
      )}
      <DetailSection title="Material">
        <div className="flex flex-col divide-y divide-line">
          {po.lines.map((l, i) => (
            <div key={i} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="text-label font-medium">{l.material}</p>
                <p className="text-meta text-ink-2">{l.spec}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-label tnum">{num(l.qty)} {l.unit}</p>
                {l.unitPrice !== undefined && <p className="text-meta tnum text-ink-2">{inrFull(l.unitPrice)} per {l.unit}</p>}
              </div>
            </div>
          ))}
        </div>
        {!canSeeFinance && <p className="mt-2 text-meta text-ink-2">Prices are hidden for you.</p>}
      </DetailSection>
      <Properties>
        <PropertyRow label="Supplier">{vendor?.name}</PropertyRow>
        <PropertyRow label="Delivery on">{fmtDate(po.deliveryDate)}</PropertyRow>
        <PropertyRow label="Call">{vendor?.phone ? <a href={`tel:${vendor.phone}`} className="text-tint hover:underline">{vendor.contactName}, {vendor.phone}</a> : vendor?.contactName}</PropertyRow>
        <PropertyRow label="Made by"><Person id={po.createdById} /></PropertyRow>
        {canSeeFinance && po.total !== undefined && <PropertyRow label="Total">{inrFull(po.total)}</PropertyRow>}
      </Properties>
      <RecordFooter
        refTo={ref}
        projectId={po.projectId}
        towerId={po.towerId}
        canAttach={canSeeFinance}
        related={[
          ...(approval ? [{ kind: 'approval' as const, id: approval.id }] : []),
          ...po.mrIds.map((m) => ({ kind: 'material_request' as const, id: m })),
          ...po.deliveryIds.map((d) => ({ kind: 'delivery' as const, id: d })),
        ]}
      />
    </>
  )
}

const D_LABEL: Record<DeliveryStatus, string> = {
  expected: 'Coming',
  delayed: 'Late',
  received: 'Received',
  partial: 'Some received',
  discrepancy: 'Less than ordered',
}
export const D_TONE = { expected: 'neutral', delayed: 'accent', received: 'ok', partial: 'warn', discrepancy: 'bad' } as const
export { D_LABEL }

export function DeliveryDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const createTask = useOrbit((s) => s.createTask)
  const d = allowed.deliveries.find((x) => x.id === id)!
  const ref: RecordRef = { kind: 'delivery', id }
  const vendor = db.orgs.find((o) => o.id === d.vendorId)
  const delay = daysBetween(d.originalExpected, d.expected)
  const alternates = d.status === 'delayed' ? db.orgs.filter((o) => o.type === 'vendor' && o.discipline === vendor?.discipline && o.id !== vendor?.id) : []
  const blocked = allowed.tasks.filter((t) => t.status === 'blocked' && t.blockedBy?.some((b) => b.kind === 'delivery' && b.id === id))
  const canManage = user.role !== 'site_engineer'

  return (
    <>
      <Header
        title={`${d.material}, ${num(d.qty)} ${d.unit}`}
        status={
          <>
            <Status tone={D_TONE[d.status]}>{D_LABEL[d.status]}</Status>
            {delay > 0 && d.status === 'delayed' && <span className="text-meta font-medium text-accent">{delay} days late</span>}
          </>
        }
      >
        {d.status !== 'received' && can(user, 'delivery.log') && (
          <Button variant="primary" onClick={() => openForm({ kind: 'delivery', prefill: { deliveryId: id } })}>Save delivery</Button>
        )}
      </Header>
      {d.note && <Description>{d.note}</Description>}
      <Properties>
        <PropertyRow label="Will come on">{fmtDate(d.expected)}</PropertyRow>
        <PropertyRow label="Received">{num(d.receivedQty)} of {num(d.qty)} {d.unit}</PropertyRow>
        <PropertyRow label="Supplier">{vendor?.name}</PropertyRow>
        <PropertyRow label="Call">{vendor?.phone ? <a href={`tel:${vendor.phone}`} className="text-tint hover:underline">{vendor.contactName}, {vendor.phone}</a> : vendor?.contactName}</PropertyRow>
        {d.expected !== d.originalExpected && <PropertyRow label="First date">{fmtDate(d.originalExpected)}</PropertyRow>}
        {d.loggedById && <PropertyRow label="Last changed by"><Person id={d.loggedById} /></PropertyRow>}
      </Properties>

      {blocked.length > 0 && (
        <DetailSection title="Work waiting for this">
          {blocked.map((t) => <RecordLink key={t.id} refTo={{ kind: 'task', id: t.id }} />)}
        </DetailSection>
      )}

      {alternates.length > 0 && canManage && (
        <DetailSection title="Other suppliers">
          {alternates.map((o) => (
            <div key={o.id} className="flex items-center gap-3 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-label font-medium">{o.name}</p>
                <p className="truncate text-meta text-ink-2">{o.contactName}, {o.phone}</p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  const t = createTask({
                    title: `Check ${o.name} for ${d.code}`,
                    description: `${d.material} is ${delay} days late from ${vendor?.name}. Ask ${o.contactName} if they have stock and the price.`,
                    projectId: d.projectId, towerId: d.towerId, assigneeId: 'u-imran', due: todayIST(), priority: 'high', related: [ref],
                  })
                  toast('Task given to Imran Qureshi', { ref: { kind: 'task', id: t.id } })
                }}
              >
                Ask purchase team
              </Button>
            </div>
          ))}
        </DetailSection>
      )}

      <RecordFooter
        refTo={ref}
        projectId={d.projectId}
        towerId={d.towerId}
        canAttach={false}
        related={[...(d.poId ? [{ kind: 'purchase_order' as const, id: d.poId }] : []), ...(d.mrId ? [{ kind: 'material_request' as const, id: d.mrId }] : [])]}
      />
    </>
  )
}
