import type { Issue, RFI, Task } from '@/types'
import { D, H, T } from '../../../src/data/clock'

type TaskInput = Omit<Task, 'related' | 'description' | 'createdAt'> & Partial<Pick<Task, 'related' | 'description' | 'createdAt'>>

function t(i: TaskInput): Task {
  return { related: [], description: '', createdAt: T(-3, '10:00'), ...i }
}

export function seedTasks(): Task[] {
  return [
    // Ravi Kumar, Treasor Tower A
    t({
      id: 't-ravi-1', code: 'TASK-1001', title: 'Complete Tower A Floor 12 slab shuttering',
      description: 'Shuttering at Floor 12 is 80% done. Grid lines 1 to 4 are left. Finish today. Steel work can start when steel comes.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-ravi', creatorId: 'u-anil', due: D(0), priority: 'high', status: 'in_progress',
      related: [{ kind: 'material_request', id: 'mr-2041' }],
    }),
    t({
      id: 't-ravi-2', code: 'TASK-1002', title: 'Ask for steel for Floor 13 columns',
      description: 'We need 12 more tons of Fe500D for Floor 13 column cages. REQ-2041 only covers Floor 12 slab top mat and Floor 13 starter bars.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-ravi', creatorId: 'u-karthik', due: D(0), priority: 'high', status: 'todo',
      formAction: {
        form: 'material_request',
        prefill: { projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', material: 'Steel', spec: 'Fe500D, 16 mm and 25 mm', qty: 12, unit: 'tons', urgency: 'urgent', reason: 'For Tower A Floor 13 column cages. This is extra after REQ-2041.', requiredByOffset: 5 },
      },
    }),
    t({
      id: 't-ravi-3', code: 'TASK-1003', title: 'Close safety problem at Floor 12 edge',
      description: 'Edge boards are missing on the east edge at Floor 12. See PROB-3011. Fix it. Close it after Meena checks.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-ravi', creatorId: 'u-meena', due: D(0), priority: 'high', status: 'todo',
      related: [{ kind: 'issue', id: 'i-safety-l12' }],
    }),
    t({
      id: 't-ravi-4', code: 'TASK-1004', title: 'Check concrete delivery for Floor 12 column bases',
      description: 'Vajra Ready Mix brings 42 cubic m of M40 today. Check cube samples, slump and quantity. Then save the delivery.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-ravi', creatorId: 'u-anil', due: D(0), priority: 'medium', status: 'todo',
      related: [{ kind: 'delivery', id: 'd-5025' }],
      formAction: { form: 'delivery', prefill: { deliveryId: 'd-5025' } },
    }),
    t({
      id: 't-ravi-5', code: 'TASK-1005', title: 'Send daily report',
      description: "Send today's daily report for Tower A before 7 pm.",
      projectId: 'p-treasor', towerId: 'tw-treasor-a', assigneeId: 'u-ravi', creatorId: 'u-karthik', due: D(0), priority: 'medium', status: 'todo',
      formAction: { form: 'dpr', prefill: { projectId: 'p-treasor', towerId: 'tw-treasor-a', location: 'Floor 12' } },
    }),
    t({
      id: 't-ravi-6', code: 'TASK-1006', title: 'Check pipe shaft sleeves before Floor 12 pour',
      description: 'Flowline will confirm sleeve places at shafts S2 and S5. The pour card needs plumbing approval.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-plumbing', assigneeId: 'u-ravi', creatorId: 'u-deepa', due: D(1), priority: 'medium', status: 'todo',
      related: [{ kind: 'approval', id: 'a-pour-l12' }],
    }),
    t({
      id: 't-ravi-7', code: 'TASK-1007', title: 'Mark out Floor 13 column grid',
      description: 'Mark column places once the Floor 12 slab is strong enough.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-ravi', creatorId: 'u-anil', due: D(4), priority: 'low', status: 'todo',
    }),
    t({
      id: 't-ravi-8', code: 'TASK-1008', title: 'Replace tower crane sling set',
      description: 'Yearly check found two worn legs on the sling. New set came and is fitted.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', assigneeId: 'u-ravi', creatorId: 'u-meena', due: D(-2), priority: 'medium', status: 'done', completedAt: T(-2, '16:20'),
    }),

    // Tower A structure, stopped for steel
    t({
      id: 't-a-rebar', code: 'TASK-1009', title: 'Fix Floor 12 slab top mat steel',
      description: 'Sri Balaji crew is ready. They cannot start until the 18 tons on DEL-5021 come. Steel in stock is only enough for today\'s column work.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-anil', creatorId: 'u-karthik', due: D(1), priority: 'critical', status: 'blocked',
      blockedBy: [{ kind: 'delivery', id: 'd-5021' }], blockedReason: 'Steel delivery DEL-5021 is 2 days late',
      related: [{ kind: 'material_request', id: 'mr-2041' }, { kind: 'purchase_order', id: 'po-3107' }],
    }),
    t({
      id: 't-a-cages', code: 'TASK-1010', title: 'Make Floor 13 column cages',
      description: 'Bar bender yard starts as soon as steel comes.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-venkat', creatorId: 'u-anil', due: D(3), priority: 'medium', status: 'blocked',
      blockedBy: [{ kind: 'delivery', id: 'd-5021' }], blockedReason: 'Steel delivery DEL-5021 is 2 days late',
      related: [{ kind: 'material_request', id: 'mr-2041' }],
    }),

    // Karthik Reddy, Treasor
    t({
      id: 't-kr-1', code: 'TASK-1011', title: 'Follow up on late steel delivery',
      description: 'Deccan Steel Traders said they would send it two days ago. Ask Imran for the truck number and time. If no clear answer by noon, use another supplier.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-karthik', creatorId: 'u-arvind', due: D(0), priority: 'critical', status: 'in_progress',
      related: [{ kind: 'delivery', id: 'd-5021' }, { kind: 'purchase_order', id: 'po-3107' }],
    }),
    t({
      id: 't-kr-2', code: 'TASK-1012', title: 'Check plumbing and electrical work',
      description: 'Volta has done less than planned each day for a week on Tower A sleeves. Check the worker plan with Mohan and Deepa.',
      projectId: 'p-treasor', workPackageId: 'wp-tr-mep', assigneeId: 'u-karthik', creatorId: 'u-karthik', due: D(0), priority: 'medium', status: 'todo',
    }),
    t({
      id: 't-kr-3', code: 'TASK-1013', title: 'Confirm Tower B outer wall bracket measurements',
      description: 'Deccan Facade needs the measurements to order brackets.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-facade', assigneeId: 'u-karthik', creatorId: 'u-rahul', due: D(-1), priority: 'medium', status: 'todo',
    }),
    t({
      id: 't-kr-4', code: 'TASK-1014', title: 'Share new pour order with Tower B team',
      description: 'Towers will share the concrete pump next week.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', assigneeId: 'u-karthik', creatorId: 'u-anil', due: D(-3), priority: 'high', status: 'todo',
    }),
    t({
      id: 't-kr-5', code: 'TASK-1015', title: 'Finish late pipe shaft work at Skyrena Block 1',
      description: 'Make a plan with Volta to finish on time. Pipe shaft work on Floor 8 to 11 is 4 floors behind.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep', assigneeId: 'u-nikhil', creatorId: 'u-arvind', due: D(1), priority: 'high', status: 'todo',
    }),
    t({
      id: 't-kr-6', code: 'TASK-1016', title: 'Check Skyrena Block 2 water test report',
      description: 'AquaSeal sent the Floor 10 results.',
      projectId: 'p-skyrena', towerId: 'tw-sky-2', workPackageId: 'wp-sk-waterproofing', assigneeId: 'u-nikhil', creatorId: 'u-rahul', due: D(2), priority: 'low', status: 'todo',
    }),

    // Assigned by Karthik
    t({
      id: 't-kr-a1', code: 'TASK-1017', title: 'Book Tower B pump for next week',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', assigneeId: 'u-suresh', creatorId: 'u-karthik', due: D(1), priority: 'medium', status: 'in_progress',
      description: 'Book the 46 m boom pump with Vajra for Floor 18 and 19 pours.',
    }),
    t({
      id: 't-kr-a2', code: 'TASK-1018', title: 'Send new worker plan for fire pipe shaft',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-mep', assigneeId: 'u-mohan', creatorId: 'u-karthik', due: D(-1), priority: 'high', status: 'todo',
      description: 'Volta to add 10 fitters to the Tower A fire pipe crew.',
    }),
    t({
      id: 't-kr-a3', code: 'TASK-1019', title: 'Check if other steel is available',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', assigneeId: 'u-imran', creatorId: 'u-karthik', due: D(0), priority: 'critical', status: 'in_progress',
      description: 'Ask Nizam Steel Agencies if they can send 6 tons from nearby within 24 hours.',
      related: [{ kind: 'material_request', id: 'mr-2041' }],
    }),

    // Other Treasor
    t({
      id: 't-b-1', code: 'TASK-1020', title: 'Hold Tower B balcony waterproofing until question is answered',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-waterproofing', assigneeId: 'u-gopal', creatorId: 'u-rahul', due: D(2), priority: 'high', status: 'blocked',
      description: 'AquaSeal cannot lay waterproofing on Floor 8 to 12 balconies until the edge height is confirmed.',
      blockedBy: [{ kind: 'rfi', id: 'r-0192' }], blockedReason: 'Q-0192 waiting for design team',
      related: [{ kind: 'rfi', id: 'r-0192' }],
    }),
    t({
      id: 't-b-2', code: 'TASK-1021', title: 'Get Tower B Floor 18 column pour ready',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', assigneeId: 'u-suresh', creatorId: 'u-anil', due: D(1), priority: 'medium', status: 'in_progress',
      description: 'Finish the checks and book the concrete.',
    }),
    t({
      id: 't-b-3', code: 'TASK-1022', title: 'Close Floor 17 slab cube test results',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', assigneeId: 'u-suresh', creatorId: 'u-anil', due: D(-5), priority: 'low', status: 'done', completedAt: T(-5, '12:30'),
      description: '28-day results are good.',
    }),

    // Skyrena
    t({
      id: 't-sk-1', code: 'TASK-1023', title: 'Add second pipe shaft crew at Block 1',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep', assigneeId: 'u-mohan', creatorId: 'u-deepa', due: D(1), priority: 'high', status: 'todo',
      description: 'Pipe shaft work needs a second crew to catch up 4 floors.',
    }),
    t({
      id: 't-sk-2', code: 'TASK-1024', title: 'Block 2 pressure test Floor 5 to 9',
      projectId: 'p-skyrena', towerId: 'tw-sky-2', workPackageId: 'wp-sk-plumbing', assigneeId: 'u-farhan', creatorId: 'u-deepa', due: D(2), priority: 'medium', status: 'in_progress',
      description: 'Watch the test with the plumbing contractor.',
    }),
    t({
      id: 't-sk-3', code: 'TASK-1025', title: 'Check plaster work at Block 1, Floor 6',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-finishing', assigneeId: 'u-rahul', creatorId: 'u-nikhil', due: D(-2), priority: 'medium', status: 'todo',
      description: 'Check walls are straight and level before the plaster crew goes up.',
    }),
    t({
      id: 't-sk-4', code: 'TASK-1026', title: 'Block 2 terrace parapet steel',
      projectId: 'p-skyrena', towerId: 'tw-sky-2', workPackageId: 'wp-sk-structure', assigneeId: 'u-anil', creatorId: 'u-nikhil', due: D(4), priority: 'medium', status: 'in_progress',
      description: 'Finish before the lift machine room shuttering.',
    }),
    t({
      id: 't-sk-5', code: 'TASK-1027', title: 'Send Floor 4 to 7 electric board list',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-electrical', assigneeId: 'u-deepa', creatorId: 'u-nikhil', due: D(-6), priority: 'low', status: 'done', completedAt: T(-6, '17:00'),
      description: 'Sent to Volta.',
    }),

    // Sunnyside
    t({
      id: 't-su-1', code: 'TASK-1028', title: 'Settle contractor bill 6 with Pinnacle Finishes',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-plaster', assigneeId: 'u-priya', creatorId: 'u-lakshmi', due: D(0), priority: 'critical', status: 'in_progress',
      description: 'We and Pinnacle do not agree on 1,840 Sq.ft of outside plaster. Needs approval before we pay.',
      related: [{ kind: 'issue', id: 'i-sun-plaster' }],
    }),
    t({
      id: 't-su-2', code: 'TASK-1029', title: 'Restart outside plaster, Floor 5 to 9',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-plaster', assigneeId: 'u-naveen', creatorId: 'u-lakshmi', due: D(2), priority: 'medium', status: 'blocked',
      description: 'Waiting for the crew to come back after the bill is settled.',
      blockedBy: [{ kind: 'issue', id: 'i-sun-plaster' }], blockedReason: 'Crew left the site because the bill is not paid',
      related: [{ kind: 'issue', id: 'i-sun-plaster' }],
    }),
    t({
      id: 't-su-3', code: 'TASK-1030', title: 'Plan flat tiling again, tiles are late',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-finishing', assigneeId: 'u-rahul', creatorId: 'u-lakshmi', due: D(1), priority: 'medium', status: 'todo',
      description: 'DEL-5030 is 4 days late.',
      related: [{ kind: 'delivery', id: 'd-5030' }],
    }),
    t({
      id: 't-su-4', code: 'TASK-1031', title: 'Wire pipe test, Floor 7 to 9',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-mep', assigneeId: 'u-naveen', creatorId: 'u-lakshmi', due: D(3), priority: 'low', status: 'in_progress',
      description: 'Write the results for each floor.',
    }),

    // Altus
    t({
      id: 't-al-1', code: 'TASK-1032', title: 'Approve penthouse lobby stone sample',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-interiors', assigneeId: 'u-swathi', creatorId: 'u-tara', due: D(2), priority: 'high', status: 'blocked',
      description: 'Stone choice depends on extra work EXTRA-014.',
      blockedBy: [{ kind: 'approval', id: 'a-co-014' }], blockedReason: 'Extra work EXTRA-014 waiting for approval',
      related: [{ kind: 'approval', id: 'a-co-014' }],
    }),
    t({
      id: 't-al-2', code: 'TASK-1033', title: 'Glass panel fitting order, Floor 21',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-facade', assigneeId: 'u-kavya', creatorId: 'u-swathi', due: D(1), priority: 'medium', status: 'in_progress',
      description: 'Crane can be used only in the morning.',
    }),
    t({
      id: 't-al-3', code: 'TASK-1034', title: 'AC start-up plan, Floor 14 to 18',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-mep', assigneeId: 'u-deepa', creatorId: 'u-swathi', due: D(5), priority: 'medium', status: 'todo',
      description: 'Talk to the AC company engineer.',
    }),

    // Oakshir
    t({
      id: 't-exec-oak', code: 'TASK-1035', title: 'Check late Phase 1 target for giving homes to buyers',
      projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-finishing', assigneeId: 'u-arvind', creatorId: 'u-sanjay', due: D(1), priority: 'high', status: 'todo',
      description: 'Villas 1 to 12 will be ready 9 days late. 62 of 148 small faults are fixed. Vikram wants a second painting crew and a new message to buyers. Please decide.',
    }),
    t({
      id: 't-oa-1', code: 'TASK-1036', title: 'Close painting faults, villas 1 to 6',
      projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-finishing', assigneeId: 'u-sandeep', creatorId: 'u-sanjay', due: D(-4), priority: 'high', status: 'in_progress',
      description: '38 faults left.',
    }),
    t({
      id: 't-oa-2', code: 'TASK-1037', title: 'Inside road base layer, Phase 1',
      projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-infra', assigneeId: 'u-sandeep', creatorId: 'u-sanjay', due: D(6), priority: 'medium', status: 'todo',
      description: 'Greenscape to finish before buyers visit the homes.',
    }),

    // Nature Nest
    t({
      id: 't-na-1', code: 'TASK-1038', title: 'Second floor slab, villas 5 to 9',
      projectId: 'p-nature', towerId: 'tw-nat-a', workPackageId: 'wp-na-structure', assigneeId: 'u-harish', creatorId: 'u-ritu', due: D(4), priority: 'medium', status: 'in_progress',
      description: 'Steel work is 70% done.',
    }),
    t({
      id: 't-na-2', code: 'TASK-1039', title: 'Plinth beam check, Cluster B',
      projectId: 'p-nature', towerId: 'tw-nat-b', workPackageId: 'wp-na-structure', assigneeId: 'u-harish', creatorId: 'u-ritu', due: D(2), priority: 'low', status: 'todo',
      description: 'Check levels with the surveyor.',
    }),
  ]
}

export function seedIssues(): Issue[] {
  return [
    {
      id: 'i-safety-l12', code: 'PROB-3011', title: 'Edge boards missing at Floor 12 east edge', category: 'Safety',
      description: 'About 14 m of the east edge on Floor 12 has no edge boards. Fix it before the slab crew comes back to that side.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', location: 'Tower A, Floor 12 east edge', priority: 'high', ownerId: 'u-ravi', creatorId: 'u-meena', due: D(0), status: 'open',
      related: [{ kind: 'task', id: 't-ravi-3' }], createdAt: H(20),
    },
    {
      id: 'i-steel-block', code: 'PROB-3012', title: 'Floor 12 slab stopped, not enough steel', category: 'Material',
      description: 'We have 3.2 tons of steel. We need 18 tons. The Floor 12 pour may be late unless DEL-5021 comes or we buy from nearby.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', location: 'Tower A, Floor 12', priority: 'critical', ownerId: 'u-karthik', creatorId: 'u-ravi', due: D(0), status: 'blocked',
      related: [{ kind: 'delivery', id: 'd-5021' }, { kind: 'material_request', id: 'mr-2041' }, { kind: 'purchase_order', id: 'po-3107' }], createdAt: T(-2, '17:40'),
    },
    {
      id: 'i-honeycomb', code: 'PROB-3013', title: 'Holes in concrete at column C7, Floor 11', category: 'Quality',
      description: 'Small holes in the lower part of C7 after deshuttering. The design team will say how to repair it.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', location: 'Tower A, Floor 11, C7', priority: 'medium', ownerId: 'u-ravi', creatorId: 'u-anil', due: D(2), status: 'in_progress',
      related: [], createdAt: T(-1, '11:15'),
    },
    {
      id: 'i-b-leak', code: 'PROB-3014', title: 'Water leaking at Tower B Floor 6', category: 'Quality',
      description: 'Wet marks at two balcony drops. Finishing work on Floor 6 is on hold until we find the source.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-waterproofing', location: 'Tower B, Floor 6 balconies', priority: 'medium', ownerId: 'u-rahul', creatorId: 'u-suresh', due: D(3), status: 'open',
      related: [{ kind: 'rfi', id: 'r-0192' }], createdAt: T(-3, '15:05'),
    },
    {
      id: 'i-sky-coord', code: 'PROB-3015', title: 'Volta pipe shaft crew has 18 fitters less', category: 'Contractor',
      description: 'Pipe shaft work is only 55% of plan for three weeks. Block 1 plumbing and electrical target will be late.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep', location: 'Block 1, Floor 8 to 11', priority: 'high', ownerId: 'u-deepa', creatorId: 'u-nikhil', due: D(1), status: 'in_progress',
      related: [{ kind: 'task', id: 't-sk-1' }], createdAt: T(-4, '10:20'),
    },
    {
      id: 'i-sky-scaffold', code: 'PROB-3016', title: 'Scaffold ties too far apart at Block 2 north', category: 'Safety',
      description: 'Ties are too far apart between Floor 9 and 11.',
      projectId: 'p-skyrena', towerId: 'tw-sky-2', location: 'Block 2, north elevation', priority: 'medium', ownerId: 'u-farhan', creatorId: 'u-meena', due: D(-1), status: 'open',
      related: [], createdAt: T(-2, '09:30'),
    },
    {
      id: 'i-sun-plaster', code: 'PROB-3017', title: 'Plaster contractor took 22 workers away, bill not paid', category: 'Contractor',
      description: 'Pinnacle Finishes took 22 of 38 plaster workers away on Friday. Bill 6 of ₹14.60 lakh is on hold. We do not agree on 1,840 Sq.ft. Outside plaster has stopped. The target is 1 day late for each day this stays open.',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-plaster', location: 'Block A, Floor 5 to 9 external', priority: 'critical', ownerId: 'u-lakshmi', creatorId: 'u-naveen', due: D(0), status: 'blocked', financialImpact: 1460000,
      escalated: { toId: 'u-arvind', byId: 'u-lakshmi', at: T(-1, '18:10'), note: 'No change in four days. Please talk to Dinesh Kulkarni and decide.' },
      related: [{ kind: 'task', id: 't-su-1' }, { kind: 'task', id: 't-su-2' }], createdAt: T(-4, '12:45'),
    },
    {
      id: 'i-sun-tile', code: 'PROB-3018', title: 'Tile colour does not match in one batch', category: 'Quality',
      description: 'Some tiles in the last delivery do not match the approved sample.',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-finishing', location: 'Block A, store', priority: 'low', ownerId: 'u-rahul', creatorId: 'u-naveen', due: D(4), status: 'open',
      related: [], createdAt: T(-2, '13:20'),
    },
    {
      id: 'i-alt-glass', code: 'PROB-3019', title: 'Two glass panels broken on the way', category: 'Quality',
      description: 'Panels U-214 and U-219 have broken frames. New ones take 18 days.',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-facade', location: 'Tower 1, Floor 21 store', priority: 'medium', ownerId: 'u-kavya', creatorId: 'u-kavya', due: D(5), status: 'in_progress',
      related: [], createdAt: T(-3, '16:00'),
    },
    {
      id: 'i-oak-snags', code: 'PROB-3020', title: 'Phase 1 fault fixing is late', category: 'Contractor',
      description: '86 of 148 faults are not fixed. The Pinnacle painting crew also works at Nature Nest.',
      projectId: 'p-oakshir', towerId: 'tw-oak-1', workPackageId: 'wp-oa-finishing', location: 'Phase 1, villas 1 to 12', priority: 'high', ownerId: 'u-sanjay', creatorId: 'u-sandeep', due: D(1), status: 'in_progress',
      related: [{ kind: 'task', id: 't-exec-oak' }], createdAt: T(-5, '10:10'),
    },
    {
      id: 'i-nat-access', code: 'PROB-3021', title: 'Rain damaged the temporary road', category: 'Material',
      description: 'Cluster B road has deep ruts. Only 6 cubic m mixers can come.',
      projectId: 'p-nature', towerId: 'tw-nat-b', location: 'Cluster B entrance', priority: 'low', ownerId: 'u-harish', creatorId: 'u-harish', due: D(6), status: 'open',
      related: [], createdAt: T(-6, '09:00'),
    },
    {
      id: 'i-closed-1', code: 'PROB-3005', title: 'Hoist brake check was late', category: 'Safety',
      description: 'Check done and certificate sent.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', location: 'Tower A hoist', priority: 'medium', ownerId: 'u-ravi', creatorId: 'u-meena', due: D(-6), status: 'resolved', resolvedAt: T(-6, '15:00'),
      related: [], createdAt: T(-9, '10:00'),
    },
  ]
}

export function seedRFIs(): RFI[] {
  return [
    {
      id: 'r-0192', code: 'Q-0192', subject: 'Balcony waterproofing edge height',
      question: 'Drawing AR-B-512 Rev B shows a 150 mm raised edge at the balcony door. On site at Floor 8 to 12 the drop is 100 mm. Please say the edge height. Can the waterproofing go under the door frame?',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-waterproofing', drawingRef: 'AR-B-512 Rev B', raisedById: 'u-rahul', ownerId: 'u-karthik', sentToId: 'u-tara',
      raisedOn: D(-6), responseBy: D(-2), status: 'open', priority: 'high',
      related: [{ kind: 'task', id: 't-b-1' }, { kind: 'issue', id: 'i-b-leak' }, { kind: 'document', id: 'doc-ar-512' }], createdAt: T(-6, '11:30'),
    },
    {
      id: 'r-0187', code: 'Q-0187', subject: 'Too much steel in transfer beam at grid C4',
      question: 'Tower B transfer beam TB-07 at Floor 18 is too crowded with steel where 32 mm bars meet column C4. Can couplers be used instead of overlap? Please send the new bar bending drawing.',
      projectId: 'p-treasor', towerId: 'tw-treasor-b', workPackageId: 'wp-tr-structure', drawingRef: 'ST-B-1809 Rev A', raisedById: 'u-anil', ownerId: 'u-karthik', sentToId: 'u-shalini',
      raisedOn: D(-11), responseBy: D(-5), status: 'open', priority: 'critical',
      escalated: { toId: 'u-arvind', byId: 'u-karthik', at: T(-1, '10:30'), note: 'Two reminders got no answer. Tower B Floor 19 starts next week. Please call Shalini.' },
      related: [{ kind: 'document', id: 'doc-st-1809' }], createdAt: T(-11, '09:40'),
    },
    {
      id: 'r-0195', code: 'Q-0195', subject: 'Sleeve hits beam B12 at Floor 13',
      question: 'Fire pipe sleeve at shaft S4 hits beam B12 on Floor 13. Can the sleeve move 150 mm east?',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-mep', drawingRef: 'MP-A-1302 Rev C', raisedById: 'u-deepa', ownerId: 'u-karthik', sentToId: 'u-ramesh',
      raisedOn: D(-3), responseBy: D(1), status: 'open', priority: 'medium',
      related: [], createdAt: T(-3, '14:10'),
    },
    {
      id: 'r-0181', code: 'Q-0181', subject: 'Tower A wall opening at Floor 9',
      question: 'Please confirm the extra steel detail for the new opening in wall SW-3.',
      projectId: 'p-treasor', towerId: 'tw-treasor-a', workPackageId: 'wp-tr-structure', drawingRef: 'ST-A-0904 Rev B', raisedById: 'u-anil', ownerId: 'u-karthik', sentToId: 'u-shalini',
      raisedOn: D(-20), responseBy: D(-14), status: 'closed', priority: 'medium',
      response: { body: 'Add 2 bars of 20 mm on each side, 600 mm long into the wall. See SK-22.', byId: 'u-shalini', at: T(-15, '16:40') },
      related: [], createdAt: T(-20, '10:00'),
    },
    {
      id: 'r-0174', code: 'Q-0174', subject: 'Block 1 pipe shaft door size',
      question: 'Pipe shaft doors on Floor 8 to 14 are 700 mm wide on the plan. Equipment needs 900 mm. Please confirm a new door size.',
      projectId: 'p-skyrena', towerId: 'tw-sky-1', workPackageId: 'wp-sk-mep', drawingRef: 'AR-S1-204 Rev D', raisedById: 'u-deepa', ownerId: 'u-nikhil', sentToId: 'u-tara',
      raisedOn: D(-4), responseBy: D(0), status: 'open', priority: 'high',
      related: [{ kind: 'issue', id: 'i-sky-coord' }], createdAt: T(-4, '15:30'),
    },
    {
      id: 'r-0170', code: 'Q-0170', subject: 'Toilet drop depth, Block 2 Floor 10',
      question: 'Drop on site is 280 mm. Drawing says 300 mm. Please say how thick the screed can be.',
      projectId: 'p-skyrena', towerId: 'tw-sky-2', workPackageId: 'wp-sk-waterproofing', drawingRef: 'AR-S2-310 Rev B', raisedById: 'u-rahul', ownerId: 'u-nikhil', sentToId: 'u-tara',
      raisedOn: D(-8), responseBy: D(-4), status: 'answered', priority: 'low',
      response: { body: 'Okay. Keep at least 40 mm screed above the waterproofing.', byId: 'u-tara', at: T(-3, '12:10') },
      related: [], createdAt: T(-8, '12:00'),
    },
    {
      id: 'r-0160', code: 'Q-0160', subject: 'Outside plaster grooves at Block A',
      question: 'Please confirm the gap between grooves for the new outer wall design at Floor 5 to 9.',
      projectId: 'p-sunnyside', towerId: 'tw-sun-a', workPackageId: 'wp-su-plaster', drawingRef: 'AR-SU-112 Rev C', raisedById: 'u-rahul', ownerId: 'u-lakshmi', sentToId: 'u-tara',
      raisedOn: D(-4), responseBy: D(-1), status: 'open', priority: 'medium',
      related: [], createdAt: T(-4, '10:30'),
    },
    {
      id: 'r-0155', code: 'Q-0155', subject: 'Penthouse lobby floor layers',
      question: 'The new stone is 30 mm thicker than planned. Please confirm the floor layers at the lift landing.',
      projectId: 'p-altus', towerId: 'tw-alt-1', workPackageId: 'wp-al-interiors', drawingRef: 'ID-AL-2401 Rev A', raisedById: 'u-kavya', ownerId: 'u-swathi', sentToId: 'u-tara',
      raisedOn: D(-2), responseBy: D(3), status: 'open', priority: 'medium',
      related: [{ kind: 'approval', id: 'a-co-014' }], createdAt: T(-2, '11:10'),
    },
    {
      id: 'r-0149', code: 'Q-0149', subject: 'Villa staircase headroom, type B',
      question: 'Height above the first landing is 2.05 m on site. Can the stair slab be changed for the other villas?',
      projectId: 'p-oakshir', towerId: 'tw-oak-2', workPackageId: 'wp-oa-structure', drawingRef: 'ST-OA-210 Rev B', raisedById: 'u-sandeep', ownerId: 'u-sanjay', sentToId: 'u-shalini',
      raisedOn: D(-4), responseBy: D(-1), status: 'open', priority: 'medium',
      related: [], createdAt: T(-4, '16:30'),
    },
  ]
}
