import type { Milestone, Project, WorkPackage } from '@/types'
import { D } from '../../../src/data/clock'
import { statusFromPlan } from '@/utils/project'

const CR = 1_00_00_000

export function seedProjects(): Project[] {
  const projects: Project[] = [
    {
      id: 'p-treasor', code: 'TRS', name: 'Hallmark Treasor', shortName: 'Treasor', location: 'Kokapet',
      type: 'G+29 apartments', floors: 29, form: 'tower',
      towers: [
        { id: 'tw-treasor-a', name: 'Tower A', currentLevel: 'Floor 12', cycle: { plan: 7, actual: 9 } },
        { id: 'tw-treasor-b', name: 'Tower B', currentLevel: 'Floor 18', cycle: { plan: 7, actual: 7 } },
      ],
      stage: 'Structure', status: 'at_risk', progress: 42, pmId: 'u-karthik',
      siteManagerIds: ['u-ravi', 'u-suresh'],
      orgIds: ['o-balaji', 'o-volta', 'o-flowline', 'o-aquaseal', 'o-deccanfacade', 'o-pinnacle', 'o-arc', 'o-ensemble', 'o-meridian'],
      units: '2 towers',
      plan: { start: D(-470), plannedFinish: D(540), likelyFinish: D(558) },
      money: { budget: 186 * CR, spent: 74 * CR, committed: 38.4 * CR, likelyCost: 189.2 * CR, billsWaiting: 1.9 * CR },
      homes: { total: 412, sold: 268 }, safeDays: 41,
    },
    {
      id: 'p-skyrena', code: 'SKY', name: 'Hallmark Skyrena', shortName: 'Skyrena', location: 'Narsingi',
      type: 'G+14 apartments', floors: 14, form: 'midrise',
      towers: [
        { id: 'tw-sky-1', name: 'Block 1', currentLevel: 'Floor 14', cycle: { plan: 10, actual: 11 } },
        { id: 'tw-sky-2', name: 'Block 2', currentLevel: 'Floor 14', cycle: { plan: 10, actual: 10 } },
      ],
      stage: 'Plumbing, electrical and finishing', status: 'at_risk', progress: 68, pmId: 'u-nikhil',
      siteManagerIds: ['u-farhan'],
      orgIds: ['o-balaji', 'o-volta', 'o-flowline', 'o-aquaseal', 'o-pinnacle', 'o-arc', 'o-ensemble', 'o-meridian'],
      units: '2 blocks',
      plan: { start: D(-600), plannedFinish: D(150), likelyFinish: D(162) },
      money: { budget: 92 * CR, spent: 61.3 * CR, committed: 18.2 * CR, likelyCost: 91.4 * CR, billsWaiting: 0.85 * CR },
      homes: { total: 224, sold: 201 }, safeDays: 126,
    },
    {
      id: 'p-sunnyside', code: 'SUN', name: 'Hallmark Sunnyside', shortName: 'Sunnyside', location: 'Manchirevula',
      type: 'G+9 apartments', floors: 9, form: 'midrise',
      towers: [{ id: 'tw-sun-a', name: 'Block A', currentLevel: 'Floor 9' }],
      stage: 'Plaster and finishing', status: 'delayed', progress: 74, pmId: 'u-lakshmi',
      siteManagerIds: ['u-naveen'],
      orgIds: ['o-balaji', 'o-pinnacle', 'o-volta', 'o-arc', 'o-meridian'],
      units: '1 block',
      plan: { start: D(-700), plannedFinish: D(60), likelyFinish: D(106) },
      money: { budget: 48 * CR, spent: 39.5 * CR, committed: 6.2 * CR, likelyCost: 51.2 * CR, billsWaiting: 0.146 * CR },
      homes: { total: 96, sold: 88 }, safeDays: 63,
    },
    {
      id: 'p-altus', code: 'ALT', name: 'Hallmark Altus', shortName: 'Altus', location: 'Kondapur',
      type: 'Luxury apartments', floors: 24, form: 'tower',
      towers: [{ id: 'tw-alt-1', name: 'Tower 1', currentLevel: 'Floor 24' }],
      stage: 'Outer wall and interiors', status: 'on_track', progress: 81, pmId: 'u-swathi',
      siteManagerIds: ['u-kavya'],
      orgIds: ['o-volta', 'o-deccanfacade', 'o-pinnacle', 'o-arc', 'o-ensemble', 'o-meridian'],
      units: '1 tower',
      plan: { start: D(-820), plannedFinish: D(120), likelyFinish: D(118) },
      money: { budget: 210 * CR, spent: 168 * CR, committed: 31 * CR, likelyCost: 207.5 * CR, billsWaiting: 2.4 * CR },
      homes: { total: 92, sold: 71 }, safeDays: 212,
    },
    {
      id: 'p-oakshir', code: 'OAK', name: 'Hallmark Oakshir', shortName: 'Oakshir', location: 'Tukkuguda',
      type: 'G+2 villas', floors: 2, form: 'villa',
      towers: [
        { id: 'tw-oak-1', name: 'Phase 1', currentLevel: 'Finishes' },
        { id: 'tw-oak-2', name: 'Phase 2', currentLevel: 'First floor slab' },
      ],
      stage: 'Phase 1 homes ready for buyers', status: 'delayed', progress: 58, pmId: 'u-sanjay',
      siteManagerIds: ['u-sandeep'],
      orgIds: ['o-balaji', 'o-pinnacle', 'o-greenscape', 'o-arc', 'o-meridian'],
      units: '2 phases',
      plan: { start: D(-500), plannedFinish: D(200), likelyFinish: D(231) },
      money: { budget: 64 * CR, spent: 40.1 * CR, committed: 12 * CR, likelyCost: 65.8 * CR, billsWaiting: 1.1 * CR },
      homes: { total: 48, sold: 39 }, safeDays: 88,
    },
    {
      id: 'p-nature', code: 'NTR', name: 'Hallmark Nature Nest', shortName: 'Nature Nest', location: 'Pati, Off Kollur',
      type: 'G+2 villas', floors: 2, form: 'villa',
      towers: [
        { id: 'tw-nat-a', name: 'Cluster A', currentLevel: 'Second floor slab' },
        { id: 'tw-nat-b', name: 'Cluster B', currentLevel: 'Plinth' },
      ],
      stage: 'Structure', status: 'on_track', progress: 36, pmId: 'u-ritu',
      siteManagerIds: ['u-harish'],
      orgIds: ['o-balaji', 'o-pinnacle', 'o-greenscape', 'o-arc', 'o-meridian'],
      units: '2 clusters',
      plan: { start: D(-210), plannedFinish: D(420), likelyFinish: D(415) },
      money: { budget: 71 * CR, spent: 22.4 * CR, committed: 14 * CR, likelyCost: 70.2 * CR, billsWaiting: 0.6 * CR },
      homes: { total: 64, sold: 22 }, safeDays: 150,
    },
    {
      id: 'p-meadows', code: 'PLM', name: 'Hallmark Palm Meadows', shortName: 'Palm Meadows', location: 'Shankarpally',
      type: 'G+2 villas', floors: 2, form: 'villa',
      towers: [
        { id: 'tw-mea-1', name: 'Phase 1', currentLevel: 'Plaster and finishes' },
        { id: 'tw-mea-2', name: 'Phase 2', currentLevel: 'Foundations and slabs' },
      ],
      stage: 'Slabs, plaster and finishes', status: 'on_track', progress: 41, pmId: 'u-vikram',
      siteManagerIds: ['u-mahesh', 'u-srinivas', 'u-ajay', 'u-praveen', 'u-saiteja'],
      orgIds: ['o-balaji', 'o-pinnacle', 'o-volta', 'o-aquaseal', 'o-greenscape', 'o-arc', 'o-meridian'],
      units: '400 villas on 20 roads',
      plan: { start: D(-420), plannedFinish: D(390), likelyFinish: D(404) },
      money: { budget: 520 * CR, spent: 198 * CR, committed: 84 * CR, likelyCost: 527 * CR, billsWaiting: 3.6 * CR },
      homes: { total: 400, sold: 286 }, safeDays: 97,
    },
  ]
  // Status is worked out from the dates, never typed in
  return projects.map((p) => ({ ...p, status: statusFromPlan(p) }))
}

const TRS_ALL = ['tw-treasor-a', 'tw-treasor-b']
const SKY_ALL = ['tw-sky-1', 'tw-sky-2']

export function seedWorkPackages(): WorkPackage[] {
  return [
    // Treasor
    { id: 'wp-tr-structure', projectId: 'p-treasor', name: 'Structure', managerId: 'u-anil', contractorId: 'o-balaji', status: 'blocked', progress: 46, due: D(180), towerIds: TRS_ALL, workforce: 142, nextActivity: 'Tower A: pour Floor 12 slab, then Floor 13 column cages' },
    { id: 'wp-tr-mep', projectId: 'p-treasor', name: 'Plumbing and electrical', managerId: 'u-deepa', contractorId: 'o-volta', status: 'on_track', progress: 24, due: D(260), towerIds: TRS_ALL, workforce: 38, nextActivity: 'Tower A: fire pipe sleeves at Floor 12' },
    { id: 'wp-tr-plumbing', projectId: 'p-treasor', name: 'Plumbing', managerId: 'u-deepa', contractorId: 'o-flowline', status: 'on_track', progress: 21, due: D(270), towerIds: TRS_ALL, workforce: 26, nextActivity: 'Tower A: pipe shaft sleeves check before Floor 12 pour' },
    { id: 'wp-tr-electrical', projectId: 'p-treasor', name: 'Electrical', managerId: 'u-deepa', contractorId: 'o-volta', status: 'on_track', progress: 19, due: D(275), towerIds: TRS_ALL, workforce: 22, nextActivity: 'Tower A: slab wire pipe layout at Floor 12' },
    { id: 'wp-tr-finishing', projectId: 'p-treasor', name: 'Finishing', managerId: 'u-rahul', contractorId: 'o-pinnacle', status: 'not_started', progress: 4, due: D(340), towerIds: ['tw-treasor-b'], workforce: 12, nextActivity: 'Tower B: sample flat at Floor 6' },
    { id: 'wp-tr-facade', projectId: 'p-treasor', name: 'Outer wall', managerId: 'u-rahul', contractorId: 'o-deccanfacade', status: 'on_track', progress: 9, due: D(320), towerIds: ['tw-treasor-b'], workforce: 16, nextActivity: 'Tower B: bracket measuring up to Floor 10' },
    { id: 'wp-tr-waterproofing', projectId: 'p-treasor', name: 'Waterproofing', managerId: 'u-rahul', contractorId: 'o-aquaseal', status: 'blocked', progress: 31, due: D(150), towerIds: TRS_ALL, workforce: 14, nextActivity: 'Tower B: balcony waterproofing Floor 8 to 12, waiting for Q-0192' },

    // Skyrena
    { id: 'wp-sk-structure', projectId: 'p-skyrena', name: 'Structure', managerId: 'u-anil', contractorId: 'o-balaji', status: 'on_track', progress: 97, due: D(20), towerIds: SKY_ALL, workforce: 24, nextActivity: 'Block 2: terrace parapet and lift machine room' },
    { id: 'wp-sk-mep', projectId: 'p-skyrena', name: 'Plumbing and electrical', managerId: 'u-deepa', contractorId: 'o-volta', status: 'at_risk', progress: 52, due: D(46), towerIds: SKY_ALL, workforce: 34, nextActivity: 'Block 1: Floor 8 to 11 pipe shaft work', forecastSlipDays: 12, slipSource: { fromWorkPackageId: 'wp-sk-finishing', workers: 18 } },
    { id: 'wp-sk-plumbing', projectId: 'p-skyrena', name: 'Plumbing', managerId: 'u-deepa', contractorId: 'o-flowline', status: 'on_track', progress: 61, due: D(55), towerIds: SKY_ALL, workforce: 28, nextActivity: 'Block 2: pressure test Floor 5 to 9' },
    { id: 'wp-sk-electrical', projectId: 'p-skyrena', name: 'Electrical', managerId: 'u-deepa', contractorId: 'o-volta', status: 'on_track', progress: 49, due: D(62), towerIds: SKY_ALL, workforce: 30, nextActivity: 'Block 1: electric board fitting at Floor 4 to 7' },
    { id: 'wp-sk-finishing', projectId: 'p-skyrena', name: 'Finishing', managerId: 'u-rahul', contractorId: 'o-pinnacle', status: 'on_track', progress: 38, due: D(120), towerIds: SKY_ALL, workforce: 86, nextActivity: 'Block 1: inside plaster Floor 6 to 9' },
    { id: 'wp-sk-waterproofing', projectId: 'p-skyrena', name: 'Waterproofing', managerId: 'u-rahul', contractorId: 'o-aquaseal', status: 'on_track', progress: 64, due: D(40), towerIds: SKY_ALL, workforce: 12, nextActivity: 'Block 2: toilet water tests at Floor 10' },

    // Sunnyside
    { id: 'wp-su-structure', projectId: 'p-sunnyside', name: 'Structure', managerId: 'u-lakshmi', contractorId: 'o-balaji', status: 'on_track', progress: 100, due: D(-40), towerIds: ['tw-sun-a'], workforce: 0, nextActivity: 'Done' },
    { id: 'wp-su-plaster', projectId: 'p-sunnyside', name: 'Plaster', managerId: 'u-rahul', contractorId: 'o-pinnacle', status: 'blocked', progress: 62, due: D(18), towerIds: ['tw-sun-a'], workforce: 16, nextActivity: 'Outside plaster Floor 5 to 9, crew left the site' },
    { id: 'wp-su-mep', projectId: 'p-sunnyside', name: 'Plumbing and electrical', managerId: 'u-lakshmi', contractorId: 'o-volta', status: 'on_track', progress: 71, due: D(40), towerIds: ['tw-sun-a'], workforce: 24, nextActivity: 'Wire pipe test, Floor 7 to 9' },
    { id: 'wp-su-finishing', projectId: 'p-sunnyside', name: 'Finishing', managerId: 'u-rahul', contractorId: 'o-pinnacle', status: 'delayed', progress: 33, due: D(75), towerIds: ['tw-sun-a'], workforce: 28, nextActivity: 'Flat tiling Floor 2 to 4, tiles are late' },

    // Altus
    { id: 'wp-al-structure', projectId: 'p-altus', name: 'Structure', managerId: 'u-lakshmi', contractorId: 'o-balaji', status: 'on_track', progress: 100, due: D(-90), towerIds: ['tw-alt-1'], workforce: 0, nextActivity: 'Done' },
    { id: 'wp-al-mep', projectId: 'p-altus', name: 'Plumbing and electrical', managerId: 'u-deepa', contractorId: 'o-volta', status: 'on_track', progress: 78, due: D(50), towerIds: ['tw-alt-1'], workforce: 42, nextActivity: 'AC start-up Floor 14 to 18' },
    { id: 'wp-al-interiors', projectId: 'p-altus', name: 'Interiors', managerId: 'u-lakshmi', contractorId: 'o-pinnacle', status: 'at_risk', progress: 55, due: D(95), towerIds: ['tw-alt-1'], workforce: 64, nextActivity: 'Penthouse lobby stone, waiting for approval of extra work EXTRA-014' },
    { id: 'wp-al-facade', projectId: 'p-altus', name: 'Outer wall', managerId: 'u-lakshmi', contractorId: 'o-deccanfacade', status: 'on_track', progress: 84, due: D(35), towerIds: ['tw-alt-1'], workforce: 30, nextActivity: 'Glass panels Floor 21 to 24' },

    // Oakshir
    { id: 'wp-oa-structure', projectId: 'p-oakshir', name: 'Structure', managerId: 'u-vikram', contractorId: 'o-balaji', status: 'on_track', progress: 72, due: D(90), towerIds: ['tw-oak-1', 'tw-oak-2'], workforce: 54, nextActivity: 'Phase 2: first floor slab, villas 21 to 28' },
    { id: 'wp-oa-finishing', projectId: 'p-oakshir', name: 'Finishing', managerId: 'u-vikram', contractorId: 'o-pinnacle', status: 'delayed', progress: 66, due: D(14), towerIds: ['tw-oak-1'], workforce: 48, nextActivity: 'Phase 1: painting and fixing small faults, villas 1 to 12' },
    { id: 'wp-oa-infra', projectId: 'p-oakshir', name: 'Roads and landscape', managerId: 'u-vikram', contractorId: 'o-greenscape', status: 'at_risk', progress: 41, due: D(30), towerIds: ['tw-oak-1'], workforce: 22, nextActivity: 'Phase 1: inside road base layer' },

    // Nature Nest
    { id: 'wp-na-structure', projectId: 'p-nature', name: 'Structure', managerId: 'u-vikram', contractorId: 'o-balaji', status: 'on_track', progress: 48, due: D(130), towerIds: ['tw-nat-a', 'tw-nat-b'], workforce: 62, nextActivity: 'Cluster A: second floor slab, villas 5 to 9' },
    { id: 'wp-na-mep', projectId: 'p-nature', name: 'Plumbing and electrical', managerId: 'u-vikram', contractorId: 'o-volta', status: 'not_started', progress: 8, due: D(210), towerIds: ['tw-nat-a'], workforce: 8, nextActivity: 'Cluster A: slab sleeves' },
    { id: 'wp-na-finishing', projectId: 'p-nature', name: 'Finishing', managerId: 'u-vikram', contractorId: 'o-pinnacle', status: 'not_started', progress: 0, due: D(260), towerIds: ['tw-nat-a'], workforce: 0, nextActivity: 'Blockwork starts after slab' },
  ]
}

export function seedMilestones(): Milestone[] {
  return [
    { id: 'm-tr-1', projectId: 'p-treasor', workPackageId: 'wp-tr-structure', towerId: 'tw-treasor-a', name: 'Tower A: Floor 12 slab pour', due: D(2), status: 'upcoming' },
    { id: 'm-tr-2', projectId: 'p-treasor', workPackageId: 'wp-tr-structure', towerId: 'tw-treasor-a', name: 'Tower A: Floor 13 columns poured', due: D(8), status: 'upcoming' },
    { id: 'm-tr-3', projectId: 'p-treasor', workPackageId: 'wp-tr-waterproofing', towerId: 'tw-treasor-b', name: 'Tower B: balcony waterproofing Floor 8 to 12', due: D(9), status: 'upcoming' },
    { id: 'm-tr-4', projectId: 'p-treasor', workPackageId: 'wp-tr-mep', towerId: 'tw-treasor-a', name: 'Tower A: fire pipe shaft up to Floor 12', due: D(16), status: 'upcoming' },
    { id: 'm-tr-5', projectId: 'p-treasor', workPackageId: 'wp-tr-plumbing', towerId: 'tw-treasor-a', name: 'Tower A: drain pipes up to Floor 10', due: D(21), status: 'upcoming' },
    { id: 'm-tr-6', projectId: 'p-treasor', workPackageId: 'wp-tr-electrical', towerId: 'tw-treasor-a', name: 'Tower A: main power cables up to Floor 10', due: D(26), status: 'upcoming' },
    { id: 'm-tr-7', projectId: 'p-treasor', workPackageId: 'wp-tr-finishing', towerId: 'tw-treasor-b', name: 'Tower B: sample flat approval', due: D(30), status: 'upcoming' },
    { id: 'm-tr-8', projectId: 'p-treasor', workPackageId: 'wp-tr-facade', towerId: 'tw-treasor-b', name: 'Tower B: first outer wall panels', due: D(38), status: 'upcoming' },

    { id: 'm-sk-1', projectId: 'p-skyrena', workPackageId: 'wp-sk-mep', towerId: 'tw-sky-1', name: 'Block 1: pipe shafts done', due: D(14), status: 'upcoming' },
    { id: 'm-sk-2', projectId: 'p-skyrena', workPackageId: 'wp-sk-structure', towerId: 'tw-sky-2', name: 'Block 2: terrace slab done', due: D(12), status: 'upcoming' },
    { id: 'm-sk-3', projectId: 'p-skyrena', workPackageId: 'wp-sk-finishing', towerId: 'tw-sky-1', name: 'Block 1: inside plaster done', due: D(34), status: 'upcoming' },
    { id: 'm-sk-4', projectId: 'p-skyrena', workPackageId: 'wp-sk-plumbing', towerId: 'tw-sky-2', name: 'Block 2: pressure test done', due: D(22), status: 'upcoming' },
    { id: 'm-sk-5', projectId: 'p-skyrena', workPackageId: 'wp-sk-electrical', towerId: 'tw-sky-1', name: 'Block 1: electric board fitting done', due: D(28), status: 'upcoming' },
    { id: 'm-sk-6', projectId: 'p-skyrena', workPackageId: 'wp-sk-waterproofing', towerId: 'tw-sky-2', name: 'Block 2: water tests done', due: D(18), status: 'upcoming' },

    { id: 'm-su-1', projectId: 'p-sunnyside', workPackageId: 'wp-su-plaster', name: 'Outside plaster done', due: D(18), status: 'delayed', delayDays: 6 },
    { id: 'm-su-2', projectId: 'p-sunnyside', workPackageId: 'wp-su-finishing', name: 'Flat tiling Floor 2 to 4', due: D(26), status: 'upcoming' },
    { id: 'm-su-3', projectId: 'p-sunnyside', workPackageId: 'wp-su-mep', name: 'Wire pipe test done', due: D(20), status: 'upcoming' },

    { id: 'm-al-1', projectId: 'p-altus', workPackageId: 'wp-al-facade', name: 'Outer wall closing', due: D(35), status: 'upcoming' },
    { id: 'm-al-2', projectId: 'p-altus', workPackageId: 'wp-al-interiors', name: 'Penthouse lobby stone', due: D(24), status: 'upcoming' },
    { id: 'm-al-3', projectId: 'p-altus', workPackageId: 'wp-al-mep', name: 'AC start-up Floor 14 to 18', due: D(19), status: 'upcoming' },

    { id: 'm-oa-1', projectId: 'p-oakshir', workPackageId: 'wp-oa-finishing', towerId: 'tw-oak-1', name: 'Phase 1: villas 1 to 12 ready for buyers', due: D(-9), status: 'delayed', delayDays: 9 },
    { id: 'm-oa-2', projectId: 'p-oakshir', workPackageId: 'wp-oa-infra', towerId: 'tw-oak-1', name: 'Phase 1: inside roads done', due: D(30), status: 'upcoming' },
    { id: 'm-oa-3', projectId: 'p-oakshir', workPackageId: 'wp-oa-structure', towerId: 'tw-oak-2', name: 'Phase 2: first floor slabs done', due: D(25), status: 'upcoming' },

    { id: 'm-na-1', projectId: 'p-nature', workPackageId: 'wp-na-structure', towerId: 'tw-nat-a', name: 'Cluster A: second floor slabs done', due: D(16), status: 'upcoming' },
    { id: 'm-na-2', projectId: 'p-nature', workPackageId: 'wp-na-mep', towerId: 'tw-nat-a', name: 'Cluster A: plumbing and electrical first fitting starts', due: D(32), status: 'upcoming' },
    { id: 'm-na-3', projectId: 'p-nature', workPackageId: 'wp-na-finishing', towerId: 'tw-nat-a', name: 'Cluster A: blockwork starts', due: D(45), status: 'upcoming' },
  ]
}
