import { useMemo, useState } from 'react'
import { CheckCircle2, ClipboardCheck, Flame, HardHat, Plus, ShieldAlert, Trash2, Users } from 'lucide-react'
import { Button, Field, IconButton, Input, Select, Textarea } from '@/components/ui/controls'
import { Chip, Empty, Panel, Section, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { act } from '@/store/build'
import { createSafetyRecord, DEFAULT_SAFETY_CHECKLIST, deleteSafetyRecord, updateSafetyRecord } from '@/store/safety'
import { addDays, todayIST } from '@/data/clock'
import { fmtDate, timeAgo } from '@/utils/format'
import { can } from '@/utils/permissions'
import { toast } from '@/store/ui'
import type { Scope } from '@/utils/scope'
import type { ID, Priority, SafetyCheckItem, SafetyInspection, SafetyInspectionKind, SafetyInspectionStatus } from '@/types'

const KIND_LABEL: Record<SafetyInspectionKind, string> = {
  inspection: 'Safety Inspection',
  ptw: 'Permit-to-Work (PTW)',
  toolbox_talk: 'Toolbox Talk (TBT)',
  hazard_audit: 'Hazard / Stop-Work',
}

const STATUS_TONE: Record<SafetyInspectionStatus, 'ok' | 'warn' | 'bad' | 'tint' | 'neutral'> = {
  open: 'warn',
  active: 'tint',
  action_required: 'bad',
  closed: 'ok',
  revoked: 'neutral',
}

const PERMIT_TYPES = ['Hot Work', 'Working at Height', 'Crane / Lifting', 'Confined Space', 'Excavation', 'Electrical Isolation']

export function SafetyRecordRow({
  rec,
  scope,
  onSelect,
}: {
  rec: SafetyInspection
  scope: Scope
  onSelect: (r: SafetyInspection) => void
}) {
  const { db, user } = scope
  const by = db.users.find((u) => u.id === rec.conductedById)
  const canAct = can(user, 'safety.inspect')
  const faults = rec.checklist.filter((c) => c.result === 'fault').length
  return (
    <div className="flex items-start gap-3 border-b border-line px-3.5 py-3 last:border-b-0 sm:items-center sm:px-4">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-2 sm:mt-0">
        {rec.kind === 'ptw' ? (
          <Flame size={15} className="text-warn" />
        ) : rec.kind === 'toolbox_talk' ? (
          <Users size={15} className="text-tint" />
        ) : rec.kind === 'hazard_audit' ? (
          <ShieldAlert size={15} className="text-bad" />
        ) : (
          <HardHat size={15} />
        )}
      </span>
      <button type="button" onClick={() => onSelect(rec)} className="min-w-0 flex-1 text-left">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-code text-meta font-semibold text-ink-2">{rec.code}</span>
          <Status tone={STATUS_TONE[rec.status]}>{rec.status.replace('_', ' ')}</Status>
          <Status tone={rec.severity === 'critical' ? 'bad' : rec.severity === 'high' ? 'accent' : 'neutral'}>
            {rec.permitType || KIND_LABEL[rec.kind]}
          </Status>
        </div>
        <p className="mt-0.5 truncate text-[14px] font-semibold leading-snug text-ink">{rec.title}</p>
        <p className="mt-0.5 truncate text-meta text-ink-2">
          {rec.location || 'Site'}
          {rec.kind === 'toolbox_talk' && rec.attendeesCount > 0 ? ` · ${rec.attendeesCount} workers` : ''}
          {rec.kind === 'ptw' && rec.permitValidUntil ? ` · Valid until ${fmtDate(rec.permitValidUntil)}` : ''}
          {faults > 0 ? ` · ${faults} ${faults === 1 ? 'fault' : 'faults'}` : ''}
          {by ? ` · ${by.name}` : ''} · {timeAgo(rec.createdAt)}
        </p>
      </button>
      {canAct && (rec.status === 'active' || rec.status === 'open' || rec.status === 'action_required') && (
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            size="sm"
            variant={rec.status === 'action_required' ? 'primary' : 'secondary'}
            onClick={() => {
              act((draft, me) => updateSafetyRecord(draft, me, rec.id, { status: 'closed' }))
              toast(`${rec.code} marked closed`)
            }}
          >
            {rec.kind === 'ptw' ? 'Close PTW' : 'Close'}
          </Button>
        </div>
      )}
    </div>
  )
}

export function SafetyFormSheet({
  projectId,
  initialKind = 'inspection',
  scope,
  onClose,
}: {
  projectId: ID
  initialKind?: SafetyInspectionKind
  scope: Scope
  onClose: () => void
}) {
  const { db } = scope
  const [kind, setKind] = useState<SafetyInspectionKind>(initialKind)
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [severity, setSeverity] = useState<Priority>(initialKind === 'hazard_audit' ? 'high' : 'medium')
  const [permitType, setPermitType] = useState(PERMIT_TYPES[0])
  const [permitValidUntil, setPermitValidUntil] = useState(addDays(todayIST(), 1))
  const [attendeesCount, setAttendeesCount] = useState(initialKind === 'toolbox_talk' ? '25' : '0')
  const [assignedToId, setAssignedToId] = useState('')
  const [notes, setNotes] = useState('')
  const [raiseHazardIssue, setRaiseHazardIssue] = useState(initialKind === 'hazard_audit')
  const [checklist, setChecklist] = useState<SafetyCheckItem[]>(() =>
    DEFAULT_SAFETY_CHECKLIST[initialKind].map((label) => ({ label, result: 'ok' })),
  )

  const staff = useMemo(
    () => db.users.filter((u) => u.isActive !== false && u.projectIds.includes(projectId)),
    [db.users, projectId],
  )

  const switchKind = (next: SafetyInspectionKind) => {
    setKind(next)
    setChecklist(DEFAULT_SAFETY_CHECKLIST[next].map((label) => ({ label, result: 'ok' })))
    if (next === 'hazard_audit') {
      setSeverity('high')
      setRaiseHazardIssue(true)
    } else if (next === 'toolbox_talk') {
      setSeverity('low')
      setRaiseHazardIssue(false)
      if (attendeesCount === '0') setAttendeesCount('25')
    }
  }

  return (
    <Sheet
      wide
      title={`New ${KIND_LABEL[kind]}`}
      subtitle="Saved directly to Cloudflare D1 and synced across site roles"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={title.trim().length < 2}
            onClick={() => {
              const rec = act((draft, me) =>
                createSafetyRecord(draft, me, {
                  projectId,
                  kind,
                  title: title.trim(),
                  location: location.trim() || 'Site',
                  severity,
                  permitType: kind === 'ptw' ? permitType : undefined,
                  permitValidUntil: kind === 'ptw' ? permitValidUntil : undefined,
                  attendeesCount: Number(attendeesCount) || 0,
                  checklist,
                  notes,
                  assignedToId: assignedToId || undefined,
                  raiseHazardIssue,
                }),
              )
              toast(`${rec.code} saved`)
              onClose()
            }}
          >
            Save record
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(KIND_LABEL) as SafetyInspectionKind[]).map((k) => (
            <Chip key={k} active={kind === k} onClick={() => switchKind(k)}>
              {KIND_LABEL[k]}
            </Chip>
          ))}
        </div>

        <Field label="Title" required>
          {(id) => (
            <Input
              id={id}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'ptw'
                  ? 'e.g. Working at height — Villa 124 external plaster scaffold'
                  : kind === 'toolbox_talk'
                    ? 'e.g. Morning TBT — Electrical & rebar handling'
                    : 'e.g. Road 8 PPE & scaffold safety walk'
              }
            />
          )}
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Location / Zone">
            {(id) => <Input id={id} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Road 7, Villas 118–124" />}
          </Field>
          <Field label="Severity / Risk">
            {(id) => (
              <Select id={id} value={severity} onChange={(e) => setSeverity(e.target.value as Priority)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical (Stop-Work)</option>
              </Select>
            )}
          </Field>
        </div>

        {kind === 'ptw' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Permit category">
              {(id) => (
                <Select id={id} value={permitType} onChange={(e) => setPermitType(e.target.value)}>
                  {PERMIT_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Permit valid until">
              {(id) => <Input id={id} type="date" value={permitValidUntil} onChange={(e) => setPermitValidUntil(e.target.value)} />}
            </Field>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={kind === 'toolbox_talk' ? 'Workers attended' : 'Crew size'}>
            {(id) => <Input id={id} type="number" min={0} value={attendeesCount} onChange={(e) => setAttendeesCount(e.target.value)} />}
          </Field>
          <Field label="Responsible engineer">
            {(id) => (
              <Select id={id} value={assignedToId} onChange={(e) => setAssignedToId(e.target.value)}>
                <option value="">Unassigned</option>
                {staff.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} · {u.title}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div>
          <p className="mb-1.5 text-label font-semibold text-ink">Safety checklist</p>
          <div className="divide-y divide-line rounded-panel border border-line bg-surface">
            {checklist.map((item, idx) => (
              <div key={item.label} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="text-label text-ink">{item.label}</span>
                <div className="flex shrink-0 gap-1">
                  {(['ok', 'fault', 'na'] as const).map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setChecklist((prev) => prev.map((c, i) => (i === idx ? { ...c, result: val } : c)))
                      }
                      className={
                        item.result === val
                          ? val === 'ok'
                            ? 'rounded-control bg-ok px-2 py-1 text-micro font-semibold text-on-tint'
                            : val === 'fault'
                              ? 'rounded-control bg-bad px-2 py-1 text-micro font-semibold text-on-tint'
                              : 'rounded-control bg-ink-2 px-2 py-1 text-micro font-semibold text-on-tint'
                          : 'rounded-control border border-line-strong bg-canvas px-2 py-1 text-micro text-ink-2'
                      }
                    >
                      {val === 'ok' ? 'OK' : val === 'fault' ? 'Fault' : 'N/A'}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <Field label="Observations & corrective instructions">
          {(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Describe unsafe conditions, PPE gaps, or briefing summary" />}
        </Field>

        <label className="flex items-center gap-2.5 rounded-control bg-subtle px-3 py-2 text-label text-ink">
          <input
            type="checkbox"
            checked={raiseHazardIssue}
            onChange={(e) => setRaiseHazardIssue(e.target.checked)}
            className="size-4 accent-tint"
          />
          <ShieldAlert size={15} className="text-bad" />
          <span>Also raise an open Safety Hazard issue & alert PM / Executive</span>
        </label>
      </div>
    </Sheet>
  )
}

export function SafetySection({ projectId, scope }: { projectId: ID; scope: Scope }) {
  const { db, user } = scope
  const [tab, setTab] = useState<'all' | SafetyInspectionKind>('all')
  const [creating, setCreating] = useState<SafetyInspectionKind | null>(null)
  const [selected, setSelected] = useState<SafetyInspection | null>(null)
  const canAct = can(user, 'safety.inspect')

  const records = useMemo(
    () => (db.safetyInspections ?? []).filter((r) => r.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.safetyInspections, projectId],
  )
  const filtered = useMemo(
    () => (tab === 'all' ? records : records.filter((r) => r.kind === tab)),
    [records, tab],
  )
  const activePtw = records.filter((r) => r.kind === 'ptw' && r.status === 'active').length
  const openActions = records.filter((r) => r.status === 'open' || r.status === 'action_required').length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-section font-semibold text-ink">Safety Inspections, Permits-to-Work & Toolbox Talks</h2>
          <p className="text-meta text-ink-2">
            {activePtw} active PTW · {openActions} open safety actions · Synced live with PM, Site Engineers & Executive.
          </p>
        </div>
        {canAct && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Flame size={14} />} onClick={() => setCreating('ptw')}>Issue PTW</Button>
            <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setCreating('inspection')}>Log inspection</Button>
          </div>
        )}
      </div>

      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        <Chip active={tab === 'all'} count={records.length} onClick={() => setTab('all')}>All</Chip>
        <Chip active={tab === 'inspection'} count={records.filter((r) => r.kind === 'inspection').length} onClick={() => setTab('inspection')}>Inspections</Chip>
        <Chip active={tab === 'ptw'} count={activePtw} onClick={() => setTab('ptw')}>PTW Permits</Chip>
        <Chip active={tab === 'toolbox_talk'} count={records.filter((r) => r.kind === 'toolbox_talk').length} onClick={() => setTab('toolbox_talk')}>Toolbox Talks</Chip>
        <Chip active={tab === 'hazard_audit'} count={records.filter((r) => r.kind === 'hazard_audit').length} onClick={() => setTab('hazard_audit')}>Hazard Audits</Chip>
      </div>

      <Section title={`${tab === 'all' ? 'All safety records' : KIND_LABEL[tab]} · ${filtered.length}`}>
        <Panel>
          {filtered.length === 0 ? (
            <Empty text="No safety records logged for this filter yet." />
          ) : (
            filtered.map((rec) => <SafetyRecordRow key={rec.id} rec={rec} scope={scope} onSelect={setSelected} />)
          )}
        </Panel>
      </Section>

      {creating && <SafetyFormSheet projectId={projectId} initialKind={creating} scope={scope} onClose={() => setCreating(null)} />}

      {selected && (
        <Sheet
          title={`${selected.code} · ${KIND_LABEL[selected.kind]}`}
          subtitle={`${selected.location} · Logged ${fmtDate(selected.createdAt)}`}
          onClose={() => setSelected(null)}
          footer={
            <>
              {canAct && selected.status !== 'closed' && (
                <Button
                  variant="primary"
                  icon={<CheckCircle2 size={14} />}
                  onClick={() => {
                    act((draft, me) => updateSafetyRecord(draft, me, selected.id, { status: 'closed' }))
                    toast(`${selected.code} closed`)
                    setSelected(null)
                  }}
                >
                  Mark closed
                </Button>
              )}
              {canAct && selected.kind === 'ptw' && selected.status === 'active' && (
                <Button
                  onClick={() => {
                    act((draft, me) => updateSafetyRecord(draft, me, selected.id, { status: 'revoked' }))
                    toast(`${selected.code} revoked`)
                    setSelected(null)
                  }}
                >
                  Revoke PTW
                </Button>
              )}
              {canAct && (
                <IconButton
                  label="Delete safety record"
                  onClick={() => {
                    act((draft, me) => deleteSafetyRecord(draft, me, selected.id))
                    toast(`Deleted ${selected.code}`)
                    setSelected(null)
                  }}
                >
                  <Trash2 size={15} className="text-bad" />
                </IconButton>
              )}
              <Button onClick={() => setSelected(null)}>Done</Button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Status tone={STATUS_TONE[selected.status]}>{selected.status.replace('_', ' ')}</Status>
                <Status tone={selected.severity === 'critical' ? 'bad' : selected.severity === 'high' ? 'accent' : 'neutral'}>{selected.severity}</Status>
              </div>
              <h3 className="mt-2 text-section font-semibold text-ink">{selected.title}</h3>
              {selected.notes && <p className="mt-1 text-body text-ink-2">{selected.notes}</p>}
            </div>
            {selected.checklist.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-label font-semibold text-ink">
                  <ClipboardCheck size={14} /> Checklist
                </p>
                <div className="divide-y divide-line rounded-panel border border-line bg-surface">
                  {selected.checklist.map((c) => (
                    <div key={c.label} className="flex items-center justify-between gap-2 px-3 py-2 text-label">
                      <span className="text-ink">{c.label}</span>
                      <Status tone={c.result === 'ok' ? 'ok' : c.result === 'fault' ? 'bad' : 'neutral'}>
                        {c.result === 'ok' ? 'OK' : c.result === 'fault' ? 'Fault' : 'N/A'}
                      </Status>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}
    </div>
  )
}
