import type { DailyProgressReport, OrbitDocument, SiteUpdate } from '@/types'
import { D, H, T } from '../../../src/data/clock'

export function seedDPRs(): DailyProgressReport[] {
  const base = { photos: [], createdById: '', status: 'reviewed' as const }
  return [
    {
      ...base, id: 'dpr-a-1', code: 'RPT-7042', projectId: 'p-treasor', towerId: 'tw-treasor-a', location: 'Floor 12', date: D(-1),
      workCompleted: 'Floor 12 slab shuttering is 80% done. Floor 12 column bases poured at grids A to C. Floor 11 deshuttering done.',
      quantities: 'Shuttering 1,240 Sq.m. Concrete 18 cubic m M40.', workforce: 146, equipment: 'Tower crane, 2 hoists, bar bender',
      blockers: 'Steel delivery DEL-5021 is late. Top mat cannot start.', safety: 'Edge boards missing on Floor 12 east edge. Problem PROB-3011 reported.',
      createdById: 'u-ravi', submittedAt: T(-1, '18:50'), status: 'submitted',
    },
    {
      ...base, id: 'dpr-a-2', code: 'RPT-7036', projectId: 'p-treasor', towerId: 'tw-treasor-a', location: 'Floor 12', date: D(-2),
      workCompleted: 'Floor 12 slab shuttering 65% done. Floor 11 column holes checked with Anil.',
      quantities: 'Shuttering 980 Sq.m.', workforce: 151, equipment: 'Tower crane, 2 hoists',
      blockers: 'Supplier has not said when steel will be sent.', safety: 'No accidents. Safety talk on working at height.',
      createdById: 'u-ravi', submittedAt: T(-2, '19:05'), reviewedById: 'u-karthik', reviewedAt: T(-1, '09:15'), reviewNote: 'Noted. I am calling the supplier.',
    },
    {
      ...base, id: 'dpr-a-3', code: 'RPT-7030', projectId: 'p-treasor', towerId: 'tw-treasor-a', location: 'Floor 11 and 12', date: D(-3),
      workCompleted: 'Floor 11 slab curing day 5. Floor 12 support frame 90% up. Floor 12 bottom mat bar bending done.',
      quantities: 'Bottom mat steel 14 tons fixed. Support frame 1,600 Sq.m.', workforce: 148, equipment: 'Tower crane, bar bender, cutter',
      blockers: 'None.', safety: 'One safety gear problem fixed on the spot.',
      createdById: 'u-ravi', submittedAt: T(-3, '18:40'), reviewedById: 'u-karthik', reviewedAt: T(-2, '09:30'),
    },
    {
      ...base, id: 'dpr-b-1', code: 'RPT-7043', projectId: 'p-treasor', towerId: 'tw-treasor-b', location: 'Floor 18', date: D(-1),
      workCompleted: 'Floor 18 column steel fixed. Blockwork on Floor 7 and 8 going on. Outer wall bracket measuring done up to Floor 9.',
      quantities: 'Steel 11 tons fixed. Blockwork 92 cubic m.', workforce: 164, equipment: 'Tower crane, 2 hoists, boom pump booked',
      blockers: 'Balcony waterproofing waiting for Q-0192.', safety: 'No accidents.',
      createdById: 'u-suresh', submittedAt: T(-1, '19:10'), status: 'submitted',
    },
    {
      ...base, id: 'dpr-sk-1', code: 'RPT-7044', projectId: 'p-skyrena', towerId: 'tw-sky-1', location: 'Blocks 1 and 2', date: D(-1),
      workCompleted: 'Block 1 pipe shaft work at Floor 8. Block 1 plaster on Floor 6 done. Block 2 parapet steel work started.',
      quantities: 'Plaster 8,400 Sq.ft. Pipe shaft 42 running m.', workforce: 214, equipment: '2 hoists, plaster pump',
      blockers: 'Pipe shaft crew has 18 fitters less.', safety: 'Scaffold ties problem still open at Block 2.',
      createdById: 'u-farhan', submittedAt: T(-1, '18:30'), status: 'submitted',
    },
    {
      ...base, id: 'dpr-su-1', code: 'RPT-7045', projectId: 'p-sunnyside', towerId: 'tw-sun-a', location: 'Block A', date: D(-1),
      workCompleted: 'Outside plaster stopped at Floor 5. Wire pipe test on Floor 7. Tile store tidied.',
      quantities: 'Plaster 1,100 Sq.ft against 4,500 planned.', workforce: 68, equipment: 'Hoist',
      blockers: 'Plaster contractor took 22 workers away.', safety: 'No accidents.',
      createdById: 'u-naveen', submittedAt: T(-1, '19:20'), status: 'submitted',
    },
    {
      ...base, id: 'dpr-al-1', code: 'RPT-7046', projectId: 'p-altus', towerId: 'tw-alt-1', location: 'Floor 18 to 21', date: D(-1),
      workCompleted: 'Glass panels on Floor 20 done. Wardrobes on Floor 16. AC pipes on Floor 14 cleaned.',
      quantities: 'Glass 36 panels.', workforce: 136, equipment: 'Mini crane, 3 hoists',
      blockers: 'Two panels broken on the way.', safety: 'No accidents.',
      createdById: 'u-kavya', submittedAt: T(-1, '18:15'), reviewedById: 'u-swathi', reviewedAt: H(10),
    },
    {
      ...base, id: 'dpr-oa-1', code: 'RPT-7031', projectId: 'p-oakshir', towerId: 'tw-oak-1', location: 'Phase 1', date: D(-4),
      workCompleted: 'Faults fixed in villas 1 to 3. Road base laid on road R2.',
      quantities: '22 faults fixed. Road base 180 cubic m.', workforce: 124, equipment: 'Roller, JCB',
      blockers: 'Painting crew also works at Nature Nest.', safety: 'No accidents.',
      createdById: 'u-sandeep', submittedAt: T(-4, '19:00'), reviewedById: 'u-sanjay', reviewedAt: T(-3, '09:40'),
    },
    {
      ...base, id: 'dpr-na-1', code: 'RPT-7033', projectId: 'p-nature', towerId: 'tw-nat-a', location: 'Cluster A', date: D(-3),
      workCompleted: 'Villas 5 and 6 second floor slab steel work. Plinth beam levels checked at Cluster B.',
      quantities: 'Steel 6 tons fixed.', workforce: 70, equipment: 'Transit mixer, bar bender',
      blockers: 'Only 6 cubic m mixers can reach Cluster B.', safety: 'No accidents.',
      createdById: 'u-harish', submittedAt: T(-3, '18:45'), reviewedById: 'u-ritu', reviewedAt: T(-2, '10:05'),
    },
  ]
}

export function seedSiteUpdates(): SiteUpdate[] {
  return [
    {
      id: 'su-work-a', code: 'UPD-8101', type: 'workforce', title: 'Tower A workers, morning shift', note: 'Morning attendance at 8:30 am.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', byId: 'u-ravi', at: H(6),
      trades: [{ trade: 'Shuttering', count: 58 }, { trade: 'Bar benders', count: 34 }, { trade: 'Concrete', count: 18 }, { trade: 'Plumbing and electrical', count: 22 }, { trade: 'Helpers', count: 14 }], total: 146,
    },
    {
      id: 'su-work-b', code: 'UPD-8102', type: 'workforce', title: 'Tower B workers, morning shift', note: 'Morning attendance at 8:45 am.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', byId: 'u-suresh', at: H(6),
      trades: [{ trade: 'Bar benders', count: 62 }, { trade: 'Masons', count: 48 }, { trade: 'Plumbing and electrical', count: 30 }, { trade: 'Helpers', count: 24 }], total: 164,
    },
    {
      id: 'su-prog-a', code: 'UPD-8099', type: 'progress', title: 'Structure progress updated at Tower A', note: 'Floor 12 shuttering at 80%.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', byId: 'u-ravi', at: T(-1, '17:20'), progress: { from: 45, to: 46 },
    },
    {
      id: 'su-prog-sk', code: 'UPD-8097', type: 'progress', title: 'Finishing progress updated at Block 1', note: 'Inside plaster on Floor 6 done.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-finishing', byId: 'u-farhan', at: T(-1, '16:45'), progress: { from: 36, to: 38 },
    },
    {
      id: 'su-work-sk', code: 'UPD-8103', type: 'workforce', title: 'Skyrena workers, morning shift', note: 'Both blocks.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', byId: 'u-farhan', at: H(7),
      trades: [{ trade: 'Plaster', count: 86 }, { trade: 'Plumbing and electrical', count: 34 }, { trade: 'Electrical', count: 30 }, { trade: 'Plumbing', count: 28 }, { trade: 'Others', count: 36 }], total: 214,
    },
  ]
}

function doc(d: Omit<OrbitDocument, 'size'> & { size?: number }): OrbitDocument {
  return { size: 1_450_000, ...d }
}

export function seedDocuments(): OrbitDocument[] {
  return [
    // Treasor
    doc({ id: 'doc-st-1204c', name: 'ST-A-1204 Column steel list Floor 12 to 16', category: 'Drawing', revision: 'Rev C', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-shalini', at: T(-1, '16:30'), size: 3_820_000, summary: 'Adds 2 bars of 25 mm at C7. Overlap moved to the middle.', ref: { kind: 'approval', id: 'a-dwg-1204' } }),
    doc({ id: 'doc-st-1204b', name: 'ST-A-1204 Column steel list Floor 12 to 16', category: 'Drawing', revision: 'Rev B', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-shalini', at: T(-28, '12:00'), size: 3_640_000, summary: 'Rev C will replace this once approved.' }),
    doc({ id: 'doc-st-1809', name: 'ST-B-1809 Transfer beam TB-07', category: 'Drawing', revision: 'Rev A', projectId: 'p-treasor', towerId: 'tw-treasor-b', uploadedById: 'u-shalini', at: T(-30, '11:00'), size: 2_950_000, summary: 'About question Q-0187.', ref: { kind: 'rfi', id: 'r-0187' } }),
    doc({ id: 'doc-ar-512', name: 'AR-B-512 Balcony waterproofing detail', category: 'Drawing', revision: 'Rev B', projectId: 'p-treasor', towerId: 'tw-treasor-b', uploadedById: 'u-tara', at: T(-40, '15:00'), size: 1_880_000, summary: 'About question Q-0192.', ref: { kind: 'rfi', id: 'r-0192' } }),
    doc({ id: 'doc-mp-1302', name: 'MP-A-1302 Fire pipe shaft layout Floor 13', category: 'Drawing', revision: 'Rev C', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-ramesh', at: T(-14, '10:30'), size: 2_210_000, summary: 'About question Q-0195.', ref: { kind: 'rfi', id: 'r-0195' } }),
    doc({ id: 'doc-rfi-192-photo', name: 'Balcony sill drop site measurement.jpg', category: 'Question attachment', projectId: 'p-treasor', towerId: 'tw-treasor-b', uploadedById: 'u-rahul', at: T(-6, '11:35'), size: 640_000, ref: { kind: 'rfi', id: 'r-0192' } }),
    doc({ id: 'doc-rfi-187-sk', name: 'TB-07 crowded steel sketch.pdf', category: 'Question attachment', projectId: 'p-treasor', towerId: 'tw-treasor-b', uploadedById: 'u-anil', at: T(-11, '09:45'), size: 420_000, ref: { kind: 'rfi', id: 'r-0187' } }),
    doc({ id: 'doc-tr-boq', name: 'Treasor structure cost list', category: 'Cost list', revision: 'v4', projectId: 'p-treasor', uploadedById: 'u-priya', at: T(-60, '11:00'), size: 980_000, financial: true }),
    doc({ id: 'doc-tr-contract', name: 'Sri Balaji Structures work order', category: 'Contract', projectId: 'p-treasor', uploadedById: 'u-priya', at: T(-180, '11:00'), size: 1_320_000, financial: true }),
    doc({ id: 'doc-tr-volta', name: 'Volta plumbing and electrical work order', category: 'Contract', projectId: 'p-treasor', uploadedById: 'u-priya', at: T(-120, '11:00'), size: 1_180_000, financial: true }),
    doc({ id: 'doc-po-3107', name: 'ORD-3107 Deccan Steel Traders', category: 'Order', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-imran', at: T(-5, '12:40'), size: 210_000, financial: true, ref: { kind: 'purchase_order', id: 'po-3107' } }),
    doc({ id: 'doc-tr-weekly', name: 'Treasor weekly site report', category: 'Site report', projectId: 'p-treasor', uploadedById: 'u-karthik', at: T(-3, '18:00'), size: 760_000 }),
    doc({ id: 'doc-tr-method', name: 'Tower A slab pour work plan', category: 'Site report', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-anil', at: T(-12, '10:00'), size: 540_000 }),
    doc({ id: 'doc-tr-safety', name: 'Tower A safety check', category: 'Site report', projectId: 'p-treasor', towerId: 'tw-treasor-a', uploadedById: 'u-meena', at: H(21), size: 380_000, ref: { kind: 'issue', id: 'i-safety-l12' } }),

    // Skyrena
    doc({ id: 'doc-sk-riser', name: 'AR-S1-204 Pipe shaft plan', category: 'Drawing', revision: 'Rev D', projectId: 'p-skyrena', towerId: 'tw-sky-1', uploadedById: 'u-tara', at: T(-22, '12:00'), size: 2_050_000, ref: { kind: 'rfi', id: 'r-0174' } }),
    doc({ id: 'doc-sk-mep', name: 'Block 1 plumbing and electrical drawings', category: 'Drawing', revision: 'Rev F', projectId: 'p-skyrena', towerId: 'tw-sky-1', uploadedById: 'u-ramesh', at: T(-18, '15:00'), size: 5_420_000 }),
    doc({ id: 'doc-sk-boq', name: 'Skyrena finishing cost list', category: 'Cost list', revision: 'v3', projectId: 'p-skyrena', uploadedById: 'u-priya', at: T(-75, '11:00'), size: 1_040_000, financial: true }),
    doc({ id: 'doc-sk-quotes', name: 'Cement price comparison', category: 'Order', projectId: 'p-skyrena', uploadedById: 'u-sneha', at: T(-1, '11:10'), size: 180_000, financial: true, ref: { kind: 'approval', id: 'a-po-3112' } }),
    doc({ id: 'doc-sk-lift', name: 'Lift supplier comparison', category: 'Other', projectId: 'p-skyrena', uploadedById: 'u-sneha', at: T(-1, '15:10'), size: 1_260_000, financial: true, ref: { kind: 'approval', id: 'a-vendor-lift' } }),
    doc({ id: 'doc-sk-weekly', name: 'Skyrena weekly site report', category: 'Site report', projectId: 'p-skyrena', uploadedById: 'u-nikhil', at: T(-3, '18:30'), size: 720_000 }),

    // Sunnyside
    doc({ id: 'doc-su-ra6', name: 'Pinnacle Finishes contractor bill 6', category: 'Contract', projectId: 'p-sunnyside', uploadedById: 'u-priya', at: T(-6, '12:00'), size: 340_000, financial: true, ref: { kind: 'issue', id: 'i-sun-plaster' } }),
    doc({ id: 'doc-su-meas', name: 'Outside plaster joint measurement', category: 'Site report', projectId: 'p-sunnyside', uploadedById: 'u-naveen', at: T(-3, '17:00'), size: 480_000, ref: { kind: 'issue', id: 'i-sun-plaster' } }),
    doc({ id: 'doc-su-elev', name: 'AR-SU-112 Outer wall design', category: 'Drawing', revision: 'Rev C', projectId: 'p-sunnyside', uploadedById: 'u-tara', at: T(-9, '11:00'), size: 2_260_000 }),

    // Altus
    doc({ id: 'doc-al-co14', name: 'EXTRA-014 Penthouse lobby stone', category: 'Contract', projectId: 'p-altus', uploadedById: 'u-swathi', at: T(-2, '15:50'), size: 620_000, financial: true, ref: { kind: 'approval', id: 'a-co-014' } }),
    doc({ id: 'doc-al-id', name: 'ID-AL-2401 Penthouse lobby', category: 'Drawing', revision: 'Rev A', projectId: 'p-altus', uploadedById: 'u-tara', at: T(-16, '11:00'), size: 4_100_000, ref: { kind: 'rfi', id: 'r-0155' } }),
    doc({ id: 'doc-al-facade', name: 'Glass outer wall drawings', category: 'Drawing', revision: 'Rev E', projectId: 'p-altus', uploadedById: 'u-rafiq', at: T(-26, '12:00'), size: 7_900_000 }),

    // Oakshir
    doc({ id: 'doc-oa-snag', name: 'Phase 1 fault list', category: 'Site report', projectId: 'p-oakshir', towerId: 'tw-oak-1', uploadedById: 'u-sandeep', at: T(-4, '18:00'), size: 520_000, ref: { kind: 'issue', id: 'i-oak-snags' } }),
    doc({ id: 'doc-oa-plan', name: 'Phase 1 catch-up plan', category: 'Other', projectId: 'p-oakshir', towerId: 'tw-oak-1', uploadedById: 'u-sanjay', at: T(-1, '13:00'), size: 310_000, ref: { kind: 'task', id: 't-exec-oak' } }),
    doc({ id: 'doc-oa-type', name: 'ST-OA-210 Staircase, villa type B', category: 'Drawing', revision: 'Rev B', projectId: 'p-oakshir', towerId: 'tw-oak-2', uploadedById: 'u-shalini', at: T(-35, '12:00'), size: 1_540_000, ref: { kind: 'rfi', id: 'r-0149' } }),

    // Nature Nest
    doc({ id: 'doc-na-site', name: 'Nature Nest site layout', category: 'Drawing', revision: 'Rev D', projectId: 'p-nature', uploadedById: 'u-tara', at: T(-50, '12:00'), size: 3_100_000 }),
    doc({ id: 'doc-na-boq', name: 'Nature Nest structure cost list', category: 'Cost list', revision: 'v2', projectId: 'p-nature', uploadedById: 'u-priya', at: T(-85, '12:00'), size: 860_000, financial: true }),
  ]
}
