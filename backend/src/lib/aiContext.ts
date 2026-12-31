import type { AuthUser } from '../types'
import type { SafeAskItem, SanitizedAiResponse } from './aiSecurity'
import { getAllowedProjectIds } from './scope'

export interface AiContextPacket {
  scopeLabel: string
  allowedProjectIds: string[]
  allowedRefMap: Map<string, { kind: string; id: string; label: string }>
  codeToRef: Map<string, { kind: string; id: string; label: string; item: SafeAskItem }>
  contextJson: string
  summaryCounts: {
    projects: number
    tasks: number
    issues: number
    ncrs: number
    approvals: number
    inspections: number
    safetyRecords: number
    storeRequests: number
    materialReturns: number
  }
}

export interface SessionHistoryTurn {
  prompt: string
  summary: string
}

const GREETING_RX =
  /^(hi+|hey+|hello+|hlo+|hai+|yo+|namaste|good\s*(morning|afternoon|evening|day)|gm|ge|ga)(\s+(orbit|ai|there|team|assistant))?$/i
const THANKS_RX = /^(thanks?|thank\s*you|thx|ty|ok(ay)?|got\s*it|cool|great|awesome|nice|perfect|sure|alright)$/i
const HELP_RX = /^(help|what\s+can\s+you\s+do|who\s+are\s+you|how\s+do\s+you\s+work|capabilities)$/i

function roleCapabilitiesLine(role: AuthUser['role']): string {
  switch (role) {
    case 'executive':
      return 'approvals waiting on you, portfolio delays, budget vs. spent, or project progress'
    case 'project_lead':
      return 'cross-project blockers, open NCRs, store indents to order, or weekly site progress'
    case 'project_manager':
      return "delayed villas, engineers' week plans, overdue rework, open NCRs, or material holds"
    case 'site_engineer':
      return "this week's targets, faults & NCRs assigned to you, QC status, or store requests"
    case 'qc':
      return 'inspections waiting for QC, rework past its fix date, or open NCRs'
    case 'safety':
      return 'open safety hazards, active Permits-to-Work (PTW), or recent site inspections'
    case 'stores':
      return 'material requests to issue, extra materials returning from site, low stock, or incoming POs'
    default:
      return 'your assigned projects, tasks, issues, NCRs, or site operations'
  }
}

/**
 * Tier-0 Instant Conversational Fast-Path (< 5 ms, ₹0 tokens).
 * Runs strictly AFTER Layer 2 security inspection so blocked probes never slip through.
 */
export function matchConversationalFastPath(
  prompt: string,
  user: AuthUser,
  projectName?: string,
): SanitizedAiResponse | null {
  const clean = prompt
    .trim()
    .replace(/[!?.।,\s]+$/g, '')
    .replace(/\s+/g, ' ')
  if (!clean || clean.length > 48) return null

  const firstName = user.name.trim().split(/\s+/)[0] || user.name
  const scopeText = projectName
    ? `${projectName} (${user.companyName || 'your organization'})`
    : user.companyName || 'your assigned projects'
  const caps = roleCapabilitiesLine(user.role)

  if (GREETING_RX.test(clean)) {
    return {
      text: `Hi ${firstName}! I'm Orbit AI, ready on ${scopeText}. Ask me about ${caps}.`,
      items: [],
      sources: [],
      actions: [],
    }
  }

  if (THANKS_RX.test(clean)) {
    return {
      text: `Happy to help, ${firstName}. Let me know whenever you want to check ${caps}.`,
      items: [],
      sources: [],
      actions: [],
    }
  }

  if (HELP_RX.test(clean)) {
    return {
      text: `I'm Orbit AI for ${scopeText}. I read your live scoped project records and can help you track ${caps} — and remember follow-up questions within this chat.`,
      items: [],
      sources: [],
      actions: [],
    }
  }

  return null
}

/**
 * Compact sliding context window (last 6 turns, strictly scoped to company_id + user_id + session_id).
 * Keeps follow-up questions accurate while capping input tokens (~450 tokens max).
 */
export async function loadSessionWindow(
  db: D1Database,
  companyId: string,
  userId: string,
  sessionId: string,
  limit = 6,
): Promise<SessionHistoryTurn[]> {
  if (!sessionId) return []
  const rows = await db
    .prepare(
      `SELECT prompt_text, response_json
       FROM ai_turns
       WHERE company_id = ? AND user_id = ? AND session_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(companyId, userId, sessionId, limit)
    .all<{ prompt_text: string; response_json: string }>()
    .catch(() => ({ results: [] }))

  return rows.results.reverse().map((r) => {
    let summary = ''
    try {
      const parsed = JSON.parse(r.response_json) as { text?: string; items?: Array<{ title?: string }> }
      const base = String(parsed.text || '').slice(0, 220)
      const titles = (parsed.items || [])
        .slice(0, 3)
        .map((it) => it.title)
        .filter(Boolean)
        .join('; ')
      summary = titles ? `${base} [Cited: ${titles.slice(0, 140)}]` : base
    } catch {
      summary = ''
    }
    return {
      prompt: r.prompt_text.slice(0, 180),
      summary,
    }
  })
}

/**
 * Layer 1 SQL-Level RBAC Context Builder.
 * Strictly enforces: Organization (company_id) -> Assigned Projects -> Assigned Users -> Role-Relevant Work.
 * Strips all financial fields when !user.canSeeFinance so restricted numbers NEVER enter the LLM prompt.
 */
export async function buildScopedAiContext(
  db: D1Database,
  user: AuthUser,
  requestedProjectId?: string | null,
  prompt = '',
): Promise<AiContextPacket> {
  const q = prompt.toLowerCase()
  const wantStore =
    user.role === 'stores' ||
    /store|stock|material|cement|steel|return|indent|pass|po\b|order|deliver|short|warehouse/.test(q)
  const wantSafety =
    user.role === 'safety' || /safe|ptw|permit|hazard|toolbox|accident|incident|hse/.test(q)
  const wantQc =
    user.role === 'qc' || /qc|inspect|rework|ncr|fault|quality|villa|floor|plumb|corner/.test(q)
  const wantApproval =
    user.role === 'executive' ||
    user.role === 'project_lead' ||
    /approv|decide|decision|po\b|budget|money|bill|invoice|cost|spend/.test(q)
  const wantPlan =
    user.role === 'site_engineer' ||
    user.role === 'project_manager' ||
    /week|plan|engineer|target|progress|hold/.test(q)

  const allowedRefMap = new Map<string, { kind: string; id: string; label: string }>()
  const codeToRef = new Map<string, { kind: string; id: string; label: string; item: SafeAskItem }>()
  const register = (kind: string, id: string, label: string, code?: string, item?: SafeAskItem) => {
    allowedRefMap.set(`${kind}:${id}`, { kind, id, label })
    if (code && code.length >= 3 && item) {
      codeToRef.set(code.toUpperCase(), { kind, id, label, item })
    }
  }

  const company = await db
    .prepare(`SELECT id, name, city, currency FROM companies WHERE id = ? LIMIT 1`)
    .bind(user.companyId)
    .first<{ id: string; name: string; city: string; currency: string }>()

  const allAllowedPids = getAllowedProjectIds(user)
  const targetPids =
    requestedProjectId && requestedProjectId !== 'all' && allAllowedPids.includes(requestedProjectId)
      ? [requestedProjectId]
      : allAllowedPids

  if (targetPids.length === 0) {
    return {
      scopeLabel: `${company?.name || 'Your Organization'} · No projects assigned`,
      allowedProjectIds: [],
      allowedRefMap,
      codeToRef,
      contextJson: JSON.stringify({
        organization: { name: company?.name || 'Orbit', city: company?.city || '' },
        user: { name: user.name, role: user.role, title: user.title },
        projects: [],
        note: 'No projects are assigned to this user yet.',
      }),
      summaryCounts: {
        projects: 0,
        tasks: 0,
        issues: 0,
        ncrs: 0,
        approvals: 0,
        inspections: 0,
        safetyRecords: 0,
        storeRequests: 0,
        materialReturns: 0,
      },
    }
  }

  const ph = targetPids.map(() => '?').join(', ')

  const [
    projectsRes,
    usersRes,
    tasksRes,
    issuesRes,
    ncrsRes,
    approvalsRes,
    inspectionsRes,
    safetyRes,
    storeReqsRes,
    returnsRes,
    passesRes,
    boqRes,
    posRes,
    weekPlansRes,
  ] = await Promise.all([
    db
      .prepare(
        `SELECT id, code, name, short_name, location, form, stage, status, progress,
                plan_planned_finish, plan_likely_finish, homes_total, homes_sold, safe_days,
                money_budget, money_spent, money_bills_waiting
         FROM projects WHERE company_id = ? AND id IN (${ph}) AND deleted_at IS NULL`,
      )
      .bind(user.companyId, ...targetPids)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT id, name, title, role, units_label FROM users WHERE company_id = ? AND deleted_at IS NULL`)
      .bind(user.companyId)
      .all<{ id: string; name: string; title: string; role: string; units_label: string | null }>(),
    user.role === 'site_engineer'
      ? db
          .prepare(
            `SELECT id, code, title, project_id, assignee_id, status, priority, due_date, blocked_reason
             FROM tasks WHERE project_id IN (${ph}) AND (assignee_id = ? OR creator_id = ?) AND deleted_at IS NULL
             ORDER BY due_date ASC LIMIT 10`,
          )
          .bind(...targetPids, user.id, user.id)
          .all<Record<string, unknown>>()
      : db
          .prepare(
            `SELECT id, code, title, project_id, assignee_id, status, priority, due_date, blocked_reason
             FROM tasks WHERE project_id IN (${ph}) AND status != 'done' AND deleted_at IS NULL
             ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, due_date ASC LIMIT 10`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>(),
    user.role === 'site_engineer'
      ? db
          .prepare(
            `SELECT id, code, title, category, project_id, owner_id, status, priority, due_date, is_delay_issue, delay_days, location
             FROM issues WHERE project_id IN (${ph}) AND (owner_id = ? OR creator_id = ?) AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT 12`,
          )
          .bind(...targetPids, user.id, user.id)
          .all<Record<string, unknown>>()
      : db
          .prepare(
            `SELECT id, code, title, category, project_id, owner_id, status, priority, due_date, is_delay_issue, delay_days, location
             FROM issues WHERE project_id IN (${ph}) AND status != 'resolved' AND deleted_at IS NULL
             ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, created_at DESC LIMIT 10`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, ncr_code, title, project_id, severity, location, status, assigned_to_id, fix_by
         FROM ncrs WHERE project_id IN (${ph}) AND status NOT IN ('closed', 'void') AND deleted_at IS NULL
         ORDER BY fix_by ASC LIMIT 10`,
      )
      .bind(...targetPids)
      .all<Record<string, unknown>>(),
    (user.canSeeFinance || user.role === 'project_lead') && wantApproval
      ? db
          .prepare(
            `SELECT id, code, type, title, project_id, approver_id, status, priority, due_date, amount
             FROM approvals WHERE project_id IN (${ph}) AND status = 'pending' AND deleted_at IS NULL
             ORDER BY due_date ASC LIMIT 8`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['qc', 'project_manager', 'project_lead', 'site_engineer', 'executive'].includes(user.role) && wantQc
      ? db
          .prepare(
            `SELECT id, code, project_id, unit_id, stage_id, kind, status, inspector_id, requested_at
             FROM inspections WHERE project_id IN (${ph}) AND status IN ('requested', 'rework') AND deleted_at IS NULL
             ORDER BY requested_at DESC LIMIT 8`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['safety', 'project_manager', 'project_lead', 'executive', 'qc'].includes(user.role) && wantSafety
      ? db
          .prepare(
            `SELECT id, code, project_id, kind, title, location, status, severity, permit_type, permit_valid_until, attendees_count
             FROM safety_inspections WHERE project_id IN (${ph}) AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT 8`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] as Record<string, unknown>[] }))
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['stores', 'site_engineer', 'project_manager', 'project_lead', 'executive'].includes(user.role) && wantStore
      ? db
          .prepare(
            `SELECT id, code, project_id, item_id, qty, issued_qty, needed_by, status, requested_by_id, note
             FROM store_requests WHERE project_id IN (${ph}) AND status IN ('open', 'part_issued') AND deleted_at IS NULL
             ORDER BY needed_by ASC LIMIT 8`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['stores', 'site_engineer', 'project_manager', 'project_lead'].includes(user.role) && wantStore
      ? db
          .prepare(
            `SELECT id, code, project_id, item_id, qty, status, reason, engineer_id, at
             FROM material_returns WHERE project_id IN (${ph}) AND status = 'pending' AND deleted_at IS NULL
             ORDER BY at DESC LIMIT 6`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['stores', 'project_manager', 'project_lead', 'executive'].includes(user.role) && wantStore
      ? db
          .prepare(
            `SELECT id, pass_code, project_id, pass_type, title, urgency, status, needed_by
             FROM material_passes WHERE project_id IN (${ph}) AND status NOT IN ('completed', 'void') AND deleted_at IS NULL
             ORDER BY created_at DESC LIMIT 6`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['stores', 'project_manager', 'project_lead', 'site_engineer'].includes(user.role) && wantStore
      ? db
          .prepare(
            `SELECT id, project_id, code, name, unit, boq_qty, carried_json
             FROM boq_items WHERE project_id IN (${ph}) AND deleted_at IS NULL LIMIT 12`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['stores', 'project_manager', 'project_lead', 'executive'].includes(user.role) && wantStore
      ? db
          .prepare(
            `SELECT id, code, po_scope, project_id, status, delivery_date, total_inr, description
             FROM purchase_orders WHERE project_id IN (${ph}) AND status IN ('pending', 'approved', 'part_received', 'in_transit') AND deleted_at IS NULL
             ORDER BY delivery_date ASC LIMIT 6`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    ['site_engineer', 'project_manager', 'project_lead'].includes(user.role) && wantPlan
      ? db
          .prepare(
            `SELECT id, project_id, engineer_id, week_of, lines_json
             FROM week_plans WHERE project_id IN (${ph}) AND deleted_at IS NULL
             ORDER BY week_of DESC LIMIT 6`,
          )
          .bind(...targetPids)
          .all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
  ])

  const userById = new Map(usersRes.results.map((u) => [u.id, u.name]))
  const projById = new Map(projectsRes.results.map((p) => [String(p.id), String(p.short_name || p.name)]))
  const boqById = new Map(boqRes.results.map((b) => [String(b.id), `${String(b.name)} (${String(b.unit)})`]))

  const projects = projectsRes.results.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.short_name || p.name,
    location: p.location,
    form: p.form,
    status: p.status,
    progressPct: p.progress,
    plannedFinish: p.plan_planned_finish,
    likelyFinish: p.plan_likely_finish,
    safeDays: p.safe_days,
    homesSold: `${p.homes_sold}/${p.homes_total}`,
    ...(user.canSeeFinance
      ? {
          budgetInr: p.money_budget,
          spentInr: p.money_spent,
          billsWaitingInr: p.money_bills_waiting,
        }
      : {}),
  }))

  const tasks = tasksRes.results.map((t) => {
    const id = String(t.id)
    const code = String(t.code)
    const label = `${code} ${String(t.title)}`
    const projName = projById.get(String(t.project_id)) || ''
    const assignee = userById.get(String(t.assignee_id)) || 'Team'
    const ref = { kind: 'task', id }
    register('task', id, label, code, {
      title: `${code} · ${String(t.title)}`,
      lines: [`${projName} · ${String(t.status)} · Due ${String(t.due_date)} · ${assignee}`],
      ref,
    })
    return {
      ref,
      code,
      title: t.title,
      project: projName,
      projectId: t.project_id,
      assignee,
      status: t.status,
      priority: t.priority,
      due: t.due_date,
      blockedReason: t.blocked_reason || undefined,
    }
  })

  const issues = issuesRes.results.map((i) => {
    const id = String(i.id)
    const code = String(i.code)
    const label = `${code} ${String(i.title)}`
    const projName = projById.get(String(i.project_id)) || ''
    const owner = userById.get(String(i.owner_id)) || 'Team'
    const ref = { kind: 'issue', id }
    register('issue', id, label, code, {
      title: `${code} · ${String(i.title)}`,
      lines: [`${projName} · ${String(i.category)} · ${String(i.status)} · Owner: ${owner}`],
      ref,
    })
    return {
      ref,
      code,
      title: i.title,
      category: i.category,
      project: projName,
      projectId: i.project_id,
      owner,
      status: i.status,
      priority: i.priority,
      due: i.due_date,
      location: i.location,
      delayDays: i.is_delay_issue === 1 ? i.delay_days : undefined,
    }
  })

  const ncrs = ncrsRes.results.map((n) => {
    const id = String(n.id)
    const code = String(n.ncr_code)
    const label = `${code} ${String(n.title)}`
    const assignedTo = userById.get(String(n.assigned_to_id)) || 'Site team'
    const ref = { kind: 'ncr', id }
    register('ncr', id, label, code, {
      title: `${code} · ${String(n.title)}`,
      lines: [`${String(n.location || '')} · ${String(n.severity)} · Fix by ${String(n.fix_by)} · ${assignedTo}`],
      ref,
    })
    return {
      ref,
      code,
      title: n.title,
      project: projById.get(String(n.project_id)),
      severity: n.severity,
      status: n.status,
      assignedTo,
      fixBy: n.fix_by,
      location: n.location,
    }
  })

  const approvals = approvalsRes.results.map((a) => {
    const id = String(a.id)
    const code = String(a.code)
    const label = `${code} ${String(a.title)}`
    const approver = userById.get(String(a.approver_id)) || 'Approver'
    const projName = projById.get(String(a.project_id)) || ''
    const ref = { kind: 'approval', id }
    register('approval', id, label, code, {
      title: `${code} · ${String(a.title)}`,
      lines: [`${projName} · Due ${String(a.due_date)} · Approver: ${approver}`],
      ref,
    })
    return {
      ref,
      code,
      type: a.type,
      title: a.title,
      project: projName,
      approver,
      due: a.due_date,
      priority: a.priority,
      ...(user.canSeeFinance && a.amount != null ? { amountInr: a.amount } : {}),
    }
  })

  const inspections = inspectionsRes.results.map((ins) => {
    const id = String(ins.id)
    const code = String(ins.code)
    const label = `${code} Inspection (${String(ins.status)})`
    const inspector = userById.get(String(ins.inspector_id)) || 'QC'
    const ref = { kind: 'inspection', id }
    register('inspection', id, label, code, {
      title: `${code} · Inspection`,
      lines: [`${String(ins.kind)} · ${String(ins.status)} · Inspector: ${inspector}`],
      ref,
    })
    return {
      ref,
      code,
      project: projById.get(String(ins.project_id)),
      kind: ins.kind,
      status: ins.status,
      inspector,
      requestedAt: ins.requested_at,
    }
  })

  const storeRequests = storeReqsRes.results.map((sr) => {
    const id = String(sr.id)
    const code = String(sr.code)
    const mat = boqById.get(String(sr.item_id)) || String(sr.item_id)
    const label = `${code} ${mat}`
    const ref = { kind: 'store_request', id }
    register('store_request', id, label, code, {
      title: `${code} · ${mat}`,
      lines: [`Qty ${String(sr.qty)} (issued ${String(sr.issued_qty)}) · Needed ${String(sr.needed_by)}`],
      ref,
    })
    return {
      ref,
      code,
      project: projById.get(String(sr.project_id)),
      material: mat,
      qty: sr.qty,
      issuedQty: sr.issued_qty,
      neededBy: sr.needed_by,
      status: sr.status,
      requestedBy: userById.get(String(sr.requested_by_id)) || 'Engineer',
    }
  })

  const materialPasses = passesRes.results.map((p) => {
    const id = String(p.id)
    const code = String(p.pass_code)
    const label = `${code} ${String(p.title)}`
    const ref = { kind: 'material_pass', id }
    register('material_pass', id, label, code, {
      title: `${code} · ${String(p.title)}`,
      lines: [`${String(p.pass_type)} · ${String(p.status)} · Needed ${String(p.needed_by || 'soon')}`],
      ref,
    })
    return {
      ref,
      code,
      type: p.pass_type,
      title: p.title,
      urgency: p.urgency,
      status: p.status,
      neededBy: p.needed_by,
    }
  })

  const purchaseOrders = posRes.results.map((po) => {
    const id = String(po.id)
    const code = String(po.code)
    const label = `${code} ${String(po.description || 'PO')}`
    const ref = { kind: 'purchase_order', id }
    register('purchase_order', id, label, code, {
      title: `${code} · ${String(po.description || 'Purchase Order')}`,
      lines: [`${String(po.status)} · Delivery ${String(po.delivery_date || 'TBD')}`],
      ref,
    })
    return {
      ref,
      code,
      scope: po.po_scope,
      project: projById.get(String(po.project_id)),
      status: po.status,
      deliveryDate: po.delivery_date,
      description: po.description,
      ...(user.canSeeFinance && po.total_inr != null ? { totalInr: po.total_inr } : {}),
    }
  })

  const materialReturns = returnsRes.results.map((r) => ({
    code: r.code,
    project: projById.get(String(r.project_id)),
    material: boqById.get(String(r.item_id)) || String(r.item_id),
    qty: r.qty,
    reason: r.reason,
    from: userById.get(String(r.engineer_id)) || 'Site Engineer',
  }))

  const lowStock = boqRes.results
    .map((b) => {
      let carried = { received: 0, issued: 0 }
      try {
        carried = JSON.parse(String(b.carried_json || '{}'))
      } catch {
        /* ignore */
      }
      const inStore = Math.max(0, Number(carried.received || 0) - Number(carried.issued || 0))
      return { name: b.name, unit: b.unit, inStore, boqQty: b.boq_qty }
    })
    .sort((a, b) => a.inStore - b.inStore)
    .slice(0, 8)

  const safetyRecords = safetyRes.results.map((s) => ({
    code: s.code,
    project: projById.get(String(s.project_id)),
    kind: s.kind,
    title: s.title,
    location: s.location,
    status: s.status,
    severity: s.severity,
    permitType: s.permit_type || undefined,
    permitValidUntil: s.permit_valid_until || undefined,
    attendeesCount: s.attendees_count || undefined,
  }))

  const weekPlans = weekPlansRes.results
    .filter((wp) => user.role !== 'site_engineer' || String(wp.engineer_id) === user.id)
    .slice(0, 6)
    .map((wp) => {
      let lineCount = 0
      try {
        lineCount = (JSON.parse(String(wp.lines_json || '[]')) as unknown[]).length
      } catch {
        /* ignore */
      }
      return {
        project: projById.get(String(wp.project_id)),
        engineer: userById.get(String(wp.engineer_id)) || 'Engineer',
        weekOf: wp.week_of,
        targetsCount: lineCount,
      }
    })

  const payload = {
    today: new Date().toISOString().slice(0, 10),
    organization: { name: company?.name || 'Orbit', city: company?.city || '' },
    user: {
      name: user.name,
      role: user.role,
      title: user.title,
      canSeeFinance: user.canSeeFinance,
      unitsLabel: user.unitsLabel || undefined,
    },
    projects,
    tasks,
    issues,
    ncrs,
    ...(approvals.length ? { approvals } : {}),
    ...(inspections.length ? { inspections } : {}),
    ...(safetyRecords.length ? { safetyRecords } : {}),
    ...(storeRequests.length ? { storeRequests } : {}),
    ...(materialReturns.length ? { comingBackFromSite: materialReturns } : {}),
    ...(materialPasses.length ? { materialPasses } : {}),
    ...(purchaseOrders.length ? { purchaseOrders } : {}),
    ...(lowStock.length && ['stores', 'project_manager', 'project_lead'].includes(user.role)
      ? { stockSnapshot: lowStock }
      : {}),
    ...(weekPlans.length ? { weekPlans } : {}),
  }

  const scopeLabel =
    projects.length === 1
      ? `${company?.name || 'Org'} · ${String(projects[0].name)}`
      : `${company?.name || 'Org'} · ${projects.length} assigned projects`

  return {
    scopeLabel,
    allowedProjectIds: targetPids,
    allowedRefMap,
    codeToRef,
    contextJson: JSON.stringify(payload),
    summaryCounts: {
      projects: projects.length,
      tasks: tasks.length,
      issues: issues.length,
      ncrs: ncrs.length,
      approvals: approvals.length,
      inspections: inspections.length,
      safetyRecords: safetyRecords.length,
      storeRequests: storeRequests.length,
      materialReturns: materialReturns.length,
    },
  }
}
