import { nowISO, todayIST } from '@/data/clock'
import { syncMutation } from '@/services/backendSync'
import type { DB, ID, Priority, SafetyCheckItem, SafetyInspection, SafetyInspectionKind, SafetyInspectionStatus } from '@/types'

export const DEFAULT_SAFETY_CHECKLIST: Record<SafetyInspectionKind, string[]> = {
  inspection: [
    'Full-body harnesses & lifelines worn above 2m',
    'Scaffold guardrails, planks & toe-boards locked',
    'ELCB / RCCB earth-leakage breaker tested on site DB',
    'Excavation edges & rebar projections barricaded/capped',
    'Housekeeping & fire extinguisher access clear',
  ],
  ptw: [
    'Work zone barricaded with warning signage',
    'Fire extinguisher (ABC 6kg) / first-aid kit stationed within 5m',
    'Trained operators & PPE verified before start',
    'Supervisor sign-off & shift expiry time briefed',
  ],
  toolbox_talk: [
    'Daily high-risk activity hazards briefed to crew',
    'Mandatory PPE (helmet, boots, vest, gloves) checked',
    'Emergency assembly point & first-aid contact reviewed',
  ],
  hazard_audit: [
    'Immediate unsafe condition isolated or work paused',
    'Responsible engineer & contractor notified on site',
    'Rectification deadline agreed with PM / Safety',
  ],
}

function nextId(db: DB, prefix: string) {
  db.counters.ID = (db.counters.ID ?? 0) + 1
  return `${prefix}-n${db.counters.ID}`
}

function nextCode(db: DB, prefix: string) {
  db.counters[prefix] = (db.counters[prefix] ?? 300) + 1
  return `${prefix}-${db.counters[prefix]}`
}

export function createSafetyRecord(
  db: DB,
  actor: ID,
  input: {
    projectId: ID
    unitId?: ID
    kind: SafetyInspectionKind
    title: string
    location: string
    severity: Priority
    permitType?: string
    permitValidUntil?: string
    attendeesCount?: number
    checklist?: SafetyCheckItem[]
    notes?: string
    assignedToId?: ID
    raiseHazardIssue?: boolean
    resetSafeDays?: boolean
  },
): SafetyInspection {
  if (!db.safetyInspections) db.safetyInspections = []
  const prefix = input.kind === 'ptw' ? 'PTW' : input.kind === 'toolbox_talk' ? 'TBT' : 'SAF'
  const status: SafetyInspectionStatus =
    input.kind === 'ptw'
      ? 'active'
      : input.kind === 'toolbox_talk'
        ? 'closed'
        : input.severity === 'critical' || input.severity === 'high'
          ? 'action_required'
          : 'open'
  const now = nowISO()
  const rec: SafetyInspection = {
    id: nextId(db, 'saf'),
    code: nextCode(db, prefix),
    projectId: input.projectId,
    unitId: input.unitId,
    kind: input.kind,
    title: input.title.trim(),
    location: input.location.trim(),
    status,
    severity: input.severity,
    permitType: input.permitType,
    permitValidUntil: input.permitValidUntil,
    attendeesCount: input.attendeesCount ?? 0,
    checklist: input.checklist ?? DEFAULT_SAFETY_CHECKLIST[input.kind].map((label) => ({ label, result: 'ok' })),
    notes: input.notes?.trim() ?? '',
    photos: [],
    conductedById: actor,
    assignedToId: input.assignedToId,
    createdAt: now,
    updatedAt: now,
  }

  if (input.raiseHazardIssue || input.severity === 'critical') {
    const issueId = nextId(db, 'i')
    const issueCode = nextCode(db, 'PROB')
    rec.linkedIssueId = issueId
    db.issues.unshift({
      id: issueId,
      code: issueCode,
      title: `[${rec.code}] ${rec.title}`,
      category: 'Safety',
      description: rec.notes || `Safety hazard logged during ${rec.kind.replace('_', ' ')} ${rec.code}.`,
      projectId: input.projectId,
      unitId: input.unitId,
      location: rec.location || 'Site',
      priority: input.severity === 'critical' ? 'critical' : 'high',
      ownerId: input.assignedToId ?? actor,
      creatorId: actor,
      due: todayIST(),
      status: 'open',
      related: [],
      createdAt: now,
    })
  }

  if (input.resetSafeDays) {
    const p = db.projects.find((x) => x.id === input.projectId)
    if (p) p.safeDays = 0
  }

  db.safetyInspections.unshift(rec)
  db.activity.unshift({
    id: nextId(db, 'ac'),
    projectId: input.projectId,
    actorId: actor,
    text: `logged ${rec.code}: ${rec.title}`,
    at: now,
  })

  void syncMutation(
    'POST',
    '/v1/safety/records',
    {
      projectId: rec.projectId,
      unitId: rec.unitId ?? null,
      kind: rec.kind,
      title: rec.title,
      location: rec.location,
      status: rec.status,
      severity: rec.severity,
      permitType: rec.permitType ?? null,
      permitValidUntil: rec.permitValidUntil ?? null,
      attendeesCount: rec.attendeesCount,
      checklist: rec.checklist,
      notes: rec.notes,
      assignedToId: rec.assignedToId ?? null,
      raiseHazardIssue: Boolean(input.raiseHazardIssue),
      resetSafeDays: Boolean(input.resetSafeDays),
    },
    'safety.create',
    { ...rec },
  )
  return rec
}

export function updateSafetyRecord(
  db: DB,
  actor: ID,
  id: ID,
  patch: Partial<Pick<SafetyInspection, 'status' | 'notes' | 'checklist' | 'severity' | 'permitValidUntil'>>,
) {
  const rec = db.safetyInspections?.find((x) => x.id === id)
  if (!rec) return
  Object.assign(rec, patch, { updatedAt: nowISO() })
  db.activity.unshift({
    id: nextId(db, 'ac'),
    projectId: rec.projectId,
    actorId: actor,
    text: `updated ${rec.code} (${rec.status.replace('_', ' ')})`,
    at: nowISO(),
  })
  void syncMutation('PATCH', `/v1/safety/records/${encodeURIComponent(id)}`, patch as Record<string, unknown>, 'safety.update', { id, projectId: rec.projectId, ...patch })
}

export function deleteSafetyRecord(db: DB, actor: ID, id: ID) {
  const rec = db.safetyInspections?.find((x) => x.id === id)
  if (!rec) return
  db.safetyInspections = (db.safetyInspections ?? []).filter((x) => x.id !== id)
  db.activity.unshift({
    id: nextId(db, 'ac'),
    projectId: rec.projectId,
    actorId: actor,
    text: `deleted safety record ${rec.code}`,
    at: nowISO(),
  })
  void syncMutation('DELETE', `/v1/safety/records/${encodeURIComponent(id)}`, undefined, 'safety.delete', { id, projectId: rec.projectId })
}
