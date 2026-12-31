import { Hono } from 'hono'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import {
  canAccessProject,
  canManageUsers,
  stripApprovalFinancials,
  stripProjectFinancials,
  stripPurchaseOrderFinancials,
} from '../lib/scope'
import { getSyncVersion } from '../lib/syncVersion'

export const bootstrapRoutes = new Hono<HonoAppEnv>()
bootstrapRoutes.use('*', requireAuth)

bootstrapRoutes.get('/version', async (c) => {
  const user = c.get('auth')
  const version = await getSyncVersion(c.env, user.companyId)
  const etag = `"sync-${user.companyId}-${version}"`
  if (c.req.header('If-None-Match') === etag) {
    return c.body(null, 304)
  }
  c.header('ETag', etag)
  c.header('Cache-Control', 'no-cache')
  return c.json({ version, syncedAt: new Date().toISOString() })
})

bootstrapRoutes.get('/', async (c) => {
  const user = c.get('auth')
  const db = c.env.DB
  const since = c.req.query('since') || null
  const isAdmin = canManageUsers(user.role)

  // Compute SQL tenant + project scope filter upfront so D1 only reads rows the user can access
  const allProjectsRes = await db
    .prepare(`SELECT * FROM projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`)
    .bind(user.companyId)
    .all<Record<string, unknown>>()

  const scopedProjects = allProjectsRes.results
    .filter((p) => canAccessProject(user, String(p.id)))
    .map((p) => stripProjectFinancials(p, user.canSeeFinance))

  const pids = scopedProjects.map((p) => String(p.id))
  const hasProjects = pids.length > 0
  const placeholders = pids.map(() => '?').join(', ')

  const queryScoped = async (
    baseTable: string,
    opts?: {
      whereExtra?: string
      orderBy?: string
      limit?: number
      noSoftDelete?: boolean
      allowNullProject?: boolean
      updatedCol?: string
    },
  ): Promise<Record<string, unknown>[]> => {
    // Hard multi-tenant boundary: ALWAYS scope project-bound tables to this company's permitted project IDs
    // (even for executive & project_lead, so Org A can NEVER read Org B rows).
    if (!hasProjects && !opts?.allowNullProject) return []
    const conds: string[] = []
    const params: unknown[] = []
    if (!opts?.noSoftDelete) conds.push('deleted_at IS NULL')
    if (hasProjects) {
      conds.push(
        opts?.allowNullProject
          ? `(project_id IS NULL OR project_id IN (${placeholders}))`
          : `project_id IN (${placeholders})`,
      )
      params.push(...pids)
    } else if (opts?.allowNullProject) {
      conds.push('project_id IS NULL')
    }
    if (since && opts?.updatedCol) {
      conds.push(`${opts.updatedCol} >= ?`)
      params.push(since)
    }
    if (opts?.whereExtra) conds.push(opts.whereExtra)
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
    const order = opts?.orderBy ? `ORDER BY ${opts.orderBy}` : ''
    const limit = opts?.limit ? `LIMIT ${opts.limit}` : ''
    const sql = `SELECT * FROM ${baseTable} ${where} ${order} ${limit}`
    const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql)
    const res = await stmt.all<Record<string, unknown>>()
    return res.results
  }

  const [
    company,
    orgsRes,
    usersRes,
    userAssignmentsRes,
    zones,
    workPackages,
    milestones,
    stageDefs,
    units,
    unitStages,
    inspections,
    tasks,
    issues,
    rfis,
    ncrs,
    approvals,
    dailyReports,
    siteUpdates,
    commentsRes,
    boqItems,
    materialStock,
    storeRequests,
    issueNotes,
    materialUses,
    materialReturns,
    passes,
    indents,
    materialRequests,
    purchaseOrders,
    deliveries,
    goodsReceipts,
    reconciliations,
    invoices,
    weekPlans,
    headcounts,
    safetyInspections,
    attachments,
    reportSnapshots,
    realxImports,
    auditLogsRes,
    conversationsRes,
    conversationMembersRes,
    messagesRes,
    notificationsRes,
  ] = await Promise.all([
    db.prepare(`SELECT * FROM companies WHERE id = ? LIMIT 1`).bind(user.companyId).first(),
    db
      .prepare(`SELECT * FROM organizations WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`)
      .bind(user.companyId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT id, company_id, org_id, name, initials, title, role, department, phone_e164,
                email, responsibility, units_label, avatar_key, avatar_url, is_active, is_demo_account
         FROM users WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`,
      )
      .bind(user.companyId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT upa.user_id, upa.project_id, upa.tower_ids_json
         FROM user_project_assignments upa
         INNER JOIN users u ON u.id = upa.user_id
         INNER JOIN projects p ON p.id = upa.project_id
         WHERE u.company_id = ? AND p.company_id = ?`,
      )
      .bind(user.companyId, user.companyId)
      .all<{ user_id: string; project_id: string; tower_ids_json: string | null }>(),
    queryScoped('zones', { noSoftDelete: true, orderBy: 'sort_order ASC' }),
    queryScoped('work_packages'),
    queryScoped('milestones', { noSoftDelete: true }),
    queryScoped('stage_defs', { noSoftDelete: true, orderBy: 'stage_order ASC' }),
    queryScoped('units', { updatedCol: 'updated_at' }),
    queryScoped('unit_stages', { noSoftDelete: true, updatedCol: 'updated_at' }),
    queryScoped('inspections', { orderBy: 'requested_at DESC', limit: 350, updatedCol: 'updated_at' }),
    queryScoped('tasks', { orderBy: 'created_at DESC', limit: 350, updatedCol: 'updated_at' }),
    queryScoped('issues', { orderBy: 'created_at DESC', limit: 250, updatedCol: 'updated_at' }),
    queryScoped('rfis', { orderBy: 'created_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('ncrs', { orderBy: 'created_at DESC', limit: 250, updatedCol: 'updated_at' }),
    queryScoped('approvals', { orderBy: 'created_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('daily_reports', { orderBy: 'report_date DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('site_updates', { orderBy: 'at DESC', limit: 200, updatedCol: 'updated_at' }),
    db
      .prepare(
        `SELECT cm.* FROM comments cm
         INNER JOIN users u ON u.id = cm.author_id
         WHERE u.company_id = ? AND cm.deleted_at IS NULL
         ORDER BY cm.created_at ASC LIMIT 400`,
      )
      .bind(user.companyId)
      .all<Record<string, unknown>>(),
    queryScoped('boq_items'),
    queryScoped('material_stock', { noSoftDelete: true }),
    queryScoped('store_requests', { orderBy: 'requested_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('issue_notes', { orderBy: 'at DESC', limit: 200 }),
    queryScoped('material_uses', { orderBy: 'at DESC', limit: 200 }),
    queryScoped('material_returns', { orderBy: 'at DESC', limit: 200 }),
    queryScoped('material_passes', { orderBy: 'created_at DESC', limit: 250, updatedCol: 'updated_at' }),
    queryScoped('indents', { orderBy: 'raised_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('material_requests', { orderBy: 'created_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('purchase_orders', { orderBy: 'created_at DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('deliveries', { orderBy: 'expected_date DESC', limit: 200, updatedCol: 'updated_at' }),
    queryScoped('goods_receipts', { orderBy: 'at DESC', limit: 200 }),
    user.canSeeFinance
      ? queryScoped('reconciliations', { orderBy: 'prepared_at DESC', limit: 200, updatedCol: 'updated_at' })
      : Promise.resolve([] as Record<string, unknown>[]),
    user.canSeeFinance
      ? queryScoped('invoices', { orderBy: 'created_at DESC', limit: 200, updatedCol: 'updated_at' })
      : Promise.resolve([] as Record<string, unknown>[]),
    queryScoped('week_plans', { orderBy: 'posted_at DESC', limit: 100 }),
    queryScoped('headcounts', { noSoftDelete: true, orderBy: 'count_date DESC', limit: 100 }),
    queryScoped('safety_inspections', { orderBy: 'created_at DESC', limit: 200 }).catch(() => []),
    queryScoped('attachments', {
      allowNullProject: true,
      whereExtra: user.canSeeFinance ? undefined : 'is_financial = 0',
      orderBy: 'created_at DESC',
      limit: 500,
      updatedCol: 'updated_at',
    }),
    queryScoped('report_snapshots', { noSoftDelete: true, orderBy: 'created_at DESC', limit: 60 }).catch(() => []),
    queryScoped('realx_imports', { noSoftDelete: true, orderBy: 'at DESC', limit: 30 }).catch(() => []),
    db
      .prepare(
        `SELECT al.id, al.actor_id, al.action, al.entity_kind, al.entity_id, al.project_id, al.created_at
         FROM audit_logs al
         INNER JOIN users u ON u.id = al.actor_id
         WHERE u.company_id = ?
         ORDER BY al.created_at DESC LIMIT 120`,
      )
      .bind(user.companyId)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT c.*, cm.last_read_at FROM conversations c
         INNER JOIN conversation_members cm ON cm.conversation_id = c.id
         WHERE cm.user_id = ? AND c.deleted_at IS NULL
         ORDER BY c.updated_at DESC`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT conversation_id, user_id FROM conversation_members
         WHERE conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = ?)`,
      )
      .bind(user.id)
      .all<{ conversation_id: string; user_id: string }>(),
    db
      .prepare(
        `SELECT m.* FROM messages m
         INNER JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
         WHERE cm.user_id = ? AND m.deleted_at IS NULL
         ORDER BY m.created_at ASC LIMIT 500`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`)
      .bind(user.id)
      .all<Record<string, unknown>>(),
  ])

  const assignmentsByUser = new Map<string, { projectIds: string[]; towerIds: string[] }>()
  for (const a of userAssignmentsRes.results) {
    const cur = assignmentsByUser.get(a.user_id) || { projectIds: [], towerIds: [] }
    cur.projectIds.push(a.project_id)
    if (a.tower_ids_json) {
      try {
        cur.towerIds.push(...(JSON.parse(a.tower_ids_json) as string[]))
      } catch {
        /* ignore */
      }
    }
    assignmentsByUser.set(a.user_id, cur)
  }

  const sanitizedUsers = usersRes.results.map((u) => {
    const map = assignmentsByUser.get(String(u.id)) || { projectIds: [], towerIds: [] }
    const base = {
      id: u.id,
      company_id: u.company_id,
      org_id: u.org_id,
      name: u.name,
      initials: u.initials,
      title: u.title,
      role: u.role,
      department: u.department,
      responsibility: u.responsibility,
      units_label: u.units_label,
      avatar_key: u.avatar_key,
      avatar_url: u.avatar_url,
      is_active: u.is_active,
      projectIds: map.projectIds,
      towerIds: map.towerIds,
    }
    if (!isAdmin && String(u.id) !== user.id) return base
    return {
      ...base,
      phone_e164: u.phone_e164,
      email: u.email,
      is_demo_account: u.is_demo_account,
    }
  })

  const sanitizedOrgs =
    isAdmin || user.canSeeFinance
      ? orgsRes.results
      : orgsRes.results.map((o) => ({
          id: o.id,
          company_id: o.company_id,
          type: o.type,
          name: o.name,
          discipline: o.discipline,
          contact_name: o.contact_name,
          is_active: o.is_active,
        }))

  const scopedIssues = issues.map((i) => {
    if (user.canSeeFinance) return i
    const copy = { ...i }
    delete copy.financial_impact
    return copy
  })

  const membersByConv = new Map<string, string[]>()
  for (const cm of conversationMembersRes.results) {
    const arr = membersByConv.get(cm.conversation_id) || []
    arr.push(cm.user_id)
    membersByConv.set(cm.conversation_id, arr)
  }

  return c.json({
    me: user,
    company,
    organizations: sanitizedOrgs,
    users: sanitizedUsers,
    projects: scopedProjects,
    zones,
    workPackages,
    milestones,
    stageDefs,
    units,
    unitStages,
    inspections,
    tasks,
    issues: scopedIssues,
    rfis,
    ncrs,
    approvals: approvals.map((a) => stripApprovalFinancials(a, user.canSeeFinance)),
    dailyReports,
    siteUpdates,
    comments: commentsRes.results,
    boqItems: boqItems.map((b) => {
      if (user.canSeeFinance) return b
      const copy = { ...b }
      delete copy.rate
      return copy
    }),
    materialStock,
    storeRequests,
    issueNotes,
    materialUses,
    materialReturns,
    materialPasses: passes,
    indents,
    materialRequests,
    purchaseOrders: purchaseOrders.map((po) => stripPurchaseOrderFinancials(po, user.canSeeFinance)),
    deliveries,
    goodsReceipts,
    reconciliations,
    invoices,
    weekPlans,
    headcounts,
    safetyInspections,
    attachments,
    reportSnapshots,
    realxImports,
    activityLogs: auditLogsRes.results.filter((a) => !a.project_id || canAccessProject(user, String(a.project_id))),
    conversations: conversationsRes.results.map((conv) => ({
      ...conv,
      memberIds: membersByConv.get(String(conv.id)) || [],
    })),
    messages: messagesRes.results,
    notifications: notificationsRes.results,
    syncVersion: await getSyncVersion(c.env, user.companyId),
    deltaSince: since,
    syncedAt: new Date().toISOString(),
  })
})
