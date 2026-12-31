import type { Activity, Comment, Conversation, Message, OrbitNotification, RecordRef } from '@/types'
import { H, T } from '../../../src/data/clock'
import { stock } from './stock'

const EXEC = 'u-arvind'
const PM = 'u-karthik'
const SITE = 'u-ravi'

export function seedConversations(): Conversation[] {
  const c = (x: Omit<Conversation, 'createdById' | 'createdAt'>): Conversation => ({ createdById: 'u-karthik', createdAt: T(-90, '10:00'), ...x })
  return [
    c({ id: 'c-announce', kind: 'channel', group: 'Company', name: 'Hallmark HO — Announcements', topic: 'Head office news. Only admins post. Everyone can read.', memberIds: [EXEC, PM, SITE, 'u-sneha', 'u-imran', 'u-priya', 'u-lakshmi', 'u-vikram', 'u-meena'] }),
    c({ id: 'c-procurement', kind: 'channel', group: 'Company', name: 'Purchase team and Suppliers 🚚', topic: 'Orders, deliveries, truck numbers', memberIds: [EXEC, PM, 'u-sneha', 'u-imran', 'u-lakshmi', 'u-vikram', 'u-priya'] }),
    c({ id: 'c-leadership', kind: 'channel', group: 'Company', name: 'Leadership', topic: 'Problems sent to senior, and decisions', memberIds: [EXEC, PM, 'u-nikhil', 'u-lakshmi', 'u-swathi', 'u-sanjay', 'u-ritu', 'u-vikram', 'u-priya', 'u-sneha'] }),
    c({ id: 'c-dpr', kind: 'channel', group: 'Company', name: 'Daily report — All sites 📋', topic: 'Daily reports before 7 pm', memberIds: [EXEC, PM, SITE, 'u-lakshmi', 'u-vikram', 'u-suresh', 'u-farhan', 'u-naveen', 'u-kavya', 'u-sandeep', 'u-harish'] }),
    c({ id: 'c-safety', kind: 'channel', group: 'Company', name: 'Safety First — Hallmark 🦺', topic: 'Safety talks, safety gear, safety problems', memberIds: [PM, SITE, 'u-meena', 'u-suresh', 'u-farhan', 'u-naveen', 'u-kavya'] }),
    c({ id: 'c-treasor', kind: 'channel', group: 'Projects', name: 'Treasor Site Group 🏗️', topic: 'Everything on Hallmark Treasor', projectId: 'p-treasor', memberIds: [EXEC, PM, SITE, 'u-suresh', 'u-anil', 'u-deepa', 'u-rahul', 'u-imran', 'u-meena'] }),
    c({ id: 'c-treasor-structure', kind: 'channel', group: 'Projects', name: 'Tower A Slab Cycle', topic: 'Pours, steel and shuttering', projectId: 'p-treasor', memberIds: [PM, SITE, 'u-suresh', 'u-anil', 'u-venkat', 'u-shalini', 'u-imran'] }),
    c({ id: 'c-treasor-mep', kind: 'channel', group: 'Projects', name: 'Treasor Plumbing and Electrical', topic: 'Plumbing and electrical work', projectId: 'p-treasor', memberIds: [PM, SITE, 'u-deepa', 'u-mohan', 'u-ramesh'] }),
    c({ id: 'c-skyrena', kind: 'channel', group: 'Projects', name: 'Skyrena Site Group', topic: 'Everything on Hallmark Skyrena', projectId: 'p-skyrena', memberIds: [EXEC, 'u-nikhil', 'u-farhan', 'u-deepa', 'u-rahul', 'u-anil', 'u-mohan'] }),
    c({ id: 'c-sunnyside', kind: 'channel', group: 'Projects', name: 'Sunnyside Site Group', topic: 'Everything on Hallmark Sunnyside', projectId: 'p-sunnyside', memberIds: [EXEC, 'u-lakshmi', 'u-naveen', 'u-priya', 'u-rahul', 'u-dinesh'] }),
    c({ id: 'c-site-a', kind: 'channel', group: 'Site', name: 'Tower A Daily Site 🧱', topic: 'Daily work at Tower A', projectId: 'p-treasor', memberIds: [PM, SITE, 'u-anil', 'u-venkat', 'u-meena', 'u-imran', 'u-deepa'] }),
    c({ id: 'dm-ravi-karthik', kind: 'dm', name: 'Ravi Kumar and Karthik Reddy', projectId: 'p-treasor', memberIds: [SITE, PM] }),
    c({ id: 'dm-arvind-karthik', kind: 'dm', name: 'Arvind Rao and Karthik Reddy', memberIds: [EXEC, PM] }),
    c({ id: 'dm-arvind-priya', kind: 'dm', name: 'Arvind Rao and Priya Menon', projectId: 'p-sunnyside', memberIds: [EXEC, 'u-priya'] }),
    c({ id: 'dm-karthik-imran', kind: 'dm', name: 'Karthik Reddy and Imran Qureshi', projectId: 'p-treasor', memberIds: [PM, 'u-imran'] }),
    c({ id: 'dm-ravi-meena', kind: 'dm', name: 'Ravi Kumar and Meena Joshi', projectId: 'p-treasor', memberIds: [SITE, 'u-meena'] }),
  ]
}

/**
 * Site-photo placeholders as tiny inline SVGs, so chat photo bubbles render
 * with no binary assets. Three looks: rebar mat, crane at dusk, scaffold bay.
 */
const PHOTO_SVG = [
  // rebar mat on a slab
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 120'%3E%3Crect width='160' height='120' fill='%23717a80'/%3E%3Crect y='74' width='160' height='46' fill='%235c646a'/%3E%3Cg stroke='%23474f54' stroke-width='3'%3E%3Cpath d='M0 20h160M0 38h160M0 56h160M0 74h160'/%3E%3Cpath d='M20 0v80M48 0v82M76 0v84M104 0v82M132 0v80'/%3E%3C/g%3E%3Cg stroke='%23b08968' stroke-width='2' opacity='.8'%3E%3Cpath d='M0 29h160M0 47h160M34 0v78M90 0v80'/%3E%3C/g%3E%3Ccircle cx='128' cy='96' r='9' fill='%23f0a93b' opacity='.9'/%3E%3C/svg%3E",
  // tower crane at dusk
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 120'%3E%3Cdefs%3E%3ClinearGradient id='s' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0' stop-color='%23f3b465'/%3E%3Cstop offset='.6' stop-color='%23d97b4f'/%3E%3Cstop offset='1' stop-color='%235d4a63'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='160' height='120' fill='url(%23s)'/%3E%3Ccircle cx='118' cy='34' r='12' fill='%23ffe3ad'/%3E%3Cg fill='%23352f3d'%3E%3Crect x='30' y='18' width='5' height='102'/%3E%3Crect x='6' y='18' width='88' height='4'/%3E%3Crect x='24' y='10' width='17' height='10'/%3E%3Cpath d='M94 20l-4 10h-3l3-10z'/%3E%3Crect x='62' y='22' width='2' height='26'/%3E%3Crect x='56' y='48' width='14' height='12'/%3E%3C/g%3E%3Cg fill='%23403a4a'%3E%3Crect x='104' y='66' width='40' height='54'/%3E%3Crect x='112' y='74' width='8' height='8' fill='%23ffd98e'/%3E%3Crect x='128' y='74' width='8' height='8' fill='%23ffd98e'/%3E%3Crect x='112' y='92' width='8' height='8' fill='%23ffd98e'/%3E%3C/g%3E%3C/svg%3E",
  // scaffold bay with safety net
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 120'%3E%3Crect width='160' height='120' fill='%23a8b1b8'/%3E%3Crect width='160' height='34' fill='%23c2cad0'/%3E%3Cg stroke='%23636b71' stroke-width='4'%3E%3Cpath d='M20 0v120M60 0v120M100 0v120M140 0v120'/%3E%3Cpath d='M0 40h160M0 78h160'/%3E%3C/g%3E%3Cg stroke='%23767f86' stroke-width='2'%3E%3Cpath d='M20 40l40 38M60 40l40 38M100 40l40 38'/%3E%3C/g%3E%3Crect y='96' width='160' height='24' fill='%232f9e63' opacity='.85'/%3E%3Cpath d='M0 96h160' stroke='%23267f50' stroke-width='3'/%3E%3C/svg%3E",
]

/** Rebar mat, tower and crane, scaffold bay: stock site photos (see public/stock/CREDITS.md) */
const PHOTO_STOCK = [stock('rebar-slab'), stock('tower-crane'), stock('scaffold')]
const photo = (id: string, name: string, variant: 0 | 1 | 2) => ({ id, name, size: 466000 + variant * 57000, thumb: PHOTO_STOCK[variant] ?? PHOTO_SVG[variant] })

export function seedMessages(): Message[] {
  let n = 0
  const m = (
    conversationId: string,
    senderId: string,
    at: string,
    body: string,
    extra: Partial<Message> = {},
  ): Message => ({
    id: extra.id ?? `m-${++n}`,
    conversationId,
    senderId,
    body,
    at,
    attachments: [],
    mentions: [],
    readBy: [senderId],
    links: [],
    ...extra,
  })
  const allRead = [EXEC, PM, SITE]

  return [
    // Company announcements
    m('c-announce', 'u-arvind', T(-7, '09:30'), 'From next month, the safety meeting is on the first Friday. All site engineers must come to Kokapet.', { readBy: allRead }),
    m('c-announce', 'u-meena', T(-3, '10:15'), 'Reminder: the new safety gear list is ready. Every contractor must send their list by this Friday.', { readBy: [EXEC, PM, SITE], attachments: [{ id: 'att-ppe', name: 'Safety gear list format.pdf', size: 214000 }] }),
    m('c-announce', 'u-priya', T(-1, '16:00'), 'Last date for contractor bills this month is the 25th. Sign the joint measurements before that.', { readBy: [PM, EXEC] }),

    // Procurement
    m('c-procurement', 'u-imran', T(-2, '11:20'), 'Deccan Steel has not said when they will send ORD-3107. I will call them today.', { readBy: allRead, links: [{ kind: 'purchase_order', id: 'po-3107' }] }),
    m('c-procurement', 'u-sneha', T(-2, '11:42'), 'Tell me what they say. If they are late tomorrow too, let us order part from Nizam.', { readBy: allRead }),
    m('c-procurement', 'u-imran', H(5), 'DEL-5021 update: Supplier says the steel mill is behind. They will send it tomorrow morning, 18 tons in two trucks.', { readBy: ['u-imran'], links: [{ kind: 'delivery', id: 'd-5021' }] }),
    m('c-procurement', 'u-karthik', H(4.5), 'We cannot miss the pour. @Imran Qureshi please ask Nizam for 6 tons from nearby by tomorrow noon.', { readBy: ['u-karthik', 'u-imran'], mentions: ['u-imran'] }),
    m('c-procurement', 'u-sneha', H(3), 'Cement ORD-3112 for Skyrena is with Arvind for approval. 3 prices are attached.', { readBy: ['u-sneha'], links: [{ kind: 'approval', id: 'a-po-3112' }] }),

    // Leadership
    m('c-leadership', 'u-lakshmi', T(-1, '18:12'), 'Sending the Sunnyside plaster problem to you. Plaster work has stopped. 22 workers left. Bill 6 is stuck because we do not agree on the measurement. Priya and I need you to decide, @Arvind Rao.', { readBy: ['u-lakshmi'], mentions: [EXEC], links: [{ kind: 'issue', id: 'i-sun-plaster' }] }),
    m('c-leadership', 'u-priya', T(-1, '18:30'), 'We do not agree on 1,840 Sq.ft, about ₹1.1 lakh of the ₹14.60 lakh bill. We can pay 90% today for the work we agree on.', { readBy: ['u-priya'] }),
    m('c-leadership', 'u-sanjay', H(14), 'The Oakshir Phase 1 catch-up plan is on the target task. Please decide by tomorrow. Then I can tell the buyers.', { readBy: ['u-vikram'], links: [{ kind: 'task', id: 't-exec-oak' }] }),

    // Treasor general
    m('c-treasor', 'u-karthik', T(-1, '09:05'), 'Weekly meeting at 4 pm in the site office. We will talk about: Tower A pour, Tower B questions, plumbing and electrical workers.', { readBy: allRead }),
    m('c-treasor', 'u-rahul', T(-1, '11:30'), 'Tower B balcony waterproofing is on hold. Q-0192 has had no answer for almost a week.', { readBy: [PM, EXEC], links: [{ kind: 'rfi', id: 'r-0192' }] }),
    m('c-treasor', 'u-karthik', T(-1, '11:42'), 'I will call Tara today. If no answer by tomorrow, I will send it to a senior.', { readBy: [PM, EXEC] }),
    m('c-treasor', 'u-imran', H(7), 'Cement at Treasor is down to 540 bags. No request yet. Who will ask for it?', { readBy: ['u-imran'], links: [] }),

    // Treasor structure
    m('c-treasor-structure', 'u-anil', T(-1, '15:40'), 'Floor 12 shuttering will finish tomorrow. The crew is ready for the top mat when steel comes.', { readBy: [PM, SITE] }),
    m('c-treasor-structure', 'u-venkat', T(-1, '16:05'), 'We have 34 steel workers on site. They will have no work after tomorrow if steel does not come.', { readBy: [PM, SITE] }),
    m('c-treasor-structure', 'u-shalini', H(16), 'ST-A-1204 Rev C is sent. Please check the change at C7.', { readBy: ['u-shalini'], attachments: [{ id: 'att-st', name: 'ST-A-1204 Rev C.pdf', size: 3820000, docId: 'doc-st-1204c' }], links: [{ kind: 'approval', id: 'a-dwg-1204' }] }),

    // Treasor MEP
    m('c-treasor-mep', 'u-deepa', T(-2, '12:10'), 'Fire pipe sleeve at S4 hits beam B12. Question Q-0195 sent.', { readBy: [PM, SITE], links: [{ kind: 'rfi', id: 'r-0195' }] }),
    m('c-treasor-mep', 'u-mohan', T(-1, '10:20'), 'We will add 10 fitters from Monday. Worker plan will come.', { readBy: [PM, SITE] }),
    m('c-treasor-mep', 'u-karthik', H(22), 'Mohan, the plan was due yesterday. Please send it today.', { readBy: [PM] }),

    // Skyrena
    m('c-skyrena', 'u-farhan', T(-1, '17:50'), 'Pipe shaft work reached Floor 8 today. Still 4 floors behind on Block 1.', { readBy: ['u-nikhil'] }),
    m('c-skyrena', 'u-deepa', T(-1, '18:02'), 'Volta has 18 fitters less. At this rate the plumbing and electrical target will be about 12 days late.', { readBy: ['u-nikhil'], links: [{ kind: 'work_package', id: 'wp-sk-mep' }] }),
    m('c-skyrena', 'u-rahul', H(9), 'Plaster crew has 86 workers on site. We can move some of them if the types of work match.', { readBy: ['u-rahul'] }),

    // Sunnyside
    m('c-sunnyside', 'u-naveen', T(-4, '12:50'), '22 plaster workers left the site this morning. Only 16 are here.', { readBy: [EXEC] }),
    m('c-sunnyside', 'u-dinesh', T(-3, '10:10'), 'We have not been paid for bill 6. I cannot keep the crew here without a date.', { readBy: [EXEC] }),
    m('c-sunnyside', 'u-priya', T(-2, '15:00'), 'The joint measurement is different by 1,840 Sq.ft. Lakshmi and I are checking it with your engineer.', { readBy: [] }),

    // Site Tower A: the conversation from the brief
    m('c-site-a', 'u-ravi', H(8), 'Steel for Floor 13 columns has not come. Steel in stock is only enough for today\'s work.', { id: 'm-steel-1', readBy: [SITE, PM], links: [{ kind: 'delivery', id: 'd-5021' }] }),
    m('c-site-a', 'u-imran', H(7.5), 'Supplier says they will send it tomorrow morning.', { id: 'm-steel-2', readBy: [SITE, PM] }),
    m('c-site-a', 'u-karthik', H(7), 'Please check if we can get the rest from nearby. We cannot delay the slab.', { id: 'm-steel-3', readBy: [SITE, PM], replyToId: 'm-steel-2' }),
    m('c-site-a', 'u-meena', H(6), 'East edge of Floor 12 still has no edge boards. Please fix this before the slab crew goes there, @Ravi Kumar.', { readBy: ['u-meena'], mentions: [SITE], links: [{ kind: 'issue', id: 'i-safety-l12' }] }),
    m('c-site-a', 'u-anil', H(3), 'Concrete for column bases comes this afternoon. Ravi, please take cube samples from the first and last trucks.', { readBy: ['u-anil'], links: [{ kind: 'delivery', id: 'd-5025' }] }),

    // Daily report group: every site reports before 7 pm, HO reads in the morning
    m('c-dpr', 'u-karthik', T(-1, '08:55'), 'Good morning all. Reminder: send daily reports before 7 pm today. Head office checks them at 9 tomorrow.', { readBy: [EXEC, PM, SITE] }),
    m('c-dpr', 'u-ravi', T(-1, '18:48'), 'Tower A: Floor 12 shuttering 100%, top mat 60%. 146 workers on site. Only steel has stopped work.', {
      readBy: [EXEC, PM, SITE],
      attachments: [photo('ph-dpr-a1', 'Floor 12 top mat east side.jpg', 0)],
      links: [{ kind: 'dpr', id: 'dpr-a-1' }],
    }),
    m('c-dpr', 'u-suresh', T(-1, '19:05'), 'Tower B: balcony waterproofing waiting for Q-0192. Blockwork going on at Floor 16.', { readBy: [EXEC, PM], links: [{ kind: 'dpr', id: 'dpr-b-1' }] }),
    m('c-dpr', 'u-naveen', T(-1, '19:20'), 'Sunnyside: only 16 plaster workers on site. Outside plaster 61% done, no work today.', { readBy: [EXEC], links: [{ kind: 'dpr', id: 'dpr-su-1' }] }),
    m('c-dpr', 'u-kavya', T(-1, '19:34'), 'Altus: lobby stone sample is ready to check.', { readBy: [EXEC], attachments: [photo('ph-dpr-alt', 'Lobby mock-up.jpg', 2)] }),
    m('c-dpr', 'u-farhan', H(26), 'Skyrena: pipe shaft work at Floor 8. Evening photo from Block 1.', { readBy: ['u-farhan', PM], attachments: [photo('ph-dpr-sky', 'Block 1 at 6 pm.jpg', 1)] }),

    // Safety group
    m('c-safety', 'u-meena', T(-1, '07:40'), 'Good morning. Safety talk today: working at edges. All sites please share attendance photos.', { readBy: [PM, SITE] }),
    m('c-safety', 'u-naveen', T(-1, '08:10'), 'Sunnyside safety talk done. 16 came.', { readBy: [PM, SITE, 'u-meena'], attachments: [photo('ph-saf-sun', 'Safety talk attendance.jpg', 2)] }),
    m('c-safety', 'u-meena', H(20), 'Tower A Floor 12 east edge: edge boards still missing. I reported it as a problem. Please fix it before the slab crew goes there.', {
      readBy: ['u-meena'],
      attachments: [photo('ph-saf-l12', 'Floor 12 east edge.jpg', 0)],
      links: [{ kind: 'issue', id: 'i-safety-l12' }],
    }),

    // Tower A site photos
    m('c-site-a', 'u-ravi', H(2.5), 'Column base concrete pour going on. Cube samples taken from first truck.', { readBy: [SITE], attachments: [photo('ph-site-kicker', 'Floor 12 column base pour.jpg', 0)] }),

    // DMs
    m('dm-ravi-karthik', 'u-karthik', T(-1, '19:20'), 'I saw your daily report. Thanks for telling us about the steel early.', { readBy: [PM, SITE] }),
    m('dm-ravi-karthik', 'u-ravi', T(-1, '19:32'), 'If steel comes tomorrow morning, I can still pour the day after. After that, the crane plan changes.', { readBy: [PM, SITE] }),
    m('dm-ravi-karthik', 'u-karthik', H(4), 'Also ask for the 12 tons for Floor 13 cages today. Then we do not chase again next week.', { readBy: [PM], links: [{ kind: 'task', id: 't-ravi-2' }] }),

    m('dm-arvind-karthik', 'u-arvind', T(-1, '08:40'), 'What is the news on Tower A steel? I have seen two late notes now.', { readBy: [EXEC, PM] }),
    m('dm-arvind-karthik', 'u-karthik', T(-1, '08:55'), 'Supplier is behind. I am trying to get part of it from Nizam. Q-0187 also needs you to talk to Shalini.', { readBy: [EXEC, PM], links: [{ kind: 'rfi', id: 'r-0187' }] }),

    m('dm-arvind-priya', 'u-priya', H(11), 'If you agree, I can pay 90% of bill 6 today. The rest after the joint measurement. That should bring the crew back.', { readBy: ['u-priya'], links: [{ kind: 'issue', id: 'i-sun-plaster' }] }),

    m('dm-karthik-imran', 'u-imran', H(5), 'Nizam can give 6 tons of 12 mm by tomorrow noon, at ₹64,000 per ton. A little above the order rate.', { readBy: ['u-imran'] }),

    m('dm-ravi-meena', 'u-meena', H(19), 'Safety check report is uploaded. Edge boards are the only open problem on Floor 12.', { readBy: ['u-meena'], links: [{ kind: 'document', id: 'doc-tr-safety' }] }),
  ]
}

export function seedComments(): Comment[] {
  const c = (id: string, ref: RecordRef, authorId: string, at: string, body: string): Comment => ({ id, ref, authorId, at, body })
  return [
    c('cm-1', { kind: 'task', id: 't-kr-1' }, 'u-imran', H(5), 'Supplier now says tomorrow morning, two trucks. I am asking for the truck numbers.'),
    c('cm-2', { kind: 'task', id: 't-kr-1' }, 'u-karthik', H(4.5), 'Thanks. Keep Nizam ready for 6 tons in case it is late again.'),
    c('cm-3', { kind: 'issue', id: 'i-sun-plaster' }, 'u-lakshmi', T(-1, '18:10'), 'Sent to Arvind. Dinesh will talk only after we give a payment date.'),
    c('cm-4', { kind: 'issue', id: 'i-sun-plaster' }, 'u-priya', H(11), 'My advice: pay 90% today. Pay the rest after the joint measurement.'),
    c('cm-5', { kind: 'rfi', id: 'r-0192' }, 'u-karthik', T(-1, '11:50'), 'Reminder sent to Tara by email and phone.'),
    c('cm-6', { kind: 'rfi', id: 'r-0187' }, 'u-anil', T(-4, '10:15'), 'Bar bending for TB-07 is on hold until this is answered.'),
    c('cm-7', { kind: 'approval', id: 'a-pour-l12' }, 'u-anil', H(8), 'All checks are done except top mat. Do not approve until steel work is done.'),
    c('cm-8', { kind: 'approval', id: 'a-co-014' }, 'u-priya', T(-1, '12:20'), 'Buyers will pay about ₹22 lakh of the ₹38.50 lakh.'),
    c('cm-9', { kind: 'task', id: 't-ravi-1' }, 'u-anil', T(-1, '16:30'), 'Please check the gap between props near the lift core again.'),
    c('cm-10', { kind: 'material_request', id: 'mr-2041' }, 'u-imran', T(-2, '11:30'), 'Supplier missed the date they gave. I am calling every day.'),
  ]
}

export function seedActivity(): Activity[] {
  const a = (id: string, ref: RecordRef | undefined, projectId: string, actorId: string, at: string, text: string): Activity => ({ id, ref, projectId, actorId, at, text })
  return [
    // Treasor
    a('ac-1', { kind: 'delivery', id: 'd-5021' }, 'p-treasor', 'u-imran', H(5), 'said DEL-5021 is 2 days late'),
    a('ac-2', { kind: 'approval', id: 'a-pour-l12' }, 'p-treasor', 'u-ravi', H(9), 'asked for approval for the Tower A Floor 12 slab pour'),
    a('ac-3', { kind: 'dpr', id: 'dpr-a-1' }, 'p-treasor', 'u-ravi', T(-1, '18:50'), 'sent RPT-7042 for Tower A'),
    a('ac-4', { kind: 'dpr', id: 'dpr-b-1' }, 'p-treasor', 'u-suresh', T(-1, '19:10'), 'sent RPT-7043 for Tower B'),
    a('ac-5', { kind: 'approval', id: 'a-dwg-1204' }, 'p-treasor', 'u-anil', T(-1, '17:10'), 'sent ST-A-1204 Rev C for approval'),
    a('ac-6', { kind: 'rfi', id: 'r-0187' }, 'p-treasor', 'u-karthik', T(-1, '10:30'), 'sent Q-0187 to senior Arvind Rao'),
    a('ac-7', { kind: 'issue', id: 'i-safety-l12' }, 'p-treasor', 'u-meena', H(20), 'reported safety problem PROB-3011'),
    a('ac-8', { kind: 'issue', id: 'i-steel-block' }, 'p-treasor', 'u-ravi', T(-2, '17:40'), 'reported PROB-3012, not enough steel'),
    a('ac-9', { kind: 'rfi', id: 'r-0192' }, 'p-treasor', 'u-rahul', T(-6, '11:30'), 'sent question Q-0192 to Tara Mehta'),
    a('ac-10', { kind: 'material_request', id: 'mr-2041' }, 'p-treasor', 'u-imran', T(-5, '10:45'), 'made ORD-3107 for REQ-2041'),
    a('ac-11', { kind: 'material_request', id: 'mr-2041' }, 'p-treasor', 'u-imran', T(-6, '15:30'), 'confirmed Deccan Steel Traders as supplier'),
    a('ac-12', { kind: 'material_request', id: 'mr-2041' }, 'p-treasor', 'u-karthik', T(-7, '11:00'), 'approved REQ-2041 and sent it to Purchase team'),
    a('ac-13', { kind: 'material_request', id: 'mr-2041' }, 'p-treasor', 'u-ravi', T(-8, '09:20'), 'sent REQ-2041 for 18 tons Fe500D'),
    a('ac-14', { kind: 'purchase_order', id: 'po-3107' }, 'p-treasor', 'u-arvind', T(-5, '12:30'), 'approved ORD-3107'),
    a('ac-15', { kind: 'task', id: 't-kr-1' }, 'p-treasor', 'u-arvind', T(-1, '09:00'), 'gave this to Karthik Reddy'),

    // Skyrena
    a('ac-20', { kind: 'approval', id: 'a-po-3112' }, 'p-skyrena', 'u-sneha', T(-1, '11:30'), 'sent ORD-3112 for approval'),
    a('ac-21', { kind: 'approval', id: 'a-vendor-lift' }, 'p-skyrena', 'u-sneha', T(-1, '15:20'), 'chose two lift suppliers to compare'),
    a('ac-22', { kind: 'dpr', id: 'dpr-sk-1' }, 'p-skyrena', 'u-farhan', T(-1, '18:30'), 'sent RPT-7044'),
    a('ac-23', { kind: 'issue', id: 'i-sky-coord' }, 'p-skyrena', 'u-nikhil', T(-4, '10:20'), 'reported PROB-3015 about the Volta pipe shaft crew'),
    a('ac-24', { kind: 'delivery', id: 'd-5028' }, 'p-skyrena', 'u-farhan', T(-3, '14:15'), 'saved 12 tons less on DEL-5028'),

    // Sunnyside
    a('ac-30', { kind: 'issue', id: 'i-sun-plaster' }, 'p-sunnyside', 'u-lakshmi', T(-1, '18:10'), 'sent PROB-3017 to senior Arvind Rao'),
    a('ac-31', { kind: 'dpr', id: 'dpr-su-1' }, 'p-sunnyside', 'u-naveen', T(-1, '19:20'), 'sent RPT-7045'),
    a('ac-32', { kind: 'delivery', id: 'd-5030' }, 'p-sunnyside', 'u-imran', T(-1, '12:40'), 'said DEL-5030 is 4 days late'),

    // Altus
    a('ac-40', { kind: 'approval', id: 'a-co-014' }, 'p-altus', 'u-swathi', T(-2, '16:00'), 'sent extra work EXTRA-014 for approval'),
    a('ac-41', { kind: 'dpr', id: 'dpr-al-1' }, 'p-altus', 'u-kavya', T(-1, '18:15'), 'sent RPT-7046'),
    a('ac-42', { kind: 'issue', id: 'i-alt-glass' }, 'p-altus', 'u-kavya', T(-3, '16:00'), 'reported PROB-3019, broken panels'),

    // Oakshir, Nature Nest
    a('ac-50', { kind: 'task', id: 't-exec-oak' }, 'p-oakshir', 'u-sanjay', T(-1, '13:00'), 'attached the Phase 1 catch-up plan'),
    a('ac-51', { kind: 'dpr', id: 'dpr-oa-1' }, 'p-oakshir', 'u-sandeep', T(-4, '19:00'), 'sent RPT-7031'),
    a('ac-52', { kind: 'dpr', id: 'dpr-na-1' }, 'p-nature', 'u-harish', T(-3, '18:45'), 'sent RPT-7033'),
    a('ac-53', { kind: 'material_request', id: 'mr-2050' }, 'p-nature', 'u-harish', T(-2, '13:00'), 'sent REQ-2050 for 14 tons Fe500D'),
  ]
}

export function seedNotifications(): OrbitNotification[] {
  const n = (
    id: string,
    userId: string,
    kind: OrbitNotification['kind'],
    title: string,
    body: string,
    at: string,
    ref?: RecordRef,
    read = false,
    projectId?: string,
    conversationId?: string,
  ): OrbitNotification => ({ id, userId, kind, title, body, at, ref, read, projectId, conversationId })

  return [
    // Arvind
    n('n-a1', EXEC, 'escalation', 'Problem sent to you', 'Plaster contractor took workers away from Sunnyside', T(-1, '18:10'), { kind: 'issue', id: 'i-sun-plaster' }, false, 'p-sunnyside'),
    n('n-a2', EXEC, 'approval', 'Approval needed', 'Cement ORD-3112, ₹23.20 lakh, Skyrena', T(-1, '11:30'), { kind: 'approval', id: 'a-po-3112' }, false, 'p-skyrena'),
    n('n-a3', EXEC, 'approval', 'Approval needed', 'Extra work EXTRA-014, ₹38.50 lakh, Altus', T(-2, '16:00'), { kind: 'approval', id: 'a-co-014' }, false, 'p-altus'),
    n('n-a4', EXEC, 'escalation', 'Question sent to you', 'Q-0187 has no answer for 11 days', T(-1, '10:30'), { kind: 'rfi', id: 'r-0187' }, false, 'p-treasor'),
    n('n-a5', EXEC, 'delivery', 'Delivery late', 'DEL-5021 steel for Tower A is 2 days late', H(5), { kind: 'delivery', id: 'd-5021' }, false, 'p-treasor'),
    n('n-a6', EXEC, 'assignment', 'Assigned to you', 'Check late Phase 1 target for giving homes to buyers', T(-1, '13:05'), { kind: 'task', id: 't-exec-oak' }, true, 'p-oakshir'),
    n('n-a7', EXEC, 'mention', 'Lakshmi Narayana mentioned you', 'In Leadership', T(-1, '18:12'), undefined, true, 'p-sunnyside', 'c-leadership'),

    // Karthik
    n('n-k1', PM, 'approval', 'Pour card needs approval', 'Tower A Floor 12 slab pour', H(9), { kind: 'approval', id: 'a-pour-l12' }, false, 'p-treasor'),
    n('n-k2', PM, 'delivery', 'Delivery late', 'DEL-5021 steel for Tower A is 2 days late', H(5), { kind: 'delivery', id: 'd-5021' }, false, 'p-treasor'),
    n('n-k3', PM, 'approval', 'Drawing needs approval', 'ST-A-1204 Rev C', T(-1, '17:10'), { kind: 'approval', id: 'a-dwg-1204' }, false, 'p-treasor'),
    n('n-k4', PM, 'dpr', 'Daily report sent', 'Tower A daily report from Ravi Kumar', T(-1, '18:50'), { kind: 'dpr', id: 'dpr-a-1' }, false, 'p-treasor'),
    n('n-k5', PM, 'approval', 'Material request to check', 'Cable for Skyrena Block 1', H(18), { kind: 'approval', id: 'a-mr-2048' }, false, 'p-skyrena'),
    n('n-k6', PM, 'rfi', 'Question answered', 'Q-0170 toilet drop depth, Skyrena', T(-3, '12:10'), { kind: 'rfi', id: 'r-0170' }, true, 'p-skyrena'),
    n('n-k7', PM, 'comment', 'New comment', 'Imran Qureshi on the steel follow-up', H(5), { kind: 'task', id: 't-kr-1' }, true, 'p-treasor'),

    // Ravi
    n('n-r1', SITE, 'delivery', 'Delivery late', 'Steel for Floor 12 slab and Floor 13 columns is 2 days late', H(5), { kind: 'delivery', id: 'd-5021' }, false, 'p-treasor'),
    n('n-r2', SITE, 'assignment', 'Assigned to you', 'Close safety problem at Floor 12 edge', H(20), { kind: 'task', id: 't-ravi-3' }, false, 'p-treasor'),
    n('n-r3', SITE, 'mention', 'Meena Joshi mentioned you', 'In Tower A Daily Site', H(6), undefined, false, 'p-treasor', 'c-site-a'),
    n('n-r4', SITE, 'assignment', 'Assigned to you', 'Ask for steel for Floor 13 columns', H(4), { kind: 'task', id: 't-ravi-2' }, false, 'p-treasor'),
    n('n-r5', SITE, 'comment', 'New comment', 'Anil Varma on Floor 12 slab shuttering', T(-1, '16:30'), { kind: 'task', id: 't-ravi-1' }, true, 'p-treasor'),
  ]
}
