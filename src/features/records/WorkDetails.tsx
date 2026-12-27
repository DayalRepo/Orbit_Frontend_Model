import { useState } from 'react'
import { Check, CheckCircle2, Circle, ClipboardList, Pencil, Trash2, Undo2 } from 'lucide-react'
import { Button, Input, InlineSelect, Textarea } from '@/components/ui/controls'
import { AttachmentGallery } from '@/components/media/AttachmentGallery'
import { useRecord } from '@/components/records/useRecord'
import { DueText, PriorityMark, PropertyRow, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { openForm, toast } from '@/store/ui'
import { cn, daysBetween, fmtDate, inr, inrFull } from '@/utils/format'
import { budgetText, moneyOf } from '@/utils/project'
import { can, canDecide, canEditIssue, canEditTask, canManageRFI, canReassignTask } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import { todayIST } from '@/data/clock'
import type { Approval, ApprovalType, FormKind, Issue, IssueStatus, RecordRef, TaskStatus } from '@/types'
import {
  Description, DetailSection, EscalationNote, Header, Person, PersonSelect, Properties, RecordFooter, WorkPackageProperty,
} from './common'

const TASK_TONE = { todo: 'neutral', in_progress: 'neutral', blocked: 'bad', done: 'ok' } as const
const TASK_LABEL: Record<TaskStatus, string> = { todo: 'Not started', in_progress: 'Going on', blocked: 'Work stopped', done: 'Done' }

const FORM_CTA: Partial<Record<FormKind, string>> = {
  material_request: 'Ask for material',
  dpr: 'Send daily report',
  delivery: 'Save delivery',
  progress: 'Add progress',
}

export function TaskDetail({ id }: { id: string }) {
  const { allowed, user } = useScope()
  const updateTask = useOrbit((s) => s.updateTask)
  const deleteTask = useOrbit((s) => s.deleteTask)
  const { close } = useRecord()
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const t = allowed.tasks.find((x) => x.id === id)!
  const project = allowed.projects.find((p) => p.id === t.projectId)
  const editable = canEditTask(user, t, project)
  const reassignable = canReassignTask(user, t, project)
  const ref: RecordRef = { kind: 'task', id }

  return (
    <>
      <Header
        title={t.title}
        status={
          <>
            <Status tone={TASK_TONE[t.status]}>{TASK_LABEL[t.status]}</Status>
            <PriorityMark priority={t.priority} withLabel />
            <DueText date={t.due} done={t.status === 'done'} />
          </>
        }
      >
        {t.status !== 'done' && t.formAction && FORM_CTA[t.formAction.form] && t.assigneeId === user.id && (
          <Button variant="primary" onClick={() => openForm({ kind: t.formAction!.form, prefill: t.formAction!.prefill, completesTaskId: t.id })}>
            {FORM_CTA[t.formAction.form]}
          </Button>
        )}
        {t.status !== 'done' && editable && !(t.formAction && t.assigneeId === user.id) && (
          <Button
            variant="primary"
            icon={<Check size={15} />}
            onClick={() => {
              updateTask(id, { status: 'done' })
              toast('Task done')
            }}
          >
            Mark done
          </Button>
        )}
        {t.status === 'done' && editable && (
          <Button icon={<Undo2 size={14} />} onClick={() => updateTask(id, { status: 'todo' })}>
            Reopen
          </Button>
        )}
        {editable && (
          <>
            <Button
              icon={<Pencil size={14} />}
              onClick={() => {
                setEditTitle(t.title)
                setEditDesc(t.description)
                setEditing(true)
              }}
            >
              Edit
            </Button>
            <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => setConfirmDel(true)}>
              Delete
            </Button>
          </>
        )}
      </Header>

      {t.status === 'blocked' && t.blockedReason && (
        <div className="mx-5 mb-4 rounded-control bg-bad-soft px-3 py-2.5">
          <p className="text-meta font-semibold text-bad">Why it stopped</p>
          <p className="mt-0.5 text-label text-ink">{t.blockedReason}</p>
        </div>
      )}
      {t.description && <Description>{t.description}</Description>}

      <Properties>
        <PropertyRow label="Given to">
          {reassignable ? (
            <PersonSelect value={t.assigneeId} projectId={t.projectId} onChange={(v) => { updateTask(id, { assigneeId: v }); toast('Task given to someone else') }} />
          ) : (
            <Person id={t.assigneeId} sub={false} />
          )}
        </PropertyRow>
        <PropertyRow label="Due date">
          {editable ? (
            <Input type="date" value={t.due} onChange={(e) => { if (e.target.value) { updateTask(id, { due: e.target.value }); toast('Due date updated') } }} className="!h-8 w-full max-w-44 px-2 text-label max-md:!h-10" aria-label="Due date" />
          ) : (
            fmtDate(t.due)
          )}
        </PropertyRow>
        <PropertyRow label="Status">
          <InlineSelect value={t.status} disabled={!editable} onChange={(e) => { updateTask(id, { status: e.target.value as TaskStatus }); toast('Status updated') }} aria-label="Status">
            {Object.entries(TASK_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </InlineSelect>
        </PropertyRow>
        <PropertyRow label="How urgent?">
          <InlineSelect value={t.priority} disabled={!editable} onChange={(e) => updateTask(id, { priority: e.target.value as typeof t.priority })} aria-label="How urgent">
            {(['critical', 'high', 'medium', 'low'] as const).map((p) => <option key={p} value={p}>{{ critical: 'Very urgent', high: 'Urgent', medium: 'Normal', low: 'Low' }[p]}</option>)}
          </InlineSelect>
        </PropertyRow>
        <PropertyRow label="Made by"><Person id={t.creatorId} /></PropertyRow>
        {t.workPackageId && <WorkPackageProperty id={t.workPackageId} />}
      </Properties>

      <div className="mx-5 mb-4">
        <AttachmentGallery projectId={t.projectId} entityKind="task" entityId={t.id} canEdit={editable} />
      </div>

      <RecordFooter refTo={ref} projectId={t.projectId} towerId={t.towerId} related={[...(t.blockedBy ?? []), ...t.related]} source={t.source} />

      {editing && (
        <Sheet
          title={`Edit ${t.code}`}
          onClose={() => setEditing(false)}
          footer={
            <>
              <Button onClick={() => setEditing(false)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  updateTask(id, { title: editTitle, description: editDesc })
                  toast('Task updated')
                  setEditing(false)
                }}
              >
                Save changes
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Title</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1 w-full" />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Description</span>
              <Textarea rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="mt-1 w-full" />
            </label>
          </div>
        </Sheet>
      )}

      {confirmDel && (
        <Sheet
          title={`Delete ${t.code}?`}
          onClose={() => setConfirmDel(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDel(false)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteTask(id)
                  toast(`Deleted ${t.code}`)
                  setConfirmDel(false)
                  close()
                }}
              >
                Delete task
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">This removes task <strong>{t.title}</strong> permanently from the active queue.</p>
        </Sheet>
      )}
    </>
  )
}

const ISSUE_LABEL: Record<IssueStatus, string> = { open: 'Open', in_progress: 'Going on', blocked: 'Work stopped', resolved: 'Fixed' }

export function IssueDetail({ id }: { id: string }) {
  const { allowed, user } = useScope()
  const setStatus = useOrbit((s) => s.setIssueStatus)
  const reassign = useOrbit((s) => s.reassignIssue)
  const setDue = useOrbit((s) => s.setIssueDue)
  const escalate = useOrbit((s) => s.escalateIssue)
  const editIssue = useOrbit((s) => s.editIssue)
  const deleteIssue = useOrbit((s) => s.deleteIssue)
  const createMaterialPass = useOrbit((s) => s.createMaterialPass)
  const { open, close } = useRecord()
  const [esc, setEsc] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editLocation, setEditLocation] = useState('')
  const [editDelayDays, setEditDelayDays] = useState(0)
  const [confirmDel, setConfirmDel] = useState(false)
  const i = allowed.issues.find((x) => x.id === id) as Issue
  const linkedPass = i.linkedPassId ? (allowed.materialPasses ?? []).find((p) => p.id === i.linkedPassId) : undefined
  const project = allowed.projects.find((p) => p.id === i.projectId)
  const editable = canEditIssue(user, i, project)
  const ref: RecordRef = { kind: 'issue', id }
  const days = daysBetween(i.createdAt.slice(0, 10), i.resolvedAt?.slice(0, 10) ?? todayIST())

  return (
    <>
      <Header
        title={i.title}
        status={
          <>
            <Status tone={i.status === 'blocked' ? 'bad' : i.status === 'resolved' ? 'ok' : 'neutral'}>{ISSUE_LABEL[i.status]}</Status>
            <PriorityMark priority={i.priority} withLabel />
            {i.status === 'resolved' ? <span className="text-meta text-ink-2">Fixed in {days} days</span> : <DueText date={i.due} />}
          </>
        }
      >
        {i.status !== 'resolved' && editable && (
          <Button variant="primary" icon={<Check size={15} />} onClick={() => { setStatus(id, 'resolved'); toast('Problem fixed') }}>
            Mark fixed
          </Button>
        )}
        {i.status !== 'resolved' && !i.escalated && can(user, 'issue.escalate') && user.role !== 'executive' && (
          <Button onClick={() => setEsc(true)}>Send to senior</Button>
        )}
        {i.status === 'resolved' && editable && <Button icon={<Undo2 size={14} />} onClick={() => setStatus(id, 'open')}>Reopen</Button>}
        {i.status !== 'resolved' && (i.isDelayIssue || i.category === 'Delay' || i.category === 'Material') && !i.linkedPassId && (
          <Button
            icon={<ClipboardList size={14} />}
            onClick={() => {
              const pass = createMaterialPass({
                projectId: i.projectId,
                unitId: i.unitId,
                passType: 'need_pass',
                title: `Urgent Need Pass for ${i.code}`,
                description: `Auto-linked to delay issue: ${i.title}`,
                urgency: 'critical',
                linkedDelayIssueId: i.id,
                items: [{ name: i.title.slice(0, 60), qty: 1, unit: 'lot' }],
                neededBy: i.due,
                takenByName: user.name,
              })
              toast(`Created ${pass.passCode} linked to ${i.code}`)
            }}
          >
            Raise Need Pass
          </Button>
        )}
        {editable && (
          <>
            <Button
              icon={<Pencil size={14} />}
              onClick={() => {
                setEditTitle(i.title)
                setEditDesc(i.description)
                setEditLocation(i.location)
                setEditDelayDays(i.delayDays ?? 0)
                setEditing(true)
              }}
            >
              Edit
            </Button>
            <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => setConfirmDel(true)}>
              Delete
            </Button>
          </>
        )}
      </Header>
      <EscalationNote esc={i.status === 'resolved' ? undefined : i.escalated} />
      <Description>{i.description}</Description>
      <Properties>
        <PropertyRow label="Who will fix it?">
          {editable ? <PersonSelect value={i.ownerId} projectId={i.projectId} onChange={(v) => { reassign(id, v); toast('Problem given to someone else') }} /> : <Person id={i.ownerId} sub={false} />}
        </PropertyRow>
        <PropertyRow label="Due date">
          {editable ? <Input type="date" value={i.due} onChange={(e) => e.target.value && setDue(id, e.target.value)} className="!h-8 w-full max-w-44 px-2 text-label max-md:!h-10" aria-label="Due date" /> : fmtDate(i.due)}
        </PropertyRow>
        <PropertyRow label="Where">{i.location}</PropertyRow>
        <PropertyRow label="Status">
          <InlineSelect value={i.status} disabled={!editable} onChange={(e) => { setStatus(id, e.target.value as IssueStatus); toast('Status updated') }} aria-label="Status">
            {Object.entries(ISSUE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </InlineSelect>
        </PropertyRow>
        <PropertyRow label="Kind">{i.category}</PropertyRow>
        {(i.isDelayIssue || i.delayCause || (i.delayDays ?? 0) > 0) && (
          <PropertyRow label="Delay impact">
            <span className="font-medium text-accent">
              {i.delayCause ?? 'Delay'}{i.delayDays ? ` · ${i.delayDays} ${i.delayDays === 1 ? 'day' : 'days'}` : ''}
            </span>
          </PropertyRow>
        )}
        {linkedPass && (
          <PropertyRow label="Linked Need Pass">
            <button
              type="button"
              onClick={() => open({ kind: 'material_pass', id: linkedPass.id })}
              className="font-code text-label font-medium text-tint hover:underline"
            >
              {linkedPass.passCode} · {linkedPass.status.replace('_', ' ')}
            </button>
          </PropertyRow>
        )}
        <PropertyRow label="Reported by"><Person id={i.creatorId} /></PropertyRow>
        {i.financialImpact && <PropertyRow label="Money lost">{inrFull(i.financialImpact)}</PropertyRow>}
        {i.workPackageId && <WorkPackageProperty id={i.workPackageId} />}
      </Properties>
      <div className="mx-5 mb-4">
        <AttachmentGallery projectId={i.projectId} entityKind="issue" entityId={i.id} canEdit={editable} />
      </div>
      <RecordFooter refTo={ref} projectId={i.projectId} towerId={i.towerId} related={i.related} source={i.source} />
      {editing && (
        <Sheet
          title={`Edit ${i.code}`}
          onClose={() => setEditing(false)}
          footer={
            <>
              <Button onClick={() => setEditing(false)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  editIssue(id, {
                    title: editTitle.trim() || i.title,
                    description: editDesc.trim(),
                    location: editLocation.trim(),
                    ...(i.isDelayIssue || i.category === 'Delay' ? { delayDays: Math.max(0, editDelayDays) } : {}),
                  })
                  toast('Problem updated')
                  setEditing(false)
                }}
              >
                Save changes
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Title</span>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1 w-full" />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Location</span>
              <Input value={editLocation} onChange={(e) => setEditLocation(e.target.value)} className="mt-1 w-full" />
            </label>
            {(i.isDelayIssue || i.category === 'Delay') && (
              <label className="block">
                <span className="text-label font-medium text-ink">Delay days</span>
                <Input type="number" min={0} value={editDelayDays} onChange={(e) => setEditDelayDays(Number(e.target.value) || 0)} className="mt-1 w-full font-code" />
              </label>
            )}
            <label className="block">
              <span className="text-label font-medium text-ink">Description</span>
              <Textarea rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="mt-1 w-full" />
            </label>
          </div>
        </Sheet>
      )}
      {confirmDel && (
        <Sheet
          title={`Delete ${i.code}?`}
          onClose={() => setConfirmDel(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDel(false)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteIssue(id)
                  toast(`Deleted ${i.code}`)
                  setConfirmDel(false)
                  close()
                }}
              >
                Delete problem
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">This removes problem <strong>{i.title}</strong> from active tracking.</p>
        </Sheet>
      )}
      {esc && (
        <NoteDialog
          title="Send problem to senior"
          subtitle={user.role === 'project_manager' ? 'Goes to Arvind Rao' : 'Goes to your project manager'}
          label="Why send to senior?"
          cta="Send"
          onClose={() => setEsc(false)}
          onSubmit={(note) => { escalate(id, note); setEsc(false); toast('Problem sent to senior', { ref }) }}
        />
      )}
    </>
  )
}

export function NoteDialog({
  title, subtitle, label, cta, onClose, onSubmit, optional, placeholder,
}: {
  title: string
  subtitle?: string
  label: string
  cta: string
  onClose: () => void
  onSubmit: (note: string) => void
  optional?: boolean
  placeholder?: string
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const submit = () => {
    if (!optional && !note.trim()) {
      setError('What is the reason?')
      return
    }
    onSubmit(note.trim())
  }
  return (
    <Sheet
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{cta}</Button>
        </>
      }
    >
      <label className="mb-1.5 block text-meta font-medium" htmlFor="note-dialog">{label}</label>
      <Textarea id="note-dialog" autoFocus value={note} placeholder={placeholder} onChange={(e) => { setNote(e.target.value); setError('') }} rows={4} />
      {error && <p className="mt-1 text-meta text-bad" role="alert">{error}</p>}
    </Sheet>
  )
}

export function RFIDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const respond = useOrbit((s) => s.respondRFI)
  const closeRFI = useOrbit((s) => s.closeRFI)
  const escalate = useOrbit((s) => s.escalateRFI)
  const remind = useOrbit((s) => s.remindRFI)
  const editRFI = useOrbit((s) => s.editRFI)
  const deleteRFI = useOrbit((s) => s.deleteRFI)
  const { close } = useRecord()
  const [dialog, setDialog] = useState<'respond' | 'escalate' | null>(null)
  const [editing, setEditing] = useState(false)
  const [editSubject, setEditSubject] = useState('')
  const [editQuestion, setEditQuestion] = useState('')
  const [editDrawingRef, setEditDrawingRef] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const r = allowed.rfis.find((x) => x.id === id)!
  const project = allowed.projects.find((p) => p.id === r.projectId)
  const manage = canManageRFI(user, project)
  const canEditOrDelete = manage || r.raisedById === user.id
  const ref: RecordRef = { kind: 'rfi', id }
  const consultant = db.users.find((u) => u.id === r.sentToId)
  const pendingDays = daysBetween(r.raisedOn, r.response?.at.slice(0, 10) ?? todayIST())
  const isExec = user.role === 'executive'

  return (
    <>
      <Header
        title={r.subject}
        status={
          <>
            <Status tone={r.status === 'open' ? (r.escalated ? 'accent' : 'neutral') : 'ok'}>
              {r.status === 'open' ? (r.escalated ? 'Sent to senior' : 'Waiting') : r.status === 'answered' ? 'Answered' : 'Closed'}
            </Status>
            <PriorityMark priority={r.priority} withLabel />
            {r.status === 'open' ? <DueText date={r.responseBy} /> : <span className="text-meta text-ink-2">Answered in {pendingDays} days</span>}
          </>
        }
      >
        {manage && r.status === 'open' && <Button variant="primary" onClick={() => setDialog('respond')}>Add answer</Button>}
        {manage && r.status === 'open' && (
          <Button onClick={() => { remind(id); toast(`Reminder sent to ${consultant?.name}`) }}>Send reminder</Button>
        )}
        {manage && r.status === 'open' && !r.escalated && <Button onClick={() => setDialog('escalate')}>Send to senior</Button>}
        {manage && r.status === 'answered' && <Button variant="primary" icon={<Check size={15} />} onClick={() => { closeRFI(id); toast(`${r.code} closed`) }}>Close question</Button>}
        {canEditOrDelete && (
          <>
            <Button
              icon={<Pencil size={14} />}
              onClick={() => {
                setEditSubject(r.subject)
                setEditQuestion(r.question)
                setEditDrawingRef(r.drawingRef)
                setEditing(true)
              }}
            >
              Edit
            </Button>
            <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => setConfirmDel(true)}>
              Delete
            </Button>
          </>
        )}
      </Header>
      <EscalationNote esc={r.status === 'open' ? r.escalated : undefined} />

      <Description>{r.question}</Description>

      {r.response && (
        <div className="mx-5 mb-4 rounded-control bg-ok-soft px-3 py-2.5">
          <p className="text-meta font-semibold text-ok">Answer from {consultant?.name}, {fmtDate(r.response.at)}</p>
          <p className="mt-1 text-body text-ink">{r.response.body}</p>
        </div>
      )}

      <Properties>
        <PropertyRow label="Waiting on"><Person id={r.sentToId} /></PropertyRow>
        <PropertyRow label="Answer needed by">{fmtDate(r.responseBy)}</PropertyRow>
        <PropertyRow label="Who will do it?"><Person id={r.ownerId} sub={false} /></PropertyRow>
        <PropertyRow label="Drawing">{r.drawingRef}</PropertyRow>
        <PropertyRow label="Asked by"><Person id={r.raisedById} /></PropertyRow>
        <PropertyRow label="Asked on">{fmtDate(r.raisedOn)}</PropertyRow>
        {r.workPackageId && <WorkPackageProperty id={r.workPackageId} />}
      </Properties>

      <div className="mx-5 mb-4">
        <AttachmentGallery projectId={r.projectId} entityKind="rfi" entityId={r.id} canEdit={canEditOrDelete} />
      </div>

      <RecordFooter refTo={ref} projectId={r.projectId} towerId={r.towerId} related={r.related} source={r.source} canAttach={manage} />

      {editing && (
        <Sheet
          title={`Edit ${r.code}`}
          onClose={() => setEditing(false)}
          footer={
            <>
              <Button onClick={() => setEditing(false)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  editRFI(id, {
                    subject: editSubject.trim() || r.subject,
                    question: editQuestion.trim() || r.question,
                    drawingRef: editDrawingRef.trim() || r.drawingRef,
                  })
                  toast('Question updated')
                  setEditing(false)
                }}
              >
                Save changes
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <label className="block">
              <span className="text-label font-medium text-ink">Subject</span>
              <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className="mt-1 w-full" />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Drawing reference</span>
              <Input value={editDrawingRef} onChange={(e) => setEditDrawingRef(e.target.value)} className="mt-1 w-full" />
            </label>
            <label className="block">
              <span className="text-label font-medium text-ink">Question</span>
              <Textarea rows={4} value={editQuestion} onChange={(e) => setEditQuestion(e.target.value)} className="mt-1 w-full" />
            </label>
          </div>
        </Sheet>
      )}

      {confirmDel && (
        <Sheet
          title={`Delete ${r.code}?`}
          onClose={() => setConfirmDel(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDel(false)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  deleteRFI(id)
                  toast(`Deleted ${r.code}`)
                  setConfirmDel(false)
                  close()
                }}
              >
                Delete question
              </Button>
            </>
          }
        >
          <p className="text-body text-ink-2">This removes <strong>{r.subject}</strong> permanently.</p>
        </Sheet>
      )}

      {dialog === 'respond' && (
        <NoteDialog
          title={`Add answer for ${r.code}`}
          subtitle={`Write the reply from ${consultant?.name}.`}
          label="Answer"
          cta="Save answer"
          placeholder="Example: Make a 100 mm raised edge. Run the waterproofing under the frame."
          onClose={() => setDialog(null)}
          onSubmit={(body) => { respond(id, body); setDialog(null); toast('Answer saved. Waiting work can start.') }}
        />
      )}
      {dialog === 'escalate' && (
        <NoteDialog
          title={`Send ${r.code} to senior`}
          subtitle={isExec ? `Goes to ${consultant?.name} and ${db.users.find((u) => u.id === r.ownerId)?.name}` : 'Goes to Arvind Rao'}
          label="Note"
          cta="Send"
          onClose={() => setDialog(null)}
          onSubmit={(note) => { escalate(id, note); setDialog(null); toast('Question sent to senior') }}
        />
      )}
    </>
  )
}

const APPROVAL_TYPE: Record<ApprovalType, string> = {
  purchase_order: 'Order',
  material_request: 'Material request',
  vendor_selection: 'Supplier choice',
  drawing_revision: 'New drawing',
  change_order: 'Extra work',
  pour_card: 'Pour card',
}

/** Each check is ticked on site, with who and when. The approval waits until all are done. */
function Checklist({ approval: a }: { approval: Approval }) {
  const { user, db, allowed } = useScope()
  const toggle = useOrbit((s) => s.toggleCheck)
  const project = allowed.projects.find((p) => p.id === a.projectId)
  const canTick = a.status === 'pending' && (canDecide(user, a) || a.requestedById === user.id || !!project?.siteManagerIds.includes(user.id))
  const done = a.checklist!.filter((c) => c.done).length
  return (
    <DetailSection title={`Checks before pour, ${done} of ${a.checklist!.length} done`}>
      <ul className="-mx-1 flex flex-col">
        {a.checklist!.map((c) => {
          const by = db.users.find((u) => u.id === c.byId)
          return (
            <li key={c.id}>
              <button
                disabled={!canTick}
                onClick={() => toggle(a.id, c.id)}
                className="flex w-full items-center gap-3 rounded-control px-1 py-2 text-left enabled:hover:bg-hover disabled:cursor-default"
                aria-pressed={c.done}
              >
                {c.done ? <CheckCircle2 size={20} className="shrink-0 text-ok" /> : <Circle size={20} strokeWidth={1.5} className="shrink-0 text-ink-3" />}
                <span className="min-w-0 flex-1">
                  <span className={cn('block text-label', c.done ? 'text-ink' : 'font-semibold text-ink')}>{c.label}</span>
                  {c.done && by && <span className="block text-meta text-ink-2">{by.name}{c.at ? `, ${fmtDate(c.at)}` : ''}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </DetailSection>
  )
}

/** What saying yes does to the project budget, and how the price compares */
function MoneyCheck({ approval: a }: { approval: Approval }) {
  const { allowed } = useScope()
  const project = allowed.projects.find((p) => p.id === a.projectId)
  const m = project ? moneyOf(project) : undefined
  if (!m || a.amount === undefined || a.status !== 'pending') return null
  const extra = a.type === 'change_order'
  const freeAfter = m.free - a.amount
  const likelyAfter = { ...m, overBy: m.overBy + (extra ? a.amount : 0) }
  const pc = a.priceCheck
  const diff = pc ? Math.round(((pc.rate - pc.lastRate) / pc.lastRate) * 100) : 0
  return (
    <DetailSection title="Money check">
      <dl className="flex flex-col gap-1.5 text-label">
        <div className="flex justify-between gap-3"><dt className="text-ink-2">{project!.shortName} budget not yet given</dt><dd className="tnum">{inr(m.free)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-ink-2">After this</dt><dd className={cn('font-semibold tnum', freeAfter < 0 ? 'text-bad' : 'text-ink')}>{freeAfter < 0 ? `${inr(-freeAfter)} short` : inr(freeAfter)}</dd></div>
        {extra && <div className="flex justify-between gap-3"><dt className="text-ink-2">Likely final cost after this</dt><dd className="font-semibold tnum">{inr(m.likelyCost + a.amount)}</dd></div>}
      </dl>
      <p className={cn('mt-2 text-meta font-semibold', likelyAfter.overBy > 1_00_000 || freeAfter < 0 ? 'text-bad' : 'text-ok')}>
        {freeAfter < 0 ? 'This goes past the budget.' : extra ? `Project would be ${budgetText(likelyAfter).toLowerCase()}.` : 'Fits in the budget.'}
      </p>
      {pc && (
        <p className="mt-2 text-label text-ink-2">
          Last time we paid {inrFull(pc.lastRate)} per {pc.unit}. This is{' '}
          <span className={cn('font-semibold', diff > 0 ? 'text-warn' : 'text-ok')}>{diff === 0 ? 'the same' : `${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'}`}</span>.{' '}
          {pc.quotes} {pc.quotes === 1 ? 'price' : 'prices'} compared.
        </p>
      )}
    </DetailSection>
  )
}

export function ApprovalDetail({ id }: { id: string }) {
  const { allowed, user, db } = useScope()
  const decide = useOrbit((s) => s.decideApproval)
  const [dialog, setDialog] = useState<'approve' | 'rejected' | 'changes_requested' | null>(null)
  const a = allowed.approvals.find((x) => x.id === id)!
  const ref: RecordRef = { kind: 'approval', id }
  const allowedToDecide = canDecide(user, a)
  const approver = db.users.find((u) => u.id === a.approverId)
  const isOverride = allowedToDecide && a.approverId !== user.id
  const checksLeft = a.checklist?.filter((c) => !c.done).length ?? 0

  return (
    <>
      <Header
        title={a.title}
        status={
          <>
            <Status tone={a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : a.status === 'changes_requested' ? 'warn' : 'neutral'}>
              {a.status === 'pending' ? 'Waiting' : a.status === 'approved' ? 'Approved' : a.status === 'rejected' ? 'Not approved' : 'Changes needed'}
            </Status>
            <PriorityMark priority={a.priority} withLabel />
            {a.status === 'pending' && <DueText date={a.due} />}
          </>
        }
      >
        {allowedToDecide && (
          <>
            <Button variant="primary" icon={<Check size={15} />} disabled={checksLeft > 0} onClick={() => setDialog('approve')}>Approve</Button>
            <Button onClick={() => setDialog('changes_requested')}>Ask for changes</Button>
            <Button onClick={() => setDialog('rejected')}>Do not approve</Button>
          </>
        )}
      </Header>
      {a.amount !== undefined && (
        <p className="px-5 pb-2 text-display font-semibold tnum tracking-[-0.02em]">{inr(a.amount)}</p>
      )}
      <Description>{a.summary}</Description>
      {allowedToDecide && checksLeft > 0 && <p className="-mt-2 px-5 pb-3 text-meta font-semibold text-warn">{checksLeft} {checksLeft === 1 ? 'check is' : 'checks are'} not done. You can approve once all are done.</p>}
      {isOverride && <p className="-mt-2 px-5 pb-3 text-meta text-ink-2">Meant for {approver?.name}. Your choice here is saved for them.</p>}
      {!allowedToDecide && a.status === 'pending' && <p className="-mt-2 px-5 pb-3 text-meta text-ink-2">Waiting for {approver?.name}. You cannot decide this.</p>}

      {a.decisionNote && (
        <div className="mx-5 mb-4 rounded-control border border-line bg-canvas px-3 py-2.5">
          <p className="text-meta text-ink-2">{db.users.find((u) => u.id === a.decidedById)?.name}, {fmtDate(a.decidedAt)}</p>
          <p className="mt-1 text-label">{a.decisionNote}</p>
        </div>
      )}

      {a.checklist && <Checklist approval={a} />}
      <MoneyCheck approval={a} />

      <Properties>
        <PropertyRow label="Asked by"><Person id={a.requestedById} /></PropertyRow>
        <PropertyRow label={a.status === 'pending' ? 'Who decides' : a.status === 'approved' ? 'Approved by' : 'Decided by'}><Person id={a.decidedById ?? a.approverId} /></PropertyRow>
        <PropertyRow label="Due date">{fmtDate(a.due)}</PropertyRow>
        <PropertyRow label="Type">{APPROVAL_TYPE[a.type]}</PropertyRow>
        {a.details.map((d) => <PropertyRow key={d.label} label={d.label}>{d.value}</PropertyRow>)}
        {a.workPackageId && <WorkPackageProperty id={a.workPackageId} />}
      </Properties>

      <RecordFooter refTo={ref} projectId={a.projectId} towerId={a.towerId} related={[...(a.subject ? [a.subject] : []), ...a.related]} />

      {dialog === 'approve' && (
        <NoteDialog title="Approve" subtitle={a.title} label="Note (if you want)" cta="Approve" optional onClose={() => setDialog(null)}
          onSubmit={(n) => { decide(id, 'approved', n); setDialog(null); toast('Approved', { ref }) }} />
      )}
      {dialog === 'changes_requested' && (
        <NoteDialog title="Ask for changes" subtitle={a.title} label="What needs to change?" cta="Send back" onClose={() => setDialog(null)}
          onSubmit={(n) => { decide(id, 'changes_requested', n); setDialog(null); toast('Changes asked for') }} />
      )}
      {dialog === 'rejected' && (
        <NoteDialog title="Do not approve" subtitle={a.title} label="Why?" cta="Do not approve" onClose={() => setDialog(null)}
          onSubmit={(n) => { decide(id, 'rejected', n); setDialog(null); toast('Not approved') }} />
      )}
    </>
  )
}

