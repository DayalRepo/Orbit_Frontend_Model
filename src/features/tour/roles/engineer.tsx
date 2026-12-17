import { CalendarDays, CircleCheck, ClipboardCheck, Folder, Hammer, House, MessageSquare, Package, PackageCheck, Users, Wrench } from 'lucide-react'
import type { Tour } from '../types'
import { Legend, Points, chatStep, helpStep, page, tapNav } from './shared'

/** Site engineer on a villa site: count, plan, build, ask QC, fix, account for material */
export const engineerTour: Tour = {
  title: 'Your week in Orbit',
  minutes: 4,
  intro: (c) => {
    const villas = c.db.units.filter((u) => u.projectId === c.projectId && u.engineerId === c.user.id).length
    const site = c.db.projects.find((p) => p.id === c.projectId)?.shortName
    return `Hi ${c.user.name.split(' ')[0]}. You handle ${villas} villas at ${site}. This shows your full week in Orbit. Tap any box to see that part, or start from the top.`
  },
  flow: [
    {
      when: 'Every morning',
      nodes: [
        { icon: House, title: 'Open Home', sub: 'Your work for today', go: ['home'] },
        { icon: Users, title: 'Count labour', sub: 'At the gate, by contractor', go: ['labour'] },
      ],
    },
    { when: 'Every Monday', nodes: [{ icon: CalendarDays, title: 'Target list', sub: 'Villas and stages for the week', go: ['plan'] }] },
    {
      when: 'All week',
      nodes: [
        {
          icon: Hammer, title: 'Build', sub: 'Start work on a villa', go: ['units', 'unit-now'],
          below: { up: 'material', node: { icon: Package, title: 'Ask the store', sub: 'Within the BOQ', go: ['stores', 'store-ask'] } },
        },
        {
          icon: ClipboardCheck, title: 'Raise RFI', sub: 'Ask QC to check', tone: 'warn', go: ['units', 'unit-ask-qc'],
          below: { down: 'sent back', up: 'ask again', node: { icon: Wrench, title: 'Fix faults', sub: 'Before the fix date', tone: 'bad', go: ['quality', 'insp-faults'] } },
        },
        { icon: CircleCheck, title: 'QC approves', sub: 'Plan line turns green', tone: 'ok', go: ['quality'] },
        { icon: PackageCheck, title: 'Tell where material went', sub: 'Used, wasted, sent back', go: ['stores', 'store-withme'] },
      ],
    },
    {
      when: 'Any time',
      loose: true,
      nodes: [
        { icon: Folder, title: 'Drawings', sub: 'Latest on top', go: ['more'] },
        { icon: MessageSquare, title: 'Chat', sub: 'Team, QC and store', go: ['more', 'nav-chat'] },
      ],
    },
  ],
  chapters: [
    {
      key: 'home',
      title: 'Home',
      icon: House,
      match: (p) => p.startsWith('/home'),
      steps: [
        { target: 'nav-home', route: () => '/home', side: 'right', title: 'Home = today’s work', body: 'Open Home every morning. It shows only your work for today.' },
        {
          target: 'home-headcount', route: () => '/home', title: 'First, count labour',
          body: 'Count workers at the gate every morning. Contractor bills are made from this count.',
          was: 'Count on paper, or a call to the office',
        },
        {
          target: 'home-week', route: () => '/home', title: 'This week’s targets',
          body: 'Your Monday target list. A line turns green only after QC approves it.',
          was: 'Targets typed in the WhatsApp group',
        },
        { target: 'home-faults', route: () => '/home', title: 'QC sent these back', body: 'Fix these before the date. Orange means the date is over.' },
        { target: 'home-qc', route: () => '/home', title: 'Waiting for QC', body: 'You raised RFI for these. See how long each is waiting. No need to call QC.' },
        { target: 'home-store', route: () => '/home', optional: true, title: 'Material not received yet', body: 'You asked the store for these. Store has not given yet.' },
        { target: 'new', route: () => '/home', title: 'The + New button', body: 'Ask for material, report a problem or ask a question. It is on every page.' },
      ],
    },
    {
      key: 'labour',
      title: 'Count labour',
      icon: Users,
      match: (p) => /\/labour$/.test(p),
      steps: [
        {
          ...tapNav('labour', 'Headcount', 'labour', 'Tap Headcount.'),
          phone: { target: 'home-headcount', route: () => '/home', tap: undefined, title: 'Headcount on the phone', body: 'On the phone, tap Count on this card. Next, the full Headcount page.' },
        },
        { target: 'labour-take', route: page('labour'), title: 'Take today’s count', body: 'Stand at the gate in the morning. Tap here.' },
        {
          target: 'sheet', route: page('labour'), scene: 'headcount', side: 'left', title: 'Count by contractor and team',
          body: 'Last count is already filled. Change only what is different. Use + and −.',
          was: 'Count written in a notebook',
        },
        { target: 'labour-today', route: page('labour'), title: 'Today’s total', body: 'Total workers, then each contractor and team. Tap a day on top to see old counts.' },
      ],
    },
    {
      key: 'plan',
      title: 'Target list',
      icon: CalendarDays,
      match: (p) => /\/plan$/.test(p),
      steps: [
        tapNav('plan', 'Week plan', 'plan', 'Tap Week plan.'),
        {
          target: 'plan-list', route: page('plan'), side: 'right', title: 'Monday target list',
          body: 'Every Monday, add what you will finish this week.',
          was: 'Monday targets posted in the WhatsApp group',
        },
        { target: 'plan-list', route: page('plan'), side: 'right', title: 'What the colours mean', body: <Legend /> },
        { target: 'plan-add', route: page('plan'), title: 'Add work', body: 'Tap Add work to add villas to this week.' },
        {
          target: 'sheet', route: page('plan'), scene: 'add-work', side: 'left', title: 'Stage first, then villas',
          body: 'Pick the stage. Only your villas at that stage show. Tick them and tap Add. Road work is in the second tab.',
        },
        { target: 'plan-share', route: page('plan'), title: 'Send to WhatsApp', body: 'Group still running? Copy or share the list in one tap.' },
      ],
    },
    {
      key: 'units',
      title: 'Build and raise RFI',
      icon: Hammer,
      match: (p) => /\/units(\/|$)/.test(p),
      steps: [
        tapNav('units', 'My villas', 'units', 'Tap My villas. All your villas are here.'),
        { target: 'units-map', route: page('units'), optional: true, side: 'left', title: 'Your villas on the site plan', body: 'Your villas are marked. Tap any villa to open it.' },
        { target: 'units-tools', route: page('units'), title: 'Find a villa', body: 'Type the villa number. Or switch to List.' },
        { target: 'unit-head', route: page('units'), scene: 'unit', side: 'left', title: 'One villa, all stages', body: 'One bar is one stage. Green means QC approved. The tall bar is the stage going on now.' },
        { target: 'unit-now', route: page('units'), scene: 'unit', side: 'left', title: 'What to do now', body: 'Shows the stage going on now. The buttons change as per the stage.' },
        {
          target: 'unit-ask-qc', route: page('units'), scene: 'unit', side: 'left', title: 'Work done? Raise RFI',
          body: 'Tap Ask QC to inspect. Add a photo and a note. QC gets it at once.',
          was: 'RFI posted in the QC WhatsApp group',
        },
        {
          target: 'unit-material', route: page('units'), scene: 'unit', side: 'left', title: 'Need material?',
          body: 'Ask the store from here. Villa and stage are filled for you.',
          was: 'Material requisition in RealX',
        },
        { target: 'unit-waiting', route: page('units'), scene: 'unit', side: 'left', optional: true, title: 'Work stopped?', body: 'Tap Waiting for material. Your PM sees why it stopped.' },
        { target: 'unit-sequence', route: page('units'), scene: 'unit', side: 'left', title: 'Sequence of work', body: 'All stages of this villa in order. Tap a stage to see its QC report.' },
      ],
    },
    {
      key: 'quality',
      title: 'Fix faults',
      icon: Wrench,
      match: (p) => /\/quality$/.test(p),
      steps: [
        {
          ...tapNav('quality', 'Inspections', 'quality', 'Tap Inspections. All your RFIs are here.'),
          phone: { target: 'home-faults', route: () => '/home', tap: undefined, title: 'Inspections on the phone', body: 'On the phone, tap See all on Faults to fix. All your RFIs open there.' },
        },
        {
          target: 'quality-tabs', route: page('quality'), title: 'Four lists',
          body: <Points items={[['Waiting for QC', 'RFI raised, not checked'], ['Rework', 'QC sent it back'], ['NCRs', 'big faults, PM decides'], ['Approved', 'passed this week']]} />,
        },
        { target: 'quality-mine', route: page('quality'), title: 'Only my villas', body: 'Keep this ticked. You see only your villas.' },
        {
          target: 'insp-faults', route: page('quality?tab=rework'), scene: 'se-inspection', side: 'left', title: 'QC’s faults',
          body: 'Each fault has a photo and a fix date. Tap the photo to see QC’s marks.',
          was: 'QC report as a PDF in WhatsApp',
        },
        { target: 'insp-fix', route: page('quality?tab=rework'), scene: 'se-inspection', side: 'left', title: 'Mark fixed', body: 'Fix it on site. Tap Mark fixed. Write what you did. Add a photo.' },
        { target: 'insp-again', route: page('quality?tab=rework'), scene: 'se-inspection', side: 'top', title: 'Ask QC again', body: 'All faults fixed? Tap this. QC comes again. After approval, your plan line turns green.' },
      ],
    },
    {
      key: 'stores',
      title: 'Material',
      icon: Package,
      match: (p) => /\/stores$/.test(p),
      steps: [
        { ...tapNav('stores', 'Store', 'stores', 'Tap Store.'), route: page('stores?view=stock') },
        { target: 'store-summary', route: page('stores?view=stock'), title: 'Store stock', body: 'See what is in store, what is short and what is coming. You cannot ask more than the BOQ.' },
        { target: 'store-ask', route: page('stores?view=stock'), title: 'Ask for material', body: 'Tap here to ask the store. You can also ask from inside a villa.' },
        {
          target: 'sheet', route: page('stores?view=stock'), scene: 'se-request', side: 'left', title: 'Material request',
          body: 'Villa and stage are filled. Pick the material and quantity. You see the villa’s BOQ share. Tap Send to store.',
          was: 'Material requisition in RealX',
        },
        { target: 'store-requests', route: page('stores?view=requests'), title: 'My requests', body: 'See what you asked. Once the store gives it, it moves to Done.' },
        {
          target: 'store-withme', route: page('stores?view=withme'), title: 'Tell where material went',
          body: 'After QC approves, tell how much was used, wasted, sent back or moved to another villa. PM sees this.',
        },
      ],
    },
    {
      key: 'more',
      title: 'Drawings and chat',
      icon: MessageSquare,
      match: (p) => /\/documents$/.test(p) || p.startsWith('/chat'),
      steps: [
        {
          target: 'nav-documents', side: 'right', title: 'Drawings', body: 'All drawings of your site. Latest one on top.',
          phone: { target: 'search', title: 'Find a drawing', body: 'Tap search. Type the drawing number or name.' },
        },
        chatStep,
        helpStep,
      ],
    },
  ],
  takeaways: [
    'Open Home first. Your work for today is there.',
    'Every morning, count labour. Every Monday, make the target list.',
    'Work done? Raise RFI from the villa. Green means approved.',
    'QC sent it back? Fix it, tap Mark fixed, ask QC again.',
    'Tap ? on any page for help.',
  ],
}
