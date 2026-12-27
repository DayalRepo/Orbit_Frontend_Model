import { useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { DueText, Progress, PropertyRow, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { useRecord } from '@/components/records/useRecord'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { fileSize, fmtDate } from '@/utils/format'
import { downloadDocument } from '@/utils/download'
import { can } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import type { Photo, RecordRef } from '@/types'
import { DetailSection, Header, Person, Properties, RecordFooter, RecordLink, Related, WorkPackageProperty } from './common'
import { NoteDialog } from './WorkDetails'

export const WP_STATUS = {
  on_track: { label: 'On time', tone: 'neutral' },
  at_risk: { label: 'May be late', tone: 'warn' },
  blocked: { label: 'Work stopped', tone: 'bad' },
  delayed: { label: 'Late', tone: 'accent' },
  not_started: { label: 'Not started', tone: 'neutral' },
} as const

function Text({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div className="px-5 pb-3">
      <p className="mb-0.5 text-meta text-ink-2">{label}</p>
      <p className="text-body">{value}</p>
    </div>
  )
}

function PhotoGrid({ photos }: { photos: Photo[] }) {
  if (!photos.length) return null
  return (
    <div className="grid grid-cols-3 gap-2">
      {photos.map((p) => (
        <figure key={p.id} className="min-w-0">
          {p.thumb ? (
            <img src={p.thumb} alt={p.name} className="aspect-square w-full rounded-control border border-line object-cover" />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center rounded-control border border-line bg-canvas text-micro text-ink-3">No photo</div>
          )}
          <figcaption className="mt-1 truncate text-micro text-ink-2">{p.name}</figcaption>
        </figure>
      ))}
    </div>
  )
}

export function DPRDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const review = useOrbit((s) => s.reviewDPR)
  const deleteDPR = useOrbit((s) => s.deleteDPR)
  const { close } = useRecord()
  const [dialog, setDialog] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const d = allowed.dprs.find((x) => x.id === id)!
  const ref: RecordRef = { kind: 'dpr', id }
  const canReview = can(user, 'dpr.review') && d.status === 'submitted'
  const canDelete = user.role === 'executive' || user.role === 'project_manager' || (d.createdById === user.id && d.status === 'draft')

  return (
    <>
      <Header
        title={`Daily report, ${fmtDate(d.date)}`}
        status={
          <>
            <Status tone={d.status === 'reviewed' ? 'ok' : 'neutral'}>{d.status === 'draft' ? 'Not sent yet' : d.status === 'submitted' ? 'Waiting for check' : 'Checked'}</Status>
            <span className="text-meta text-ink-2">{d.workforce} workers · {d.location}</span>
          </>
        }
      >
        {canReview && <Button variant="primary" onClick={() => setDialog(true)}>Mark checked</Button>}
        {d.status === 'draft' && d.createdById === user.id && (
          <Button variant="primary" onClick={() => openForm({ kind: 'dpr', prefill: { draftId: id } })}>Finish report</Button>
        )}
        {canDelete && (
          <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => setConfirmDel(true)}>Delete</Button>
        )}
      </Header>
      <Text label="Work done" value={d.workCompleted} />
      <Text label="How much" value={d.quantities} />
      <Text label="What stopped work" value={d.blockers} />
      <Text label="Safety" value={d.safety} />
      {d.reviewNote && <Text label="Check note" value={d.reviewNote} />}
      {d.photos.length > 0 && (
        <DetailSection title="Photos">
          <PhotoGrid photos={d.photos} />
        </DetailSection>
      )}
      <Properties>
        <PropertyRow label="Sent by"><Person id={d.createdById} /></PropertyRow>
        <PropertyRow label="Checked by">{d.reviewedById ? <Person id={d.reviewedById} /> : 'Not yet'}</PropertyRow>
        {d.crews?.map((c) => <PropertyRow key={c.contractorId} label={db.orgs.find((o) => o.id === c.contractorId)?.name ?? 'Contractor'}>{c.count} workers</PropertyRow>)}
        {d.progressUpdates?.map((u) => <PropertyRow key={u.workPackageId} label={db.workPackages.find((w) => w.id === u.workPackageId)?.name ?? 'Work'}>{u.from}% to {u.to}%</PropertyRow>)}
        {d.equipment && <PropertyRow label="Machines">{d.equipment}</PropertyRow>}
      </Properties>
      <RecordFooter refTo={ref} projectId={d.projectId} towerId={d.towerId} canAttach={false} />
      {dialog && (
        <NoteDialog title={`Check ${d.code}`} label="Note for the site team (if you want)" cta="Mark checked" optional onClose={() => setDialog(false)}
          onSubmit={(n) => { review(id, n); setDialog(false); toast('Daily report checked') }} />
      )}
      {confirmDel && (
        <Sheet
          title={`Delete ${d.code}?`}
          onClose={() => setConfirmDel(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDel(false)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteDPR(id)
                  toast(`Deleted ${d.code}`)
                  setConfirmDel(false)
                  close()
                }}
              >
                Delete report
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">This removes daily report <strong>{d.code}</strong> ({fmtDate(d.date)}).</p>
        </Sheet>
      )}
    </>
  )
}

export function SiteUpdateDetail({ id }: { id: string }) {
  const { allowed } = useScope()
  const u = allowed.siteUpdates.find((x) => x.id === id)!
  const ref: RecordRef = { kind: 'site_update', id }
  return (
    <>
      <Header title={u.title} status={<span className="text-meta text-ink-2">{fmtDate(u.at)}</span>} />
      <Text label="Note" value={u.note} />
      {u.progress && (
        <div className="px-5 pb-4">
          <p className="mb-1.5 text-meta text-ink-2">Progress {u.progress.from}% to {u.progress.to}%</p>
          <Progress value={u.progress.to} />
        </div>
      )}
      {u.trades && (
        <DetailSection title={`Workers, ${u.total} on site`}>
          <div className="flex flex-col divide-y divide-line">
            {u.trades.map((t) => (
              <div key={t.trade} className="flex justify-between py-1.5 text-label">
                <span>{t.trade}</span>
                <span className="tnum">{t.count}</span>
              </div>
            ))}
          </div>
        </DetailSection>
      )}
      {u.photos && (
        <DetailSection title="Photos">
          <PhotoGrid photos={u.photos} />
        </DetailSection>
      )}
      <Properties>
        <PropertyRow label="Added by"><Person id={u.byId} /></PropertyRow>
        {u.workPackageId && <WorkPackageProperty id={u.workPackageId} />}
      </Properties>
      <RecordFooter refTo={ref} projectId={u.projectId} towerId={u.towerId} canAttach={false} />
    </>
  )
}

export function DocumentDetail({ id }: { id: string }) {
  const { allowed, db } = useScope()
  const d = allowed.documents.find((x) => x.id === id)!
  return (
    <>
      <Header
        title={d.name}
        status={
          <span className="text-meta text-ink-2">
            {d.category}
            {d.revision ? ` · ${d.revision}` : ''} · {fileSize(d.size)}
          </span>
        }
      >
        <Button
          variant="primary"
          icon={<Download size={14} />}
          onClick={() => {
            void downloadDocument(d, db)
            toast('File download started')
          }}
        >
          Download
        </Button>
      </Header>
      {d.thumb && <img src={d.thumb} alt={d.name} className="mx-5 mb-4 max-h-64 rounded-control border border-line object-contain" />}
      {d.summary && <Text label="Notes" value={d.summary} />}
      <Properties>
        <PropertyRow label="Added by"><Person id={d.uploadedById} /></PropertyRow>
        <PropertyRow label="Date">{fmtDate(d.at)}</PropertyRow>
      </Properties>
      <Related refs={d.ref ? [d.ref] : []} />
    </>
  )
}

export function WorkPackageDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const w = allowed.workPackages.find((x) => x.id === id)!
  const project = allowed.projects.find((p) => p.id === w.projectId)
  const contractor = db.orgs.find((o) => o.id === w.contractorId)
  const manager = db.users.find((u) => u.id === w.managerId)
  const s = WP_STATUS[w.status]
  const tasks = allowed.tasks.filter((t) => t.workPackageId === id && t.status !== 'done')
  const issues = allowed.issues.filter((i) => i.workPackageId === id && i.status !== 'resolved')
  const rfis = allowed.rfis.filter((r) => r.workPackageId === id && r.status === 'open')
  const milestones = allowed.milestones.filter((m) => m.workPackageId === id && m.status !== 'done').sort((a, b) => a.due.localeCompare(b.due))
  const ref: RecordRef = { kind: 'work_package', id }
  const manage = user.role === 'executive' || project?.pmId === user.id
  const from = db.workPackages.find((x) => x.id === w.slipSource?.fromWorkPackageId)
  const tower = user.towerIds?.[0]

  return (
    <>
      <Header
        title={`${w.name}, ${project?.shortName ?? ''}`}
        status={
          <>
            <Status tone={s.tone}>{s.label}</Status>
            <span className="text-meta text-ink-2">Due {fmtDate(w.due)}</span>
            {w.forecastSlipDays && <span className="text-meta font-medium text-accent">Will be late by {w.forecastSlipDays} days</span>}
          </>
        }
      >
        {w.forecastSlipDays && w.slipSource && can(user, 'workers.reassign') && (
          <Button variant="primary" onClick={() => openForm({ kind: 'reassign_workers', prefill: { toWorkPackageId: id, fromWorkPackageId: w.slipSource!.fromWorkPackageId, workers: w.slipSource!.workers } })}>
            Move {w.slipSource.workers} workers from {from?.name}
          </Button>
        )}
        {can(user, 'task.create') && (
          <Button onClick={() => openForm({ kind: 'task', prefill: { projectId: w.projectId, workPackageId: id, towerId: user.role === 'site_engineer' ? tower : undefined, assigneeId: manage ? w.managerId : user.id, dueOffset: 2 } })}>
            Give task
          </Button>
        )}
        {/* On site, progress goes in the daily report; managers can correct it here */}
        {user.role === 'project_manager' && (
          <Button onClick={() => openForm({ kind: 'progress', prefill: { projectId: w.projectId, workPackageId: id, towerId: tower } })}>Change progress</Button>
        )}
      </Header>
      <div className="px-5 pb-4">
        <div className="mb-1.5 flex justify-between text-meta">
          <span className="text-ink-2">Progress</span>
          <span className="font-medium tnum">{w.progress}%</span>
        </div>
        <Progress value={w.progress} tone={w.status === 'blocked' ? 'bad' : 'ink'} />
        <p className="mt-3 text-body">
          <span className="text-ink-2">Next: </span>
          {w.nextActivity}
        </p>
      </div>
      <Properties>
        <PropertyRow label="Manager"><Person id={manager?.id} sub={false} /></PropertyRow>
        <PropertyRow label="Workers">{w.workforce} working</PropertyRow>
        <PropertyRow label="Contractor">{contractor?.name}</PropertyRow>
        <PropertyRow label="Call">{contractor?.phone ? <a href={`tel:${contractor.phone}`} className="text-tint hover:underline">{contractor.contactName}, {contractor.phone}</a> : contractor?.contactName}</PropertyRow>
      </Properties>

      {milestones.length > 0 && (
        <DetailSection title="Targets">
          {milestones.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0 truncate text-label">{m.name}</span>
              {m.status === 'delayed' ? <span className="shrink-0 text-meta font-medium text-accent">Late by {m.delayDays} days</span> : <DueText date={m.due} />}
            </div>
          ))}
        </DetailSection>
      )}
      {tasks.length + issues.length + rfis.length > 0 && (
        <DetailSection title={`Not done yet, ${tasks.length + issues.length + rfis.length}`}>
          {issues.map((i) => <RecordLink key={i.id} refTo={{ kind: 'issue', id: i.id }} />)}
          {rfis.map((r) => <RecordLink key={r.id} refTo={{ kind: 'rfi', id: r.id }} />)}
          {tasks.map((t) => <RecordLink key={t.id} refTo={{ kind: 'task', id: t.id }} />)}
        </DetailSection>
      )}
      <RecordFooter refTo={ref} projectId={w.projectId} canAttach={false} />
    </>
  )
}
