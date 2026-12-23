import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSeed } from '../../src/data/seed.ts'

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
}

const PROJECT_DESCRIPTIONS: Record<string, string> = {
  'p-meadows': 'Flagship 400-villa gated residential community across 20 numbered roads in Shankarpally, featuring 3BHK & 4BHK villas, clubhouse, central park, and BOQ-controlled site store.',
  'p-treasor': 'High-rise luxury residential towers (G+29, Tower A & Tower B) in Kokapet with floor-by-floor QC tracking, structural pours, and dedicated MEP/finishing packages.',
  'p-skyrena': 'Mid-rise gated residential blocks (G+14, Block 1 & Block 2) in Narsingi with active floor-level quality checks and integrated procurement.',
  'p-sunnyside': 'Mid-rise residential development (G+9, Block A) in Manchirevula entering interior plastering, tiling, and finishing handover.',
  'p-altus': '24-floor residential tower in Kondapur with superstructure, facade glazing, and vertical transportation packages.',
  'p-oakshir': 'Premium G+2 villa community in Tukkuguda split across Phase 1 & Phase 2 with landscaped avenues and clubhouse infrastructure.',
  'p-nature': 'Low-density G+2 villa clusters (Cluster A & Cluster B) off Kollur with sustainable landscaping and turnkey finishing.',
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
    '-- Safe to re-run via INSERT OR REPLACE',
    'PRAGMA foreign_keys = OFF;',
    '',
  ]

  // 1. Company
  lines.push(
    `INSERT OR REPLACE INTO companies (id, name, city, country_code, currency) VALUES (${sqlStr(db.company.id)}, ${sqlStr(db.company.name)}, ${sqlStr(db.company.city)}, 'IN', 'INR');`,
  )

  // 2. Organizations
  for (const org of db.orgs) {
    lines.push(
      `INSERT OR REPLACE INTO organizations (id, company_id, type, name, discipline, contact_name, phone_e164, is_active) VALUES (${sqlStr(org.id)}, ${sqlStr(db.company.id)}, ${sqlStr(org.type)}, ${sqlStr(org.name)}, ${sqlStr(org.discipline)}, ${sqlStr(org.contactName)}, ${sqlStr(org.phone)}, 1);`,
    )
  }

  // 3. Users + deterministic E.164 demo phone numbers + project assignments
  let nextSeq = 13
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

  // 4. Projects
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
    lines.push(
      `INSERT OR REPLACE INTO projects (id, company_id, code, name, short_name, location, description, project_type, floors, form, stage, status, progress, pm_id, site_manager_ids_json, org_ids_json, towers_json, units_summary, plan_start, plan_planned_finish, plan_likely_finish, money_budget, money_spent, money_committed, money_likely_cost, money_bills_waiting, homes_total, homes_sold, safe_days, photo_key) VALUES (${sqlStr(p.id)}, ${sqlStr(db.company.id)}, ${sqlStr(p.code)}, ${sqlStr(p.name)}, ${sqlStr(p.shortName)}, ${sqlStr(p.location)}, ${sqlStr(PROJECT_DESCRIPTIONS[p.id] || p.name)}, ${sqlStr(p.type)}, ${sqlStr(p.floors)}, ${sqlStr(p.form)}, ${sqlStr(p.stage)}, ${sqlStr(p.status)}, ${sqlStr(p.progress)}, ${sqlStr(p.pmId)}, ${sqlJson(p.siteManagerIds)}, ${sqlJson(p.orgIds)}, ${sqlJson(p.towers)}, ${sqlStr(p.units)}, ${sqlStr(p.plan.start)}, ${sqlStr(p.plan.plannedFinish)}, ${sqlStr(p.plan.likelyFinish)}, ${sqlStr(p.money?.budget ?? 0)}, ${sqlStr(p.money?.spent ?? 0)}, ${sqlStr(p.money?.committed ?? 0)}, ${sqlStr(p.money?.likelyCost ?? 0)}, ${sqlStr(p.money?.billsWaiting ?? 0)}, ${sqlStr(p.homes.total)}, ${sqlStr(p.homes.sold)}, ${sqlStr(p.safeDays)}, ${sqlStr(projectPhotoMap[p.id] || null)});`,
    )
  }

  // 5. Zones, Work Packages, Milestones, Units
  db.zones.forEach((z, idx) => {
    lines.push(
      `INSERT OR REPLACE INTO zones (id, project_id, name, kind, tower_id, sort_order) VALUES (${sqlStr(z.id)}, ${sqlStr(z.projectId)}, ${sqlStr(z.name)}, ${sqlStr(z.kind)}, ${sqlStr(z.towerId ?? null)}, ${idx});`,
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
  for (const u of db.units) {
    const desc = `${u.name} (${u.typology}) — ${u.doneThrough} stages approved${u.change ? `. Customisation: ${u.change}` : ''}.`
    lines.push(
      `INSERT OR REPLACE INTO units (id, project_id, zone_id, code, name, typology, engineer_id, done_through, floor_num, change_note, description) VALUES (${sqlStr(u.id)}, ${sqlStr(u.projectId)}, ${sqlStr(u.zoneId)}, ${sqlStr(u.code)}, ${sqlStr(u.name)}, ${sqlStr(u.typology)}, ${sqlStr(u.engineerId)}, ${sqlStr(u.doneThrough)}, ${sqlStr(u.floor ?? null)}, ${sqlStr(u.change ?? null)}, ${sqlStr(desc)});`,
    )
  }

  // 6. Tasks, Issues (including Delay Issues), RFIs
  for (const t of db.tasks) {
    lines.push(
      `INSERT OR REPLACE INTO tasks (id, code, title, description, project_id, tower_id, work_package_id, assignee_id, creator_id, due_date, priority, status, blocked_by_json, blocked_reason, related_json, source_json, form_action_json, completed_at, created_at) VALUES (${sqlStr(t.id)}, ${sqlStr(t.code)}, ${sqlStr(t.title)}, ${sqlStr(t.description)}, ${sqlStr(t.projectId)}, ${sqlStr(t.towerId ?? null)}, ${sqlStr(t.workPackageId ?? null)}, ${sqlStr(t.assigneeId)}, ${sqlStr(t.creatorId)}, ${sqlStr(t.due)}, ${sqlStr(t.priority)}, ${sqlStr(t.status)}, ${sqlJson(t.blockedBy ?? null)}, ${sqlStr(t.blockedReason ?? null)}, ${sqlJson(t.related)}, ${sqlJson(t.source ?? null)}, ${sqlJson(t.formAction ?? null)}, ${sqlStr(t.completedAt ?? null)}, ${sqlStr(t.createdAt)});`,
    )
  }
  for (const i of db.issues) {
    const isDelay = i.status === 'blocked' || i.category === 'Material' ? 1 : 0
    lines.push(
      `INSERT OR REPLACE INTO issues (id, code, title, category, description, project_id, tower_id, work_package_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days, escalated_json, financial_impact, related_json, source_json, resolved_at, created_at) VALUES (${sqlStr(i.id)}, ${sqlStr(i.code)}, ${sqlStr(i.title)}, ${sqlStr(i.category)}, ${sqlStr(i.description)}, ${sqlStr(i.projectId)}, ${sqlStr(i.towerId ?? null)}, ${sqlStr(i.workPackageId ?? null)}, ${sqlStr(i.location)}, ${sqlStr(i.priority)}, ${sqlStr(i.ownerId)}, ${sqlStr(i.creatorId)}, ${sqlStr(i.due)}, ${sqlStr(i.status)}, ${isDelay}, ${isDelay ? sqlStr(i.category === 'Material' ? 'Material' : 'Contractor') : 'NULL'}, ${isDelay ? 3 : 0}, ${sqlJson(i.escalated ?? null)}, ${sqlStr(i.financialImpact ?? null)}, ${sqlJson(i.related)}, ${sqlJson(i.source ?? null)}, ${sqlStr(i.resolvedAt ?? null)}, ${sqlStr(i.createdAt)});`,
    )
  }

  // Dedicated Delay Issue + Linked Need Pass seed
  lines.push(
    `INSERT OR REPLACE INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days, linked_pass_id) VALUES ('i-dly-meadows-1', 'DLY-2041', 'Road 7 Villas 120-124 slab casting delayed for 12mm Fe500D steel', 'Delay', 'Bending crew idle since yesterday morning. Immediate 4.5 MT steel dispatch required from site store via urgent Need Pass to resume First Floor slab shuttering.', 'p-meadows', 'un-120', 'Road 7, Villas 120–124', 'critical', 'u-naresh', 'u-mahesh', '2026-12-25', 'blocked', 1, 'Material', 2, 'pass-seed-need-1');`,
  )

  for (const r of db.rfis) {
    lines.push(
      `INSERT OR REPLACE INTO rfis (id, code, subject, question, project_id, tower_id, work_package_id, drawing_ref, raised_by_id, owner_id, sent_to_id, raised_on, response_by, response_json, status, priority, escalated_json, related_json, created_at) VALUES (${sqlStr(r.id)}, ${sqlStr(r.code)}, ${sqlStr(r.subject)}, ${sqlStr(r.question)}, ${sqlStr(r.projectId)}, ${sqlStr(r.towerId ?? null)}, ${sqlStr(r.workPackageId ?? null)}, ${sqlStr(r.drawingRef)}, ${sqlStr(r.raisedById)}, ${sqlStr(r.ownerId)}, ${sqlStr(r.sentToId)}, ${sqlStr(r.raisedOn)}, ${sqlStr(r.responseBy)}, ${sqlJson(r.response ?? null)}, ${sqlStr(r.status)}, ${sqlStr(r.priority)}, ${sqlJson(r.escalated ?? null)}, ${sqlJson(r.related)}, ${sqlStr(r.createdAt)});`,
    )
  }

  // 7. First-Class NCRs (extracted from seeded major observations + standalone seed)
  const seenNcrCodes = new Set<string>()
  for (const ins of db.inspections) {
    for (const obs of ins.observations) {
      if (obs.severity === 'major' && obs.ncrCode && !seenNcrCodes.has(obs.ncrCode)) {
        seenNcrCodes.add(obs.ncrCode)
        const ncrStatus = obs.status === 'closed' ? 'closed' : obs.status === 'fixed' ? 'awaiting_qc' : 'open'
        lines.push(
          `INSERT OR REPLACE INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, observation_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, fix_by, rework_note, closed_at, created_at) VALUES (${sqlStr('ncr-' + obs.id)}, ${sqlStr(obs.ncrCode)}, ${sqlStr(ins.projectId)}, ${sqlStr(ins.unitId)}, ${sqlStr(ins.stageId)}, ${sqlStr(ins.id)}, ${sqlStr(obs.id)}, ${sqlStr(obs.text)}, ${sqlStr('Non-conformance logged during QC inspection ' + ins.code + '. Requires documented root-cause remediation and QC re-verification.')}, 'major', ${sqlStr(ins.unitId)}, 'Site workmanship variance detected during stage hold-point check.', 'Rectify defect per IS specification, attach after-fix evidence photos, and request QC re-inspection.', ${sqlStr(ncrStatus)}, ${sqlStr(ins.round)}, ${sqlStr(ins.inspectorId)}, ${sqlStr(ins.requestedById)}, ${sqlStr(obs.fixBy)}, ${sqlStr(obs.fixedNote ?? null)}, ${sqlStr(obs.closedAt ?? null)}, ${sqlStr(obs.raisedAt)});`,
        )
      }
    }
  }

  // 8. BOQ, Material Passes (Need Pass, Material Issue Pass, Gate Out Pass), POs & Invoices
  for (const b of db.boq) {
    const desc = `${b.name} (${b.group}) — BOQ allowance ${b.boqQty} ${b.unit} @ ₹${b.rate}/${b.unit}, max wastage ${b.wastagePct ?? 2}%.`
    lines.push(
      `INSERT OR REPLACE INTO boq_items (id, project_id, code, name, description, item_group, unit, boq_qty, rate, per_unit_json, stage_ids_json, carried_json, wastage_pct) VALUES (${sqlStr(b.id)}, ${sqlStr(b.projectId)}, ${sqlStr(b.code)}, ${sqlStr(b.name)}, ${sqlStr(desc)}, ${sqlStr(b.group)}, ${sqlStr(b.unit)}, ${sqlStr(b.boqQty)}, ${sqlStr(b.rate)}, ${sqlJson(b.perUnit ?? null)}, ${sqlJson(b.stageIds ?? null)}, ${sqlJson(b.carried)}, ${sqlStr(b.wastagePct ?? 2)});`,
    )
  }

  const seedPasses = [
    {
      id: 'pass-seed-need-1',
      passCode: 'NEED-4012',
      projectId: 'p-meadows',
      unitId: 'un-120',
      passType: 'need_pass',
      title: 'Urgent 12mm Fe500D Steel Need Pass — Road 7 Slab Pour',
      description: 'Priority site material need pass tied to Delay Issue DLY-2041 for Villas 120–124 first floor slab reinforcement.',
      urgency: 'critical',
      status: 'approved',
      linkedDelay: 'i-dly-meadows-1',
      items: [
        { itemId: 'b-stl12', name: 'TMT Steel 12mm Fe500D', spec: 'IS 1786 Fe500D', qty: 4.5, unit: 'MT' },
        { itemId: 'b-wire', name: 'Binding Wire 18G', spec: 'Annealed GI', qty: 45, unit: 'kg' },
      ],
      requestedBy: 'u-mahesh',
      approvedBy: 'u-vikram',
      neededBy: '2026-12-24',
      takenBy: 'Raju (Sri Balaji Supervisor)',
      phone: '+919848011223',
      vehicle: 'TS-07-UJ-4419',
      gateNote: 'Priority release cleared by PM for Road 7 pour.',
    },
    {
      id: 'pass-seed-gate-2',
      passCode: 'GATE-4018',
      projectId: 'p-meadows',
      unitId: 'un-142',
      passType: 'material_issue',
      title: 'OPC 53 Cement & AAC Blocks Issue Pass — Road 8 Masonry',
      description: 'Scheduled material pass for internal partition blockwork and plastering across Villas 140–145.',
      urgency: 'normal',
      status: 'issued',
      linkedDelay: null,
      items: [
        { itemId: 'b-cem', name: 'OPC 53 Grade Cement', spec: '50 kg bags', qty: 180, unit: 'bags', issuedQty: 180 },
        { itemId: 'b-aac', name: 'AAC Blocks 200mm', spec: '600x200x200mm', qty: 420, unit: 'nos', issuedQty: 420 },
      ],
      requestedBy: 'u-mahesh',
      approvedBy: 'u-naresh',
      neededBy: '2026-12-24',
      takenBy: 'Kiran (Pinnacle Finishes)',
      phone: '+919848099881',
      vehicle: 'TS-08-EQ-8821',
      gateNote: 'Checked at Main Store Gate 2 — quantity matches challan.',
    },
    {
      id: 'pass-seed-ret-3',
      passCode: 'PASS-4025',
      projectId: 'p-treasor',
      unitId: null,
      passType: 'gate_out',
      title: 'Surplus Shuttering Props Transfer Gate Pass — Treasor Tower B',
      description: 'Returnable gate pass for shifting 120 telescopic steel props from Tower B Level 18 to Skyrena Block 2.',
      urgency: 'normal',
      status: 'pending_approval',
      linkedDelay: null,
      items: [{ name: 'Telescopic Steel Props (3m)', spec: 'Heavy duty painted', qty: 120, unit: 'nos' }],
      requestedBy: 'u-suresh',
      approvedBy: null,
      neededBy: '2026-12-26',
      takenBy: 'Venkat Rao (Transport)',
      phone: '+919000112233',
      vehicle: 'TS-09-UB-3104',
      gateNote: 'Awaiting security gate sign-off.',
    },
  ]

  for (const p of seedPasses) {
    lines.push(
      `INSERT OR REPLACE INTO material_passes (id, pass_code, project_id, unit_id, pass_type, title, description, urgency, status, linked_delay_issue_id, items_json, requested_by_id, approved_by_id, needed_by, taken_by_name, taken_by_phone, vehicle_number, security_gate_note) VALUES (${sqlStr(p.id)}, ${sqlStr(p.passCode)}, ${sqlStr(p.projectId)}, ${sqlStr(p.unitId)}, ${sqlStr(p.passType)}, ${sqlStr(p.title)}, ${sqlStr(p.description)}, ${sqlStr(p.urgency)}, ${sqlStr(p.status)}, ${sqlStr(p.linkedDelay)}, ${sqlJson(p.items)}, ${sqlStr(p.requestedBy)}, ${sqlStr(p.approvedBy)}, ${sqlStr(p.neededBy)}, ${sqlStr(p.takenBy)}, ${sqlStr(p.phone)}, ${sqlStr(p.vehicle)}, ${sqlStr(p.gateNote)});`,
    )
  }

  for (const po of db.purchaseOrders) {
    lines.push(
      `INSERT OR REPLACE INTO purchase_orders (id, code, po_scope, vendor_id, project_id, tower_id, description, lines_json, total_inr, status, delivery_date, mr_ids_json, delivery_ids_json, created_by_id, created_at) VALUES (${sqlStr(po.id)}, ${sqlStr(po.code)}, 'project', ${sqlStr(po.vendorId)}, ${sqlStr(po.projectId)}, ${sqlStr(po.towerId ?? null)}, ${sqlStr('Purchase Order ' + po.code + ' for ' + po.lines.map((l) => l.material).join(', '))}, ${sqlJson(po.lines)}, ${sqlStr(po.total ?? 0)}, ${sqlStr(po.status)}, ${sqlStr(po.deliveryDate)}, ${sqlJson(po.mrIds)}, ${sqlJson(po.deliveryIds)}, ${sqlStr(po.createdById)}, ${sqlStr(po.createdAt)});`,
    )
  }

  // Seed Invoices / Contractor RA Bills
  const seedInvoices = [
    {
      id: 'inv-seed-1',
      code: 'INV-5011',
      projectId: 'p-meadows',
      orgId: 'o-balaji',
      type: 'ra_bill',
      num: 'SBS/PLM/RA-14',
      title: 'Sri Balaji Structures — RA Bill 14 (Road 6–9 Superstructure)',
      desc: 'Running account bill for RCC slab & column casting across 24 villas on Roads 6 to 9, after 5% retention and steel wastage recovery.',
      invDate: '2026-12-18',
      dueDate: '2026-12-30',
      items: [
        { description: 'RCC M25 Slab & Beam Concreting (Roads 6-9)', qty: 420, unit: 'cum', rateInr: 6800, amountInr: 2856000 },
        { description: 'Shuttering & Reinforcement Fabrication', qty: 1850, unit: 'sqm', rateInr: 540, amountInr: 999000 },
      ],
      subtotal: 3855000,
      gst: 693900,
      retention: 192750,
      recovery: 84500,
      net: 4271650,
      status: 'commercial_checked',
      submittedBy: 'u-vikram',
      verifiedBy: 'u-priya',
    },
    {
      id: 'inv-seed-2',
      code: 'INV-5012',
      projectId: 'p-treasor',
      orgId: 'v-deccansteel',
      type: 'vendor_invoice',
      num: 'DST/26-27/0892',
      title: 'Deccan Steel Traders — 60 MT Fe500D Supply Invoice',
      desc: 'Tax invoice against Tower A & B reinforcement steel delivery with weighbridge slips and mill test certificates attached.',
      invDate: '2026-12-20',
      dueDate: '2027-01-04',
      items: [{ description: 'Fe500D TMT Bars (12mm, 16mm, 20mm)', qty: 60, unit: 'MT', rateInr: 58500, amountInr: 3510000 }],
      subtotal: 3510000,
      gst: 631800,
      retention: 0,
      recovery: 0,
      net: 4141800,
      status: 'submitted',
      submittedBy: 'u-imran',
      verifiedBy: null,
    },
    {
      id: 'inv-seed-3',
      code: 'INV-5013',
      projectId: 'p-sunnyside',
      orgId: 'o-pinnacle',
      type: 'ra_bill',
      num: 'PF/SUN/RA-06',
      title: 'Pinnacle Finishes — RA Bill 6 (Internal Plaster & Tiling)',
      desc: 'Contractor bill currently under rework verification pending rectification of plaster undulation faults on Floors 4 and 5.',
      invDate: '2026-12-15',
      dueDate: '2026-12-28',
      items: [{ description: 'Internal Gypsum Plaster & Vitrified Tiling', qty: 2400, unit: 'sqm', rateInr: 720, amountInr: 1728000 }],
      subtotal: 1728000,
      gst: 311040,
      retention: 86400,
      recovery: 42000,
      net: 1910640,
      status: 'rework_requested',
      submittedBy: 'u-lakshmi',
      verifiedBy: 'u-priya',
    },
  ]

  for (const inv of seedInvoices) {
    lines.push(
      `INSERT OR REPLACE INTO invoices (id, invoice_code, project_id, org_id, invoice_type, invoice_number, title, description, invoice_date, due_date, line_items_json, subtotal_inr, gst_inr, retention_inr, recovery_deduction_inr, net_payable_inr, status, submitted_by_id, verified_by_id) VALUES (${sqlStr(inv.id)}, ${sqlStr(inv.code)}, ${sqlStr(inv.projectId)}, ${sqlStr(inv.orgId)}, ${sqlStr(inv.type)}, ${sqlStr(inv.num)}, ${sqlStr(inv.title)}, ${sqlStr(inv.desc)}, ${sqlStr(inv.invDate)}, ${sqlStr(inv.dueDate)}, ${sqlJson(inv.items)}, ${inv.subtotal}, ${inv.gst}, ${inv.retention}, ${inv.recovery}, ${inv.net}, ${sqlStr(inv.status)}, ${sqlStr(inv.submittedBy)}, ${sqlStr(inv.verifiedBy)});`,
    )
  }

  // 9. Conversations & Messages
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

  // 10. Migrate ALL existing documents and public/ media assets into attachments table with apt descriptions
  for (const doc of db.documents) {
    const ext = doc.name.split('.').pop()?.toLowerCase() || 'pdf'
    const mediaType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : ['mp4', 'webm'].includes(ext) ? 'video' : 'document'
    const mime = mediaType === 'image' ? 'image/jpeg' : mediaType === 'video' ? 'video/mp4' : 'application/pdf'
    const r2Key = doc.thumb ? `public${doc.thumb}` : `documents/${doc.projectId}/${doc.id}-${doc.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    lines.push(
      `INSERT OR REPLACE INTO attachments (id, project_id, entity_kind, entity_id, media_type, category, title, description, file_name, r2_key, mime_type, size_bytes, revision, is_public, is_financial, uploaded_by_id, created_at) VALUES (${sqlStr(doc.id)}, ${sqlStr(doc.projectId)}, ${sqlStr(doc.ref?.kind || 'document')}, ${sqlStr(doc.ref?.id || doc.projectId)}, ${sqlStr(mediaType)}, ${sqlStr(doc.category)}, ${sqlStr(doc.name)}, ${sqlStr(doc.summary || `${doc.category} filed for project ${doc.projectId}.`)}, ${sqlStr(doc.name)}, ${sqlStr(r2Key)}, ${sqlStr(mime)}, ${sqlStr(doc.size)}, ${sqlStr(doc.revision ?? null)}, 0, ${doc.financial ? 1 : 0}, ${sqlStr(doc.uploadedById)}, ${sqlStr(doc.at)});`,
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
  console.log(`Generated ${outFile} (${lines.length} SQL statements)`)
}

main()
