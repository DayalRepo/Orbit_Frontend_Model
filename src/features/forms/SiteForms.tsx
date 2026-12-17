import { useState } from 'react'
import { Button, ChoiceGroup, Field, MultiChoiceGroup, Stepper, Textarea } from '@/components/ui/controls'
import { useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { todayIST } from '@/data/clock'
import { useScope } from '@/utils/scope'
import type { DailyProgressReport, ID, Photo } from '@/types'
import type { FormProps } from './FormHost'
import { FormSheet, PhotoInput, useProjectFields, type Errors } from './fields'

const LOCATIONS = ['Basement', 'Podium', 'Floor 10', 'Floor 11', 'Floor 12', 'Floor 13', 'External']
const SAFETY = ['No accidents', 'Safety talk done', 'Safety gear checked', 'Near accident']

function latestWorkforce(updates: { type: string; towerId?: ID; projectId: ID; total?: number; at: string }[], projectId: ID, towerId?: ID) {
  return updates
    .filter((u) => u.type === 'workforce' && u.projectId === projectId && (!towerId || u.towerId === towerId))
    .sort((a, b) => b.at.localeCompare(a.at))[0]?.total
}

/** One report for the whole day: work done, workers by contractor, progress, problems, safety and photos */
export function DPRForm({ prefill, onClose, onDone }: FormProps) {
  const { allowed, db } = useScope()
  const saveDPR = useOrbit((s) => s.saveDPR)
  const submitDPR = useOrbit((s) => s.submitDPR)
  const draft = allowed.dprs.find((d) => d.id === prefill.draftId) as DailyProgressReport | undefined
  const pf = useProjectFields(draft ? { projectId: draft.projectId, towerId: draft.towerId } : prefill)

  const prefLoc = draft?.location ?? (prefill.location as string) ?? 'Floor 12'
  const [location, setLocation] = useState(LOCATIONS.includes(prefLoc) ? prefLoc : 'Floor 12')
  const [workCompleted, setWork] = useState(draft ? [draft.workCompleted, draft.quantities].filter(Boolean).join('\n') : '')

  // Work types and contractors on this tower
  const packages = allowed.workPackages.filter((w) => w.projectId === pf.projectId && (!pf.towerId || w.towerIds.includes(pf.towerId)) && w.status !== 'not_started' && w.progress < 100)
  const contractorIds = Array.from(new Set(packages.map((w) => w.contractorId)))
  const [crews, setCrews] = useState<Record<ID, number>>(() => {
    if (draft?.crews) return Object.fromEntries(draft.crews.map((c) => [c.contractorId, c.count]))
    // First guess: today's attendance, split the way crews are usually spread
    const known = latestWorkforce(allowed.siteUpdates, pf.projectId, pf.towerId) ?? 120
    const weight = (id: ID) => packages.filter((w) => w.contractorId === id).reduce((n, w) => n + w.workforce, 0)
    const total = contractorIds.reduce((n, id) => n + weight(id), 0) || 1
    return Object.fromEntries(contractorIds.map((id) => [id, Math.round((weight(id) / total) * known)]))
  })
  const workforce = Object.values(crews).reduce((n, c) => n + c, 0)
  const [progress, setProgress] = useState<Record<ID, number>>(() => {
    const base = Object.fromEntries(packages.map((w) => [w.id, w.progress]))
    draft?.progressUpdates?.forEach((u) => { base[u.workPackageId] = u.to })
    return base
  })

  // Open blockers are offered as chips so the site engineer only confirms them
  const suggested = Array.from(
    new Set(allowed.tasks.filter((t) => t.projectId === pf.projectId && t.status === 'blocked' && (!pf.towerId || t.towerId === pf.towerId)).map((t) => t.blockedReason).filter((x): x is string => Boolean(x))),
  )
  const [blockers, setBlockers] = useState<string[]>(draft?.blockers && draft.blockers !== 'None.' ? suggested.filter((s) => draft.blockers.includes(s)) : suggested)
  const [safety, setSafety] = useState<string[]>(draft?.safety && draft.safety !== 'No safety notes.' ? SAFETY.filter((s) => draft.safety.includes(s)) : ['No accidents'])
  const [photos, setPhotos] = useState<Photo[]>(draft?.photos ?? [])
  const [errors, setErrors] = useState<Errors<'work' | 'workforce'>>({})

  const payload = () => ({
    projectId: pf.projectId, towerId: pf.towerId, location, date: draft?.date ?? todayIST(), workCompleted: workCompleted.trim(),
    quantities: '', workforce, equipment: draft?.equipment ?? '', blockers: blockers.length ? blockers.join('. ') : 'None.',
    safety: safety.length ? safety.join('. ') : 'No safety notes.', photos,
    crews: contractorIds.filter((id) => crews[id] > 0).map((id) => ({ contractorId: id, count: crews[id] })),
    progressUpdates: packages.filter((w) => progress[w.id] !== w.progress).map((w) => ({ workPackageId: w.id, from: w.progress, to: progress[w.id] })),
  })

  const submit = () => {
    const e: typeof errors = {}
    if (!workCompleted.trim()) e.work = 'What work was done today?'
    if (!(workforce > 0)) e.workforce = 'How many workers came?'
    setErrors(e)
    if (Object.keys(e).length) return
    const d = submitDPR(payload(), draft?.id)
    onDone(`${d.code} sent to your project manager`, { kind: 'dpr', id: d.id })
  }

  const row = 'flex items-center justify-between gap-3 border-b border-line py-1.5 last:border-b-0'

  return (
    <FormSheet
      title="Daily report"
      subtitle="Tell us about today"
      onClose={onClose}
      onSubmit={submit}
      submitLabel="Send report"
      secondary={
        <Button
          onClick={() => {
            const d = saveDPR(payload(), draft?.id)
            toast(`${d.code} saved, not sent yet`)
            onClose()
          }}
        >
          Save for later
        </Button>
      }
    >
      <Field label="Where was the work?">
        {() => <ChoiceGroup value={location} onChange={setLocation} options={LOCATIONS.map((l) => ({ value: l, label: l }))} />}
      </Field>
      <Field label="What work was done?" required error={errors.work} hint="Add how much, like concrete or steel.">
        {(id) => <Textarea id={id} rows={3} autoFocus={!workCompleted} value={workCompleted} onChange={(e) => setWork(e.target.value)} placeholder="Example: Floor 12 slab shuttering done. Concrete 42 cubic m poured." />}
      </Field>
      <Field label={`Workers today: ${workforce}`} required error={errors.workforce} hint="Count by contractor. Their bills use this.">
        {() => (
          <div className="flex flex-col">
            {contractorIds.map((id) => (
              <div key={id} className={row}>
                <span className="min-w-0 truncate text-body">{db.orgs.find((o) => o.id === id)?.name}</span>
                <Stepper value={crews[id] ?? 0} onChange={(v) => setCrews((c) => ({ ...c, [id]: v }))} step={(crews[id] ?? 0) >= 20 ? 5 : 1} min={0} max={999} className="!h-10 shrink-0" />
              </div>
            ))}
          </div>
        )}
      </Field>
      {packages.length > 0 && (
        <Field label="How much is done?" hint="Change only the work that moved today.">
          {() => (
            <div className="flex flex-col">
              {packages.map((w) => (
                <div key={w.id} className={row}>
                  <span className="min-w-0">
                    <span className={`block truncate text-body ${progress[w.id] !== w.progress ? 'font-semibold text-tint' : ''}`}>{w.name}</span>
                    {progress[w.id] !== w.progress && <span className="block text-meta text-ink-2">Was {w.progress}%</span>}
                  </span>
                  <Stepper value={progress[w.id]} onChange={(v) => setProgress((p) => ({ ...p, [w.id]: v }))} min={w.progress} max={100} unit="%" className="!h-10 shrink-0" />
                </div>
              ))}
            </div>
          )}
        </Field>
      )}
      {suggested.length > 0 && (
        <Field label="What stopped work?" hint="From stopped work. Remove what is now fixed.">
          {() => <MultiChoiceGroup values={blockers} onChange={setBlockers} options={suggested.map((x) => ({ value: x, label: x }))} />}
        </Field>
      )}
      <Field label="Safety today">
        {() => <MultiChoiceGroup values={safety} onChange={setSafety} options={SAFETY.map((x) => ({ value: x, label: x }))} />}
      </Field>
      <Field label="Add photos">
        {() => <PhotoInput value={photos} onChange={setPhotos} />}
      </Field>
    </FormSheet>
  )
}

export function ProgressForm({ prefill, onClose, onDone }: FormProps) {
  const { allowed, user } = useScope()
  const logProgress = useOrbit((s) => s.logProgress)
  const projectId = (prefill.projectId as ID) ?? allowed.projects[0]?.id
  const packages = allowed.workPackages.filter((w) => w.projectId === projectId)
  const [wpId, setWpId] = useState<ID>((prefill.workPackageId as ID) ?? packages[0]?.id ?? '')
  const wp = packages.find((w) => w.id === wpId)
  const [progress, setProgress] = useState(wp?.progress ?? 0)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const submit = () => {
    if (!note.trim()) {
      setError('What work moved ahead?')
      return
    }
    const u = logProgress({ projectId, towerId: (prefill.towerId as ID) ?? user.towerIds?.[0], workPackageId: wpId, progress, note: note.trim() })
    onDone(`${wp?.name} progress saved at ${progress}%`, { kind: 'site_update', id: u.id })
  }

  return (
    <FormSheet title="Add progress" onClose={onClose} onSubmit={submit} submitLabel="Save">
      <Field label="Which work type?">
        {() => (
          <ChoiceGroup
            value={wpId}
            onChange={(v) => {
              setWpId(v)
              setProgress(packages.find((w) => w.id === v)?.progress ?? 0)
            }}
            options={packages.map((w) => ({ value: w.id, label: w.name, meta: `${w.progress}%` }))}
          />
        )}
      </Field>
      <div>
        <div className="mb-1.5 flex justify-between">
          <label htmlFor="progress" className="text-label font-semibold">How much is done?</label>
          <span className="text-label font-semibold tnum text-tint">{progress}%</span>
        </div>
        <input id="progress" type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} className="h-8 w-full accent-tint" />
      </div>
      <Field label="What work moved ahead?" required error={error}>
        {(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => { setNote(e.target.value); setError('') }} placeholder="Example: Floor 12 shuttering complete" />}
      </Field>
    </FormSheet>
  )
}

export function ReassignWorkersForm({ prefill, onClose, onDone }: FormProps) {
  const { allowed, db } = useScope()
  const reassign = useOrbit((s) => s.reassignWorkers)
  const to = allowed.workPackages.find((w) => w.id === prefill.toWorkPackageId)
  const options = allowed.workPackages.filter((w) => w.projectId === to?.projectId && w.id !== to?.id && w.workforce > 0)
  const [fromId, setFromId] = useState<ID>((prefill.fromWorkPackageId as ID) ?? options[0]?.id ?? '')
  const [workers, setWorkers] = useState(Number(prefill.workers ?? 10))
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const from = options.find((w) => w.id === fromId)

  if (!to) return null
  const project = db.projects.find((p) => p.id === to.projectId)

  const submit = () => {
    if (!(workers > 0)) {
      setError('How many workers?')
      return
    }
    if (from && workers > from.workforce) {
      setError(`${from.name} has only ${from.workforce} workers.`)
      return
    }
    reassign({ fromId, toId: to.id, workers, note: note.trim() })
    onDone(`${workers} workers moved to ${to.name}`, { kind: 'work_package', id: to.id })
  }

  return (
    <FormSheet title={`Move workers to ${to.name}`} subtitle={`${project?.name}. Now ${to.workforce} on ${to.name}.`} onClose={onClose} onSubmit={submit} submitLabel="Move">
      <Field label="Move from where?">
        {() => <ChoiceGroup value={fromId} onChange={setFromId} options={options.map((w) => ({ value: w.id, label: w.name, meta: `${w.workforce} workers` }))} />}
      </Field>
      <Field label="How many workers?" error={error} hint={to.slipSource ? `${to.slipSource.workers} will save the ${to.forecastSlipDays} days of delay` : undefined}>
        {() => <Stepper value={workers} onChange={(v) => { setWorkers(v); setError('') }} step={1} min={0} max={from?.workforce ?? 999} unit="workers" />}
      </Field>
      <Field label="Note">
        {(id) => <Textarea id={id} rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Example: From Monday's shift" />}
      </Field>
    </FormSheet>
  )
}
