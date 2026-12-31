import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv, AuthUser } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, getAllowedProjectIds } from '../lib/scope'
import { getSyncVersion } from '../lib/syncVersion'
import { checkAiBudgetAndRateLimit, estimateCost } from '../lib/aiBudget'
import { buildScopedAiContext } from '../lib/aiContext'
import { sanitizeAiText } from '../lib/aiSecurity'

export const summaryRoutes = new Hono<HonoAppEnv>()
summaryRoutes.use('*', requireAuth)

export type SummaryTone = 'tint' | 'alert' | 'quiet'

export interface SummaryTrigger {
  text: string
  tone?: SummaryTone
  to?: string
}

export type SummaryPiece = string | SummaryTrigger
export type SummarySentence = SummaryPiece[]

export interface DailySummaryPayload {
  role: AuthUser['role']
  mode: 'home' | 'project'
  projectId: string | null
  scopeLabel: string
  generatedAt: string
  sentences: SummarySentence[]
  metrics: {
    projectsCount: number
    openTasks: number
    blockedItems: number
    openNcrs: number
    pendingApprovals: number
    pendingStoreRequests: number
    openSafetyHazards: number
  }
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`
const verb = (n: number) => (n === 1 ? 'is' : 'are')

function joined(items: SummaryPiece[]): SummaryPiece[] {
  return items.flatMap((item, i) => {
    if (i === 0) return [item]
    return [i === items.length - 1 ? ' and ' : ', ', item]
  })
}

function fmtInrShort(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0'
  if (amount >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(2).replace(/\.00$/, '')} Cr`
  if (amount >= 1_00_000) return `₹${(amount / 1_00_000).toFixed(1).replace(/\.0$/, '')} L`
  return `₹${Math.round(amount).toLocaleString('en-IN')}`
}

function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return 'TBD'
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(d)
}

function todayIst(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00'
  return `${get('year')}-${get('month')}-${get('day')}`
}

function projectsSentence(
  projects: Array<{ id: string; short_name: string; status: string; progress: number; plan_likely_finish: string | null }>,
): SummarySentence {
  const link = (p: { id: string; short_name: string }): SummaryTrigger => ({
    text: p.short_name,
    tone: 'quiet',
    to: `/projects/${p.id}`,
  })
  if (projects.length === 0) return ['No active projects are assigned to your account yet.']
  if (projects.length === 1) {
    const p = projects[0]
    const state = p.status === 'delayed' ? 'late' : p.status === 'at_risk' ? 'may be late' : 'on time'
    const finish = p.plan_likely_finish ? `, likely finish ${fmtDateShort(p.plan_likely_finish)}` : ''
    return [link(p), ` is ${p.progress}% done and ${state}${finish}.`]
  }
  const late = projects.filter((p) => p.status === 'delayed').map(link)
  const risky = projects.filter((p) => p.status === 'at_risk').map(link)
  if (!late.length && !risky.length) return [`All ${projects.length} assigned projects are on time.`]
  const lateIs = late.length === 1 ? 'is' : 'are'
  if (late.length && risky.length) return [...joined(late), ` ${lateIs} late. `, ...joined(risky), ' may be late.']
  if (late.length) return [...joined(late), ` ${lateIs} late.`]
  return [...joined(risky), ' may be late.']
}

async function computeDailySummary(
  db: D1Database,
  user: AuthUser,
  requestedProjectId: string | null,
  mode: 'home' | 'project',
): Promise<DailySummaryPayload> {
  const allAllowedPids = getAllowedProjectIds(user)
  const targetPids =
    requestedProjectId && requestedProjectId !== 'all' && allAllowedPids.includes(requestedProjectId)
      ? [requestedProjectId]
      : allAllowedPids

  const today = todayIst()
  const generatedAt = new Date().toISOString()

  if (targetPids.length === 0) {
    return {
      role: user.role,
      mode,
      projectId: requestedProjectId,
      scopeLabel: `${user.companyName || 'Orbit'} · No assigned projects`,
      generatedAt,
      sentences: [['No projects are assigned to your account yet. Contact your Orbit administrator.']],
      metrics: {
        projectsCount: 0,
        openTasks: 0,
        blockedItems: 0,
        openNcrs: 0,
        pendingApprovals: 0,
        pendingStoreRequests: 0,
        openSafetyHazards: 0,
      },
    }
  }

  const ph = targetPids.map(() => '?').join(', ')

  const [
    projectsRes,
    tasksRes,
    issuesRes,
    ncrsRes,
    approvalsRes,
    inspectionsRes,
    storeReqsRes,
    returnsRes,
    indentsRes,
    posRes,
    safetyRes,
    deliveriesRes,
    unitsRes,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT id, short_name, name, form, status, progress, plan_likely_finish, safe_days
         FROM projects WHERE company_id = ? AND id IN (${ph}) AND deleted_at IS NULL`,
      )
      .bind(user.companyId, ...targetPids)
      .all<{
        id: string
        short_name: string
        name: string
        form: string
        status: string
        progress: number
        plan_likely_finish: string | null
        safe_days: number
      }>(),
    db
      .prepare(
        `SELECT id, project_id, assignee_id, status, priority, due_date, blocked_reason
         FROM tasks WHERE project_id IN (${ph}) AND status != 'done' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{
        id: string
        project_id: string
        assignee_id: string | null
        status: string
        priority: string
        due_date: string | null
        blocked_reason: string | null
      }>(),
    db
      .prepare(
        `SELECT id, project_id, category, owner_id, escalated_json, status, priority, title
         FROM issues WHERE project_id IN (${ph}) AND status != 'resolved' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{
        id: string
        project_id: string
        category: string
        owner_id: string | null
        escalated_json: string | null
        status: string
        priority: string
        title: string
      }>(),
    db
      .prepare(
        `SELECT id, project_id, unit_id, assigned_to_id, status, severity, fix_by
         FROM ncrs WHERE project_id IN (${ph}) AND status NOT IN ('closed', 'void') AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{
        id: string
        project_id: string
        unit_id: string | null
        assigned_to_id: string | null
        status: string
        severity: string
        fix_by: string | null
      }>(),
    db
      .prepare(
        `SELECT id, project_id, approver_id, status, amount
         FROM approvals WHERE project_id IN (${ph}) AND status = 'pending' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; approver_id: string | null; status: string; amount: number | null }>(),
    db
      .prepare(
        `SELECT id, project_id, unit_id, inspector_id, kind, status, requested_at, observations_json
         FROM inspections WHERE project_id IN (${ph}) AND status IN ('requested', 'rework') AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{
        id: string
        project_id: string
        unit_id: string | null
        inspector_id: string | null
        kind: string
        status: string
        requested_at: string | null
        observations_json: string | null
      }>(),
    db
      .prepare(
        `SELECT id, project_id, requested_by_id, status
         FROM store_requests WHERE project_id IN (${ph}) AND status IN ('open', 'part_issued') AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; requested_by_id: string | null; status: string }>(),
    db
      .prepare(
        `SELECT id, project_id, engineer_id, status
         FROM material_returns WHERE project_id IN (${ph}) AND status = 'pending' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; engineer_id: string | null; status: string }>(),
    db
      .prepare(
        `SELECT id, project_id, status
         FROM indents WHERE project_id IN (${ph}) AND status = 'pending' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; status: string }>(),
    db
      .prepare(
        `SELECT id, project_id, status, delivery_date, total_inr
         FROM purchase_orders WHERE project_id IN (${ph}) AND status IN ('pending', 'approved', 'part_received', 'in_transit') AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; status: string; delivery_date: string | null; total_inr: number | null }>(),
    db
      .prepare(
        `SELECT id, project_id, kind, status
         FROM safety_inspections WHERE project_id IN (${ph}) AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; kind: string; status: string }>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        `SELECT id, project_id, status
         FROM deliveries WHERE project_id IN (${ph}) AND status = 'delayed' AND deleted_at IS NULL`,
      )
      .bind(...targetPids)
      .all<{ id: string; project_id: string; status: string }>()
      .catch(() => ({ results: [] })),
    user.role === 'site_engineer'
      ? db
          .prepare(`SELECT id, project_id FROM units WHERE project_id IN (${ph}) AND engineer_id = ?`)
          .bind(...targetPids, user.id)
          .all<{ id: string; project_id: string }>()
          .catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] as Array<{ id: string; project_id: string }> }),
  ])

  const projects = projectsRes.results
  const primaryProject = projects[0]
  const base = primaryProject ? `/projects/${primaryProject.id}` : '/projects'

  const blockedTasks = tasksRes.results.filter((t) => t.status === 'blocked' || Boolean(t.blocked_reason))
  const blockedIssues = issuesRes.results.filter((i) => i.status === 'blocked' || i.priority === 'critical')
  const totalBlocked = blockedTasks.length + blockedIssues.length
  const openNcrs = ncrsRes.results
  const overdueNcrs = openNcrs.filter((n) => n.fix_by && n.fix_by < today)
  const myApprovals = approvalsRes.results.filter((a) => a.approver_id === user.id)
  const pendingStorePOs = posRes.results.filter((p) => p.status === 'pending')
  const latePOs = posRes.results.filter(
    (p) => (p.status === 'approved' || p.status === 'part_received') && p.delivery_date && p.delivery_date < today,
  )
  const openSafetyHazards = issuesRes.results.filter((i) => i.category === 'Safety')
  const activePtws = safetyRes.results.filter((s) => s.kind === 'ptw' && s.status === 'active')
  const waitingInspections = inspectionsRes.results.filter((i) => i.status === 'requested')
  const reworkInspections = inspectionsRes.results.filter((i) => i.status === 'rework')
  const overdueRework = reworkInspections.filter((i) => {
    try {
      const obs = JSON.parse(i.observations_json || '[]') as Array<{ status?: string; fixBy?: string }>
      return obs.some((o) => o.status === 'open' && o.fixBy && o.fixBy < today)
    } catch {
      return false
    }
  })

  const scopeLabel =
    projects.length === 1
      ? `${user.companyName || 'Orbit'} · ${primaryProject.short_name}`
      : `${user.companyName || 'Orbit'} · ${projects.length} projects`

  const metrics = {
    projectsCount: projects.length,
    openTasks: tasksRes.results.length,
    blockedItems: totalBlocked,
    openNcrs: openNcrs.length,
    pendingApprovals: myApprovals.length + (user.role === 'executive' ? pendingStorePOs.length : 0),
    pendingStoreRequests: storeReqsRes.results.length,
    openSafetyHazards: openSafetyHazards.length,
  }

  let sentences: SummarySentence[] = []

  // Project Overview mode (single-project live Orbit Summary for every role)
  if (mode === 'project' && primaryProject) {
    const unitWord = primaryProject.form === 'villa' ? 'villa' : 'floor'
    const s1 = projectsSentence([primaryProject])
    const alerts: SummaryPiece[] = []
    if (totalBlocked > 0) {
      alerts.push({ text: plural(totalBlocked, 'stopped job'), tone: 'alert', to: `${base}/work` })
    }
    if (openNcrs.length > 0) {
      alerts.push({ text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` })
    }
    if (waitingInspections.length > 0) {
      alerts.push({
        text: plural(waitingInspections.length, 'QC inspection'),
        tone: 'tint',
        to: `${base}/quality`,
      })
    }
    if (storeReqsRes.results.length > 0) {
      alerts.push({
        text: plural(storeReqsRes.results.length, 'store request'),
        tone: 'tint',
        to: `${base}/stores?view=requests`,
      })
    }
    const s2: SummarySentence = alerts.length
      ? ['Active on site: ', ...joined(alerts), '.']
      : [`All ${unitWord} workstreams are moving with no stopped jobs or open NCRs.`]

    const s3: SummarySentence =
      overdueRework.length > 0 || openSafetyHazards.length > 0
        ? [
            ...(overdueRework.length > 0
              ? [
                  { text: plural(overdueRework.length, 'rework item'), tone: 'alert' as const, to: `${base}/quality?tab=rework` },
                  ' past its fix date. ',
                ]
              : []),
            ...(openSafetyHazards.length > 0
              ? [
                  { text: plural(openSafetyHazards.length, 'safety hazard'), tone: 'alert' as const, to: `${base}/safety` },
                  ` open (${primaryProject.safe_days} safe days).`,
                ]
              : [`${primaryProject.safe_days} incident-free safe days logged.`]),
          ]
        : [`${primaryProject.safe_days} incident-free safe days logged across ${primaryProject.short_name}.`]

    sentences = [s1, s2, s3]
  } else if (user.role === 'executive' || user.role === 'super_admin') {
    const approvalCount = myApprovals.length + pendingStorePOs.length
    const approvalVal = user.canSeeFinance
      ? myApprovals.reduce((s, a) => s + Number(a.amount || 0), 0) +
        pendingStorePOs.reduce((s, p) => s + Number(p.total_inr || 0), 0)
      : 0
    const escalations = issuesRes.results.filter((i) => {
      if (!i.escalated_json) return false
      try {
        const esc = JSON.parse(i.escalated_json) as { toId?: string }
        return esc.toId === user.id
      } catch {
        return false
      }
    }).length
    const lateDeliveries = deliveriesRes.results.length + latePOs.length

    const approvalsTrig: SummaryTrigger = {
      text: approvalCount ? plural(approvalCount, 'approval') : 'approvals',
      tone: approvalCount ? 'tint' : 'quiet',
      to: '/work?view=approvals',
    }
    const escTrig: SummaryTrigger = {
      text: escalations ? plural(escalations, 'escalation') : 'escalations',
      tone: escalations ? 'alert' : 'quiet',
      to: '/work?flag=escalated',
    }
    const worth = user.canSeeFinance && approvalVal > 0 ? ` worth ${fmtInrShort(approvalVal)}` : ''

    const s1: SummarySentence =
      approvalCount && escalations
        ? [approvalsTrig, `${worth} ${verb(approvalCount)} waiting for you, along with `, escTrig, '.']
        : approvalCount
          ? [approvalsTrig, `${worth} ${verb(approvalCount)} waiting for your sign-off. No escalations pending.`]
          : escalations
            ? [escTrig, ` ${verb(escalations)} waiting for your decision. No pending approvals.`]
            : ['Nothing is waiting on your desk — no ', approvalsTrig, ' or ', escTrig, '.']

    const s2: SummarySentence = [
      totalBlocked > 0
        ? { text: plural(totalBlocked, 'stopped job'), tone: 'alert', to: '/work?flag=stopped' }
        : 'No stopped jobs',
      ' across sites, ',
      openNcrs.length > 0
        ? { text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` }
        : 'no open NCRs',
      lateDeliveries > 0 ? ', and ' : '.',
      ...(lateDeliveries > 0
        ? [{ text: plural(lateDeliveries, 'late delivery', 'late deliveries'), tone: 'alert' as const, to: '/work?flag=delayed' }, '.']
        : []),
    ]

    sentences = [s1, s2, projectsSentence(projects)]
  } else if (user.role === 'project_lead') {
    const indentsCount = indentsRes.results.length
    const leadAsks: SummaryPiece[] = []
    if (myApprovals.length > 0) {
      leadAsks.push({ text: plural(myApprovals.length, 'approval'), tone: 'tint', to: '/work?view=approvals' })
    }
    if (openNcrs.length > 0) {
      leadAsks.push({ text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` })
    }
    if (indentsCount > 0) {
      leadAsks.push({ text: plural(indentsCount, 'store indent'), tone: 'tint', to: `${base}/stores?view=indents` })
    }
    const s1: SummarySentence = leadAsks.length
      ? ['Across your projects, ', ...joined(leadAsks), ' need attention.']
      : ['All assigned projects are clear with no pending approvals, NCRs, or indents.']

    const s2: SummarySentence = [
      totalBlocked > 0
        ? { text: plural(totalBlocked, 'blocked job'), tone: 'alert', to: '/work?flag=stopped' }
        : 'No blocked jobs',
      ' on site',
      overdueRework.length > 0 ? ' and ' : '.',
      ...(overdueRework.length > 0
        ? [{ text: plural(overdueRework.length, 'overdue rework item'), tone: 'alert' as const, to: `${base}/quality?tab=rework` }, '.']
        : []),
    ]
    sentences = [s1, s2, projectsSentence(projects)]
  } else if (user.role === 'project_manager') {
    const myTasks = tasksRes.results.filter((t) => t.assignee_id === user.id)
    const indentsCount = indentsRes.results.length
    const asks: SummaryPiece[] = []
    if (myTasks.length > 0) asks.push({ text: plural(myTasks.length, 'task'), tone: 'tint', to: '/work' })
    if (openNcrs.length > 0) asks.push({ text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` })
    if (indentsCount > 0) asks.push({ text: plural(indentsCount, 'indent'), tone: 'tint', to: `${base}/stores?view=indents` })

    const s1: SummarySentence = asks.length
      ? ['Waiting for you: ', ...joined(asks), '.']
      : ['Your manager queue is clear today.']

    const s2: SummarySentence = [
      overdueRework.length > 0
        ? { text: plural(overdueRework.length, 'rework item'), tone: 'alert', to: `${base}/quality?tab=rework` }
        : 'No rework items',
      overdueRework.length > 0 ? ' past fix date. ' : ' past fix date. ',
      waitingInspections.length > 0
        ? { text: plural(waitingInspections.length, 'QC inspection'), tone: 'tint', to: `${base}/quality` }
        : 'No inspections',
      ' waiting for QC.',
    ]

    const s3: SummarySentence =
      latePOs.length > 0 || storeReqsRes.results.length > 0
        ? [
            ...(storeReqsRes.results.length > 0
              ? [{ text: plural(storeReqsRes.results.length, 'store request'), tone: 'tint' as const, to: `${base}/stores?view=requests` }, ' open. ']
              : []),
            ...(latePOs.length > 0
              ? [{ text: plural(latePOs.length, 'purchase order'), tone: 'alert' as const, to: `${base}/stores?view=orders` }, ` ${verb(latePOs.length)} running late.`]
              : []),
          ]
        : projectsSentence(projects)

    sentences = [s1, s2, s3]
  } else if (user.role === 'site_engineer') {
    const myUnitIds = new Set(unitsRes.results.map((u) => u.id))
    const myTasks = tasksRes.results.filter((t) => t.assignee_id === user.id)
    const myRework = reworkInspections.filter((i) => i.unit_id && myUnitIds.has(i.unit_id))
    const myWaiting = waitingInspections.filter((i) => i.unit_id && myUnitIds.has(i.unit_id))
    const myNcrs = openNcrs.filter(
      (n) => n.assigned_to_id === user.id || (n.unit_id && myUnitIds.has(n.unit_id)),
    )
    const myStoreReqs = storeReqsRes.results.filter((r) => r.requested_by_id === user.id)

    const s1: SummarySentence =
      myRework.length + myNcrs.length > 0
        ? [
            'You have ',
            ...(myRework.length > 0
              ? [{ text: plural(myRework.length, 'site fault'), tone: 'alert' as const, to: `${base}/quality?tab=rework` }]
              : []),
            ...(myRework.length > 0 && myNcrs.length > 0 ? [' and '] : []),
            ...(myNcrs.length > 0
              ? [{ text: plural(myNcrs.length, 'open NCR'), tone: 'alert' as const, to: `${base}/ncrs` }]
              : []),
            ' to fix on your units.',
          ]
        : ['No open faults or NCRs on your assigned units today.']

    const s2: SummarySentence = [
      myWaiting.length > 0
        ? { text: plural(myWaiting.length, 'stage'), tone: 'tint', to: `${base}/quality` }
        : 'No stages',
      ' waiting with QC. ',
      myTasks.length > 0
        ? { text: plural(myTasks.length, 'task'), tone: 'tint', to: '/work' }
        : 'No tasks',
      ' assigned to you.',
    ]

    const s3: SummarySentence =
      myStoreReqs.length > 0
        ? [
            { text: plural(myStoreReqs.length, 'warehouse request'), tone: 'tint', to: `${base}/stores?view=requests` },
            ` ${verb(myStoreReqs.length)} open for your site work.`,
          ]
        : [projectsSentence(projects)[0] || 'Your assigned site is up to date.', ...(projectsSentence(projects).slice(1))]

    sentences = [s1, s2, s3]
  } else if (user.role === 'qc') {
    const myWaiting = waitingInspections.filter((i) => i.inspector_id === user.id)
    const holdPoints = waitingInspections.filter((i) => i.kind === 'before')

    const s1: SummarySentence =
      waitingInspections.length > 0
        ? [
            { text: plural(waitingInspections.length, 'inspection'), tone: 'tint', to: `${base}/quality` },
            ` ${verb(waitingInspections.length)} waiting for QC`,
            myWaiting.length > 0 ? ` (${myWaiting.length} in your personal queue)` : '',
            holdPoints.length > 0 ? `, including ${plural(holdPoints.length, 'pre-pour hold point')}.` : '.',
          ]
        : ['Your QC inspection queue is completely clear right now.']

    const s2: SummarySentence = [
      overdueRework.length > 0
        ? { text: plural(overdueRework.length, 'rework item'), tone: 'alert', to: `${base}/quality?tab=rework` }
        : 'No rework',
      overdueRework.length > 0 ? ' past its fix date. ' : ' past its fix date. ',
      openNcrs.length > 0
        ? { text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` }
        : 'No open NCRs',
      overdueNcrs.length > 0 ? ` (${overdueNcrs.length} overdue).` : ' active on site.',
    ]

    sentences = [s1, s2, projectsSentence(projects)]
  } else if (user.role === 'safety') {
    const minSafeDays = Math.min(...projects.map((p) => p.safe_days ?? 0))
    const s1: SummarySentence =
      openSafetyHazards.length > 0
        ? [
            { text: plural(openSafetyHazards.length, 'open safety hazard'), tone: 'alert', to: '/work' },
            ` ${verb(openSafetyHazards.length)} active across site. `,
            activePtws.length > 0
              ? { text: plural(activePtws.length, 'Permit-to-Work', 'Permits-to-Work'), tone: 'tint', to: `${base}/safety` }
              : 'No active Permits-to-Work',
            activePtws.length > 0 ? ` ${verb(activePtws.length)} live today.` : ' right now.',
          ]
        : [
            `All clear — no open safety hazards (${minSafeDays} incident-free safe days). `,
            activePtws.length > 0
              ? { text: plural(activePtws.length, 'active Permit-to-Work'), tone: 'tint', to: `${base}/safety` }
              : 'No active Permits-to-Work',
            ' today.',
          ]

    const s2: SummarySentence =
      openNcrs.length > 0
        ? [
            { text: plural(openNcrs.length, 'open NCR'), tone: 'alert', to: `${base}/ncrs` },
            ` ${verb(openNcrs.length)} tracked across quality and HSE.`,
          ]
        : ['Zero open NCRs requiring HSE follow-up.']

    sentences = [s1, s2, projectsSentence(projects)]
  } else if (user.role === 'stores') {
    const toIssue = storeReqsRes.results.length
    const returnsCount = returnsRes.results.length
    const incomingCount = posRes.results.length
    const indentsCount = indentsRes.results.length

    const s1: SummarySentence =
      toIssue > 0 || returnsCount > 0
        ? [
            ...(toIssue > 0
              ? [{ text: plural(toIssue, 'site request'), tone: 'tint' as const, to: `${base}/stores?view=requests` }, ' to issue']
              : ['No pending site requests']),
            returnsCount > 0 ? ' and ' : '.',
            ...(returnsCount > 0
              ? [
                  { text: plural(returnsCount, 'material return'), tone: 'alert' as const, to: `${base}/stores?view=returns` },
                  ' coming back from site to check in.',
                ]
              : []),
          ]
        : ['Warehouse counter is clear — all site requests are issued and no returns are waiting.']

    const s2: SummarySentence = [
      incomingCount > 0
        ? { text: plural(incomingCount, 'incoming order'), tone: latePOs.length > 0 ? 'alert' : 'tint', to: `${base}/stores?view=orders` }
        : 'No incoming procurement orders',
      latePOs.length > 0 ? ` (${latePOs.length} running late). ` : ' scheduled. ',
      indentsCount > 0
        ? { text: plural(indentsCount, 'indent'), tone: 'quiet', to: `${base}/stores?view=indents` }
        : 'No indents',
      ' waiting with the PM.',
    ]

    sentences = [s1, s2, projectsSentence(projects)]
  } else {
    sentences = [
      [
        tasksRes.results.length > 0
          ? { text: plural(tasksRes.results.length, 'open task'), tone: 'tint', to: '/work' }
          : 'No open tasks',
        ' across your assigned sites.',
      ],
      projectsSentence(projects),
    ]
  }

  return {
    role: user.role,
    mode,
    projectId: requestedProjectId && requestedProjectId !== 'all' ? requestedProjectId : null,
    scopeLabel,
    generatedAt,
    sentences,
    metrics,
  }
}

summaryRoutes.get('/daily', async (c) => {
  const user = c.get('auth')
  const projectId = c.req.query('projectId') || 'all'
  const mode = c.req.query('mode') === 'project' ? 'project' : 'home'

  if (projectId !== 'all' && !canAccessProject(user, projectId)) {
    return c.json({ error: 'You do not have access to this project.', code: 'UNASSIGNED_PROJECT_DENIED' }, 403)
  }

  const syncVer = await getSyncVersion(c.env, user.companyId)
  const cacheKey = `summary:daily:v1:${user.companyId}:${user.id}:${user.role}:${mode}:${projectId}:${syncVer}`
  const cached = await c.env.KV.get(cacheKey)
  if (cached) {
    try {
      return c.json({ ...(JSON.parse(cached) as DailySummaryPayload), cached: true })
    } catch {
      /* recompute */
    }
  }

  const payload = await computeDailySummary(c.env.DB, user, projectId, mode)
  await c.env.KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 900 })
  return c.json({ ...payload, cached: false })
})

const aiBriefSchema = z.object({
  projectId: z.string().max(64).optional(),
  mode: z.enum(['home', 'project']).optional(),
})

async function callBriefModel(
  env: HonoAppEnv['Bindings'],
  systemInstruction: string,
  userMessage: string,
): Promise<{ text: string; model: string; inputTokens: number; outputTokens: number; cachedTokens: number }> {
  const apiKey = env.GEMINI_API_KEY
  if (!apiKey) throw new Error('NO_KEY')

  const candidates = [
    ...new Set([env.GEMINI_MODEL, 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3-flash-preview'].filter(Boolean) as string[]),
  ]

  const baseHost = env.AI_GATEWAY_URL
    ? env.AI_GATEWAY_URL.replace(/\/$/, '')
    : 'https://generativelanguage.googleapis.com'

  for (const model of candidates) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20_000)
    try {
      const res = await fetch(
        `${baseHost}/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          signal: ctrl.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: userMessage }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 450,
              thinkingConfig: { thinkingLevel: 'MEDIUM' },
            },
          }),
        },
      )
      if (!res.ok) continue
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
        usageMetadata?: {
          promptTokenCount?: number
          candidatesTokenCount?: number
          thoughtsTokenCount?: number
          cachedContentTokenCount?: number
        }
      }
      const parts = data.candidates?.[0]?.content?.parts || []
      const text = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join(' ')
        .trim()
      if (text) {
        return {
          text,
          model,
          inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0),
          cachedTokens: data.usageMetadata?.cachedContentTokenCount ?? 0,
        }
      }
    } catch {
      /* try next candidate */
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error('ALL_MODELS_FAILED')
}

summaryRoutes.post('/ai-brief', async (c) => {
  const startedAt = Date.now()
  const user = c.get('auth')
  const parsed = aiBriefSchema.safeParse(await c.req.json().catch(() => ({})))
  if (!parsed.success) {
    return c.json({ error: 'Invalid request', code: 'VALIDATION_ERROR' }, 400)
  }

  const projectId = parsed.data.projectId || 'all'
  const mode = parsed.data.mode || 'home'

  if (projectId !== 'all' && !canAccessProject(user, projectId)) {
    return c.json({ error: 'You do not have access to this project.', code: 'UNASSIGNED_PROJECT_DENIED' }, 403)
  }

  const syncVer = await getSyncVersion(c.env, user.companyId)
  const cacheKey = `summary:aibrief:v1:${user.companyId}:${user.id}:${user.role}:${mode}:${projectId}:${syncVer}`
  const cached = await c.env.KV.get(cacheKey)
  if (cached) {
    try {
      return c.json({ ...(JSON.parse(cached) as Record<string, unknown>), cached: true })
    } catch {
      /* recompute */
    }
  }

  const budget = await checkAiBudgetAndRateLimit(c.env, user)
  if (!budget.allowed) {
    return c.json({ error: budget.message || 'AI usage limit reached.', code: budget.code || 'AI_LIMIT_REACHED' }, 429)
  }

  const ctx = await buildScopedAiContext(c.env.DB, user, projectId, 'daily priority summary blockers rework store safety')
  const financeRule = user.canSeeFinance
    ? 'Mention key financial numbers only if directly relevant.'
    : 'STRICT: Never mention rupee amounts, budgets, or invoices.'

  const sys = [
    'You are Orbit AI writing a 2-sentence daily operational highlight for a construction professional on mobile.',
    `User: ${user.name} (${user.title}, role: ${user.role}) in ${user.companyName || 'Assigned Organization'}.`,
    `Mode: ${mode === 'project' ? 'Single-project executive & site overview' : 'Personal daily home briefing'}.`,
    'Rules: Plain crisp English (max 55 words, 2 sentences). Highlight the single highest-priority action first. Cite exact record codes from JSON only. No markdown, no bullet lists, no code, no internal keys or IPs.',
    financeRule,
  ].join('\n')

  let briefText = ''
  let usedModel = 'orbit-grounded-brief'
  let inputTokens = 0
  let outputTokens = 0
  let costUsd = 0
  let costInr = 0

  try {
    const res = await callBriefModel(c.env, sys, `SCOPED_DATA:\n${ctx.contextJson}`)
    briefText = sanitizeAiText(res.text).slice(0, 500)
    usedModel = res.model
    inputTokens = res.inputTokens
    outputTokens = res.outputTokens
    const cost = estimateCost(usedModel, inputTokens, outputTokens, res.cachedTokens)
    costUsd = cost.costUsd
    costInr = cost.costInr
  } catch {
    const fallback = await computeDailySummary(c.env.DB, user, projectId, mode)
    briefText = fallback.sentences
      .slice(0, 2)
      .map((s) => s.map((p) => (typeof p === 'string' ? p : p.text)).join(''))
      .join(' ')
  }

  const out = {
    brief: briefText,
    model: usedModel,
    scopeLabel: ctx.scopeLabel,
    generatedAt: new Date().toISOString(),
  }

  const bg = Promise.all([
    c.env.DB.prepare(
      `INSERT INTO ai_usage_logs (id, company_id, user_id, role, model, input_tokens, output_tokens, cost_usd, cost_inr, cached, latency_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    )
      .bind(
        `ailog-${crypto.randomUUID().slice(0, 10)}`,
        user.companyId,
        user.id,
        user.role,
        usedModel,
        inputTokens,
        outputTokens,
        costUsd,
        costInr,
        Date.now() - startedAt,
      )
      .run(),
    usedModel !== 'orbit-grounded-brief'
      ? c.env.KV.put(cacheKey, JSON.stringify(out), { expirationTtl: 1800 })
      : Promise.resolve(),
  ])
  try {
    c.executionCtx.waitUntil(bg.catch(() => {}))
  } catch {
    void bg.catch(() => {})
  }

  return c.json({ ...out, cached: false })
})
