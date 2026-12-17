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

export function createSeed(): DB {
  const db = baseSeed()
  db.reconciliations = seedReconciliations(db)
  db.reportSnapshots = seedReportSnapshots(db)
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
