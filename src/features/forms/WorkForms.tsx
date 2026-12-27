import { useState } from 'react'
import { ChoiceGroup, Field, Textarea } from '@/components/ui/controls'
import { useOrbit } from '@/store/useOrbitStore'
import { todayIST } from '@/data/clock'
import { useScope } from '@/utils/scope'
import type { ID, IssueCategory, MessageSource, Photo, Priority } from '@/types'
import type { FormProps } from './FormHost'
import { DueChips, FormSheet, offsetDate, PersonField, PhotoInput, useProjectFields, type Errors } from './fields'

const PRIORITIES: { value: Priority; label: string; tone?: 'urgent' }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Normal' },
  { value: 'high', label: 'Urgent' },
  { value: 'critical', label: 'Very urgent', tone: 'urgent' },
]

/** First line becomes the record title; the rest stays as description */
function splitText(text: string): { title: string; description: string } {
  const clean = text.trim()
  const firstLine = clean.split('\n')[0].trim()
  const title = firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}...` : firstLine
  return { title, description: clean }
}

export function TaskForm({ prefill, onClose, onDone }: FormProps) {
  const { user } = useScope()
  const createTask = useOrbit((s) => s.createTask)
  const pf = useProjectFields(prefill)
  const initialText = [(prefill.title as string) ?? '', (prefill.description as string) ?? ''].filter(Boolean).join('\n')
  const [text, setText] = useState(initialText)
  const [assigneeId, setAssigneeId] = useState<ID>((prefill.assigneeId as ID) ?? '')
  const [due, setDue] = useState(offsetDate(prefill.dueOffset))
  const [priority, setPriority] = useState<Priority>((prefill.priority as Priority) ?? 'medium')
  const [errors, setErrors] = useState<Errors<'text' | 'assignee' | 'due'>>({})
  const source = prefill.source as MessageSource | undefined

  const submit = () => {
    const e: typeof errors = {}
    if (!text.trim()) e.text = 'What needs to be done?'
    if (!assigneeId) e.assignee = 'Who will do it?'
    if (!due) e.due = 'When is it needed?'
    setErrors(e)
    if (Object.keys(e).length) return
    const { title, description } = splitText(text)
    const t = createTask({
      title, description: description === title ? '' : description, projectId: pf.projectId, towerId: pf.towerId, workPackageId: pf.workPackageId,
      assigneeId, due, priority, source, related: (prefill.related as never) ?? [],
    })
    const name = assigneeId === user.id ? 'you' : useOrbit.getState().db.users.find((u) => u.id === assigneeId)?.name
    onDone(`Task given to ${name}`, { kind: 'task', id: t.id })
  }

  return (
    <FormSheet title={source ? 'Make task from message' : 'New task'} onClose={onClose} onSubmit={submit} submitLabel="Save task">
      <Field label="What needs to be done?" required error={errors.text} hint="The first line is the task name.">
        {(id) => <Textarea id={id} rows={3} autoFocus={!text} value={text} onChange={(e) => setText(e.target.value)} placeholder="Example: Clean Floor 12 before the pour on Thursday" />}
      </Field>
      <PersonField label="Who will do it?" value={assigneeId} onChange={setAssigneeId} projectId={pf.projectId} preferredIds={prefill.suggestedPeople as ID[] | undefined} error={errors.assignee} />
      <Field label="When is it needed?" required error={errors.due}>
        {() => <DueChips value={due} onChange={setDue} />}
      </Field>
      <Field label="How urgent?">
        {() => <ChoiceGroup value={priority} onChange={setPriority} options={PRIORITIES} />}
      </Field>
      {pf.fields()}
    </FormSheet>
  )
}

const CATEGORIES: IssueCategory[] = ['Safety', 'Quality', 'Contractor', 'Design', 'Material', 'Money', 'Delay']
const DELAY_CAUSES: NonNullable<import('@/types').Issue['delayCause']>[] = ['Material', 'Labour', 'Weather', 'Design', 'Equipment', 'Approval', 'Contractor']
const AREAS = ['Basement', 'Podium', 'Floor 10', 'Floor 11', 'Floor 12', 'Floor 13', 'Façade', 'External']

export function IssueForm({ prefill, onClose, onDone }: FormProps) {
  const { user, allowed, db } = useScope()
  const createIssue = useOrbit((s) => s.createIssue)
  const pf = useProjectFields(prefill)
  const initialText = [(prefill.title as string) ?? '', (prefill.description as string) ?? ''].filter(Boolean).join('\n')
  const [text, setText] = useState(initialText)
  const [category, setCategory] = useState<IssueCategory>((prefill.category as IssueCategory) ?? 'Quality')
  const [delayCause, setDelayCause] = useState<NonNullable<import('@/types').Issue['delayCause']>>('Material')
  const [delayDays, setDelayDays] = useState<number>(2)
  const [unitId, setUnitId] = useState<ID>((prefill.unitId as ID) ?? '')
  const prefillLoc = (prefill.location as string) ?? ''
  const [area, setArea] = useState(AREAS.includes(prefillLoc) ? prefillLoc : prefillLoc ? '' : 'Floor 12')
  const [priority, setPriority] = useState<Priority>((prefill.priority as Priority) ?? 'medium')
  const [ownerId, setOwnerId] = useState<ID>((prefill.ownerId as ID) ?? user.id)
  const [due, setDue] = useState(offsetDate(prefill.dueOffset, 2))
  const [photos, setPhotos] = useState<Photo[]>([])
  const [errors, setErrors] = useState<Errors<'text' | 'owner'>>({})
  const source = prefill.source as MessageSource | undefined
  const projectUnits = db.units.filter((u) => u.projectId === pf.projectId).slice(0, 120)

  const submit = () => {
    const e: typeof errors = {}
    if (!text.trim()) e.text = 'What is wrong?'
    if (!ownerId) e.owner = 'Who will do it?'
    setErrors(e)
    if (Object.keys(e).length) return
    const { title, description } = splitText(text)
    const tower = allowed.projects.find((p) => p.id === pf.projectId)?.towers.find((t) => t.id === pf.towerId)
    const unit = projectUnits.find((u) => u.id === unitId)
    const location = [unit?.name, tower?.name, area || prefillLoc].filter(Boolean).join(', ') || tower?.name || 'Site'
    const i = createIssue({
      title, category, description, projectId: pf.projectId, towerId: pf.towerId, workPackageId: pf.workPackageId,
      unitId: unitId || undefined,
      location, priority, ownerId, due, attachments: photos, source,
      isDelayIssue: category === 'Delay',
      delayCause: category === 'Delay' ? delayCause : undefined,
      delayDays: category === 'Delay' ? Math.max(1, delayDays) : 0,
    })
    onDone(`${i.code} reported`, { kind: 'issue', id: i.id })
  }

  return (
    <FormSheet title={source ? 'Report problem from message' : 'Report a problem'} subtitle="A photo helps" onClose={onClose} onSubmit={submit} submitLabel="Report problem">
      <Field label="Add a photo">
        {() => <PhotoInput value={photos} onChange={setPhotos} />}
      </Field>
      <Field label="What's wrong?" required error={errors.text} hint="The first line is the problem name.">
        {(id) => <Textarea id={id} rows={3} autoFocus={!text} value={text} onChange={(e) => setText(e.target.value)} placeholder="Example: Holes in concrete at column C7" />}
      </Field>
      <Field label="What kind?">
        {() => <ChoiceGroup value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />}
      </Field>
      {category === 'Delay' && (
        <div className="grid gap-3 rounded-panel bg-canvas p-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-label font-medium text-ink">Delay cause</span>
            <select
              value={delayCause}
              onChange={(e) => setDelayCause(e.target.value as NonNullable<import('@/types').Issue['delayCause']>)}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label max-md:h-12"
            >
              {DELAY_CAUSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-label font-medium text-ink">Estimated delay (days)</span>
            <input
              type="number"
              min={1}
              max={180}
              value={delayDays}
              onChange={(e) => setDelayDays(Math.max(1, Number(e.target.value) || 1))}
              className="mt-1 h-10 w-full rounded-control border border-line-strong bg-surface px-3 font-code text-label max-md:h-12"
            />
          </label>
        </div>
      )}
      {projectUnits.length > 0 && (
        <Field label="Villa / Unit (optional)">
          {(id) => (
            <select
              id={id}
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="h-10 w-full rounded-control border border-line-strong bg-surface px-2.5 text-label max-md:h-12"
            >
              <option value="">General site area</option>
              {projectUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          )}
        </Field>
      )}
      <Field label="Where is this?">
        {() => <ChoiceGroup value={area} onChange={setArea} allowEmpty options={AREAS.map((a) => ({ value: a, label: a === 'Façade' ? 'Outer wall' : a }))} />}
      </Field>
      <Field label="How urgent?">
        {() => <ChoiceGroup value={priority} onChange={setPriority} options={PRIORITIES} />}
      </Field>
      <PersonField label="Who will fix it?" value={ownerId} onChange={setOwnerId} projectId={pf.projectId} error={errors.owner} />
      <Field label="Fix by when?">
        {() => <DueChips value={due} onChange={setDue} />}
      </Field>
      {pf.fields()}
    </FormSheet>
  )
}

export function RFIForm({ prefill, onClose, onDone }: FormProps) {
  const { db, allowed } = useScope()
  const createRFI = useOrbit((s) => s.createRFI)
  const pf = useProjectFields(prefill)
  const initialText = [(prefill.subject as string) ?? '', (prefill.question as string) ?? ''].filter(Boolean).join('\n')
  const [text, setText] = useState(initialText)
  const [drawingRef, setDrawingRef] = useState((prefill.drawingRef as string) ?? '')
  const [sentToId, setSentToId] = useState<ID>((prefill.sentToId as ID) ?? '')
  const [responseBy, setResponseBy] = useState(offsetDate(prefill.dueOffset, 4))
  const [priority, setPriority] = useState<Priority>((prefill.priority as Priority) ?? 'medium')
  const [errors, setErrors] = useState<Errors<'text' | 'sentTo' | 'responseBy'>>({})
  const source = prefill.source as MessageSource | undefined
  const consultants = db.users.filter((u) => u.role === 'consultant' && u.projectIds.includes(pf.projectId))
  const drawings = allowed.documents
    .filter((d) => d.projectId === pf.projectId && /drawing/i.test(d.category))
    .slice(0, 4)
    .map((d) => (d.revision ? `${d.name} ${d.revision}` : d.name))

  const submit = () => {
    const e: typeof errors = {}
    if (!text.trim()) e.text = 'What is your question?'
    if (!sentToId) e.sentTo = 'Who is it for?'
    if (!responseBy) e.responseBy = 'When is the answer needed?'
    else if (responseBy < todayIST()) e.responseBy = 'Pick today or a later day.'
    setErrors(e)
    if (Object.keys(e).length) return
    const { title: subject, description: question } = splitText(text)
    const r = createRFI({
      subject, question, projectId: pf.projectId, towerId: pf.towerId, workPackageId: pf.workPackageId,
      drawingRef: drawingRef || 'Not specified', sentToId, responseBy, priority, attachments: [], source,
    })
    onDone(`${r.code} sent to ${db.users.find((u) => u.id === sentToId)?.name}`, { kind: 'rfi', id: r.id })
  }

  return (
    <FormSheet title={source ? 'Make question from message' : 'New question'} onClose={onClose} onSubmit={submit} submitLabel="Send question">
      <Field label="What is your question?" required error={errors.text} hint="The first line is the title.">
        {(id) => <Textarea id={id} rows={4} autoFocus={!text} value={text} onChange={(e) => setText(e.target.value)} placeholder="Example: Pipe sleeve touches beam B12. Can we move it 150 mm?" />}
      </Field>
      <PersonField label="Who is it for?" value={sentToId} onChange={setSentToId} projectId={pf.projectId} users={consultants} error={errors.sentTo} />
      {drawings.length > 0 && (
        <Field label="Which drawing?">
          {() => (
            <ChoiceGroup
              value={drawingRef}
              onChange={setDrawingRef}
              allowEmpty
              options={drawings.map((d) => ({ value: d, label: d }))}
            />
          )}
        </Field>
      )}
      <Field label="When is the answer needed?" required error={errors.responseBy}>
        {() => <DueChips value={responseBy} onChange={setResponseBy} offsets={[1, 2, 3, 5, 7]} />}
      </Field>
      <Field label="How urgent?">
        {() => <ChoiceGroup value={priority} onChange={setPriority} options={PRIORITIES} />}
      </Field>
      {pf.fields()}
    </FormSheet>
  )
}
