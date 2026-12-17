import { ArrowLeft, Share, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { shareOnWhatsApp } from '@/utils/weekly-report'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty, Status } from '@/components/ui/display'
import { Drawer, Sheet } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { KIND_LABEL, summarise } from '@/utils/records'
import { findIn, useScope } from '@/utils/scope'
import { fmtDate } from '@/utils/format'
import { can } from '@/utils/permissions'
import { fmtQty } from '@/store/stores'
import { InspectionSheet } from '@/features/build/InspectionSheet'
import { openStoreForm } from '@/features/stores/ui'
import { ApprovalDetail, IssueDetail, RFIDetail, TaskDetail } from './WorkDetails'
import { DeliveryDetail, MaterialRequestDetail, PurchaseOrderDetail } from './ProcurementDetails'
import { DocumentDetail, DPRDetail, SiteUpdateDetail, WorkPackageDetail } from './SiteDetails'

export function RecordDrawer() {
  const { current, close } = useRecord()
  const { allowed, db } = useScope()
  if (!current) return null

  const record = findIn(allowed, current)
  const summary = record ? summarise(allowed, db, current) : null
  if (record && current.kind === 'inspection') return <InspectionSheet id={current.id} onClose={close} />
  if (record && current.kind === 'store_request') return <SiteStoreRequestDetail id={current.id} onClose={close} />
  // Where it is, said once at the top, instead of a "Project" row on every item
  const where = record as { projectId?: string; towerId?: string } | undefined
  const project = db.projects.find((p) => p.id === (summary?.projectId ?? where?.projectId))
  const tower = project?.towers.find((t) => t.id === where?.towerId)

  return (
    <Drawer label={KIND_LABEL[current.kind] ?? 'Item'} onClose={close}>
      <div className="flex items-center gap-2 px-3 pt-[max(8px,var(--safe-top))] pb-1 md:px-5 md:pt-3">
        <IconButton label="Back" onClick={close} className="md:hidden">
          <ArrowLeft size={19} />
        </IconButton>
        <p className="min-w-0 flex-1 truncate text-meta text-ink-2">
          <span className="font-medium text-ink">{KIND_LABEL[current.kind]}</span>
          {summary && current.kind !== 'work_package' && current.kind !== 'document' && <span className="font-code font-medium"> {summary.code}</span>}
          {project && (
            <>
              <span className="text-ink-3"> · </span>
              <Link to={`/projects/${project.id}`} className="hover:text-ink hover:underline">{project.shortName}</Link>
              {tower && <span>, {tower.name}</span>}
            </>
          )}
        </p>
        {record && summary && (
          <IconButton
            label="Share on WhatsApp"
            onClick={() => {
              const project = db.projects.find((p) => p.id === (summary.projectId ?? (record as { projectId?: string }).projectId))
              shareOnWhatsApp([`*${summary.title}*`, [KIND_LABEL[current.kind], summary.code, project?.name].filter(Boolean).join(' · '), 'Sent from Orbit'].join('\n'))
            }}
          >
            <Share size={17} />
          </IconButton>
        )}
        <IconButton label="Close" onClick={close} className="-mr-2 max-md:hidden">
          <X size={18} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-[var(--safe-bottom)]" key={`${current.kind}-${current.id}`}>
        {!record ? (
          <Empty
            className="pt-20"
            text="You cannot open this item."
            action={<Button onClick={close}>Close</Button>}
          />
        ) : (
          <Detail kind={current.kind} id={current.id} />
        )}
      </div>
    </Drawer>
  )
}

function SiteStoreRequestDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { allowed, db, user } = useScope()
  const request = allowed.storeRequests.find((r) => r.id === id)
  if (!request) return null
  const item = db.boq.find((b) => b.id === request.itemId)
  const unit = db.units.find((u) => u.id === request.unitId)
  const person = db.users.find((u) => u.id === request.requestedById)
  const live = request.status === 'open' || request.status === 'part_issued'
  const keeper = can(user, 'stores.act') || user.role === 'executive'
  const state = request.status === 'issued' ? { label: 'Issued', tone: 'ok' as const } : request.status === 'rejected' ? { label: 'Turned down', tone: 'bad' as const } : request.status === 'part_issued' ? { label: 'Part issued', tone: 'warn' as const } : { label: 'With store', tone: 'warn' as const }
  return <Sheet title={`Site-store request ${request.code}`} subtitle={`${db.projects.find((p) => p.id === request.projectId)?.shortName ?? 'Project'}${unit ? ` · ${unit.name}` : ''}`} onClose={onClose}>
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3"><p className="text-[17px] font-semibold">{item?.name ?? 'Material'}</p><Status tone={state.tone}>{state.label}</Status></div>
      <dl className="grid grid-cols-2 gap-3 rounded-panel bg-canvas p-3 text-label">
        <div><dt className="text-meta text-ink-2">Asked for</dt><dd className="font-semibold">{fmtQty(request.qty, item?.unit ?? '')}</dd></div>
        <div><dt className="text-meta text-ink-2">Issued</dt><dd className="font-semibold">{fmtQty(request.issuedQty, item?.unit ?? '')}</dd></div>
        <div><dt className="text-meta text-ink-2">Needed by</dt><dd className="font-semibold">{fmtDate(request.neededBy)}</dd></div>
        <div><dt className="text-meta text-ink-2">Asked by</dt><dd className="font-semibold">{person?.name ?? 'Site team'}</dd></div>
      </dl>
      {request.note && <p className="text-label text-ink-2">{request.note}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        {keeper && live && <Button variant="primary" onClick={() => { onClose(); openStoreForm({ kind: 'issue', requestId: request.id }) }}>Issue material</Button>}
        <Link to={`/projects/${request.projectId}/stores?view=requests`} onClick={onClose} className="inline-flex h-9 items-center rounded-control px-3 text-label font-semibold text-tint hover:bg-tint-soft">Open in stores</Link>
      </div>
    </div>
  </Sheet>
}

function Detail({ kind, id }: { kind: string; id: string }) {
  switch (kind) {
    case 'task': return <TaskDetail id={id} />
    case 'approval': return <ApprovalDetail id={id} />
    case 'rfi': return <RFIDetail id={id} />
    case 'issue': return <IssueDetail id={id} />
    case 'material_request': return <MaterialRequestDetail id={id} />
    case 'purchase_order': return <PurchaseOrderDetail id={id} />
    case 'delivery': return <DeliveryDetail id={id} />
    case 'dpr': return <DPRDetail id={id} />
    case 'site_update': return <SiteUpdateDetail id={id} />
    case 'document': return <DocumentDetail id={id} />
    case 'work_package': return <WorkPackageDetail id={id} />
    default: return null
  }
}
