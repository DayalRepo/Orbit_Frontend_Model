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
import { D, T } from './clock'

export function createSeed(): DB {
  const db = baseSeed()
  attachDemoPhones(db)
  db.reconciliations = seedReconciliations(db)
  db.reportSnapshots = seedReportSnapshots(db)
  db.ncrs = seedNCRs(db)
  db.materialPasses = seedMaterialPasses()
  db.invoices = seedInvoices()
  db.mediaAttachments = seedMediaAttachments()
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
    ask: { executive: [], project_manager: [], site_engineer: [], qc: [], stores: [] },
    ...build,
    ...stores,
    headcounts: seedHeadcounts({ units: villas.units, stages: villas.sequences[MEADOWS], unitStages: villas.unitStages }),
    reconciliations: [],
    reportSnapshots: [],
    handledInsights: [],
    counters: { TASK: 1100, PROB: 3100, Q: 200, REQ: 2100, ORD: 3200, DEL: 5100, RPT: 7100, UPD: 8200, APPR: 700, DOC: 100, ID: 1, ...buildCounters, ...storeCounters },
  }
}
