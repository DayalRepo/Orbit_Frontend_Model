import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { Camera, Check, FileDown, Minus, PenLine, Plus, Trash2, X } from 'lucide-react'
import { MARK_HEX, MarkBadge, MarkLayer, PhotoMarkup, photoSrc, useAspect } from '@/components/photos/marks'
import { Button, Field, Input, Segmented, Textarea } from '@/components/ui/controls'
import { Avatar, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { PhotoInput } from '@/features/forms/fields'
import { act, markPhoto, addObservation, askReinspection, canApprove, decideInspection, fixByFor, markFixed, reassignInspection, removeObservation, requestInspection, setCheck, surveyMarked, verifyObservation } from '@/store/build'
import { toast } from '@/store/ui'
import { todayIST } from '@/data/clock'
import { cn, fmtDate, fmtTime } from '@/utils/format'
import { can } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import type { CheckResult, Inspection, InspectionKind, Observation, Photo } from '@/types'
import { KIND_LABEL, waitText } from './model'
import { printInspection } from './report'

/** A photo filling the screen with its marks and their comments. Tap outside or Esc to close. */
export function PhotoViewer({ photo, onClose, onMark }: { photo: Photo; onClose: () => void; onMark?: () => void }) {
  const src = photoSrc(photo)
  const aspect = useAspect(src)
  const marks = photo.marks ?? []
  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={photo.name} onClick={onClose} data-tour="photo-viewer" className="fixed inset-0 z-[80] flex animate-fade flex-col items-center justify-center gap-3 overflow-y-auto bg-black/85 p-4">
      <div className="relative shrink-0" onClick={(e) => e.stopPropagation()} style={{ aspectRatio: `1 / ${aspect}`, width: `min(100%, calc((${marks.length ? 70 : 82}dvh) / ${aspect}))` }}>
        <img src={src} alt={photo.name} className="size-full rounded-[10px] object-cover shadow-float" />
        <MarkLayer marks={marks} aspect={aspect} />
      </div>
      <div className="flex w-full max-w-xl flex-col items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <p className="text-label font-medium text-white/85">{photo.name.replace(/\.jpg$/, '')}</p>
          {onMark && <Button data-tour="photo-markup" size="sm" icon={<PenLine size={13} />} onClick={onMark} className="!bg-white/15 !text-white !shadow-none hover:!bg-white/25">{marks.length ? 'Edit marks' : 'Mark up'}</Button>}
        </div>
        {marks.some((m) => m.comment) && (
          <ol className="flex w-full flex-col gap-1.5 rounded-[10px] bg-white/10 p-3 text-label text-white">
            {marks.map((m, i) => m.comment && (
              <li key={m.id} className="flex gap-2"><span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-micro font-semibold" style={{ background: MARK_HEX[m.colour], color: m.colour === 'yellow' ? '#1b1a18' : '#fff' }}>{i + 1}</span><span className="min-w-0">{m.comment}</span></li>
            ))}
          </ol>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** Thumbnails that open full size. Anyone can mark up a saved photo; the marks are kept on the record. */
export function PhotoStrip({ photos, size = 80, markable = true }: { photos: Photo[]; size?: number; markable?: boolean }) {
  const { db, user } = useScope()
  const [openId, setOpenId] = useState<string | null>(null)
  const [marking, setMarking] = useState(false)
  if (!photos.length) return null
  // Read the photo from the store each render so new marks show straight away
  const find = (id: string) => photos.find((p) => p.id === id)
  const open = openId ? find(openId) : undefined
  const canMark = markable && !!open && !!findStored(db, open.id)
  return (
    <div className="no-scrollbar flex gap-2 overflow-x-auto">
      {photos.map((p) =>
        p.thumb ? (
          <button key={p.id} type="button" data-tour="photo" onClick={() => setOpenId(p.id)} className="relative shrink-0 overflow-hidden rounded-control transition-transform active:scale-[0.98]" style={{ width: size, height: size }} aria-label={`Open photo ${p.name}${p.marks?.length ? `, ${p.marks.length} marks` : ''}`}>
            <img src={p.thumb} alt={p.name} loading="lazy" className="size-full object-cover" />
            <MarkBadge n={p.marks?.length ?? 0} />
          </button>
        ) : (
          <div key={p.id} title={p.name} className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-control bg-subtle px-1 text-center text-micro text-ink-3" style={{ width: size, height: size }}>
            <Camera size={16} strokeWidth={1.6} />
            <span className="line-clamp-2">{p.name.replace(/\.jpg$/, '')}</span>
          </div>
        ),
      )}
      {open && !marking && <PhotoViewer photo={open} onClose={() => setOpenId(null)} onMark={canMark ? () => setMarking(true) : undefined} />}
      {open && marking && (
        <PhotoMarkup photo={open} me={user.id} onClose={() => setMarking(false)} onSave={(marks) => { act((db, me) => markPhoto(db, me, open.id, marks)); toast(marks.length ? `${marks.length} ${marks.length === 1 ? 'mark' : 'marks'} saved on the photo` : 'Marks removed') }} />
      )}
    </div>
  )
}

/** Whether a photo is saved on a record (rather than a draft in a form) */
function findStored(db: ReturnType<typeof useScope>['db'], id: string) {
  return db.inspections.some((i) => i.photos.some((p) => p.id === id) || i.observations.some((o) => o.photo?.id === id || o.fixedPhoto?.id === id))
    || db.unitStages.some((u) => u.photos.some((p) => p.id === id))
    || db.dprs.some((d) => d.photos.some((p) => p.id === id))
}

const STATUS: Record<Inspection['status'], { label: string; tone: 'warn' | 'bad' | 'ok' }> = {
  requested: { label: 'Waiting for QC', tone: 'warn' },
  rework: { label: 'Sent back for rework', tone: 'bad' },
  approved: { label: 'Approved', tone: 'ok' },
}

function ObservationTag({ o }: { o: Observation }) {
  return o.severity === 'major' ? (
    <span className="rounded-[5px] bg-bad-soft px-1.5 py-px text-micro font-semibold text-bad">Major · {o.ncrCode}</span>
  ) : (
    <span className="rounded-[5px] bg-warn-soft px-1.5 py-px text-micro font-semibold text-warn">Minor</span>
  )
}

/** QC writing up a fault: what, how bad, fix by when, and a photo */
function AddFault({ inspection, initial, onDone }: { inspection: Inspection; initial: string; onDone: () => void }) {
  const [text, setText] = useState(initial)
  const [severity, setSeverity] = useState<Observation['severity']>('minor')
  const [fixBy, setFixBy] = useState(fixByFor('minor'))
  const [photos, setPhotos] = useState<Photo[]>([])
  const [error, setError] = useState('')
  return (
    <div data-tour="insp-fault-form" className="flex flex-col gap-3 rounded-panel bg-canvas p-3 shadow-[inset_0_0_0_1px_var(--color-line)]">
      <Field label="Fault" required error={error}>
        {(id) => <Textarea id={id} rows={2} value={text} autoFocus onChange={(e) => { setText(e.target.value); setError('') }} placeholder="e.g. Honeycombing at beam B4 bottom" />}
      </Field>
      <Segmented
        value={severity}
        onChange={(v) => { setSeverity(v); setFixBy(fixByFor(v)) }}
        options={[{ value: 'minor', label: 'Minor, fix in 2 days' }, { value: 'major', label: 'Major, raise NCR' }]}
      />
      <Field label="Fix by">
        {(id) => <Input id={id} type="date" min={todayIST()} value={fixBy} onChange={(e) => setFixBy(e.target.value)} className="max-w-[200px]" />}
      </Field>
      <Field label="Photo">{() => <PhotoInput value={photos} onChange={(v) => setPhotos(v.slice(-1))} />}</Field>
      <div className="flex justify-end gap-2">
        <Button data-tour="fault-cancel" size="sm" onClick={onDone}>Cancel</Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            if (!text.trim()) return setError('Say what is wrong.')
            act((db, me) => addObservation(db, me, inspection.id, { text: text.trim(), severity, fixBy, photo: photos[0] }))
            onDone()
          }}
        >
          Add fault
        </Button>
      </div>
    </div>
  )
}

/** Site engineer: what was done about a fault */
function FixFault({ inspection, o, onDone }: { inspection: Inspection; o: Observation; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-panel bg-canvas p-3 shadow-[inset_0_0_0_1px_var(--color-line)]">
      <Field label="What was done">{(id) => <Textarea id={id} rows={2} value={note} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="e.g. Hacked and re-plastered, cured 2 days" />}</Field>
      <Field label="Photo after the fix">{() => <PhotoInput value={photos} onChange={(v) => setPhotos(v.slice(-1))} />}</Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" onClick={onDone}>Cancel</Button>
        <Button size="sm" variant="primary" onClick={() => { act((db, me) => markFixed(db, me, inspection.id, o.id, note.trim(), photos[0])); onDone() }}>Mark fixed</Button>
      </div>
    </div>
  )
}

function CheckToggle({ value, onChange, disabled }: { value?: CheckResult; onChange: (v: CheckResult | undefined) => void; disabled: boolean }) {
  const opts: { v: CheckResult; label: string; icon: React.ReactNode; on: string }[] = [
    { v: 'ok', label: 'OK', icon: <Check size={14} strokeWidth={2.4} />, on: 'bg-ok text-on-tint' },
    { v: 'fault', label: 'Not OK', icon: <X size={14} strokeWidth={2.4} />, on: 'bg-bad text-on-tint' },
    { v: 'na', label: 'Not needed', icon: <Minus size={14} strokeWidth={2.4} />, on: 'bg-ink-2 text-on-tint' },
  ]
  if (disabled) {
    const o = opts.find((x) => x.v === value)
    return o ? <span className={cn('inline-flex h-7 items-center gap-1 rounded-control px-2 text-meta font-semibold', o.on)}>{o.icon}{o.label}</span> : <span className="text-meta text-ink-3">Not checked</span>
  }
  return (
    <div className="flex shrink-0 gap-1" role="radiogroup">
      {opts.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          aria-label={o.label}
          title={o.label}
          onClick={() => onChange(value === o.v ? undefined : o.v)}
          className={cn('flex size-8 items-center justify-center rounded-control transition-colors max-md:size-10', value === o.v ? o.on : 'bg-surface text-ink-2 shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-subtle')}
        >
          {o.icon}
        </button>
      ))}
    </div>
  )
}

export function InspectionSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { db, user } = useScope()
  const i = db.inspections.find((x) => x.id === id)
  const [adding, setAdding] = useState<string | null>(null)
  const [fixing, setFixing] = useState<string | null>(null)
  if (!i) return null
  const unit = db.units.find((u) => u.id === i.unitId)
  const stage = db.sequences[i.projectId]?.find((s) => s.id === i.stageId)
  const project = db.projects.find((p) => p.id === i.projectId)
  const zone = db.zones.find((z) => z.id === unit?.zoneId)
  const by = db.users.find((u) => u.id === i.requestedById)
  const qc = db.users.find((u) => u.id === i.inspectorId)
  const isQC = can(user, 'qc.inspect') || user.role === 'executive'
  const isSite = user.id === unit?.engineerId || user.id === project?.pmId || user.role === 'executive'
  const qcCanAct = isQC && i.status === 'requested'
  const siteCanFix = isSite && i.status === 'rework'
  const open = i.observations.filter((o) => o.status === 'open')
  const unclosed = i.observations.filter((o) => o.status !== 'closed')
  const ready = canApprove(i)
  const st = STATUS[i.status]
  const unchecked = i.checks.filter((c) => !c.result).length
  const faultChecks = i.checks.filter((c) => c.result === 'fault').length

  const footer = (
    <>
      <Button
        data-tour="insp-report"
        icon={<FileDown size={15} />}
        onClick={async () => {
          const ok = await printInspection(db, i)
          if (!ok) toast('Allow pop-ups to save the report', { tone: 'error' })
        }}
        className="mr-auto"
      >
        <span className="max-md:hidden">Report</span>
      </Button>
      {qcCanAct && (
        <>
          <Button
            data-tour="insp-send-back"
            variant="secondary"
            disabled={!unclosed.length}
            title={unclosed.length ? undefined : 'Add a fault first'}
            onClick={() => {
              act((db, me) => decideInspection(db, me, i.id, 'rework'))
              toast(`${i.code} sent back with ${unclosed.length} ${unclosed.length === 1 ? 'fault' : 'faults'}`)
            }}
          >
            Send back
          </Button>
          <Button
            data-tour="insp-approve"
            variant="primary"
            disabled={!ready}
            onClick={() => {
              act((db, me) => decideInspection(db, me, i.id, 'approve'))
              toast(i.kind === 'before' ? `${unit?.name}, ${stage?.name}: cleared to start` : `${unit?.name}, ${stage?.name}: approved`)
            }}
          >
            {i.kind === 'before' ? 'Clear to start' : 'Approve'}
          </Button>
        </>
      )}
      {siteCanFix && (
        <Button
          data-tour="insp-again"
          variant="primary"
          disabled={open.length > 0}
          onClick={() => {
            act((db, me) => askReinspection(db, me, i.id))
            toast(`Asked ${qc?.name} to look again`)
          }}
        >
          Ask QC to look again
        </Button>
      )}
      {!qcCanAct && !siteCanFix && <Button onClick={onClose}>Close</Button>}
    </>
  )

  const qcInspectors = db.users.filter((u) => u.role === 'qc' && u.isActive !== false && u.projectIds.includes(i.projectId))
  const canReassign = (isQC || user.role === 'project_manager' || user.role === 'project_lead' || user.role === 'executive') && i.status === 'requested' && qcInspectors.length > 1

  return (
    <Sheet
      wide
      title={`${unit?.name}, ${stage?.name}`}
      subtitle={`${i.code} · ${KIND_LABEL[i.kind]}${i.round > 1 ? ` · Round ${i.round}` : ''} · ${zone?.name}`}
      onClose={onClose}
      footer={footer}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <Status tone={st.tone}>{st.label}</Status>
          {i.status === 'requested' && <span className="text-meta text-ink-2">for {waitText(i.requestedAt)}</span>}
          {i.decidedAt && <span className="text-meta text-ink-2">{fmtDate(i.decidedAt)}, {fmtTime(i.decidedAt)}</span>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2.5">
            <Avatar user={by} size={30} />
            <span className="min-w-0"><span className="block text-meta text-ink-3">Asked by</span><span className="block truncate text-label font-medium">{by?.name}</span></span>
          </div>
          <div className="flex items-center gap-2.5">
            <Avatar user={qc} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block text-meta text-ink-3">QC</span>
              {canReassign ? (
                <select
                  aria-label="Assign QC inspector"
                  value={i.inspectorId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    act((draft, me) => reassignInspection(draft, me, i.id, nextId))
                    toast(`Reassigned ${i.code}`)
                  }}
                  className="mt-0.5 w-full rounded-control border border-line-strong bg-surface px-2 py-1 text-label font-medium text-ink"
                >
                  {qcInspectors.map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              ) : (
                <span className="block truncate text-label font-medium">{qc?.name}</span>
              )}
            </span>
          </div>
        </div>

        {(i.note || i.photos.length > 0) && (
          <div data-tour="insp-request" className="flex flex-col gap-2">
            {i.note && <p className="text-body">“{i.note}”</p>}
            <PhotoStrip photos={i.photos} />
          </div>
        )}

        <section data-tour="insp-checks">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className="text-label font-semibold">Checklist</h3>
            {qcCanAct && <span className="text-meta text-ink-2">{unchecked ? `${unchecked} to check` : faultChecks ? `${faultChecks} not OK` : 'All checked'}</span>}
          </div>
          <div className="divide-y divide-line rounded-panel shadow-card">
            {i.checks.map((c, k) => (
              <div key={c.label} className="flex items-center gap-3 px-3 py-2">
                <span className={cn('min-w-0 flex-1 text-label', c.result === 'fault' && 'text-bad')}>{c.label}</span>
                {qcCanAct && c.result === 'fault' && faultChecks > unclosed.length && adding === null && (
                  <button onClick={() => setAdding(`${c.label}: not OK. `)} className="shrink-0 text-meta font-semibold text-tint">Add fault</button>
                )}
                <CheckToggle value={c.result} disabled={!qcCanAct} onChange={(v) => act((db, me) => setCheck(db, me, i.id, k, v))} />
              </div>
            ))}
          </div>
        </section>

        <section data-tour="insp-faults">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 className="text-label font-semibold">Faults{i.observations.length ? `, ${i.observations.length}` : ''}</h3>
            {qcCanAct && adding === null && (
              <Button data-tour="insp-add-fault" size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setAdding('')}>Add fault</Button>
            )}
          </div>
          {i.observations.length === 0 && adding === null && <p className="text-meta text-ink-2">No faults written up.</p>}
          <div className="flex flex-col gap-2">
            {i.observations.map((o) => {
              const late = o.status === 'open' && o.fixBy < todayIST()
              return (
                <div key={o.id} className="rounded-panel p-3 shadow-card">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><ObservationTag o={o} /><span className="text-label font-medium">{o.text}</span></div>
                      <p className="mt-1 text-meta text-ink-2">
                        {o.status === 'closed' ? 'Closed by QC' : o.status === 'fixed' ? 'Fixed by site, QC to check' : <span className={late ? 'font-semibold text-accent' : ''}>Fix by {fmtDate(o.fixBy)}{late ? ', late' : ''}</span>}
                      </p>
                      {o.fixedNote && <p className="mt-1 text-meta">Site: {o.fixedNote}</p>}
                    </div>
                    {o.photo && <PhotoStrip photos={[o.photo]} />}
                  </div>
                  {o.fixedPhoto && <div className="mt-2"><PhotoStrip photos={[o.fixedPhoto]} /></div>}
                  {qcCanAct && o.status === 'fixed' && (
                    <div data-tour="insp-verify" className="mt-2.5 flex gap-2">
                      <Button size="sm" onClick={() => act((db, me) => verifyObservation(db, me, i.id, o.id, false))}>Not fixed</Button>
                      <Button size="sm" variant="primary" onClick={() => act((db, me) => verifyObservation(db, me, i.id, o.id, true))}>Fix holds</Button>
                    </div>
                  )}
                  {qcCanAct && o.status === 'open' && !o.fixedAt && (
                    <button onClick={() => act((db, me) => removeObservation(db, me, i.id, o.id))} className="mt-2 inline-flex items-center gap-1 text-meta font-medium text-ink-2 hover:text-bad"><Trash2 size={12} />Remove</button>
                  )}
                  {siteCanFix && o.status === 'open' && (fixing === o.id ? <FixFault inspection={i} o={o} onDone={() => setFixing(null)} /> : (
                    <Button data-tour="insp-fix" size="sm" className="mt-2.5" onClick={() => setFixing(o.id)}>Mark fixed</Button>
                  ))}
                </div>
              )
            })}
            {adding !== null && <AddFault inspection={i} initial={adding} onDone={() => setAdding(null)} />}
          </div>
          {qcCanAct && !ready && unchecked === 0 && unclosed.length === 0 && faultChecks > 0 && (
            <p className="mt-2 text-meta text-ink-2">A check is not OK. Add a fault to send it back, or change the check.</p>
          )}
          {siteCanFix && open.length > 0 && <p className="mt-2 text-meta text-ink-2">Mark every fault fixed, then ask QC to look again.</p>}
        </section>
      </div>
    </Sheet>
  )
}

/** Site engineer asking QC to come: before work starts, or when it is done */
export function RequestSheet({ unitId, stageId, kind, onClose }: { unitId: string; stageId: string; kind: InspectionKind; onClose: () => void }) {
  const { db } = useScope()
  const unit = db.units.find((u) => u.id === unitId)
  const stage = unit && db.sequences[unit.projectId]?.find((s) => s.id === stageId)
  const [note, setNote] = useState(kind === 'before' ? 'Steel and shuttering ready.' : '')
  const [photos, setPhotos] = useState<Photo[]>([])
  if (!unit || !stage) return null
  const list = kind === 'before' ? stage.beforeChecklist ?? [] : stage.checklist
  const survey = kind === 'survey'
  return (
    <Sheet
      title={survey ? `Marking done: ${unit.name}` : kind === 'before' ? 'Ask QC to check before start' : 'Ask QC to inspect'}
      subtitle={`${unit.name} · ${stage.name}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              const code = act((db, me) => {
                if (survey) surveyMarked(db, me, unitId, stageId, note, photos)
                else requestInspection(db, me, { unitId, stageId, kind, note, photos })
                return db.inspections[0]?.code
              })
              toast(`${code} sent to QC`)
              onClose()
            }}
          >
            {survey ? 'Send to QC' : 'Ask QC'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Photos" hint="Show the work. QC sees these before they come.">{() => <PhotoInput value={photos} onChange={setPhotos} />}</Field>
        <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'before' ? 'e.g. Pour planned for 7 am tomorrow' : 'e.g. Both floors done. Ready from 3 pm.'} />}</Field>
        <div>
          <p className="mb-1.5 text-label font-medium">QC will check</p>
          <ul className="flex flex-col gap-1 text-label text-ink-2">
            {list.map((l) => <li key={l} className="flex gap-2"><Check size={14} className="mt-[3px] shrink-0 text-ink-3" />{l}</li>)}
          </ul>
        </div>
      </div>
    </Sheet>
  )
}
