import { addDays, nowISO, todayIST } from '@/data/clock'
import { mondayOf } from '@/utils/siteHelpers'
import type { CheckResult, DB, ID, Inspection, InspectionKind, Observation, Photo, PlanLine, StageDef, Unit, UnitStage } from '@/types'
import { useOrbit } from './useOrbitStore'
import { syncMutation } from '@/services/backendSync'

/**
 * Actions for building unit by unit. Each takes the store's draft and the person acting,
 * so the rules live in one place and the components stay thin.
 */

/** Run a build action as the current persona */
export function act<R>(fn: (db: DB, actor: ID) => R): R {
  return useOrbit.getState().buildAct(fn)
}

function nextId(db: DB, prefix: string) {
  db.counters.ID = (db.counters.ID ?? 0) + 1
  return `${prefix}-n${db.counters.ID}`
}

function stageOf(db: DB, projectId: ID, stageId: ID): StageDef | undefined {
  return db.sequences[projectId]?.find((s) => s.id === stageId)
}

function log(db: DB, projectId: ID, actorId: ID, text: string) {
  db.activity.unshift({ id: nextId(db, 'ac'), projectId, actorId, text, at: nowISO() })
}

function ping(db: DB, actorId: ID, userId: ID, title: string, body: string, projectId: ID) {
  if (userId === actorId) return
  db.notifications.unshift({ id: nextId(db, 'n'), userId, kind: 'rfi', title, body, projectId, at: nowISO(), read: false })
}

function label(db: DB, unit: Unit, stageId: ID) {
  return `${unit.name}, ${stageOf(db, unit.projectId, stageId)?.name ?? 'stage'}`
}

function getOrCreate(db: DB, unit: Unit, stageId: ID): UnitStage {
  let us = db.unitStages.find((x) => x.unitId === unit.id && x.stageId === stageId)
  if (!us) {
    us = { id: nextId(db, 'us'), projectId: unit.projectId, unitId: unit.id, stageId, status: 'in_progress', photos: [], inspectionIds: [] }
    db.unitStages.push(us)
  }
  return us
}

/** QC with the fewest open inspections on this project */
function pickInspector(db: DB, projectId: ID): ID {
  const qc = db.users.filter((u) => u.role === 'qc' && u.projectIds.includes(projectId))
  const load = (id: ID) => db.inspections.filter((i) => i.inspectorId === id && i.status === 'requested').length
  return qc.sort((a, b) => load(a.id) - load(b.id))[0]?.id ?? 'u-anitha'
}

/** Approved stages in a row from the start move the unit's done line forward */
function advance(db: DB, unit: Unit) {
  const seq = db.sequences[unit.projectId] ?? []
  while (unit.doneThrough < seq.length) {
    const next = db.unitStages.find((x) => x.unitId === unit.id && x.stageId === seq[unit.doneThrough].id)
    if (next?.status !== 'approved') break
    unit.doneThrough++
  }
}

export function startStage(db: DB, actor: ID, unitId: ID, stageId: ID) {
  const unit = db.units.find((u) => u.id === unitId)
  if (!unit) return
  const us = getOrCreate(db, unit, stageId)
  us.status = 'in_progress'
  us.waitingFor = undefined
  us.startedAt = nowISO()
  log(db, unit.projectId, actor, `started ${label(db, unit, stageId)}`)
  void syncMutation('PATCH', `/v1/build/unit-stages/${encodeURIComponent(us.id)}`, { status: 'in_progress', waitingFor: null }, 'unit_stage.update', { id: us.id, projectId: unit.projectId, status: 'in_progress' })
}

export function setWaiting(db: DB, actor: ID, unitId: ID, stageId: ID, waitingFor: string) {
  const unit = db.units.find((u) => u.id === unitId)
  if (!unit) return
  const us = getOrCreate(db, unit, stageId)
  us.status = 'waiting'
  us.waitingFor = waitingFor
  log(db, unit.projectId, actor, `marked ${label(db, unit, stageId)} waiting for ${waitingFor.toLowerCase()}`)
  void syncMutation('PATCH', `/v1/build/unit-stages/${encodeURIComponent(us.id)}`, { status: 'waiting', waitingFor }, 'unit_stage.update', { id: us.id, projectId: unit.projectId, status: 'waiting', waitingFor })
}

export function askSurvey(db: DB, actor: ID, unitId: ID, stageId: ID) {
  const unit = db.units.find((u) => u.id === unitId)
  if (!unit) return
  const us = getOrCreate(db, unit, stageId)
  us.status = 'survey'
  us.waitingFor = undefined
  const surveyors = db.users.filter((u) => u.role === 'survey' && u.projectIds.includes(unit.projectId))
  surveyors.forEach((s) => ping(db, actor, s.id, 'Marking asked for', label(db, unit, stageId), unit.projectId))
  log(db, unit.projectId, actor, `asked the survey team to mark ${unit.name}`)
}

/** Survey has marked: QC checks the marking */
export function surveyMarked(db: DB, actor: ID, unitId: ID, stageId: ID, note: string, photos: Photo[]) {
  const unit = db.units.find((u) => u.id === unitId)
  if (!unit) return
  log(db, unit.projectId, actor, `marked ${unit.name} on the ground`)
  requestInspection(db, actor, { unitId, stageId, kind: 'survey', note, photos, requestedById: unit.engineerId })
}

export function requestInspection(
  db: DB,
  actor: ID,
  input: { unitId: ID; stageId: ID; kind: InspectionKind; note?: string; photos: Photo[]; requestedById?: ID },
): ID | undefined {
  const unit = db.units.find((u) => u.id === input.unitId)
  const stage = unit && stageOf(db, unit.projectId, input.stageId)
  if (!unit || !stage) return
  const us = getOrCreate(db, unit, input.stageId)
  us.status = input.kind === 'before' ? 'check_before' : 'qc'
  us.waitingFor = undefined
  us.photos.push(...input.photos)
  db.counters.RFI = (db.counters.RFI ?? 1000) + 1
  const list = input.kind === 'before' ? stage.beforeChecklist ?? [] : stage.checklist
  const insp: Inspection = {
    id: nextId(db, 'in'), code: `RFI-${db.counters.RFI}`, projectId: unit.projectId, unitId: unit.id, stageId: stage.id, unitStageId: us.id,
    kind: input.kind, status: 'requested', requestedById: input.requestedById ?? actor, requestedAt: nowISO(), note: input.note || undefined,
    photos: input.photos, inspectorId: pickInspector(db, unit.projectId), round: 1,
    checks: list.map((l) => ({ label: l })), observations: [],
  }
  db.inspections.unshift(insp)
  us.inspectionIds.push(insp.id)
  const what = input.kind === 'before' ? 'Check before work' : input.kind === 'survey' ? 'Check the marking' : 'Inspection'
  ping(db, actor, insp.inspectorId, `${what} asked for`, `${insp.code}: ${label(db, unit, stage.id)}`, unit.projectId)
  log(db, unit.projectId, actor, `asked QC to ${input.kind === 'before' ? 'check before starting' : 'inspect'} ${label(db, unit, stage.id)} (${insp.code})`)
  void syncMutation('POST', '/v1/build/inspections', {
    projectId: unit.projectId,
    unitId: unit.id,
    stageId: stage.id,
    unitStageId: us.id,
    kind: input.kind,
    inspectorId: insp.inspectorId,
    note: insp.note ?? null,
    photos: insp.photos,
    checks: insp.checks,
  }, 'inspection.create', {
    id: insp.id,
    code: insp.code,
    projectId: unit.projectId,
    unitId: unit.id,
    stageId: stage.id,
    unitStageId: us.id,
    kind: input.kind,
    inspectorId: insp.inspectorId,
    note: insp.note,
    photos: insp.photos,
    checks: insp.checks,
    requestedAt: insp.requestedAt,
  })
  return insp.id
}

function syncInspection(i: Inspection) {
  void syncMutation('PATCH', `/v1/build/inspections/${encodeURIComponent(i.id)}`, {
    status: i.status,
    round: i.round,
    note: i.note ?? null,
    photos: i.photos,
    checks: i.checks,
    observations: i.observations,
  }, 'inspection.update', {
    id: i.id,
    projectId: i.projectId,
    status: i.status,
    round: i.round,
    photos: i.photos,
    checks: i.checks,
    observations: i.observations,
    decidedAt: i.decidedAt,
  })
}

export function reassignInspection(db: DB, actor: ID, inspectionId: ID, inspectorId: ID) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  if (!i || i.inspectorId === inspectorId) return
  i.inspectorId = inspectorId
  const unit = db.units.find((u) => u.id === i.unitId)
  const target = db.users.find((u) => u.id === inspectorId)
  ping(db, actor, inspectorId, 'Inspection assigned to you', `${i.code}: ${unit?.name ?? 'Unit'}`, i.projectId)
  log(db, i.projectId, actor, `reassigned ${i.code} to ${target?.name ?? 'QC'}`)
  void syncMutation('PATCH', `/v1/build/inspections/${encodeURIComponent(i.id)}/reassign`, { inspectorId }, 'inspection.update', { id: i.id, projectId: i.projectId, inspectorId })
}

export function setCheck(db: DB, _actor: ID, inspectionId: ID, index: number, result: CheckResult | undefined) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  if (!i || i.status !== 'requested' || !i.checks[index]) return
  i.checks[index].result = result
  syncInspection(i)
}

/** Minor faults are fixed in 2 days; major ones become an NCR with a week */
export function fixByFor(severity: Observation['severity']) {
  return addDays(todayIST(), severity === 'major' ? 7 : 2)
}

export function addObservation(db: DB, _actor: ID, inspectionId: ID, input: { text: string; severity: Observation['severity']; fixBy: string; photo?: Photo }) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  if (!i || i.status !== 'requested') return
  let ncrCode: string | undefined
  if (input.severity === 'major') {
    db.counters.NCR = (db.counters.NCR ?? 0) + 1
    ncrCode = `NCR-${String(db.counters.NCR).padStart(3, '0')}`
  }
  i.observations.push({ id: nextId(db, 'ob'), ...input, ncrCode, status: 'open', raisedAt: nowISO() })
  syncInspection(i)
}

export function removeObservation(db: DB, _actor: ID, inspectionId: ID, obsId: ID) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  if (!i || i.status !== 'requested') return
  i.observations = i.observations.filter((o) => o.id !== obsId || o.status !== 'open' || !!o.fixedAt)
  syncInspection(i)
}

/** QC on a reinspection: the fix holds, or it does not */
export function verifyObservation(db: DB, _actor: ID, inspectionId: ID, obsId: ID, holds: boolean) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  const o = i?.observations.find((x) => x.id === obsId)
  if (!i || !o || i.status !== 'requested') return
  if (holds) {
    o.status = 'closed'
    o.closedAt = nowISO()
  } else {
    o.status = 'open'
    o.closedAt = undefined
    o.fixBy = fixByFor(o.severity)
  }
  syncInspection(i)
}

export function canApprove(i: Inspection) {
  return i.checks.every((c) => c.result === 'ok' || c.result === 'na') && i.observations.every((o) => o.status === 'closed')
}

export function decideInspection(db: DB, actor: ID, inspectionId: ID, decision: 'approve' | 'rework') {
  const i = db.inspections.find((x) => x.id === inspectionId)
  const unit = i && db.units.find((u) => u.id === i.unitId)
  const us = i && db.unitStages.find((x) => x.id === i.unitStageId)
  if (!i || !unit || !us || i.status !== 'requested') return
  const what = label(db, unit, i.stageId)
  if (decision === 'approve') {
    if (!canApprove(i)) return
    i.status = 'approved'
    i.decidedAt = nowISO()
    if (i.kind === 'before') {
      // Cleared to start: the work goes ahead, and QC inspects it again when done
      us.status = 'in_progress'
      us.startedAt = us.startedAt ?? nowISO()
      ping(db, actor, unit.engineerId, 'Cleared to start', `${i.code}: ${what}`, unit.projectId)
      log(db, unit.projectId, actor, `cleared ${what} to start (${i.code})`)
    } else {
      us.status = 'approved'
      us.approvedAt = nowISO()
      advance(db, unit)
      ping(db, actor, unit.engineerId, 'Approved by QC', `${i.code}: ${what}. Can be billed.`, unit.projectId)
      log(db, unit.projectId, actor, `approved ${what} (${i.code})`)
    }
  } else {
    if (!i.observations.some((o) => o.status !== 'closed')) return
    i.status = 'rework'
    i.decidedAt = nowISO()
    us.status = 'rework'
    const open = i.observations.filter((o) => o.status !== 'closed')
    const ncrs = open.filter((o) => o.ncrCode)
    ping(db, actor, unit.engineerId, ncrs.length ? `Sent back with ${ncrs.map((o) => o.ncrCode).join(', ')}` : 'Sent back for rework', `${i.code}: ${what}, ${open.length} ${open.length === 1 ? 'fault' : 'faults'}`, unit.projectId)
    if (ncrs.length) {
      const pm = db.projects.find((p) => p.id === unit.projectId)?.pmId
      if (pm) ping(db, actor, pm, `${ncrs[0].ncrCode} raised`, `${what}: ${ncrs[0].text}`, unit.projectId)
    }
    log(db, unit.projectId, actor, `sent ${what} back with ${open.length} ${open.length === 1 ? 'fault' : 'faults'} (${i.code})`)
  }
  syncInspection(i)
  if (decision === 'approve' && i.kind !== 'before') {
    void syncMutation('PATCH', `/v1/build/units/${encodeURIComponent(unit.id)}`, { doneThrough: unit.doneThrough }, 'unit.update', { id: unit.id, projectId: unit.projectId, doneThrough: unit.doneThrough })
  }
}

export function markFixed(db: DB, actor: ID, inspectionId: ID, obsId: ID, note: string, photo?: Photo) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  const o = i?.observations.find((x) => x.id === obsId)
  if (!i || !o || i.status !== 'rework') return
  o.status = 'fixed'
  o.fixedNote = note || undefined
  o.fixedPhoto = photo
  o.fixedAt = nowISO()
  void actor
  syncInspection(i)
}

export function askReinspection(db: DB, actor: ID, inspectionId: ID) {
  const i = db.inspections.find((x) => x.id === inspectionId)
  const unit = i && db.units.find((u) => u.id === i.unitId)
  const us = i && db.unitStages.find((x) => x.id === i.unitStageId)
  if (!i || !unit || !us || i.status !== 'rework') return
  if (i.observations.some((o) => o.status === 'open')) return
  i.status = 'requested'
  i.round++
  // QC looks at what failed again; checks that passed stay passed
  i.checks.forEach((c) => { if (c.result === 'fault') c.result = undefined })
  i.requestedAt = nowISO()
  i.decidedAt = undefined
  us.status = i.kind === 'before' ? 'check_before' : 'qc'
  ping(db, actor, i.inspectorId, 'Reinspection asked for', `${i.code}: ${label(db, unit, i.stageId)}`, unit.projectId)
  log(db, unit.projectId, actor, `fixed the faults on ${label(db, unit, i.stageId)} and asked QC to look again (${i.code})`)
  syncInspection(i)
}

/** This week's plan for an engineer, made on first use */
function planFor(db: DB, projectId: ID, engineerId: ID) {
  const monday = mondayOf(todayIST())
  let plan = db.weekPlans.find((p) => p.projectId === projectId && p.engineerId === engineerId && p.weekOf <= todayIST() && addDays(p.weekOf, 7) > todayIST())
  if (!plan) {
    plan = { id: nextId(db, 'wk'), projectId, engineerId, weekOf: monday, postedAt: nowISO(), lines: [] }
    db.weekPlans.push(plan)
  }
  return plan
}

export function addPlanLines(db: DB, actor: ID, projectId: ID, engineerId: ID, lines: Omit<PlanLine, 'id'>[]) {
  const plan = planFor(db, projectId, engineerId)
  for (const l of lines) {
    if (l.unitId && plan.lines.some((x) => x.unitId === l.unitId && x.stageId === l.stageId)) continue
    plan.lines.push({ id: nextId(db, 'pl'), ...l })
  }
  log(db, projectId, actor, `added ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} to the week plan`)
  void syncMutation('POST', '/v1/sync/mutations', {
    mutations: [{ id: `wp-${Date.now()}`, kind: 'week_plan.save', payload: { id: plan.id, projectId, engineerId, weekOf: plan.weekOf, postedAt: plan.postedAt, lines: plan.lines } }],
  }, 'week_plan.save', { id: plan.id, projectId, engineerId, weekOf: plan.weekOf, lines: plan.lines })
}

export function removePlanLine(db: DB, _actor: ID, planId: ID, lineId: ID) {
  const plan = db.weekPlans.find((p) => p.id === planId)
  if (!plan) return
  plan.lines = plan.lines.filter((l) => l.id !== lineId)
  void syncMutation('POST', '/v1/sync/mutations', {
    mutations: [{ id: `wp-${Date.now()}`, kind: 'week_plan.save', payload: { id: plan.id, projectId: plan.projectId, engineerId: plan.engineerId, weekOf: plan.weekOf, postedAt: plan.postedAt, lines: plan.lines } }],
  }, 'week_plan.save', { id: plan.id, projectId: plan.projectId, engineerId: plan.engineerId, weekOf: plan.weekOf, lines: plan.lines })
}

export function togglePlanLine(db: DB, _actor: ID, planId: ID, lineId: ID) {
  const plan = db.weekPlans.find((p) => p.id === planId)
  const l = plan?.lines.find((x) => x.id === lineId)
  if (!plan || !l?.text) return
  l.done = !l.done
  void syncMutation('POST', '/v1/sync/mutations', {
    mutations: [{ id: `wp-${Date.now()}`, kind: 'week_plan.save', payload: { id: plan.id, projectId: plan.projectId, engineerId: plan.engineerId, weekOf: plan.weekOf, postedAt: plan.postedAt, lines: plan.lines } }],
  }, 'week_plan.save', { id: plan.id, projectId: plan.projectId, engineerId: plan.engineerId, weekOf: plan.weekOf, lines: plan.lines })
}

/** Save marks on a photo wherever it is kept: inspections, faults, stage photos, daily reports, site updates */
export function markPhoto(db: DB, actor: ID, photoId: ID, marks: Photo['marks']) {
  const hit = (p?: Photo) => {
    if (p?.id !== photoId) return false
    p.marks = marks?.length ? marks : undefined
    return true
  }
  let found: { projectId: ID; where: string } | undefined
  for (const i of db.inspections) {
    if (i.photos.some(hit) || i.observations.some((o) => hit(o.photo) || hit(o.fixedPhoto))) { found = { projectId: i.projectId, where: i.code }; break }
  }
  if (!found) for (const us of db.unitStages) if (us.photos.some(hit)) { found = { projectId: us.projectId, where: 'a stage photo' }; break }
  if (!found) for (const d of db.dprs) if (d.photos.some(hit)) { found = { projectId: d.projectId, where: d.code }; break }
  if (!found) for (const u of db.siteUpdates) if (u.photos?.some(hit)) { found = { projectId: u.projectId, where: u.code }; break }
  if (found) log(db, found.projectId, actor, `marked up a photo on ${found.where} (${marks?.length ?? 0} ${marks?.length === 1 ? 'mark' : 'marks'})`)
  return !!found
}
