import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSeed } from '../seeds/fixtures/seed.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../..')
const outFile = path.resolve(__dirname, '../seeds/001_seed_data.sql')

function sqlStr(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL'
  if (typeof v === 'boolean') return v ? '1' : '0'
  return `'${String(v).replace(/'/g, "''")}'`
}

function sqlJson(v: unknown): string {
  if (v === null || v === undefined) return 'NULL'
  return sqlStr(JSON.stringify(v))
}

function normPhone(raw: string | undefined): string {
  if (!raw) return ''
  const digits = raw.replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) return digits
  if (digits.length === 10) return `+91${digits}`
  return digits ? `+${digits}` : ''
}

const DEMO_PHONE_ORDER: Record<string, string> = {
  'u-arvind': '+919000000001',   // Executive Director
  'u-vikram': '+919000000002',   // Project Manager (Palm Meadows)
  'u-mahesh': '+919000000003',   // Site Engineer (Palm Meadows Villas 101-180)
  'u-anitha': '+919000000004',   // QC Engineer (Palm Meadows)
  'u-naresh': '+919000000005',   // Stores In-charge (Palm Meadows)
  'u-sneha': '+919000000006',    // Head of Purchase / Procurement
  'u-priya': '+919000000007',    // Cost & Bills / Commercial
  'u-meena': '+919000000008',    // Safety Lead
  'u-venkat': '+919000000009',   // Contractor (Sri Balaji Structures)
  'u-karthik': '+919000000010',  // PM Treasor
  'u-ravi': '+919000000011',     // Site Engineer Treasor Tower A
  'u-farida': '+919000000012',   // QC Treasor
  'u-bhaskar': '+919000000013',  // Survey Engineer
  'u-anil': '+919000000014',     // Package Manager
  'u-shalini': '+919000000015',  // Structural Consultant
  'u-project-lead': '+919000000050', // Project Lead (All Projects)
}

const PROJECT_DESCRIPTIONS: Record<string, string> = {
  'p-meadows':
    'Flagship 400-villa gated residential community across 20 numbered roads in Shankarpally, featuring 3BHK & 4BHK villas, clubhouse, central park, and BOQ-controlled site store.',
  'p-treasor':
    'High-rise luxury residential towers (G+29, Tower A & Tower B) in Kokapet with floor-by-floor QC tracking, structural pours, and dedicated MEP/finishing packages.',
  'p-skyrena':
    'Mid-rise gated residential blocks (G+14, Block 1 & Block 2) in Narsingi with active floor-level quality checks and integrated procurement.',
  'p-sunnyside':
    'Mid-rise residential development (G+9, Block A) in Manchirevula entering interior plastering, tiling, and finishing handover.',
  'p-altus':
    '24-floor residential tower in Kondapur with superstructure, facade glazing, and vertical transportation packages.',
  'p-oakshir':
    'Premium G+2 villa community in Tukkuguda split across Phase 1 & Phase 2 with landscaped avenues and clubhouse infrastructure.',
  'p-nature':
    'Low-density G+2 villa clusters (Cluster A & Cluster B) off Kollur with sustainable landscaping and turnkey finishing.',
}

const STOCK_DESCRIPTIONS: Record<string, string> = {
  'aerial-site': 'Aerial overview of active residential villa plots, internal road grid, and central infrastructure.',
  'bare-room': 'Completed internal blockwork and conduit chasing prior to wall plastering and flooring.',
  'blockwork': 'AAC block masonry walls aligned with plumb lines, mortar joints, and lintel bands.',
  'concrete-pour': 'Ready-mix concrete slab pour with vibrator compaction and level checking.',
  'engineer': 'Site engineer reviewing reinforcement schedules and villa drawings on location.',
  'plaster': 'Internal and external cement plastering with curing schedule verification.',
  'rebar-slab': 'TMT Fe500D reinforcement steel bar tying, cover blocks, and beam-column junction inspection.',
  'scaffold': 'External tubular scaffolding with safety toe-boards and fall-protection mesh for elevation works.',
  'store-cement': 'Site warehouse cement stacks stored on raised wooden pallets with FIFO batch tags.',
  'tiling': 'Vitrified floor tile laying with laser level alignment and spacer joints.',
  'tower-crane': 'High-rise tower crane operating over active superstructure slab formwork.',
  'villa-finished': 'Completed modern G+2 residential villa exterior with balcony glazing, pergola, and landscaped lawn.',
  'villa-frame': 'G+2 villa reinforced concrete column, beam, and slab structural frame under construction.',
}

function main(): void {
  const db = createSeed()
  const lines: string[] = [
    '-- Auto-generated production seed from src/data/* and public/* media catalog',
    '-- Complete relational dataset with valid FKs across all domain modules',
    'PRAGMA foreign_keys = OFF;',
    '',
  ]

  // 1. Platform & Client Companies (Multi-tenant client organizations running on Orbit)
  lines.push(
    `INSERT OR REPLACE INTO companies (id, name, city, country_code, currency, slug, status, plan_tier, active_roles_json, ai_monthly_budget_inr, ai_enabled) VALUES ('c-orbit-platform', 'Orbit Platform', 'Hyderabad', 'IN', 'INR', 'orbit-platform', 'active', 'platform', '["super_admin","executive","project_lead","project_manager","qc","safety","site_engineer","stores"]', 900.0, 1);`,
  )
  lines.push(
    `INSERT OR REPLACE INTO companies (id, name, city, country_code, currency, slug, status, plan_tier, active_roles_json, ai_monthly_budget_inr, ai_enabled) VALUES (${sqlStr(db.company.id)}, ${sqlStr(db.company.name)}, ${sqlStr(db.company.city)}, 'IN', 'INR', 'hallmark-residences', 'active', 'enterprise', '["executive","project_lead","project_manager","qc","safety","site_engineer","stores"]', 300.0, 1);`,
  )
  lines.push(
    `INSERT OR REPLACE INTO users (id, company_id, org_id, name, initials, title, role, department, phone_e164, responsibility, units_label, is_active, is_demo_account) VALUES ('u-super-admin', 'c-orbit-platform', NULL, 'Orbit Platform Admin', 'OA', 'Super Admin · Multi-Tenant Onboarding', 'super_admin', 'Platform Operations', '+919000000000', 'Onboard organizations, projects, 3D configs, users, and work across Orbit', NULL, 1, 1);`,
  )

  // 2. Organizations (strict E.164 phones)
  for (const org of db.orgs) {
    lines.push(
      `INSERT OR REPLACE INTO organizations (id, company_id, type, name, discipline, contact_name, phone_e164, is_active) VALUES (${sqlStr(org.id)}, ${sqlStr(db.company.id)}, ${sqlStr(org.type)}, ${sqlStr(org.name)}, ${sqlStr(org.discipline)}, ${sqlStr(org.contactName)}, ${sqlStr(normPhone(org.phone))}, 1);`,
    )
  }

  // 3. Users + deterministic E.164 demo phone numbers + project assignments
  let nextSeq = 16
  for (const u of db.users) {
    const phoneE164 = DEMO_PHONE_ORDER[u.id] || `+9190000000${String(nextSeq++).padStart(2, '0')}`
    lines.push(
      `INSERT OR REPLACE INTO users (id, company_id, org_id, name, initials, title, role, department, phone_e164, responsibility, units_label, is_active, is_demo_account) VALUES (${sqlStr(u.id)}, ${sqlStr(db.company.id)}, ${sqlStr(u.orgId ?? null)}, ${sqlStr(u.name)}, ${sqlStr(u.initials)}, ${sqlStr(u.title)}, ${sqlStr(u.role)}, ${sqlStr(u.department)}, ${sqlStr(phoneE164)}, ${sqlStr(u.responsibility ?? null)}, ${sqlStr(u.unitsLabel ?? null)}, 1, 1);`,
    )
    for (const pid of u.projectIds) {
      lines.push(
        `INSERT OR REPLACE INTO user_project_assignments (user_id, project_id, tower_ids_json) VALUES (${sqlStr(u.id)}, ${sqlStr(pid)}, ${sqlJson(u.towerIds ?? null)});`,
      )
    }
  }

  // 4. Projects (with 3D climate metadata)
  const projectPhotoMap: Record<string, string> = {
    'p-treasor': 'public/project-photos/treasor.jpg',
    'p-skyrena': 'public/project-photos/skyrena.jpg',
    'p-sunnyside': 'public/project-photos/sunnyside.jpg',
    'p-altus': 'public/project-photos/altus.jpg',
    'p-oakshir': 'public/project-photos/oakshir.jpg',
    'p-nature': 'public/project-photos/nature-nest.jpg',
    'p-meadows': 'public/stock/aerial-site.jpg',
  }
  for (const p of db.projects) {
    const climateMeta = {
      defaultPreset: p.form === 'villa' ? 'day' : 'golden',
      latitude: 17.41,
      longitude: 78.34,
      elevationMeters: p.form === 'villa' ? 545 : 536,
      vegetationTheme: p.form === 'villa' ? 'tropical_palms' : 'urban_avenue',
    }
    lines.push(
      `INSERT OR REPLACE INTO projects (id, company_id, code, name, short_name, location, description, project_type, floors, form, stage, status, progress, pm_id, site_manager_ids_json, org_ids_json, towers_json, units_summary, plan_start, plan_planned_finish, plan_likely_finish, money_budget, money_spent, money_committed, money_likely_cost, money_bills_waiting, homes_total, homes_sold, safe_days, photo_key, site_climate_json) VALUES (${sqlStr(p.id)}, ${sqlStr(db.company.id)}, ${sqlStr(p.code)}, ${sqlStr(p.name)}, ${sqlStr(p.shortName)}, ${sqlStr(p.location)}, ${sqlStr(PROJECT_DESCRIPTIONS[p.id] || p.name)}, ${sqlStr(p.type)}, ${sqlStr(p.floors)}, ${sqlStr(p.form)}, ${sqlStr(p.stage)}, ${sqlStr(p.status)}, ${sqlStr(p.progress)}, ${sqlStr(p.pmId)}, ${sqlJson(p.siteManagerIds)}, ${sqlJson(p.orgIds)}, ${sqlJson(p.towers)}, ${sqlStr(p.units)}, ${sqlStr(p.plan.start)}, ${sqlStr(p.plan.plannedFinish)}, ${sqlStr(p.plan.likelyFinish)}, ${sqlStr(p.money?.budget ?? 0)}, ${sqlStr(p.money?.spent ?? 0)}, ${sqlStr(p.money?.committed ?? 0)}, ${sqlStr(p.money?.likelyCost ?? 0)}, ${sqlStr(p.money?.billsWaiting ?? 0)}, ${sqlStr(p.homes.total)}, ${sqlStr(p.homes.sold)}, ${sqlStr(p.safeDays)}, ${sqlStr(projectPhotoMap[p.id] || null)}, ${sqlJson(climateMeta)});`,
    )
  }

  // 5. Zones, Work Packages, Milestones, Stage Defs, Units, Unit Stages
  db.zones.forEach((z, idx) => {
    const layoutMeta =
      z.kind === 'road'
        ? { roadWidthMeters: 12, curbHeightMeters: 0.15, elevationOffset: Number(((idx % 5) * 0.04).toFixed(2)), treeSpacing: 14 }
        : { podiumHeightMeters: 4.5, typicalFloorMeters: 3.15, orientationDeg: (idx % 2) * 90 }
    lines.push(
      `INSERT OR REPLACE INTO zones (id, project_id, name, kind, tower_id, sort_order, layout_meta_json) VALUES (${sqlStr(z.id)}, ${sqlStr(z.projectId)}, ${sqlStr(z.name)}, ${sqlStr(z.kind)}, ${sqlStr(z.towerId ?? null)}, ${idx}, ${sqlJson(layoutMeta)});`,
    )
  })

  for (const wp of db.workPackages) {
    lines.push(
      `INSERT OR REPLACE INTO work_packages (id, project_id, name, manager_id, contractor_id, status, progress, due_date, tower_ids_json, workforce, next_activity, forecast_slip_days, slip_source_json) VALUES (${sqlStr(wp.id)}, ${sqlStr(wp.projectId)}, ${sqlStr(wp.name)}, ${sqlStr(wp.managerId)}, ${sqlStr(wp.contractorId)}, ${sqlStr(wp.status)}, ${sqlStr(wp.progress)}, ${sqlStr(wp.due)}, ${sqlJson(wp.towerIds)}, ${sqlStr(wp.workforce)}, ${sqlStr(wp.nextActivity)}, ${sqlStr(wp.forecastSlipDays ?? null)}, ${sqlJson(wp.slipSource ?? null)});`,
    )
  }

  for (const m of db.milestones) {
    lines.push(
      `INSERT OR REPLACE INTO milestones (id, project_id, work_package_id, tower_id, name, due_date, status, delay_days) VALUES (${sqlStr(m.id)}, ${sqlStr(m.projectId)}, ${sqlStr(m.workPackageId ?? null)}, ${sqlStr(m.towerId ?? null)}, ${sqlStr(m.name)}, ${sqlStr(m.due)}, ${sqlStr(m.status)}, ${sqlStr(m.delayDays ?? null)});`,
    )
  }

  for (const [projectId, stages] of Object.entries(db.sequences)) {
    stages.forEach((st, idx) => {
      const stageRec = st as unknown as Record<string, unknown>
      lines.push(
        `INSERT OR REPLACE INTO stage_defs (id, project_id, stage_order, name, short_code, stage_group, by_party, check_before, checklist_json, before_checklist_json, contractor_id) VALUES (${sqlStr(st.id)}, ${sqlStr(projectId)}, ${idx}, ${sqlStr(st.name)}, ${sqlStr(st.short)}, ${sqlStr(st.group)}, ${sqlStr(st.by)}, ${stageRec.checkBefore || stageRec.needsBefore ? 1 : 0}, ${sqlJson(stageRec.checklist ?? stageRec.checks ?? [])}, ${sqlJson(stageRec.beforeChecklist ?? null)}, ${sqlStr((stageRec.contractorId as string) ?? null)});`,
      )
    })
  }

  db.units.forEach((u, idx) => {
    const desc = `${u.name} (${u.typology}) — ${u.doneThrough} stages approved${u.change ? `. Customisation: ${u.change}` : ''}.`
    const is4Bhk = u.typology.includes('4BHK') || u.typology.includes('East')
    const modelMeta = {
      plotWidthMeters: is4Bhk ? 14 : 11.5,
      plotDepthMeters: is4Bhk ? 20 : 17.5,
      elevationOffset: Number((((idx % 10) - 5) * 0.02).toFixed(3)),
      facing: idx % 2 === 0 ? 'East' : 'West',
      hasSolar: true,
      hasPergola: true,
      roofStyle: is4Bhk ? 'contemporary_cantilever' : 'modern_parapet',
    }
    lines.push(
      `INSERT OR REPLACE INTO units (id, project_id, zone_id, code, name, typology, engineer_id, done_through, floor_num, change_note, description, model_meta_json) VALUES (${sqlStr(u.id)}, ${sqlStr(u.projectId)}, ${sqlStr(u.zoneId)}, ${sqlStr(u.code)}, ${sqlStr(u.name)}, ${sqlStr(u.typology)}, ${sqlStr(u.engineerId)}, ${sqlStr(u.doneThrough)}, ${sqlStr(u.floor ?? null)}, ${sqlStr(u.change ?? null)}, ${sqlStr(desc)}, ${sqlJson(modelMeta)});`,
    )
  })

  for (const us of db.unitStages) {
    const usRec = us as unknown as Record<string, unknown>
    lines.push(
      `INSERT OR REPLACE INTO unit_stages (id, project_id, unit_id, stage_id, status, waiting_for, started_at, approved_at, photos_json, inspection_ids_json, updated_at) VALUES (${sqlStr(us.id)}, ${sqlStr(us.projectId)}, ${sqlStr(us.unitId)}, ${sqlStr(us.stageId)}, ${sqlStr(us.status)}, ${sqlStr(us.waitingFor ?? null)}, ${sqlStr((usRec.startedAt as string) ?? null)}, ${sqlStr(us.approvedAt ?? null)}, ${sqlJson(usRec.photos ?? [])}, ${sqlJson(usRec.inspectionIds ?? (usRec.inspectionId ? [usRec.inspectionId] : []))}, ${sqlStr((usRec.updatedAt as string) || new Date().toISOString())});`,
    )
  }

  // 6. Inspections (seeded BEFORE NCRs so ncrs.inspection_id FK is 100% valid!)
  for (const ins of db.inspections) {
    lines.push(
      `INSERT OR REPLACE INTO inspections (id, code, project_id, unit_id, stage_id, unit_stage_id, kind, status, requested_by_id, requested_at, note, photos_json, inspector_id, round, checks_json, observations_json, decided_at) VALUES (${sqlStr(ins.id)}, ${sqlStr(ins.code)}, ${sqlStr(ins.projectId)}, ${sqlStr(ins.unitId)}, ${sqlStr(ins.stageId)}, ${sqlStr(ins.unitStageId)}, ${sqlStr(ins.kind)}, ${sqlStr(ins.status)}, ${sqlStr(ins.requestedById)}, ${sqlStr(ins.requestedAt)}, ${sqlStr(ins.note ?? null)}, ${sqlJson(ins.photos)}, ${sqlStr(ins.inspectorId)}, ${sqlStr(ins.round)}, ${sqlJson(ins.checks)}, ${sqlJson(ins.observations)}, ${sqlStr(ins.decidedAt ?? null)});`,
    )
  }

  // 7. Tasks, Issues (including Delay Issues), RFIs, Approvals, DPRs, Site Updates, Comments
  for (const t of db.tasks) {
    lines.push(
      `INSERT OR REPLACE INTO tasks (id, code, title, description, project_id, tower_id, work_package_id, assignee_id, creator_id, due_date, priority, status, blocked_by_json, blocked_reason, related_json, source_json, form_action_json, completed_at, created_at) VALUES (${sqlStr(t.id)}, ${sqlStr(t.code)}, ${sqlStr(t.title)}, ${sqlStr(t.description)}, ${sqlStr(t.projectId)}, ${sqlStr(t.towerId ?? null)}, ${sqlStr(t.workPackageId ?? null)}, ${sqlStr(t.assigneeId)}, ${sqlStr(t.creatorId)}, ${sqlStr(t.due)}, ${sqlStr(t.priority)}, ${sqlStr(t.status)}, ${sqlJson(t.blockedBy ?? null)}, ${sqlStr(t.blockedReason ?? null)}, ${sqlJson(t.related)}, ${sqlJson(t.source ?? null)}, ${sqlJson(t.formAction ?? null)}, ${sqlStr(t.completedAt ?? null)}, ${sqlStr(t.createdAt)});`,
    )
  }

  for (const i of db.issues) {
    const isDelay = i.isDelayIssue || i.category === 'Delay' || i.status === 'blocked' || i.category === 'Material' ? 1 : 0
    lines.push(
      `INSERT OR REPLACE INTO issues (id, code, title, category, description, project_id, tower_id, unit_id, work_package_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days, linked_pass_id, escalated_json, financial_impact, related_json, source_json, resolved_at, created_at) VALUES (${sqlStr(i.id)}, ${sqlStr(i.code)}, ${sqlStr(i.title)}, ${sqlStr(i.category)}, ${sqlStr(i.description)}, ${sqlStr(i.projectId)}, ${sqlStr(i.towerId ?? null)}, ${sqlStr(i.unitId ?? null)}, ${sqlStr(i.workPackageId ?? null)}, ${sqlStr(i.location)}, ${sqlStr(i.priority)}, ${sqlStr(i.ownerId)}, ${sqlStr(i.creatorId)}, ${sqlStr(i.due)}, ${sqlStr(i.status)}, ${isDelay}, ${sqlStr(i.delayCause ?? (isDelay ? (i.category === 'Material' ? 'Material' : 'Contractor') : null))}, ${sqlStr(i.delayDays ?? (isDelay ? 3 : 0))}, ${sqlStr(i.linkedPassId ?? null)}, ${sqlJson(i.escalated ?? null)}, ${sqlStr(i.financialImpact ?? null)}, ${sqlJson(i.related)}, ${sqlJson(i.source ?? null)}, ${sqlStr(i.resolvedAt ?? null)}, ${sqlStr(i.createdAt)});`,
    )
  }

  for (const r of db.rfis) {
    lines.push(
      `INSERT OR REPLACE INTO rfis (id, code, subject, question, project_id, tower_id, work_package_id, drawing_ref, raised_by_id, owner_id, sent_to_id, raised_on, response_by, response_json, status, priority, escalated_json, related_json, created_at) VALUES (${sqlStr(r.id)}, ${sqlStr(r.code)}, ${sqlStr(r.subject)}, ${sqlStr(r.question)}, ${sqlStr(r.projectId)}, ${sqlStr(r.towerId ?? null)}, ${sqlStr(r.workPackageId ?? null)}, ${sqlStr(r.drawingRef)}, ${sqlStr(r.raisedById)}, ${sqlStr(r.ownerId)}, ${sqlStr(r.sentToId)}, ${sqlStr(r.raisedOn)}, ${sqlStr(r.responseBy)}, ${sqlJson(r.response ?? null)}, ${sqlStr(r.status)}, ${sqlStr(r.priority)}, ${sqlJson(r.escalated ?? null)}, ${sqlJson(r.related)}, ${sqlStr(r.createdAt)});`,
    )
  }

  for (const a of db.approvals) {
    lines.push(
      `INSERT OR REPLACE INTO approvals (id, code, type, title, summary, project_id, tower_id, work_package_id, requested_by_id, approver_id, amount, subject_json, store_po_id, status, due_date, priority, details_json, price_check_json, checklist_json, related_json, decided_at, decided_by_id, decision_note, created_at) VALUES (${sqlStr(a.id)}, ${sqlStr(a.code)}, ${sqlStr(a.type)}, ${sqlStr(a.title)}, ${sqlStr(a.summary)}, ${sqlStr(a.projectId)}, ${sqlStr(a.towerId ?? null)}, ${sqlStr(a.workPackageId ?? null)}, ${sqlStr(a.requestedById)}, ${sqlStr(a.approverId)}, ${sqlStr(a.amount ?? null)}, ${sqlJson(a.subject ?? null)}, ${sqlStr(a.storePOId ?? null)}, ${sqlStr(a.status)}, ${sqlStr(a.due)}, ${sqlStr(a.priority)}, ${sqlJson(a.details)}, ${sqlJson(a.priceCheck ?? null)}, ${sqlJson(a.checklist ?? null)}, ${sqlJson(a.related)}, ${sqlStr(a.decidedAt ?? null)}, ${sqlStr(a.decidedById ?? null)}, ${sqlStr(a.decisionNote ?? null)}, ${sqlStr(a.createdAt)});`,
    )
  }

  for (const dpr of db.dprs) {
    lines.push(
      `INSERT OR REPLACE INTO daily_reports (id, code, project_id, tower_id, location, report_date, work_completed, quantities, workforce, equipment, blockers, safety, photos_json, crews_json, progress_updates_json, status, created_by_id, submitted_at, reviewed_by_id, reviewed_at, review_note) VALUES (${sqlStr(dpr.id)}, ${sqlStr(dpr.code)}, ${sqlStr(dpr.projectId)}, ${sqlStr(dpr.towerId ?? null)}, ${sqlStr(dpr.location)}, ${sqlStr(dpr.date)}, ${sqlStr(dpr.workCompleted)}, ${sqlStr(dpr.quantities)}, ${sqlStr(dpr.workforce)}, ${sqlStr(dpr.equipment)}, ${sqlStr(dpr.blockers)}, ${sqlStr(dpr.safety)}, ${sqlJson(dpr.photos)}, ${sqlJson(dpr.crews ?? null)}, ${sqlJson(dpr.progressUpdates ?? null)}, ${sqlStr(dpr.status)}, ${sqlStr(dpr.createdById)}, ${sqlStr(dpr.submittedAt ?? null)}, ${sqlStr(dpr.reviewedById ?? null)}, ${sqlStr(dpr.reviewedAt ?? null)}, ${sqlStr(dpr.reviewNote ?? null)});`,
    )
  }

  for (const su of db.siteUpdates) {
    lines.push(
      `INSERT OR REPLACE INTO site_updates (id, code, type, title, note, project_id, tower_id, work_package_id, by_id, at, payload_json) VALUES (${sqlStr(su.id)}, ${sqlStr(su.code)}, ${sqlStr(su.type)}, ${sqlStr(su.title)}, ${sqlStr(su.note)}, ${sqlStr(su.projectId)}, ${sqlStr(su.towerId ?? null)}, ${sqlStr(su.workPackageId ?? null)}, ${sqlStr(su.byId)}, ${sqlStr(su.at)}, ${sqlJson(su.payload ?? null)});`,
    )
  }

  for (const cm of db.comments) {
    lines.push(
      `INSERT OR REPLACE INTO comments (id, entity_kind, entity_id, author_id, body, created_at) VALUES (${sqlStr(cm.id)}, ${sqlStr(cm.ref.kind)}, ${sqlStr(cm.ref.id)}, ${sqlStr(cm.authorId)}, ${sqlStr(cm.body)}, ${sqlStr(cm.at)});`,
    )
  }

  for (const wp of db.weekPlans) {
    const wpRec = wp as unknown as Record<string, unknown>
    lines.push(
      `INSERT OR REPLACE INTO week_plans (id, project_id, engineer_id, week_of, posted_at, lines_json) VALUES (${sqlStr(wp.id)}, ${sqlStr(wp.projectId)}, ${sqlStr((wpRec.engineerId as string) || (wpRec.postedById as string) || 'u-mahesh')}, ${sqlStr(wp.weekOf)}, ${sqlStr(wp.postedAt)}, ${sqlJson(wpRec.lines ?? wpRec.targets ?? [])});`,
    )
  }

  for (const hc of db.headcounts) {
    const hcRec = hc as unknown as Record<string, unknown>
    lines.push(
      `INSERT OR REPLACE INTO headcounts (id, project_id, engineer_id, count_date, contractors_json, note, logged_at) VALUES (${sqlStr(hc.id)}, ${sqlStr(hc.projectId)}, ${sqlStr((hcRec.engineerId as string) || (hcRec.byId as string) || 'u-mahesh')}, ${sqlStr(hc.date)}, ${sqlJson(hcRec.contractors ?? hcRec.entries ?? [])}, ${sqlStr((hcRec.note as string) ?? null)}, ${sqlStr((hcRec.loggedAt as string) || (hcRec.at as string) || new Date().toISOString())});`,
    )
  }

  for (const rs of db.reportSnapshots) {
    lines.push(
      `INSERT OR REPLACE INTO report_snapshots (id, project_id, by_id, metrics_json, created_at) VALUES (${sqlStr(rs.id)}, ${sqlStr(rs.projectId)}, ${sqlStr(rs.byId)}, ${sqlJson(rs.metrics)}, ${sqlStr(rs.at)});`,
    )
  }

  for (const saf of db.safetyInspections ?? []) {
    lines.push(
      `INSERT OR REPLACE INTO safety_inspections (id, code, project_id, unit_id, kind, title, location, status, severity, permit_type, permit_valid_until, attendees_count, checklist_json, notes, photos_json, conducted_by_id, assigned_to_id, linked_issue_id, linked_ncr_id, created_at, updated_at) VALUES (${sqlStr(saf.id)}, ${sqlStr(saf.code)}, ${sqlStr(saf.projectId)}, ${sqlStr(saf.unitId ?? null)}, ${sqlStr(saf.kind)}, ${sqlStr(saf.title)}, ${sqlStr(saf.location)}, ${sqlStr(saf.status)}, ${sqlStr(saf.severity)}, ${sqlStr(saf.permitType ?? null)}, ${sqlStr(saf.permitValidUntil ?? null)}, ${sqlStr(saf.attendeesCount ?? 0)}, ${sqlJson(saf.checklist ?? [])}, ${sqlStr(saf.notes ?? '')}, ${sqlJson(saf.photos ?? [])}, ${sqlStr(saf.conductedById)}, ${sqlStr(saf.assignedToId ?? null)}, ${sqlStr(saf.linkedIssueId ?? null)}, ${sqlStr(saf.linkedNcrId ?? null)}, ${sqlStr(saf.createdAt)}, ${sqlStr(saf.updatedAt ?? saf.createdAt)});`,
    )
  }

  // 8. First-Class NCRs (with valid inspection_id FKs)
  const seenNcrCodes = new Set<string>()
  for (const ncr of db.ncrs) {
    if (seenNcrCodes.has(ncr.ncrCode)) continue
    seenNcrCodes.add(ncr.ncrCode)
    lines.push(
      `INSERT OR REPLACE INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, observation_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, verified_by_id, fix_by, rework_note, verification_note, closed_at, created_at) VALUES (${sqlStr(ncr.id)}, ${sqlStr(ncr.ncrCode)}, ${sqlStr(ncr.projectId)}, ${sqlStr(ncr.unitId ?? null)}, ${sqlStr(ncr.stageId ?? null)}, ${sqlStr(ncr.inspectionId ?? null)}, ${sqlStr(ncr.observationId ?? null)}, ${sqlStr(ncr.title)}, ${sqlStr(ncr.description)}, ${sqlStr(ncr.severity)}, ${sqlStr(ncr.location)}, ${sqlStr(ncr.rootCause)}, ${sqlStr(ncr.capaAction)}, ${sqlStr(ncr.status)}, ${sqlStr(ncr.reworkRound)}, ${sqlStr(ncr.raisedById)}, ${sqlStr(ncr.assignedToId)}, ${sqlStr(ncr.verifiedById ?? null)}, ${sqlStr(ncr.fixBy)}, ${sqlStr(ncr.reworkNote ?? null)}, ${sqlStr(ncr.verificationNote ?? null)}, ${sqlStr(ncr.closedAt ?? null)}, ${sqlStr(ncr.createdAt)});`,
    )
  }

  // 9. BOQ, Stock, Store Requests, Issue Notes, Material Uses, Returns, Indents, MRs, POs, Deliveries, GRNs, Reconciliations, Material Passes & Invoices
  for (const b of db.boq) {
    const desc = `${b.name} (${b.group}) — BOQ allowance ${b.boqQty} ${b.unit} @ ₹${b.rate}/${b.unit}, max wastage ${b.wastagePct ?? 2}%.`
    lines.push(
      `INSERT OR REPLACE INTO boq_items (id, project_id, code, name, description, item_group, unit, boq_qty, rate, per_unit_json, stage_ids_json, carried_json, wastage_pct) VALUES (${sqlStr(b.id)}, ${sqlStr(b.projectId)}, ${sqlStr(b.code)}, ${sqlStr(b.name)}, ${sqlStr(desc)}, ${sqlStr(b.group)}, ${sqlStr(b.unit)}, ${sqlStr(b.boqQty)}, ${sqlStr(b.rate)}, ${sqlJson(b.perUnit ?? null)}, ${sqlJson(b.stageIds ?? null)}, ${sqlJson(b.carried)}, ${sqlStr(b.wastagePct ?? 2)});`,
    )
  }

  for (const st of db.stock) {
    lines.push(
      `INSERT OR REPLACE INTO material_stock (id, project_id, tower_id, work_package_id, material, spec, description, unit, on_hand, daily_burn) VALUES (${sqlStr(st.id)}, ${sqlStr(st.projectId)}, ${sqlStr(st.towerId ?? null)}, ${sqlStr(st.workPackageId ?? null)}, ${sqlStr(st.material)}, ${sqlStr(st.spec)}, ${sqlStr(`${st.material} (${st.spec}) site stock buffer`)}, ${sqlStr(st.unit)}, ${sqlStr(st.onHand)}, ${sqlStr(st.dailyBurn)});`,
    )
  }

  for (const sr of db.storeRequests) {
    lines.push(
      `INSERT OR REPLACE INTO store_requests (id, code, project_id, item_id, qty, unit_id, stage_id, zone_id, requested_by_id, requested_at, needed_by, note, status, issued_qty, reject_note) VALUES (${sqlStr(sr.id)}, ${sqlStr(sr.code)}, ${sqlStr(sr.projectId)}, ${sqlStr(sr.itemId)}, ${sqlStr(sr.qty)}, ${sqlStr(sr.unitId ?? null)}, ${sqlStr(sr.stageId ?? null)}, ${sqlStr(sr.zoneId ?? null)}, ${sqlStr(sr.requestedById)}, ${sqlStr(sr.requestedAt)}, ${sqlStr(sr.neededBy)}, ${sqlStr(sr.note ?? null)}, ${sqlStr(sr.status)}, ${sqlStr(sr.issuedQty)}, ${sqlStr(sr.rejectNote ?? null)});`,
    )
  }

  for (const p of db.materialPasses) {
    lines.push(
      `INSERT OR REPLACE INTO material_passes (id, pass_code, project_id, unit_id, zone_id, pass_type, title, description, urgency, status, linked_delay_issue_id, linked_store_request_id, items_json, boq_item_ids_json, requested_by_id, approved_by_id, issued_by_id, needed_by, taken_by_name, taken_by_phone, vehicle_number, security_gate_note, void_reason, issued_at, gate_verified_at, created_at) VALUES (${sqlStr(p.id)}, ${sqlStr(p.passCode)}, ${sqlStr(p.projectId)}, ${sqlStr(p.unitId ?? null)}, ${sqlStr(p.zoneId ?? null)}, ${sqlStr(p.passType)}, ${sqlStr(p.title)}, ${sqlStr(p.description)}, ${sqlStr(p.urgency)}, ${sqlStr(p.status)}, ${sqlStr(p.linkedDelayIssueId ?? null)}, ${sqlStr(p.linkedStoreRequestId ?? null)}, ${sqlJson(p.items)}, ${sqlJson(p.items.map((x) => x.itemId).filter(Boolean))}, ${sqlStr(p.requestedById)}, ${sqlStr(p.approvedById ?? null)}, ${sqlStr(p.issuedById ?? null)}, ${sqlStr(p.neededBy)}, ${sqlStr(p.takenByName)}, ${sqlStr(normPhone(p.takenByPhone))}, ${sqlStr(p.vehicleNumber ?? null)}, ${sqlStr(p.securityGateNote ?? null)}, ${sqlStr(p.voidReason ?? null)}, ${sqlStr(p.issuedAt ?? null)}, ${sqlStr(p.gateVerifiedAt ?? null)}, ${sqlStr(p.createdAt)});`,
    )
  }

  for (const note of db.issueNotes) {
    lines.push(
      `INSERT OR REPLACE INTO issue_notes (id, code, project_id, request_id, item_id, qty, unit_id, stage_id, contractor_id, engineer_id, issued_by_id, taken_by, at) VALUES (${sqlStr(note.id)}, ${sqlStr(note.code)}, ${sqlStr(note.projectId)}, ${sqlStr(note.requestId ?? null)}, ${sqlStr(note.itemId)}, ${sqlStr(note.qty)}, ${sqlStr(note.unitId ?? null)}, ${sqlStr(note.stageId ?? null)}, ${sqlStr(note.contractorId ?? null)}, ${sqlStr(note.engineerId ?? null)}, ${sqlStr(note.issuedById)}, ${sqlStr(note.takenBy)}, ${sqlStr(note.at)});`,
    )
  }

  for (const mu of db.materialUses) {
    lines.push(
      `INSERT OR REPLACE INTO material_uses (id, code, project_id, item_id, unit_id, stage_id, engineer_id, used_qty, rework_qty, wasted_qty, returned_qty, moved_qty, moved_to_unit_id, rework_inspection_id, return_id, note, at) VALUES (${sqlStr(mu.id)}, ${sqlStr(mu.code)}, ${sqlStr(mu.projectId)}, ${sqlStr(mu.itemId)}, ${sqlStr(mu.unitId)}, ${sqlStr(mu.stageId ?? null)}, ${sqlStr(mu.engineerId)}, ${sqlStr(mu.used)}, ${sqlStr(mu.rework)}, ${sqlStr(mu.wasted)}, ${sqlStr(mu.returned)}, ${sqlStr(mu.moved)}, ${sqlStr(mu.movedToUnitId ?? null)}, ${sqlStr(mu.reworkInspectionId ?? null)}, ${sqlStr(mu.returnId ?? null)}, ${sqlStr(mu.note ?? null)}, ${sqlStr(mu.at)});`,
    )
  }

  for (const mr of db.materialReturns) {
    lines.push(
      `INSERT OR REPLACE INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, condition_note, status, received_qty, received_by_id, received_at, at) VALUES (${sqlStr(mr.id)}, ${sqlStr(mr.code)}, ${sqlStr(mr.projectId)}, ${sqlStr(mr.itemId)}, ${sqlStr(mr.unitId ?? null)}, ${sqlStr(mr.linkedTaskId ?? null)}, ${sqlStr(mr.linkedIssueId ?? null)}, ${sqlStr(mr.engineerId)}, ${sqlStr(mr.qty)}, ${sqlStr(mr.reason ?? '')}, ${sqlStr(mr.conditionNote ?? null)}, ${sqlStr(mr.status)}, ${sqlStr(mr.receivedQty ?? null)}, ${sqlStr(mr.receivedById ?? null)}, ${sqlStr(mr.receivedAt ?? null)}, ${sqlStr(mr.at)});`,
    )
  }

  for (const ind of db.indents) {
    lines.push(
      `INSERT OR REPLACE INTO indents (id, code, project_id, item_id, qty, raised_by_id, raised_at, needed_by, reason, status, po_id) VALUES (${sqlStr(ind.id)}, ${sqlStr(ind.code)}, ${sqlStr(ind.projectId)}, ${sqlStr(ind.itemId)}, ${sqlStr(ind.qty)}, ${sqlStr(ind.raisedById)}, ${sqlStr(ind.raisedAt)}, ${sqlStr(ind.neededBy)}, ${sqlStr(ind.reason)}, ${sqlStr(ind.status)}, ${sqlStr(ind.poId ?? null)});`,
    )
  }

  for (const req of db.materialRequests) {
    lines.push(
      `INSERT OR REPLACE INTO material_requests (id, code, project_id, tower_id, work_package_id, material, spec, qty, unit, required_by, urgency, reason, stage, created_by_id, procurement_id, vendor_id, expected_delivery, po_ids_json, delivery_ids_json, received_qty, stage_times_json, related_json, source_json, created_at) VALUES (${sqlStr(req.id)}, ${sqlStr(req.code)}, ${sqlStr(req.projectId)}, ${sqlStr(req.towerId ?? null)}, ${sqlStr(req.workPackageId ?? null)}, ${sqlStr(req.material)}, ${sqlStr(req.spec)}, ${sqlStr(req.qty)}, ${sqlStr(req.unit)}, ${sqlStr(req.requiredBy)}, ${sqlStr(req.urgency)}, ${sqlStr(req.reason)}, ${sqlStr(req.stage)}, ${sqlStr(req.createdById)}, ${sqlStr(req.procurementId)}, ${sqlStr(req.vendorId ?? null)}, ${sqlStr(req.expectedDelivery ?? null)}, ${sqlJson(req.poIds)}, ${sqlJson(req.deliveryIds)}, ${sqlStr(req.receivedQty)}, ${sqlJson(req.stageTimes)}, ${sqlJson(req.related)}, ${sqlJson(req.source ?? null)}, ${sqlStr(req.createdAt)});`,
    )
  }

  for (const po of db.purchaseOrders) {
    lines.push(
      `INSERT OR REPLACE INTO purchase_orders (id, code, po_scope, vendor_id, project_id, tower_id, description, lines_json, total_inr, status, delivery_date, mr_ids_json, delivery_ids_json, approval_id, created_by_id, created_at) VALUES (${sqlStr(po.id)}, ${sqlStr(po.code)}, 'project', ${sqlStr(po.vendorId)}, ${sqlStr(po.projectId)}, ${sqlStr(po.towerId ?? null)}, ${sqlStr('Purchase Order ' + po.code + ' for ' + po.lines.map((l) => l.material).join(', '))}, ${sqlJson(po.lines)}, ${sqlStr(po.total ?? 0)}, ${sqlStr(po.status)}, ${sqlStr(po.deliveryDate)}, ${sqlJson(po.mrIds)}, ${sqlJson(po.deliveryIds)}, ${sqlStr(po.approvalId ?? null)}, ${sqlStr(po.createdById)}, ${sqlStr(po.createdAt)});`,
    )
  }

  for (const spo of db.storePOs) {
    const spoRec = spo as unknown as Record<string, unknown>
    const deliveryDate = String(spoRec.expectedDate || spoRec.deliveryDate || spo.createdAt?.slice(0, 10) || '2026-12-30')
    lines.push(
      `INSERT OR REPLACE INTO purchase_orders (id, code, po_scope, vendor_id, project_id, description, lines_json, total_inr, status, delivery_date, indent_ids_json, approval_id, created_by_id, created_at) VALUES (${sqlStr(spo.id)}, ${sqlStr(spo.code)}, 'store', ${sqlStr(spo.vendorId)}, ${sqlStr(spo.projectId)}, ${sqlStr('Site Store PO ' + spo.code)}, ${sqlJson(spo.lines)}, ${sqlStr(spo.total ?? 0)}, ${sqlStr(spo.status)}, ${sqlStr(deliveryDate)}, ${sqlJson(spo.indentIds)}, ${sqlStr(spo.approvalId ?? null)}, ${sqlStr(spo.createdById)}, ${sqlStr(spo.createdAt)});`,
    )
  }

  for (const del of db.deliveries) {
    const delRec = del as unknown as Record<string, unknown>
    const expDate = String(delRec.expectedDate || delRec.expected || '2026-12-30')
    const origDate = String(delRec.originalExpected || expDate)
    lines.push(
      `INSERT OR REPLACE INTO deliveries (id, code, project_id, tower_id, po_id, mr_id, vendor_id, material, qty, unit, received_qty, expected_date, original_expected, status, note, logged_by_id, logged_at) VALUES (${sqlStr(del.id)}, ${sqlStr(del.code)}, ${sqlStr(del.projectId)}, ${sqlStr(del.towerId ?? null)}, ${sqlStr(del.poId ?? null)}, ${sqlStr(del.mrId ?? null)}, ${sqlStr(del.vendorId)}, ${sqlStr(del.material)}, ${sqlStr(del.qty)}, ${sqlStr(del.unit)}, ${sqlStr(del.receivedQty ?? 0)}, ${sqlStr(expDate)}, ${sqlStr(origDate)}, ${sqlStr(del.status)}, ${sqlStr(del.note ?? null)}, ${sqlStr(del.loggedById ?? null)}, ${sqlStr(del.loggedAt ?? null)});`,
    )
  }

  for (const grn of db.grns) {
    lines.push(
      `INSERT OR REPLACE INTO goods_receipts (id, code, project_id, po_id, lines_json, challan, vehicle, note, received_by_id, at) VALUES (${sqlStr(grn.id)}, ${sqlStr(grn.code)}, ${sqlStr(grn.projectId)}, ${sqlStr(grn.poId)}, ${sqlJson(grn.lines)}, ${sqlStr(grn.challan || grn.code)}, ${sqlStr(grn.vehicle ?? null)}, ${sqlStr(grn.note ?? null)}, ${sqlStr(grn.receivedById)}, ${sqlStr(grn.at || new Date().toISOString())});`,
    )
  }

  for (const rec of db.reconciliations) {
    lines.push(
      `INSERT OR REPLACE INTO reconciliations (id, code, project_id, contractor_id, as_of, prepared_by_id, prepared_at, lines_json, status, note, history_json) VALUES (${sqlStr(rec.id)}, ${sqlStr(rec.code)}, ${sqlStr(rec.projectId)}, ${sqlStr(rec.contractorId)}, ${sqlStr(rec.asOf || '2026-12-28')}, ${sqlStr(rec.preparedById)}, ${sqlStr(rec.preparedAt || new Date().toISOString())}, ${sqlJson(rec.lines)}, ${sqlStr(rec.status)}, ${sqlStr(rec.note ?? null)}, ${sqlJson(rec.history || [])});`,
    )
  }

  for (const inv of db.invoices) {
    lines.push(
      `INSERT OR REPLACE INTO invoices (id, invoice_code, project_id, org_id, po_id, reconciliation_id, invoice_type, invoice_number, title, description, invoice_date, due_date, line_items_json, subtotal_inr, gst_inr, retention_inr, recovery_deduction_inr, net_payable_inr, status, submitted_by_id, verified_by_id, approved_by_id, decision_note, paid_at, created_at) VALUES (${sqlStr(inv.id)}, ${sqlStr(inv.invoiceCode)}, ${sqlStr(inv.projectId)}, ${sqlStr(inv.orgId)}, ${sqlStr(inv.poId ?? null)}, ${sqlStr(inv.reconciliationId ?? null)}, ${sqlStr(inv.invoiceType)}, ${sqlStr(inv.invoiceNumber)}, ${sqlStr(inv.title)}, ${sqlStr(inv.description)}, ${sqlStr(inv.invoiceDate)}, ${sqlStr(inv.dueDate)}, ${sqlJson(inv.lineItems)}, ${sqlStr(inv.subtotalInr)}, ${sqlStr(inv.gstInr)}, ${sqlStr(inv.retentionInr)}, ${sqlStr(inv.recoveryDeductionInr)}, ${sqlStr(inv.netPayableInr)}, ${sqlStr(inv.status)}, ${sqlStr(inv.submittedById)}, ${sqlStr(inv.verifiedById ?? null)}, ${sqlStr(inv.approvedById ?? null)}, ${sqlStr(inv.decisionNote ?? null)}, ${sqlStr(inv.paidAt ?? null)}, ${sqlStr(inv.createdAt)});`,
    )
  }

  // 10. Conversations, Messages & Notifications
  for (const conv of db.conversations) {
    lines.push(
      `INSERT OR REPLACE INTO conversations (id, kind, name, topic, project_id, group_label, created_by_id, created_at) VALUES (${sqlStr(conv.id)}, ${sqlStr(conv.kind)}, ${sqlStr(conv.name)}, ${sqlStr(conv.topic ?? null)}, ${sqlStr(conv.projectId ?? null)}, ${sqlStr(conv.group ?? null)}, ${sqlStr(conv.createdById)}, ${sqlStr(conv.createdAt)});`,
    )
    for (const mid of conv.memberIds) {
      lines.push(
        `INSERT OR REPLACE INTO conversation_members (conversation_id, user_id) VALUES (${sqlStr(conv.id)}, ${sqlStr(mid)});`,
      )
    }
  }
  for (const msg of db.messages) {
    lines.push(
      `INSERT OR REPLACE INTO messages (id, conversation_id, sender_id, body, reply_to_id, attachments_json, mentions_json, read_by_json, links_json, is_system, created_at) VALUES (${sqlStr(msg.id)}, ${sqlStr(msg.conversationId)}, ${sqlStr(msg.senderId)}, ${sqlStr(msg.body)}, ${sqlStr(msg.replyToId ?? null)}, ${sqlJson(msg.attachments)}, ${sqlJson(msg.mentions)}, ${sqlJson(msg.readBy)}, ${sqlJson(msg.links)}, ${msg.system ? 1 : 0}, ${sqlStr(msg.at)});`,
    )
  }

  for (const n of db.notifications) {
    lines.push(
      `INSERT OR REPLACE INTO notifications (id, user_id, kind, title, body, entity_kind, entity_id, conversation_id, project_id, is_read, created_at) VALUES (${sqlStr(n.id)}, ${sqlStr(n.userId)}, ${sqlStr(n.kind)}, ${sqlStr(n.title)}, ${sqlStr(n.body)}, ${sqlStr(n.ref?.kind ?? null)}, ${sqlStr(n.ref?.id ?? null)}, ${sqlStr(n.conversationId ?? null)}, ${sqlStr(n.projectId ?? null)}, ${n.read ? 1 : 0}, ${sqlStr(n.at)});`,
    )
  }

  // 11. Migrate ALL documents, operational media attachments, and public/ media assets into attachments table
  for (const doc of db.documents) {
    const ext = doc.name.split('.').pop()?.toLowerCase() || 'pdf'
    const mediaType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : ['mp4', 'webm'].includes(ext) ? 'video' : 'document'
    const mime = mediaType === 'image' ? 'image/jpeg' : mediaType === 'video' ? 'video/mp4' : 'application/pdf'
    const r2Key = doc.thumb ? `public${doc.thumb}` : `documents/${doc.projectId}/${doc.id}-${doc.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    lines.push(
      `INSERT OR REPLACE INTO attachments (id, project_id, entity_kind, entity_id, media_type, category, title, description, file_name, r2_key, mime_type, size_bytes, revision, is_public, is_financial, uploaded_by_id, created_at) VALUES (${sqlStr(doc.id)}, ${sqlStr(doc.projectId)}, ${sqlStr(doc.ref?.kind || 'document')}, ${sqlStr(doc.ref?.id || doc.projectId)}, ${sqlStr(mediaType)}, ${sqlStr(doc.category)}, ${sqlStr(doc.name)}, ${sqlStr(doc.summary || `${doc.category} filed for project ${doc.projectId}.`)}, ${sqlStr(doc.name)}, ${sqlStr(r2Key)}, ${sqlStr(mime)}, ${sqlStr(doc.size)}, ${sqlStr(doc.revision ?? null)}, 0, ${doc.financial ? 1 : 0}, ${sqlStr(doc.uploadedById)}, ${sqlStr(doc.at)});`,
    )
  }

  for (const ma of db.mediaAttachments) {
    const r2Key = ma.url.startsWith('/') ? `public${ma.url}` : ma.url
    lines.push(
      `INSERT OR REPLACE INTO attachments (id, project_id, entity_kind, entity_id, media_type, category, title, description, file_name, r2_key, mime_type, size_bytes, is_public, is_financial, uploaded_by_id, created_at) VALUES (${sqlStr(ma.id)}, ${sqlStr(ma.projectId ?? null)}, ${sqlStr(ma.entityKind)}, ${sqlStr(ma.entityId)}, ${sqlStr(ma.mediaType)}, ${sqlStr(ma.category)}, ${sqlStr(ma.title)}, ${sqlStr(ma.description)}, ${sqlStr(ma.fileName)}, ${sqlStr(r2Key)}, ${sqlStr(ma.mimeType)}, ${sqlStr(ma.sizeBytes)}, 0, ${ma.isFinancial ? 1 : 0}, ${sqlStr(ma.uploadedById)}, ${sqlStr(ma.createdAt)});`,
    )
  }

  // Scan public/ media folders so every local asset is catalogued in D1 + ready for R2 upload
  const publicFolders = ['brand', 'icons', 'people', 'project-photos', 'stock']
  for (const folder of publicFolders) {
    const dir = path.join(repoRoot, 'public', folder)
    if (!fs.existsSync(dir)) continue
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith('.md')) continue
      const fullPath = path.join(dir, file)
      const stat = fs.statSync(fullPath)
      if (!stat.isFile()) continue
      const base = file.replace(/(-sm)?\.(jpg|jpeg|png|webp)$/i, '')
      const ext = path.extname(file).toLowerCase()
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg'
      const entityKind = folder === 'brand' || folder === 'icons' ? 'brand' : folder === 'people' ? 'avatar' : folder === 'project-photos' ? 'project' : 'stock'
      const desc =
        folder === 'stock'
          ? STOCK_DESCRIPTIONS[base] || `Construction site reference image (${base}).`
          : folder === 'project-photos'
            ? `Project identity elevation photograph for ${base}.`
            : folder === 'people'
              ? `Team member portrait sprite sheet (${base}).`
              : `Orbit brand visual asset (${file}).`
      const id = `pub-${folder}-${file.replace(/[^a-zA-Z0-9]/g, '-')}`
      lines.push(
        `INSERT OR REPLACE INTO attachments (id, project_id, entity_kind, entity_id, media_type, category, title, description, file_name, r2_key, mime_type, size_bytes, is_public, is_financial) VALUES (${sqlStr(id)}, NULL, ${sqlStr(entityKind)}, ${sqlStr(base)}, 'image', ${sqlStr(folder)}, ${sqlStr(file)}, ${sqlStr(desc)}, ${sqlStr(file)}, ${sqlStr(`public/${folder}/${file}`)}, ${sqlStr(mime)}, ${stat.size}, 1, 0);`,
      )
    }
  }

  lines.push('', 'PRAGMA foreign_keys = ON;')
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, lines.join('\n'), 'utf8')
  console.log(`Generated ${outFile} (${lines.length} SQL lines)`)
}

main()
