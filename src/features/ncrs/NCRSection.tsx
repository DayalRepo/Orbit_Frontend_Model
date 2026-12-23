import { useMemo, useState } from 'react'
import { CheckCircle2, Pencil, Plus, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty, Panel, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { AttachmentGallery } from '@/components/media/AttachmentGallery'
import { useOrbit } from '@/store/useOrbitStore'
import { addDays, todayIST } from '@/data/clock'
import { fmtDate } from '@/utils/format'
import { toast } from '@/store/ui'
import type { Scope } from '@/utils/scope'
import type { ID, NCR, NCRSeverity, NCRStatus } from '@/types'

const NCR_TONE: Record<NCRStatus, 'bad' | 'accent' | 'warn' | 'ok' | 'neutral'> = {
  open: 'bad',
  in_rework: 'accent',
  awaiting_qc: 'warn',
  closed: 'ok',
  void: 'neutral',
}

export function NCRSection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const ncrs = useOrbit((s) => s.db.ncrs)
  const units = useOrbit((s) => s.db.units)
  const users = useOrbit((s) => s.db.users)
  const createNCR = useOrbit((s) => s.createNCR)
  const updateNCR = useOrbit((s) => s.updateNCR)
  const deleteNCR = useOrbit((s) => s.deleteNCR)

  const [editing, setEditing] = useState<NCR | 'new' | null>(null)
  const [detail, setDetail] = useState<NCR | null>(null)
  const [deleting, setDeleting] = useState<NCR | null>(null)

  const projectNCRs = useMemo(
    () => (ncrs ?? []).filter((n) => n.projectId === projectId),
    [ncrs, projectId],
  )
  const projectUnits = useMemo(() => units.filter((u) => u.projectId === projectId), [units, projectId])
  const assignees = useMemo(
    () => users.filter((u) => u.isActive !== false && u.projectIds.includes(projectId)),
    [users, projectId],
  )

  const canVerify = ['executive', 'project_manager', 'qc'].includes(scope.user.role)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section font-semibold text-ink">Non-Conformance Reports (NCRs)</h2>
          <p className="text-meta text-ink-2">
            Raise standalone or inspection-linked NCRs with root cause, CAPA, rework rounds, media proof, edit, and delete.
          </p>
        </div>
        <Button variant="primary" size="sm" icon={<Plus size={15} />} onClick={() => setEditing('new')}>
          Raise NCR
        </Button>
      </div>

      {projectNCRs.length === 0 ? (
        <Empty text="No NCRs raised for this project." />
      ) : (
        <Panel className="divide-y divide-line">
          {projectNCRs.map((ncr) => {
            const assignee = users.find((u) => u.id === ncr.assignedToId)?.name ?? 'Site engineer'
            return (
              <div key={ncr.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-meta font-semibold text-ink">{ncr.ncrCode}</span>
                    <Status tone={NCR_TONE[ncr.status]}>{ncr.status.replace('_', ' ')}</Status>
                    <Status tone={ncr.severity === 'critical' ? 'bad' : ncr.severity === 'major' ? 'accent' : 'warn'}>
                      {ncr.severity}
                    </Status>
                    <span className="text-meta text-ink-3">Round {ncr.reworkRound}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(ncr)}
                    className="block text-left text-body font-medium text-ink hover:text-tint"
                  >
                    {ncr.title}
                  </button>
                  <p className="text-label text-ink-2">{ncr.description}</p>
                  <p className="text-meta text-ink-3">
                    {ncr.location} · Assigned to {assignee} · Fix by {fmtDate(ncr.fixBy)}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {(ncr.status === 'open' || ncr.status === 'in_rework') && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        updateNCR(ncr.id, { status: 'awaiting_qc', reworkNote: 'Rectified and ready for QC re-check.' })
                        toast(`${ncr.ncrCode} submitted for QC verification`)
                      }}
                    >
                      Submit rework
                    </Button>
                  )}
                  {canVerify && ncr.status === 'awaiting_qc' && (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<CheckCircle2 size={14} />}
                        onClick={() => {
                          updateNCR(ncr.id, { status: 'closed', verificationNote: 'Verified compliant on site.' })
                          toast(`${ncr.ncrCode} verified & closed`)
                        }}
                      >
                        Close NCR
                      </Button>
                      <Button
                        size="sm"
                        icon={<RotateCcw size={14} />}
                        onClick={() => {
                          updateNCR(ncr.id, { status: 'in_rework', verificationNote: 'Defect still present — rework again.' })
                          toast(`${ncr.ncrCode} sent back for rework`)
                        }}
                      >
                        Rework
                      </Button>
                    </>
                  )}
                  <IconButton label="Edit NCR" onClick={() => setEditing(ncr)}>
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton label="Delete NCR" onClick={() => setDeleting(ncr)}>
                    <Trash2 size={15} className="text-bad" />
                  </IconButton>
                </div>
              </div>
            )
          })}
        </Panel>
      )}

      {editing && (
        <NCRFormSheet
          initial={editing === 'new' ? undefined : editing}
          projectId={projectId}
          units={projectUnits}
          assignees={assignees}
          onClose={() => setEditing(null)}
          onSave={(payload) => {
            if (editing === 'new') {
              const created = createNCR(payload)
              toast(`Raised ${created.ncrCode}`)
            } else {
              updateNCR(editing.id, payload)
              toast(`Updated ${editing.ncrCode}`)
            }
            setEditing(null)
          }}
        />
      )}

      {detail && (
        <Sheet title={`${detail.ncrCode} · ${detail.severity.toUpperCase()}`} onClose={() => setDetail(null)}>
          <div className="space-y-4">
            <div>
              <h3 className="text-section font-semibold text-ink">{detail.title}</h3>
              <p className="mt-1 text-body text-ink-2">{detail.description}</p>
            </div>
            <div className="grid gap-3 rounded-panel bg-canvas p-3 text-label sm:grid-cols-2">
              <div>
                <p className="text-meta text-ink-3">Root Cause</p>
                <p className="mt-0.5 text-ink">{detail.rootCause || '—'}</p>
              </div>
              <div>
                <p className="text-meta text-ink-3">Corrective Action (CAPA)</p>
                <p className="mt-0.5 text-ink">{detail.capaAction || '—'}</p>
              </div>
            </div>
            <AttachmentGallery projectId={projectId} entityKind="ncr" entityId={detail.id} />
          </div>
        </Sheet>
      )}

      {deleting && (
        <Sheet
          title={`Delete ${deleting.ncrCode}?`}
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button onClick={() => setDeleting(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteNCR(deleting.id)
                  toast(`Deleted ${deleting.ncrCode}`)
                  setDeleting(null)
                }}
              >
                Delete NCR
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">
            This removes <strong>{deleting.ncrCode}</strong> ({deleting.title}) from active quality tracking.
          </p>
        </Sheet>
      )}
    </div>
  )
}

function NCRFormSheet({
  initial,
  projectId,
  units,
  assignees,
  onClose,
  onSave,
}: {
  initial?: NCR
  projectId: ID
  units: { id: ID; name: string }[]
  assignees: { id: ID; name: string }[]
  onClose: () => void
  onSave: (data: Omit<NCR, 'id' | 'ncrCode' | 'status' | 'reworkRound' | 'raisedById' | 'createdAt'>) => void
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [severity, setSeverity] = useState<NCRSeverity>(initial?.severity ?? 'major')
  const [unitId, setUnitId] = useState(initial?.unitId ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [rootCause, setRootCause] = useState(initial?.rootCause ?? '')
  const [capaAction, setCapaAction] = useState(initial?.capaAction ?? '')
  const [assignedToId, setAssignedToId] = useState(initial?.assignedToId ?? assignees[0]?.id ?? 'u-mahesh')
  const [fixBy, setFixBy] = useState(initial?.fixBy ?? addDays(todayIST(), 5))
  const [error, setError] = useState<string | null>(null)

  function submit() {
    if (title.trim().length < 2) return setError('Enter the NCR finding title.')
    onSave({
      projectId,
      unitId: unitId || undefined,
      title: title.trim(),
      description: description.trim(),
      severity,
      location: location.trim() || units.find((u) => u.id === unitId)?.name || 'Site',
      rootCause: rootCause.trim(),
      capaAction: capaAction.trim(),
      assignedToId,
      fixBy,
    })
  }

  return (
    <Sheet
      title={initial ? `Edit ${initial.ncrCode}` : 'Raise Non-Conformance Report'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>
            {initial ? 'Save changes' : 'Create NCR'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex gap-2">
          {(['minor', 'major', 'critical'] as NCRSeverity[]).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverity(sev)}
              className={
                severity === sev
                  ? 'rounded-full bg-bad px-3.5 py-1 text-label font-medium capitalize text-white'
                  : 'rounded-full border border-line-strong bg-surface px-3.5 py-1 text-label capitalize text-ink-2'
              }
            >
              {sev}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="text-label font-medium text-ink">Defect / Finding title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Slab reinforcement cover below 25mm at Grid C4"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        <label className="block">
          <span className="text-label font-medium text-ink">Description</span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 w-full rounded-control border border-line-strong bg-surface p-2.5 text-body"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Villa / Unit</span>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              <option value="">General site area</option>
              {units.slice(0, 120).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Location</span>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Road 7, Villa 120 First Floor"
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Assigned to</span>
            <select
              value={assignedToId}
              onChange={(e) => setAssignedToId(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label"
            >
              {assignees.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Fix-by date</span>
            <input
              type="date"
              value={fixBy}
              onChange={(e) => setFixBy(e.target.value)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-label"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-label font-medium text-ink">Root cause</span>
          <input
            value={rootCause}
            onChange={(e) => setRootCause(e.target.value)}
            placeholder="Why did this happen?"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        <label className="block">
          <span className="text-label font-medium text-ink">Corrective & Preventive Action (CAPA)</span>
          <input
            value={capaAction}
            onChange={(e) => setCapaAction(e.target.value)}
            placeholder="Required rectification steps before QC sign-off"
            className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-body"
          />
        </label>

        {error && <p className="text-label text-bad">{error}</p>}
      </div>
    </Sheet>
  )
}

export { ShieldAlert }
