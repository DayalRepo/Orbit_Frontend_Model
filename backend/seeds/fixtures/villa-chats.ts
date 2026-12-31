import type { Conversation, Message } from '@/types'
import { H, T } from '../../../src/data/clock'
import { stock } from './stock'

/**
 * Palm Meadows runs on three WhatsApp groups today: the site group where each
 * engineer posts Monday targets, the QC group for inspection calls, and the
 * store group for material. These mirror them so the villa roles have their
 * real conversations in Orbit, not an empty chat tab.
 */
const PM = 'u-vikram'
const SE = 'u-mahesh'
const QC = 'u-anitha'
const STORE = 'u-naresh'
const EXEC = 'u-arvind'
const ENGINEERS = [SE, 'u-srinivas', 'u-ajay', 'u-praveen', 'u-saiteja']
const MEADOWS = 'p-meadows'
const pic = (id: string, name: string, src: Parameters<typeof stock>[0]) => ({ id, name, size: 512_000, thumb: stock(src) })

export function seedVillaConversations(): Conversation[] {
  const c = (x: Omit<Conversation, 'createdById' | 'createdAt'>): Conversation => ({ createdById: PM, createdAt: T(-120, '10:00'), ...x })
  return [
    c({ id: 'c-pm-site', kind: 'channel', group: 'Projects', name: 'Palm Meadows Site 🏡', topic: 'Monday targets and photo updates from every road', projectId: MEADOWS, memberIds: [EXEC, PM, ...ENGINEERS, QC, STORE, 'u-venkat', 'u-dinesh'] }),
    c({ id: 'c-pm-qc', kind: 'channel', group: 'Projects', name: 'Palm Meadows QC ✅', topic: 'Inspection calls, faults and rechecks', projectId: MEADOWS, memberIds: [EXEC, PM, ...ENGINEERS, QC, 'u-rajesh', 'u-bhaskar'] }),
    c({ id: 'c-pm-store', kind: 'channel', group: 'Projects', name: 'Palm Meadows Store 📦', topic: 'Material requests, issues and lorries', projectId: MEADOWS, memberIds: [PM, ...ENGINEERS, STORE, 'u-imran'] }),
    c({ id: 'dm-mahesh-vikram', kind: 'dm', name: 'Mahesh Chowdary and Vikram Goud', projectId: MEADOWS, memberIds: [SE, PM] }),
    c({ id: 'dm-mahesh-anitha', kind: 'dm', name: 'Mahesh Chowdary and Anitha Reddy', projectId: MEADOWS, memberIds: [SE, QC] }),
    c({ id: 'dm-naresh-vikram', kind: 'dm', name: 'Naresh Kumar and Vikram Goud', projectId: MEADOWS, memberIds: [STORE, PM] }),
  ]
}

export function seedVillaMessages(): Message[] {
  let n = 0
  const m = (conversationId: string, senderId: string, at: string, body: string, extra: Partial<Message> = {}): Message => ({
    id: `vm-${++n}`,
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
  const everyone = [EXEC, PM, ...ENGINEERS, QC, STORE]

  const list = [
    // Site group: the Monday list, then the week as it goes
    m('c-pm-site', PM, T(-3, '08:15'), 'Good morning. Please post this week’s targets before 10 am. Road 6 and Road 7 first.', { readBy: everyone }),
    m('c-pm-site', SE, T(-3, '08:40'), 'Mahesh, this week:\n120 - 2nd slab casting\n124 - internal plaster (now 4BHK)\n164 - 3rd slab casting\n171, 172 - bar bending after steel comes\n2 villas internal primer\nRoad 6 pathway work', { readBy: everyone }),
    m('c-pm-site', 'u-ajay', T(-3, '09:05'), 'Ajay: 214 1st slab, 216 brick work, 220 plumbing lines.', { readBy: everyone }),
    m('c-pm-site', 'u-venkat', T(-1, '17:20'), '120 slab shuttering done. Steel fixing tomorrow morning.', { readBy: [PM, SE, 'u-venkat'], attachments: [pic('vpic-1', 'Villa 120 shuttering.jpg', 'villa-frame')] }),
    m('c-pm-site', PM, H(6), 'Steel lorry for 171 and 172 comes on Friday. Plan the bar benders for Saturday.', { readBy: [PM, EXEC] }),
    m('c-pm-site', 'u-dinesh', H(3), '124 plaster started on the ground floor. 6 masons today.', { readBy: ['u-dinesh'], attachments: [pic('vpic-2', 'Villa 124 plaster.jpg', 'plaster')] }),

    // QC group: calls for inspection and the answers
    m('c-pm-qc', SE, T(-1, '10:30'), 'Villa 120 2nd slab, steel ready for check before pour. Please come today.', { readBy: [SE, QC, PM] }),
    m('c-pm-qc', QC, T(-1, '15:10'), '120 checked. Cover blocks missing near the staircase. Fix and call again.', { readBy: [SE, QC, PM] }),
    m('c-pm-qc', QC, H(9), 'Villa 140 3rd slab: 2 faults, fix by Friday. Villa 135 putty: uneven at the corners.', { readBy: [QC, PM] }),
    m('c-pm-qc', 'u-rajesh', H(4), 'Rechecks today: 103 waterproofing, 155 internal plaster.', { readBy: ['u-rajesh'] }),
    m('c-pm-qc', SE, H(2), '@Anitha Reddy 120 cover blocks fixed. Please check before 4 pm, concrete is booked.', { readBy: [SE], mentions: [QC], attachments: [pic('vpic-3', 'Villa 120 cover blocks.jpg', 'rebar-slab')] }),

    // Store group
    m('c-pm-store', STORE, T(-2, '11:00'), 'Steel 12 mm is short. 1.8 MT in store. Indent IND-610 for 18 MT is ordered.', { readBy: [STORE, PM, SE], attachments: [pic('vpic-4', 'Store today.jpg', 'store-cement')] }),
    m('c-pm-store', SE, T(-1, '09:20'), 'Need 22 cum plaster sand for 124. It is 4BHK now, more wall area.', { readBy: [SE, STORE] }),
    m('c-pm-store', STORE, H(7), 'Sand for 124 is more than the BOQ share. Vikram sir, please approve.', { readBy: [STORE], mentions: [PM] }),
    m('c-pm-store', 'u-imran', H(5), 'Steel lorry is loaded. Truck number TS 08 UB 4471. Reaches Friday morning.', { readBy: ['u-imran'] }),

    // One to one
    m('dm-mahesh-vikram', PM, H(8), 'Mahesh, 171 and 172 must not wait after steel comes. Keep the bar benders ready.', { readBy: [PM] }),
    m('dm-mahesh-vikram', SE, H(7.5), 'Yes sir. Venkat has 6 people ready for Saturday.', { readBy: [SE, PM] }),
    m('dm-mahesh-anitha', QC, H(5), 'Can you show me 120 at 3 pm? I will do 103 first.', { readBy: [QC] }),
    m('dm-naresh-vikram', STORE, H(6.5), 'Sir, 4 steel requests are waiting. Shall I give 0.6 MT each now or wait for the lorry?', { readBy: [STORE] }),
  ]
  // Threads read in the order messages were sent
  return list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}
