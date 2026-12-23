import { Hono } from 'hono'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { canAccessProject, stripProjectFinancials } from '../lib/scope'

export const bootstrapRoutes = new Hono<HonoAppEnv>()
bootstrapRoutes.use('*', requireAuth)

bootstrapRoutes.get('/', async (c) => {
  const user = c.get('auth')
  const db = c.env.DB

  const [
    company,
    orgs,
    users,
    projects,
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
    boqItems,
    materialStock,
    storeRequests,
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
    attachments,
    conversations,
    conversationMembers,
    messages,
    notifications,
  ] = await Promise.all([
    db.prepare(`SELECT * FROM companies LIMIT 1`).first(),
    db.prepare(`SELECT * FROM organizations WHERE deleted_at IS NULL ORDER BY name`).all(),
    db
      .prepare(
        `SELECT id, company_id, org_id, name, initials, title, role, department, phone_e164,
                email, responsibility, units_label, avatar_key, is_active, is_demo_account
         FROM users WHERE deleted_at IS NULL ORDER BY name`,
      )
      .all(),
    db.prepare(`SELECT * FROM projects WHERE deleted_at IS NULL ORDER BY name`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM zones ORDER BY sort_order ASC`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM work_packages WHERE deleted_at IS NULL`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM milestones`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM stage_defs ORDER BY stage_order ASC`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM units WHERE deleted_at IS NULL`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM unit_stages`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM inspections WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 300`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM issues WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM rfis WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM ncrs WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM approvals WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM daily_reports WHERE deleted_at IS NULL ORDER BY report_date DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM site_updates WHERE deleted_at IS NULL ORDER BY at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM boq_items WHERE deleted_at IS NULL`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM material_stock`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM store_requests WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM material_passes WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM indents WHERE deleted_at IS NULL ORDER BY raised_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM material_requests WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM purchase_orders WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM deliveries WHERE deleted_at IS NULL ORDER BY expected_date DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM goods_receipts WHERE deleted_at IS NULL ORDER BY at DESC LIMIT 200`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM reconciliations WHERE deleted_at IS NULL ORDER BY prepared_at DESC LIMIT 200`).all<Record<string, unknown>>(),
    user.canSeeFinance
      ? db.prepare(`SELECT * FROM invoices WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).all<Record<string, unknown>>()
      : Promise.resolve({ results: [] as Record<string, unknown>[] }),
    db.prepare(`SELECT * FROM week_plans WHERE deleted_at IS NULL ORDER BY posted_at DESC LIMIT 100`).all<Record<string, unknown>>(),
    db.prepare(`SELECT * FROM headcounts ORDER BY count_date DESC LIMIT 100`).all<Record<string, unknown>>(),
    db
      .prepare(
        `SELECT * FROM attachments WHERE deleted_at IS NULL ${user.canSeeFinance ? '' : 'AND is_financial = 0'} ORDER BY created_at DESC LIMIT 400`,
      )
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
         ORDER BY m.created_at ASC LIMIT 400`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>(),
    db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`)
      .bind(user.id)
      .all<Record<string, unknown>>(),
  ])

  const scopedProjects = projects.results
    .filter((p) => canAccessProject(user, String(p.id)))
    .map((p) => stripProjectFinancials(p, user.canSeeFinance))

  const allowedProjectIds = new Set(scopedProjects.map((p) => String(p.id)))
  const filterByProject = (rows: Record<string, unknown>[]) =>
    rows.filter((r) => !r.project_id || allowedProjectIds.has(String(r.project_id)))

  const scopedIssues = filterByProject(issues.results).map((i) => {
    if (user.canSeeFinance) return i
    const copy = { ...i }
    delete copy.financial_impact
    return copy
  })

  const membersByConv = new Map<string, string[]>()
  for (const cm of conversationMembers.results) {
    const arr = membersByConv.get(cm.conversation_id) || []
    arr.push(cm.user_id)
    membersByConv.set(cm.conversation_id, arr)
  }

  return c.json({
    me: user,
    company,
    organizations: orgs.results,
    users: users.results,
    projects: scopedProjects,
    zones: filterByProject(zones.results),
    workPackages: filterByProject(workPackages.results),
    milestones: filterByProject(milestones.results),
    stageDefs: filterByProject(stageDefs.results),
    units: filterByProject(units.results),
    unitStages: filterByProject(unitStages.results),
    inspections: filterByProject(inspections.results),
    tasks: filterByProject(tasks.results),
    issues: scopedIssues,
    rfis: filterByProject(rfis.results),
    ncrs: filterByProject(ncrs.results),
    approvals: filterByProject(approvals.results).map((a) => {
      if (user.canSeeFinance) return a
      const copy = { ...a }
      delete copy.amount
      return copy
    }),
    dailyReports: filterByProject(dailyReports.results),
    siteUpdates: filterByProject(siteUpdates.results),
    boqItems: filterByProject(boqItems.results).map((b) => {
      if (user.canSeeFinance) return b
      const copy = { ...b }
      delete copy.rate
      return copy
    }),
    materialStock: filterByProject(materialStock.results),
    storeRequests: filterByProject(storeRequests.results),
    materialPasses: filterByProject(passes.results),
    indents: filterByProject(indents.results),
    materialRequests: filterByProject(materialRequests.results),
    purchaseOrders: filterByProject(purchaseOrders.results).map((po) => {
      if (user.canSeeFinance) return po
      const copy = { ...po }
      delete copy.total_inr
      return copy
    }),
    deliveries: filterByProject(deliveries.results),
    goodsReceipts: filterByProject(goodsReceipts.results),
    reconciliations: filterByProject(reconciliations.results),
    invoices: user.canSeeFinance ? filterByProject(invoices.results) : [],
    weekPlans: filterByProject(weekPlans.results),
    headcounts: filterByProject(headcounts.results),
    attachments: filterByProject(attachments.results),
    conversations: conversations.results.map((conv) => ({
      ...conv,
      memberIds: membersByConv.get(String(conv.id)) || [],
    })),
    messages: messages.results,
    notifications: notifications.results,
    syncedAt: new Date().toISOString(),
  })
})
