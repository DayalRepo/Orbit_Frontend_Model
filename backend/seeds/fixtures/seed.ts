import type { DB } from '@/types'
import { company, orgs, users } from './users'
import { seedMilestones, seedProjects, seedWorkPackages } from './projects'
import { seedIssues, seedRFIs, seedTasks } from './work'
import { seedApprovals, seedDeliveries, seedMaterialRequests, seedPurchaseOrders, seedStock } from './procurement'
import { seedDocuments, seedDPRs, seedSiteUpdates } from './site'
import { MEADOWS, seedBuild } from './build'
import { seedTowers } from './build-towers'
import { seedReconciliations, seedStores } from './stores'
import { seedHeadcounts } from './headcount'
import { seedReportSnapshots } from '@/utils/weekly-report'
import { seedActivity, seedComments, seedConversations, seedMessages, seedNotifications } from './conversations'
import { seedVillaConversations, seedVillaMessages } from './villa-chats'
import { attachDemoPhones, seedInvoices, seedMaterialPasses, seedMediaAttachments, seedNCRs } from './operations'
import { D, T } from '../../../src/data/clock'

export function createSeed(): DB {
  const db = baseSeed()
  attachDemoPhones(db)
  db.reconciliations = seedReconciliations(db)
  db.reportSnapshots = seedReportSnapshots(db)
  db.ncrs = seedNCRs(db)
  db.materialPasses = seedMaterialPasses()
  db.invoices = seedInvoices()
  db.mediaAttachments = seedMediaAttachments()
  db.safetyInspections = [
    {
      id: 'saf-meadows-1',
      code: 'SAF-301',
      projectId: 'p-meadows',
      unitId: 'un-120',
      kind: 'inspection',
      title: 'Road 7 scaffolding & fall-protection walk',
      location: 'Road 7, Villas 118–124',
      status: 'action_required',
      severity: 'high',
      attendeesCount: 0,
      checklist: [
        { label: 'Full-body harnesses & lifelines worn above 2m', result: 'ok' },
        { label: 'Tubular scaffold guardrails & toe-boards locked', result: 'fault', note: 'Villa 121 west edge toe-board missing' },
        { label: 'ELCB / RCCB earth-leakage breaker tested on site DB', result: 'ok' },
        { label: 'Excavation & rebar caps barricaded', result: 'ok' },
        { label: 'Housekeeping & fire extinguisher access clear', result: 'ok' },
      ],
      notes: 'Toe-board missing on Villa 121 second-lift scaffold. Site engineer instructed to rectify before elevation plaster resumes.',
      photos: [],
      conductedById: 'u-meena',
      assignedToId: 'u-mahesh',
      createdAt: T(-1, '10:30'),
      updatedAt: T(-1, '10:30'),
    },
    {
      id: 'saf-meadows-ptw-1',
      code: 'PTW-114',
      projectId: 'p-meadows',
      unitId: 'un-122',
      kind: 'ptw',
      title: 'Hot-Work Permit — Steel rebar cutting & welding',
      location: 'Road 7 Steel Yard & Villa 122',
      status: 'active',
      severity: 'medium',
      permitType: 'Hot Work',
      permitValidUntil: D(1),
      attendeesCount: 6,
      checklist: [
        { label: 'Fire extinguisher (ABC 6kg) stationed within 5m', result: 'ok' },
        { label: 'Welding screens & spark arrestor checked', result: 'ok' },
        { label: 'Combustible shuttering oil cleared from zone', result: 'ok' },
      ],
      notes: 'Cleared for 08:00–18:00 shift. Fire watch assigned.',
      photos: [],
      conductedById: 'u-meena',
      assignedToId: 'u-mahesh',
      createdAt: T(0, '08:15'),
      updatedAt: T(0, '08:15'),
    },
    {
      id: 'saf-meadows-tbt-1',
      code: 'TBT-208',
      projectId: 'p-meadows',
      kind: 'toolbox_talk',
      title: 'Morning Toolbox Talk — Slab pour electrical & concrete burn safety',
      location: 'Palm Meadows Central Gate Assembly',
      status: 'closed',
      severity: 'low',
      attendeesCount: 42,
      checklist: [
        { label: 'Gumboots & PVC gloves issued to pour crew', result: 'ok' },
        { label: 'Vibrator cable insulation inspected', result: 'ok' },
      ],
      notes: '42 workers from Sri Balaji Structures and Volta MEP attended.',
      photos: [],
      conductedById: 'u-meena',
      createdAt: T(0, '07:45'),
      updatedAt: T(0, '07:45'),
    },
    {
      id: 'saf-treasor-ptw-1',
      code: 'PTW-115',
      projectId: 'p-treasor',
      kind: 'ptw',
      title: 'Tower Crane Lifting Permit — Floor 12 rebar bundles',
      location: 'Treasor Tower A',
      status: 'active',
      severity: 'high',
      permitType: 'Crane / Lifting',
      permitValidUntil: D(0),
      attendeesCount: 8,
      checklist: [
        { label: 'Load chart & wind speed (<30 km/h) verified', result: 'ok' },
        { label: 'Slings, shackles & taglines inspected', result: 'ok' },
        { label: 'Drop zone barricaded with signalman', result: 'ok' },
      ],
      notes: 'Active until 18:30 IST. Re-check wind speed after 15:00.',
      photos: [],
      conductedById: 'u-meena',
      assignedToId: 'u-ravi',
      createdAt: T(0, '08:00'),
      updatedAt: T(0, '08:00'),
    },
  ]
  // Ensure Project Lead & Safety Officer are members of their active project channels
  for (const conv of db.conversations) {
    if (conv.kind === 'channel' && !conv.memberIds.includes('u-project-lead')) {
      conv.memberIds.push('u-project-lead')
    }
    if (conv.kind === 'channel' && (!conv.projectId || ['p-meadows', 'p-treasor', 'p-skyrena'].includes(conv.projectId)) && !conv.memberIds.includes('u-meena')) {
      conv.memberIds.push('u-meena')
    }
  }
  db.issues.unshift({
    id: 'i-dly-meadows-1',
    code: 'DLY-2041',
    title: 'Road 7 Villas 120–124 slab casting delayed for 12mm Fe500D steel',
    category: 'Delay',
    description: 'Bending crew idle since yesterday morning. Immediate 4.5 MT steel dispatch required from site store via urgent Need Pass to resume First Floor slab shuttering.',
    projectId: 'p-meadows',
    unitId: 'un-120',
    location: 'Road 7, Villas 120–124',
    priority: 'critical',
    ownerId: 'u-naresh',
    creatorId: 'u-mahesh',
    due: D(1),
    status: 'blocked',
    isDelayIssue: true,
    delayCause: 'Material',
    delayDays: 2,
    linkedPassId: 'pass-seed-need-1',
    related: [{ kind: 'material_pass', id: 'pass-seed-need-1' }],
    createdAt: T(-1, '09:45'),
  })
  return db
}

function baseSeed(): DB {
  const { counters: villaCounters, ...villas } = seedBuild()
  const { counters: buildCounters, ...towers } = seedTowers(villaCounters)
  const build = {
    sequences: { ...villas.sequences, ...towers.sequences },
    zones: [...villas.zones, ...towers.zones],
    units: [...villas.units, ...towers.units],
    unitStages: [...villas.unitStages, ...towers.unitStages],
    inspections: [...villas.inspections, ...towers.inspections],
    weekPlans: [...villas.weekPlans, ...towers.weekPlans],
  }
  const { counters: storeCounters, approvals: storeApprovals, ...stores } = seedStores({ units: villas.units, stages: villas.sequences[MEADOWS], unitStages: villas.unitStages })
  return {
    company,
    users,
    orgs,
    projects: seedProjects(),
    workPackages: seedWorkPackages(),
    milestones: seedMilestones(),
    tasks: seedTasks(),
    issues: seedIssues(),
    rfis: seedRFIs(),
    materialRequests: seedMaterialRequests(),
    purchaseOrders: seedPurchaseOrders(),
    deliveries: seedDeliveries(),
    stock: seedStock(),
    dprs: seedDPRs(),
    siteUpdates: seedSiteUpdates(),
    documents: seedDocuments(),
    approvals: [...storeApprovals, ...seedApprovals()],
    comments: seedComments(),
    activity: seedActivity(),
    notifications: seedNotifications(),
    conversations: [...seedConversations(), ...seedVillaConversations()],
    messages: [...seedMessages(), ...seedVillaMessages()],
    ask: { executive: [], project_lead: [], project_manager: [], site_engineer: [], qc: [], safety: [], stores: [] },
    ...build,
    ...stores,
    headcounts: seedHeadcounts({ units: villas.units, stages: villas.sequences[MEADOWS], unitStages: villas.unitStages }),
    reconciliations: [],
    reportSnapshots: [],
    handledInsights: [],
    counters: { TASK: 1100, PROB: 3100, Q: 200, REQ: 2100, ORD: 3200, DEL: 5100, RPT: 7100, UPD: 8200, APPR: 700, DOC: 100, ID: 1, ...buildCounters, ...storeCounters },
  }
}
