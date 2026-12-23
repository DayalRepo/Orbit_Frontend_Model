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
const AREAS = ['Basement', 'Podium', 'Floor 10', 'Floor 11', 'Floor 12', 'Floor 13', 'Façade', 'External']

export function IssueForm({ prefill, onClose, onDone }: FormProps) {
  const { user, allowed } = useScope()
  const createIssue = useOrbit((s) => s.createIssue)
  const pf = useProjectFields(prefill)
  const initialText = [(prefill.title as string) ?? '', (prefill.description as string) ?? ''].filter(Boolean).join('\n')
  const [text, setText] = useState(initialText)
  const [category, setCategory] = useState<IssueCategory>((prefill.category as IssueCategory) ?? 'Quality')
  const prefillLoc = (prefill.location as string) ?? ''
  const [area, setArea] = useState(AREAS.includes(prefillLoc) ? prefillLoc : prefillLoc ? '' : 'Floor 12')
  const [priority, setPriority] = useState<Priority>((prefill.priority as Priority) ?? 'medium')
  const [ownerId, setOwnerId] = useState<ID>((prefill.ownerId as ID) ?? user.id)
  const [due, setDue] = useState(offsetDate(prefill.dueOffset, 2))
  const [photos, setPhotos] = useState<Photo[]>([])
  const [errors, setErrors] = useState<Errors<'text' | 'owner'>>({})
  const source = prefill.source as MessageSource | undefined

  const submit = () => {
    const e: typeof errors = {}
    if (!text.trim()) e.text = 'What is wrong?'
    if (!ownerId) e.owner = 'Who will do it?'
    setErrors(e)
    if (Object.keys(e).length) return
    const { title, description } = splitText(text)
    const tower = allowed.projects.find((p) => p.id === pf.projectId)?.towers.find((t) => t.id === pf.towerId)
    const location = [tower?.name, area || prefillLoc].filter(Boolean).join(', ') || tower?.name || 'Site'
    const i = createIssue({
      title, category, description, projectId: pf.projectId, towerId: pf.towerId, workPackageId: pf.workPackageId,
      location, priority, ownerId, due, attachments: photos, source,
      isDelayIssue: category === 'Delay',
      delayCause: category === 'Delay' ? 'Material' : undefined,
      delayDays: category === 'Delay' ? 1 : 0,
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
