import { Hono } from 'hono'
import { z } from 'zod'
import type { HonoAppEnv } from '../types'
import { requireAuth } from '../middleware/auth'
import { generateSafeCode, isSuperAdmin } from '../lib/scope'
import { normalizePhoneE164 } from '../lib/crypto'
import { writeAuditLog } from '../lib/audit'
import { bumpSyncVersion } from '../lib/syncVersion'

export const superAdminRoutes = new Hono<HonoAppEnv>()

superAdminRoutes.use('*', requireAuth)
superAdminRoutes.use('*', async (c, next) => {
  const actor = c.get('auth')
  if (!isSuperAdmin(actor.role)) {
    return c.json({ error: 'Orbit Super-Admin access required.', code: 'SUPER_ADMIN_REQUIRED' }, 403)
  }
  await next()
})

/* ── Default Stage Templates (safe with composite PK (project_id, id)) ── */

interface StageTemplate {
  id: string
  name: string
  short: string
  group: 'Foundation' | 'Structure' | 'Walls and services' | 'Finishes'
  by: 'contractor' | 'survey'
  checkBefore?: boolean
  checklist: string[]
  beforeChecklist?: string[]
}

const STRUCTURE_BEFORE = [
  'Bars and spacing match bar bending schedule',
  'Shuttering level and props firm',
  'Plumbing and electrical sleeves in place',
  'Cover blocks placed',
]
const STRUCTURE_AFTER = [
  'Thickness and level checked',
  'No honeycombing or cracks',
  'Curing started for 7 days',
  'Concrete cube samples labelled',
]

const VILLA_STAGE_TEMPLATE: StageTemplate[] = [
  { id: 'st-setout', name: 'Setting out', short: 'SO', group: 'Foundation', by: 'survey', checklist: ['Grid lines match site plan', 'Corners verified with total station', 'Setbacks correct'] },
  { id: 'st-exc', name: 'Excavation', short: 'EX', group: 'Foundation', by: 'contractor', checklist: ['Depth matches foundation drawing', 'Bottom levelled and compacted', 'Sides safe'] },
  { id: 'st-pcc', name: 'Footing PCC', short: 'PC', group: 'Foundation', by: 'contractor', checklist: ['PCC 100 mm thick', 'Mix 1:4:8 specified', 'Top level checked'] },
  { id: 'st-ftg', name: 'Footings and columns to plinth', short: 'FT', group: 'Foundation', by: 'contractor', checkBefore: true, beforeChecklist: ['Bar size and spacing verified', 'Cover blocks 50 mm', 'Column starters aligned'], checklist: ['No honeycombing', 'Columns within 10 mm', 'Curing started'] },
  { id: 'st-plinth', name: 'Plinth beam and PCC', short: 'PL', group: 'Foundation', by: 'contractor', checklist: ['Plinth level checked', 'Anti-termite treated', 'Plinth PCC level'] },
  { id: 'st-s1', name: '1st slab', short: 'S1', group: 'Structure', by: 'contractor', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-s2', name: '2nd slab', short: 'S2', group: 'Structure', by: 'contractor', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-s3', name: '3rd slab', short: 'S3', group: 'Structure', by: 'contractor', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  { id: 'st-stair', name: 'Staircase concrete', short: 'SC', group: 'Structure', by: 'contractor', checklist: ['Risers and treads uniform', 'Waist slab thickness verified', 'No honeycombing'] },
  { id: 'st-block', name: 'Block work', short: 'BW', group: 'Walls and services', by: 'contractor', checklist: ['Blocks wetted, joints 10–12 mm', 'Walls plumb', 'Lintels at right level'] },
  { id: 'st-elec', name: 'Electrical conduits', short: 'EC', group: 'Walls and services', by: 'contractor', checklist: ['Routes match layout', 'Boxes at right height', 'Draw wires placed'] },
  { id: 'st-plumb', name: 'Plumbing lines', short: 'PB', group: 'Walls and services', by: 'contractor', checklist: ['Pressure test held 2 hrs', 'Drain slopes verified', 'Sleeves sealed'] },
  { id: 'st-plint', name: 'Internal plaster', short: 'IP', group: 'Walls and services', by: 'contractor', checklist: ['12 mm thick, even', 'Walls plumb', 'Cured 7 days'] },
  { id: 'st-plext', name: 'External plaster', short: 'XP', group: 'Walls and services', by: 'contractor', checklist: ['18–20 mm two coats', 'Drip moulds aligned', 'Cured 7 days'] },
  { id: 'st-wp', name: 'Waterproofing', short: 'WP', group: 'Finishes', by: 'contractor', checklist: ['Toilets ponded 48 hrs', 'Terrace slopes to drains', 'Wall turn-up 300 mm'] },
  { id: 'st-screed', name: 'Floor screed', short: 'SD', group: 'Finishes', by: 'contractor', checklist: ['Water-level checked', 'Thickness as specified', 'No cracks'] },
  { id: 'st-putty', name: 'Putty', short: 'PT', group: 'Finishes', by: 'contractor', checklist: ['Two coats sanded smooth', 'Corners sharp'] },
  { id: 'st-primer', name: 'Internal primer', short: 'PR', group: 'Finishes', by: 'contractor', checklist: ['Putty dry before primer', 'One even coat'] },
  { id: 'st-tile', name: 'Flooring and tiles', short: 'FL', group: 'Finishes', by: 'contractor', checklist: ['Tiles level, joints even', 'No hollow sound', 'Skirting fixed'] },
  { id: 'st-doors', name: 'Doors and windows', short: 'DW', group: 'Finishes', by: 'contractor', checklist: ['Frames plumb', 'Shutters smooth', 'Hardware fixed'] },
  { id: 'st-paint', name: 'Final paint', short: 'FP', group: 'Finishes', by: 'contractor', checklist: ['Two even coats', 'Clean edges'] },
  { id: 'st-hand', name: 'Handover check', short: 'HO', group: 'Finishes', by: 'contractor', checklist: ['All earlier faults closed', 'Utilities tested', 'Keys & manuals ready'] },
]

const TOWER_STAGE_TEMPLATE: StageTemplate[] = [
  { id: 'st-col', name: 'Columns and shear walls', short: 'CW', group: 'Structure', by: 'contractor', checkBefore: true, beforeChecklist: ['Starter bars verified', 'Column shutters plumb', 'Cover blocks 40 mm'], checklist: ['Columns within 10 mm', 'No honeycombing', 'Cube samples taken'] },
  { id: 'st-slab', name: 'Floor slab', short: 'SL', group: 'Structure', by: 'contractor', checkBefore: true, beforeChecklist: STRUCTURE_BEFORE, checklist: STRUCTURE_AFTER },
  ...VILLA_STAGE_TEMPLATE.filter((s) =>
    ['st-block', 'st-elec', 'st-plumb', 'st-plint', 'st-wp', 'st-screed', 'st-putty', 'st-primer', 'st-tile', 'st-doors', 'st-paint', 'st-hand'].includes(s.id),
  ),
]

/* ── Schemas ── */

const createCompanySchema = z.object({
  name: z.string().min(2).max(120),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9-]+$/, 'Slug must use lowercase letters, numbers, and hyphens').optional(),
  city: z.string().min(2).max(80),
  countryCode: z.string().min(2).max(4).default('IN'),
  currency: z.string().min(3).max(6).default('INR'),
  planTier: z.enum(['starter', 'growth', 'enterprise', 'platform']).default('growth'),
  status: z.enum(['active', 'trial', 'suspended']).default('active'),
  aiMonthlyBudgetInr: z.number().min(0).max(50000).default(250),
  aiEnabled: z.boolean().default(true),
  activeRoles: z.array(z.string()).default(['executive', 'project_lead', 'project_manager', 'qc', 'safety', 'site_engineer', 'stores']),
})

const updateCompanySchema = createCompanySchema.partial()

const site3dConfigSchema = z.object({
  defaultPreset: z.enum(['day', 'golden', 'overcast']).default('day'),
  latitude: z.number().min(-90).max(90).default(17.41),
  longitude: z.number().min(-180).max(180).default(78.34),
  elevationMeters: z.number().min(0).max(5000).default(540),
  vegetationTheme: z.enum(['tropical_palms', 'urban_avenue', 'coastal_greens', 'arid_modern']).default('tropical_palms'),
  roadCount: z.number().int().min(1).max(20).default(2),
  villasPerRoad: z.number().int().min(2).max(24).default(8),
  towerCount: z.number().int().min(1).max(8).default(2),
  floorsPerTower: z.number().int().min(2).max(45).default(12),
  flatsPerFloor: z.number().int().min(2).max(12).default(6),
  typologyLabel: z.string().max(60).default('4BHK Villa'),
})

const createProjectSchema = z.object({
  code: z.string().min(2).max(24).optional(),
  name: z.string().min(2).max(140),
  shortName: z.string().min(2).max(60).optional(),
  location: z.string().min(2).max(140),
  description: z.string().max(1000).default(''),
  projectType: z.string().max(80).default('Residential'),
  form: z.enum(['villa', 'tower', 'midrise']).default('villa'),
  floors: z.number().int().min(1).max(80).default(2),
  planStart: z.string().min(8).default(() => new Date().toISOString().slice(0, 10)),
  planPlannedFinish: z.string().min(8).default('2028-06-30'),
  moneyBudget: z.number().int().min(0).default(0),
  homesTotal: z.number().int().min(0).default(0),
  site3dConfig: site3dConfigSchema.default({}),
  autoProvision3dUnits: z.boolean().default(true),
})

const updateProjectSchema = z.object({
  name: z.string().min(2).max(140).optional(),
  shortName: z.string().min(2).max(60).optional(),
  location: z.string().min(2).max(140).optional(),
  description: z.string().max(1000).optional(),
  status: z.enum(['on_track', 'at_risk', 'delayed']).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  stage: z.string().max(80).optional(),
  site3dConfig: site3dConfigSchema.partial().optional(),
})

const onboardUserSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(8).max(20),
  title: z.string().min(2).max(100),
  role: z.enum(['executive', 'project_lead', 'project_manager', 'site_engineer', 'qc', 'safety', 'stores']),
  department: z.string().min(2).max(80).default('Site Operations'),
  email: z.string().email().nullable().optional(),
  unitsLabel: z.string().max(120).nullable().optional(),
  projectIds: z.array(z.string()).default([]),
  isDemoAccount: z.boolean().default(true),
})

const assignWorkSchema = z.object({
  kind: z.enum(['task', 'issue']),
  projectId: z.string().min(1),
  assigneeId: z.string().min(1),
  title: z.string().min(2).max(200),
  description: z.string().max(2000).default(''),
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  dueDate: z.string().min(8),
  category: z.enum(['Safety', 'Quality', 'Contractor', 'Design', 'Material', 'Money', 'Delay']).default('Quality'),
  location: z.string().max(160).default('Site'),
  unitId: z.string().nullable().optional(),
})

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'OR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || `org-${crypto.randomUUID().slice(0, 6)}`
}

/* ── 1. Platform Overview ── */

superAdminRoutes.get('/overview', async (c) => {
  const monthStart = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`
  const todayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`
  const globalCap = Number(c.env.AI_GLOBAL_BUDGET_INR || '850')

  const [companiesCnt, projectsCnt, usersCnt, openTasksCnt, openIssuesCnt, aiTotal, aiMonth, aiToday] =
    await Promise.all([
      c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM companies WHERE id != 'c-orbit-platform'`).first<{ cnt: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM projects WHERE deleted_at IS NULL`).first<{ cnt: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE deleted_at IS NULL AND is_active = 1 AND role != 'super_admin'`).first<{ cnt: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM tasks WHERE deleted_at IS NULL AND status != 'done'`).first<{ cnt: number }>(),
      c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM issues WHERE deleted_at IS NULL AND status != 'resolved'`).first<{ cnt: number }>(),
      c.env.DB.prepare(`SELECT COALESCE(SUM(cost_inr), 0) AS spend, COUNT(*) AS calls FROM ai_usage_logs`).first<{ spend: number; calls: number }>().catch(() => ({ spend: 0, calls: 0 })),
      c.env.DB.prepare(`SELECT COALESCE(SUM(cost_inr), 0) AS spend, COUNT(*) AS calls FROM ai_usage_logs WHERE created_at >= ?`).bind(monthStart).first<{ spend: number; calls: number }>().catch(() => ({ spend: 0, calls: 0 })),
      c.env.DB.prepare(`SELECT COALESCE(SUM(cost_inr), 0) AS spend, COUNT(*) AS calls FROM ai_usage_logs WHERE created_at >= ?`).bind(todayStart).first<{ spend: number; calls: number }>().catch(() => ({ spend: 0, calls: 0 })),
    ])

  return c.json({
    counts: {
      organizations: companiesCnt?.cnt ?? 0,
      projects: projectsCnt?.cnt ?? 0,
      activeUsers: usersCnt?.cnt ?? 0,
      openTasks: openTasksCnt?.cnt ?? 0,
      openIssues: openIssuesCnt?.cnt ?? 0,
    },
    ai: {
      configured: Boolean(c.env.GEMINI_API_KEY),
      model: c.env.GEMINI_MODEL || 'gemini-2.5-flash-lite',
      globalCapInr: globalCap,
      totalSpendInr: Number((aiTotal?.spend ?? 0).toFixed(4)),
      monthSpendInr: Number((aiMonth?.spend ?? 0).toFixed(4)),
      todaySpendInr: Number((aiToday?.spend ?? 0).toFixed(4)),
      totalCalls: aiTotal?.calls ?? 0,
      monthCalls: aiMonth?.calls ?? 0,
      todayCalls: aiToday?.calls ?? 0,
    },
    storage: {
      r2Enabled: Boolean(c.env.MEDIA),
      mode: c.env.MEDIA ? 'cloudflare-r2' : 'd1-blob-fallback',
    },
  })
})

/* ── 2. Organizations (Companies) ── */

superAdminRoutes.get('/companies', async (c) => {
  const monthStart = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`
  const [companies, projCounts, userCounts, aiCounts] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM companies ORDER BY created_at DESC`).all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT company_id, COUNT(*) AS cnt FROM projects WHERE deleted_at IS NULL GROUP BY company_id`).all<{ company_id: string; cnt: number }>(),
    c.env.DB.prepare(`SELECT company_id, COUNT(*) AS cnt FROM users WHERE deleted_at IS NULL AND is_active = 1 GROUP BY company_id`).all<{ company_id: string; cnt: number }>(),
    c.env.DB.prepare(`SELECT company_id, COALESCE(SUM(cost_inr), 0) AS spend, COUNT(*) AS calls FROM ai_usage_logs WHERE created_at >= ? GROUP BY company_id`).bind(monthStart).all<{ company_id: string; spend: number; calls: number }>().catch(() => ({ results: [] })),
  ])

  const pMap = new Map(projCounts.results.map((r) => [r.company_id, r.cnt]))
  const uMap = new Map(userCounts.results.map((r) => [r.company_id, r.cnt]))
  const aMap = new Map(aiCounts.results.map((r) => [r.company_id, r]))

  return c.json({
    companies: companies.results
      .filter((co) => co.id !== 'c-orbit-platform')
      .map((co) => {
        const cid = String(co.id)
        const ai = aMap.get(cid)
        return {
          ...co,
          projectCount: pMap.get(cid) ?? 0,
          userCount: uMap.get(cid) ?? 0,
          aiMonthSpendInr: Number((ai?.spend ?? 0).toFixed(4)),
          aiMonthCalls: ai?.calls ?? 0,
        }
      }),
  })
})

superAdminRoutes.post('/companies', async (c) => {
  const actor = c.get('auth')
  const parsed = createCompanySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid organization data', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  const slug = d.slug || slugify(d.name)
  const dup = await c.env.DB.prepare(`SELECT id FROM companies WHERE slug = ? LIMIT 1`).bind(slug).first<{ id: string }>()
  if (dup) {
    return c.json({ error: 'An organization with this slug already exists.', code: 'SLUG_EXISTS' }, 409)
  }

  const id = `c-${crypto.randomUUID().slice(0, 8)}`
  await c.env.DB.prepare(
    `INSERT INTO companies (
      id, name, city, country_code, currency, slug, status, plan_tier, active_roles_json, ai_monthly_budget_inr, ai_enabled
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      d.name.trim(),
      d.city.trim(),
      d.countryCode.toUpperCase(),
      d.currency.toUpperCase(),
      slug,
      d.status,
      d.planTier,
      JSON.stringify(d.activeRoles),
      d.aiMonthlyBudgetInr,
      d.aiEnabled ? 1 : 0,
    )
    .run()

  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'super_admin.company.create',
    entityKind: 'company',
    entityId: id,
    after: { ...d, slug },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id, slug, ...d }, 201)
})

superAdminRoutes.patch('/companies/:id', async (c) => {
  const actor = c.get('auth')
  const id = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM companies WHERE id = ? LIMIT 1`).bind(id).first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Organization not found', code: 'NOT_FOUND' }, 404)

  const parsed = updateCompanySchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data

  await c.env.DB.prepare(
    `UPDATE companies
     SET name = ?, city = ?, country_code = ?, currency = ?, status = ?, plan_tier = ?,
         active_roles_json = ?, ai_monthly_budget_inr = ?, ai_enabled = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(
      d.name?.trim() ?? existing.name,
      d.city?.trim() ?? existing.city,
      d.countryCode?.toUpperCase() ?? existing.country_code,
      d.currency?.toUpperCase() ?? existing.currency,
      d.status ?? existing.status,
      d.planTier ?? existing.plan_tier,
      d.activeRoles ? JSON.stringify(d.activeRoles) : existing.active_roles_json,
      d.aiMonthlyBudgetInr ?? existing.ai_monthly_budget_inr,
      d.aiEnabled !== undefined ? (d.aiEnabled ? 1 : 0) : existing.ai_enabled,
      id,
    )
    .run()

  await bumpSyncVersion(c.env, id)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'super_admin.company.update',
    entityKind: 'company',
    entityId: id,
    before: existing,
    after: d,
    ipHash: c.get('ipHash'),
  })
  return c.json({ ok: true, id })
})

/* ── 3. Projects + 3D Config Provisioning ── */

superAdminRoutes.get('/companies/:companyId/projects', async (c) => {
  const companyId = c.req.param('companyId')
  const [projects, unitCounts, taskCounts, issueCounts] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`)
      .bind(companyId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(`SELECT project_id, COUNT(*) AS cnt FROM units WHERE deleted_at IS NULL GROUP BY project_id`)
      .all<{ project_id: string; cnt: number }>(),
    c.env.DB.prepare(`SELECT project_id, COUNT(*) AS cnt FROM tasks WHERE deleted_at IS NULL AND status != 'done' GROUP BY project_id`)
      .all<{ project_id: string; cnt: number }>(),
    c.env.DB.prepare(`SELECT project_id, COUNT(*) AS cnt FROM issues WHERE deleted_at IS NULL AND status != 'resolved' GROUP BY project_id`)
      .all<{ project_id: string; cnt: number }>(),
  ])

  const uMap = new Map(unitCounts.results.map((r) => [r.project_id, r.cnt]))
  const tMap = new Map(taskCounts.results.map((r) => [r.project_id, r.cnt]))
  const iMap = new Map(issueCounts.results.map((r) => [r.project_id, r.cnt]))

  return c.json({
    projects: projects.results.map((p) => {
      const pid = String(p.id)
      return {
        ...p,
        unitCount: uMap.get(pid) ?? 0,
        openTaskCount: tMap.get(pid) ?? 0,
        openIssueCount: iMap.get(pid) ?? 0,
      }
    }),
  })
})

superAdminRoutes.post('/companies/:companyId/projects', async (c) => {
  const actor = c.get('auth')
  const companyId = c.req.param('companyId')
  const company = await c.env.DB.prepare(`SELECT id, name FROM companies WHERE id = ? LIMIT 1`)
    .bind(companyId)
    .first<{ id: string; name: string }>()
  if (!company) return c.json({ error: 'Organization not found', code: 'NOT_FOUND' }, 404)

  const parsed = createProjectSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid project config', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  const cfg = d.site3dConfig
  const projectId = `p-${crypto.randomUUID().slice(0, 8)}`
  const code = (d.code?.trim().toUpperCase() || generateSafeCode('PRJ')).replace(/[^A-Z0-9-]/g, '')
  const shortName = d.shortName?.trim() || d.name.trim().split(/\s+/).slice(0, 2).join(' ')

  const isVilla = d.form === 'villa'
  const totalUnits = isVilla
    ? cfg.roadCount * cfg.villasPerRoad
    : cfg.towerCount * cfg.floorsPerTower
  const homesTotal = d.homesTotal || (isVilla ? totalUnits : totalUnits * cfg.flatsPerFloor)
  const unitsSummary = isVilla
    ? `${totalUnits} villas across ${cfg.roadCount} roads`
    : `${cfg.towerCount} ${cfg.towerCount === 1 ? 'tower' : 'towers'} · G+${cfg.floorsPerTower}`

  const towers = isVilla
    ? []
    : Array.from({ length: cfg.towerCount }, (_, idx) => ({
        id: `tw-${projectId.slice(2, 6)}-${String.fromCharCode(97 + idx)}`,
        name: `Tower ${String.fromCharCode(65 + idx)}`,
        currentLevel: 'Ground Floor',
        cycle: { plan: 10, actual: 10 },
      }))

  const climateJson = JSON.stringify({
    defaultPreset: cfg.defaultPreset,
    latitude: cfg.latitude,
    longitude: cfg.longitude,
    elevationMeters: cfg.elevationMeters,
    vegetationTheme: cfg.vegetationTheme,
  })

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO projects (
        id, company_id, code, name, short_name, location, description, project_type, floors, form,
        stage, status, progress, towers_json, units_summary, plan_start, plan_planned_finish,
        plan_likely_finish, money_budget, homes_total, homes_sold, safe_days, site_climate_json, site_3d_config_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', 'on_track', 0, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    ).bind(
      projectId,
      companyId,
      code,
      d.name.trim(),
      shortName,
      d.location.trim(),
      d.description.trim() || `${d.name.trim()} — ${unitsSummary}`,
      d.projectType.trim(),
      isVilla ? d.floors : cfg.floorsPerTower,
      d.form,
      JSON.stringify(towers),
      unitsSummary,
      d.planStart,
      d.planPlannedFinish,
      d.planPlannedFinish,
      d.moneyBudget,
      homesTotal,
      climateJson,
      JSON.stringify(cfg),
    ),
  ]

  // Auto-seed stage_defs (isolated by composite PK (project_id, id))
  const template = isVilla ? VILLA_STAGE_TEMPLATE : TOWER_STAGE_TEMPLATE
  template.forEach((st, idx) => {
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR REPLACE INTO stage_defs (
          id, project_id, stage_order, name, short_code, stage_group, by_party, check_before, checklist_json, before_checklist_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        st.id,
        projectId,
        idx,
        st.name,
        st.short,
        st.group,
        st.by,
        st.checkBefore ? 1 : 0,
        JSON.stringify(st.checklist),
        st.beforeChecklist ? JSON.stringify(st.beforeChecklist) : null,
      ),
    )
  })

  // Auto-provision 3D zones (roads or towers) and units (villas or floors)
  let createdUnits = 0
  if (d.autoProvision3dUnits) {
    if (isVilla) {
      let plotNumber = 1
      for (let r = 0; r < cfg.roadCount; r++) {
        const zoneId = `z-${projectId.slice(2, 6)}-r${r + 1}`
        const layoutMeta = { roadWidthMeters: 12, curbHeightMeters: 0.15, elevationOffset: Number(((r % 4) * 0.04).toFixed(2)), treeSpacing: 14 }
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO zones (id, project_id, name, kind, sort_order, layout_meta_json) VALUES (?, ?, ?, 'road', ?, ?)`,
          ).bind(zoneId, projectId, `Road ${r + 1}`, r, JSON.stringify(layoutMeta)),
        )
        for (let v = 0; v < cfg.villasPerRoad; v++) {
          const unitId = `un-${projectId.slice(2, 6)}-${plotNumber}`
          const unitCode = String(plotNumber)
          const modelMeta = {
            plotWidthMeters: 13,
            plotDepthMeters: 19,
            elevationOffset: Number((((v % 6) - 3) * 0.02).toFixed(3)),
            facing: v % 2 === 0 ? 'East' : 'West',
            hasSolar: true,
            hasPergola: true,
            roofStyle: 'modern_parapet',
          }
          stmts.push(
            c.env.DB.prepare(
              `INSERT INTO units (id, project_id, zone_id, code, name, typology, done_through, description, model_meta_json)
               VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
            ).bind(
              unitId,
              projectId,
              zoneId,
              unitCode,
              `Villa ${unitCode}`,
              cfg.typologyLabel || '4BHK Villa',
              `Villa ${unitCode} on Road ${r + 1}`,
              JSON.stringify(modelMeta),
            ),
          )
          plotNumber++
          createdUnits++
        }
      }
    } else {
      towers.forEach((tw, tIdx) => {
        const zoneId = `z-${projectId.slice(2, 6)}-t${tIdx + 1}`
        const layoutMeta = { podiumHeightMeters: 4.5, typicalFloorMeters: 3.15, orientationDeg: (tIdx % 2) * 90 }
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO zones (id, project_id, name, kind, tower_id, sort_order, layout_meta_json) VALUES (?, ?, ?, 'tower', ?, ?, ?)`,
          ).bind(zoneId, projectId, tw.name, tw.id, tIdx, JSON.stringify(layoutMeta)),
        )
        for (let fl = 1; fl <= cfg.floorsPerTower; fl++) {
          const unitId = `un-${projectId.slice(2, 6)}-t${tIdx + 1}-f${fl}`
          const modelMeta = { floorHeightMeters: 3.15, flatsPerFloor: cfg.flatsPerFloor }
          stmts.push(
            c.env.DB.prepare(
              `INSERT INTO units (id, project_id, zone_id, code, name, typology, done_through, floor_num, description, model_meta_json)
               VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
            ).bind(
              unitId,
              projectId,
              zoneId,
              `${tw.name.slice(-1)}-F${fl}`,
              `${tw.name} · Floor ${fl}`,
              `${cfg.flatsPerFloor} flats`,
              fl,
              `${tw.name} Floor ${fl} (${cfg.flatsPerFloor} flats)`,
              JSON.stringify(modelMeta),
            ),
          )
          createdUnits++
        }
      })
    }
  }

  // Execute in chunks of 100 statements to stay comfortably within D1 batch limits
  for (let i = 0; i < stmts.length; i += 100) {
    await c.env.DB.batch(stmts.slice(i, i + 100))
  }

  await bumpSyncVersion(c.env, companyId)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'super_admin.project.create',
    entityKind: 'project',
    entityId: projectId,
    projectId,
    after: { companyId, code, name: d.name, form: d.form, createdUnits, stages: template.length },
    ipHash: c.get('ipHash'),
  })

  return c.json(
    {
      id: projectId,
      companyId,
      code,
      name: d.name.trim(),
      shortName,
      form: d.form,
      createdUnits,
      stageCount: template.length,
    },
    201,
  )
})

superAdminRoutes.patch('/projects/:id', async (c) => {
  const actor = c.get('auth')
  const projectId = c.req.param('id')
  const existing = await c.env.DB.prepare(`SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL`)
    .bind(projectId)
    .first<Record<string, unknown>>()
  if (!existing) return c.json({ error: 'Project not found', code: 'NOT_FOUND' }, 404)

  const parsed = updateProjectSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid project update', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  let nextClimate = existing.site_climate_json
  let next3d = existing.site_3d_config_json
  if (d.site3dConfig) {
    const prev = typeof existing.site_3d_config_json === 'string' ? JSON.parse(existing.site_3d_config_json) : {}
    const merged = { ...prev, ...d.site3dConfig }
    next3d = JSON.stringify(merged)
    nextClimate = JSON.stringify({
      defaultPreset: merged.defaultPreset || 'day',
      latitude: merged.latitude ?? 17.41,
      longitude: merged.longitude ?? 78.34,
      elevationMeters: merged.elevationMeters ?? 540,
      vegetationTheme: merged.vegetationTheme || 'tropical_palms',
    })
  }

  await c.env.DB.prepare(
    `UPDATE projects
     SET name = ?, short_name = ?, location = ?, description = ?, status = ?, progress = ?, stage = ?,
         site_climate_json = ?, site_3d_config_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`,
  )
    .bind(
      d.name?.trim() ?? existing.name,
      d.shortName?.trim() ?? existing.short_name,
      d.location?.trim() ?? existing.location,
      d.description?.trim() ?? existing.description,
      d.status ?? existing.status,
      d.progress ?? existing.progress,
      d.stage ?? existing.stage,
      nextClimate,
      next3d,
      projectId,
    )
    .run()

  await bumpSyncVersion(c.env, String(existing.company_id))
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'super_admin.project.update',
    entityKind: 'project',
    entityId: projectId,
    projectId,
    after: d,
    ipHash: c.get('ipHash'),
  })
  return c.json({ ok: true, id: projectId })
})

/* ── 4. Assigned Users (Scoped to Organization + Projects) ── */

superAdminRoutes.get('/companies/:companyId/users', async (c) => {
  const companyId = c.req.param('companyId')
  const [users, assignments] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, company_id, name, initials, title, role, department, phone_e164, email,
              units_label, is_active, is_demo_account, last_login_at, created_at
       FROM users WHERE company_id = ? AND deleted_at IS NULL ORDER BY name ASC`,
    )
      .bind(companyId)
      .all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT upa.user_id, upa.project_id
       FROM user_project_assignments upa
       INNER JOIN users u ON u.id = upa.user_id
       WHERE u.company_id = ?`,
    )
      .bind(companyId)
      .all<{ user_id: string; project_id: string }>(),
  ])

  const byUser = new Map<string, string[]>()
  for (const a of assignments.results) {
    const arr = byUser.get(a.user_id) || []
    arr.push(a.project_id)
    byUser.set(a.user_id, arr)
  }

  return c.json({
    users: users.results.map((u) => ({
      ...u,
      isActive: u.is_active === 1,
      isDemoAccount: u.is_demo_account === 1,
      projectIds: byUser.get(String(u.id)) || [],
    })),
  })
})

superAdminRoutes.post('/companies/:companyId/users', async (c) => {
  const actor = c.get('auth')
  const companyId = c.req.param('companyId')
  const company = await c.env.DB.prepare(`SELECT id FROM companies WHERE id = ? LIMIT 1`).bind(companyId).first()
  if (!company) return c.json({ error: 'Organization not found', code: 'NOT_FOUND' }, 404)

  const parsed = onboardUserSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid user payload', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data
  const phoneE164 = normalizePhoneE164(d.phone)
  if (!phoneE164) {
    return c.json({ error: 'Enter a valid 10-digit mobile number with country code.', code: 'INVALID_PHONE' }, 400)
  }

  const dup = await c.env.DB.prepare(`SELECT id FROM users WHERE phone_e164 = ? AND deleted_at IS NULL`)
    .bind(phoneE164)
    .first()
  if (dup) return c.json({ error: 'This mobile number is already registered on Orbit.', code: 'PHONE_EXISTS' }, 409)

  // Verify every assigned project belongs to this organization
  if (d.projectIds.length > 0) {
    const placeholders = d.projectIds.map(() => '?').join(', ')
    const validProjs = await c.env.DB.prepare(
      `SELECT id FROM projects WHERE company_id = ? AND id IN (${placeholders}) AND deleted_at IS NULL`,
    )
      .bind(companyId, ...d.projectIds)
      .all<{ id: string }>()
    if (validProjs.results.length !== d.projectIds.length) {
      return c.json({ error: 'One or more assigned projects do not belong to this organization.', code: 'INVALID_PROJECT' }, 400)
    }
  }

  const userId = `u-${crypto.randomUUID().slice(0, 8)}`
  const initials = makeInitials(d.name)
  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      `INSERT INTO users (
        id, company_id, name, initials, title, role, department, phone_e164, email, units_label, is_active, is_demo_account
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(
      userId,
      companyId,
      d.name.trim(),
      initials,
      d.title.trim(),
      d.role,
      d.department.trim(),
      phoneE164,
      d.email ?? null,
      d.unitsLabel ?? null,
      d.isDemoAccount ? 1 : 0,
    ),
  ]
  for (const pid of d.projectIds) {
    stmts.push(
      c.env.DB.prepare(`INSERT OR REPLACE INTO user_project_assignments (user_id, project_id) VALUES (?, ?)`).bind(
        userId,
        pid,
      ),
    )
  }

  await c.env.DB.batch(stmts)
  await bumpSyncVersion(c.env, companyId)
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: 'super_admin.user.create',
    entityKind: 'user',
    entityId: userId,
    after: { companyId, phoneE164, role: d.role, projectIds: d.projectIds },
    ipHash: c.get('ipHash'),
  })

  return c.json({ id: userId, companyId, phoneE164, initials, ...d }, 201)
})

/* ── 5. Assigned Work (Tasks & Issues strictly inside Org -> Project -> Assigned User) ── */

superAdminRoutes.get('/companies/:companyId/work', async (c) => {
  const companyId = c.req.param('companyId')
  const projectId = c.req.query('projectId')
  const [tasks, issues] = await Promise.all([
    projectId
      ? c.env.DB.prepare(
          `SELECT t.* FROM tasks t INNER JOIN projects p ON p.id = t.project_id
           WHERE p.company_id = ? AND t.project_id = ? AND t.deleted_at IS NULL ORDER BY t.created_at DESC LIMIT 100`,
        )
          .bind(companyId, projectId)
          .all<Record<string, unknown>>()
      : c.env.DB.prepare(
          `SELECT t.* FROM tasks t INNER JOIN projects p ON p.id = t.project_id
           WHERE p.company_id = ? AND t.deleted_at IS NULL ORDER BY t.created_at DESC LIMIT 100`,
        )
          .bind(companyId)
          .all<Record<string, unknown>>(),
    projectId
      ? c.env.DB.prepare(
          `SELECT i.* FROM issues i INNER JOIN projects p ON p.id = i.project_id
           WHERE p.company_id = ? AND i.project_id = ? AND i.deleted_at IS NULL ORDER BY i.created_at DESC LIMIT 100`,
        )
          .bind(companyId, projectId)
          .all<Record<string, unknown>>()
      : c.env.DB.prepare(
          `SELECT i.* FROM issues i INNER JOIN projects p ON p.id = i.project_id
           WHERE p.company_id = ? AND i.deleted_at IS NULL ORDER BY i.created_at DESC LIMIT 100`,
        )
          .bind(companyId)
          .all<Record<string, unknown>>(),
  ])

  return c.json({ tasks: tasks.results, issues: issues.results })
})

superAdminRoutes.post('/companies/:companyId/work', async (c) => {
  const actor = c.get('auth')
  const companyId = c.req.param('companyId')
  const parsed = assignWorkSchema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid work assignment', code: 'VALIDATION_ERROR' }, 400)
  }
  const d = parsed.data

  // Strictly enforce Org -> Project -> Assigned User hierarchy
  const [proj, assignee] = await Promise.all([
    c.env.DB.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ? AND deleted_at IS NULL`)
      .bind(d.projectId, companyId)
      .first<{ id: string }>(),
    c.env.DB.prepare(`SELECT id, role FROM users WHERE id = ? AND company_id = ? AND is_active = 1 AND deleted_at IS NULL`)
      .bind(d.assigneeId, companyId)
      .first<{ id: string; role: string }>(),
  ])
  if (!proj) return c.json({ error: 'Project does not belong to this organization.', code: 'INVALID_PROJECT' }, 400)
  if (!assignee) return c.json({ error: 'Assigned user does not belong to this organization.', code: 'INVALID_ASSIGNEE' }, 400)

  if (d.kind === 'task') {
    const id = `t-${crypto.randomUUID().slice(0, 8)}`
    const code = generateSafeCode('TASK')
    await c.env.DB.prepare(
      `INSERT INTO tasks (id, code, title, description, project_id, unit_id, assignee_id, creator_id, due_date, priority, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'todo')`,
    )
      .bind(id, code, d.title.trim(), d.description.trim(), d.projectId, d.unitId ?? null, d.assigneeId, actor.id, d.dueDate, d.priority)
      .run()
    await bumpSyncVersion(c.env, companyId)
    return c.json({ id, code, kind: 'task', projectId: d.projectId, assigneeId: d.assigneeId }, 201)
  }

  const id = `i-${crypto.randomUUID().slice(0, 8)}`
  const code = generateSafeCode(d.category === 'Delay' ? 'DLY' : 'PROB')
  await c.env.DB.prepare(
    `INSERT INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`,
  )
    .bind(
      id,
      code,
      d.title.trim(),
      d.category,
      d.description.trim(),
      d.projectId,
      d.unitId ?? null,
      d.location.trim(),
      d.priority,
      d.assigneeId,
      actor.id,
      d.dueDate,
      d.category === 'Delay' ? 1 : 0,
    )
    .run()
  await bumpSyncVersion(c.env, companyId)
  return c.json({ id, code, kind: 'issue', projectId: d.projectId, ownerId: d.assigneeId }, 201)
})
