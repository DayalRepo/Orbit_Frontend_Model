import { CalendarDays, ChartNoAxesColumn, CircleCheck, ClipboardCheck, FileText, House, ListChecks, MessageSquare, Package, PackageSearch, ShoppingCart, Truck, Users } from 'lucide-react'
import type { Tour } from '../types'
import { Points, chatStep, helpStep, page, tapNav, tapPage } from './shared'

/** Villa project manager: runs one site through engineers, QC and the store */
export const managerTour: Tour = {
  title: 'Your site in Orbit',
  minutes: 5,
  intro: (c) => {
    const p = c.db.projects.find((x) => x.id === c.projectId)
    return `Hi ${c.user.name.split(' ')[0]}. You run ${p?.shortName}: ${p?.siteManagerIds.length ?? 0} site engineers, QC and the store. This shows where to see each of them, and the work only you can do.`
  },
  flow: [
    {
      when: 'Every morning',
      nodes: [
        { icon: House, title: 'Read Home', sub: 'What waits for you', go: ['home'] },
        { icon: Users, title: 'Check headcount', sub: 'Who has not counted', go: ['labour'] },
      ],
    },
    { when: 'Every Monday', nodes: [{ icon: CalendarDays, title: 'Engineers’ plans', sub: 'Targets vs QC approved', go: ['plan'] }] },
    {
      when: 'Store asks',
      nodes: [
        { icon: Package, title: 'Indent comes', sub: 'From the store keeper', tone: 'warn', go: ['po'] },
        { icon: ShoppingCart, title: 'Make PO', sub: 'Supplier, rate, date', go: ['po', 'sheet'] },
        { icon: CircleCheck, title: 'Head office approves', sub: 'Then it is sent', tone: 'ok', go: ['po', 'store-orders'] },
        { icon: Truck, title: 'Track delivery', sub: 'Store receives it', go: ['po', 'store-orders'] },
      ],
    },
    {
      when: 'All week',
      nodes: [
        { icon: ClipboardCheck, title: 'QC and NCRs', sub: 'Rework and major faults', tone: 'warn', go: ['quality'] },
        { icon: ChartNoAxesColumn, title: 'Progress', sub: 'Villas by stage', go: ['progress'] },
        { icon: PackageSearch, title: 'Material use', sub: 'By engineer', go: ['usage'] },
      ],
    },
    {
      when: 'Every week',
      loose: true,
      nodes: [
        { icon: FileText, title: 'Weekly report', sub: 'Ready to share', go: ['report'] },
        { icon: ListChecks, title: 'Your work list', sub: 'Tasks and approvals', go: ['work'] },
        { icon: MessageSquare, title: 'Chat', sub: 'Whole team', go: ['work', 'nav-chat'] },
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
        { target: 'nav-home', route: () => '/home', side: 'right', title: 'Home = your site today', body: 'Open Home every morning. The full site in one page.' },
        {
          target: 'pm-summary', route: () => '/home', title: 'Morning summary',
          body: 'Orbit reads the site and writes what needs you. Tap a blue word to open it. Tap Full briefing for more.',
          was: 'Reading 5 WhatsApp groups',
        },
        { target: 'pm-needs', route: () => '/home', title: 'Needs you', body: 'NCRs to decide, indents to order, engineers with no plan. Only things you must do.' },
        { target: 'pm-headcount', route: () => '/home', title: 'Workers today', body: 'Total on site, by contractor. Names in orange have not counted yet.' },
        { target: 'pm-engineers', route: () => '/home', title: 'Each engineer’s week', body: 'Targets and how many QC approved, for each engineer. Tap a name to open that plan.' },
        { target: 'pm-build', route: () => '/home', title: 'Site at a glance', body: 'Villas done, going on, with QC and in rework.' },
        { target: 'pm-usage', route: () => '/home', optional: true, title: 'Material use', body: 'Where issued material went: used, rework, wasted, returned.' },
      ],
    },
    {
      key: 'labour',
      title: 'Headcount',
      icon: Users,
      match: (p) => /\/labour$/.test(p),
      steps: [
        tapNav('labour', 'Headcount', 'labour', 'Tap Headcount.'),
        { target: 'labour-today', route: page('labour'), title: 'Workers on site', body: 'Today’s total for the site, then each contractor and team.' },
        {
          target: 'labour-engineers', route: page('labour'), title: 'By engineer',
          body: 'Each engineer counts at the gate. Tap a row to see that count. Contractor bills use these numbers.',
          was: 'Labour report collected on calls',
        },
      ],
    },
    {
      key: 'plan',
      title: 'Engineers’ plans',
      icon: CalendarDays,
      match: (p) => /\/plan$/.test(p),
      steps: [
        tapNav('plan', 'Week plan', 'plan', 'Tap Week plan.'),
        {
          target: 'plan-engineers', route: page('plan'), title: 'All engineers, one table',
          body: 'Each engineer’s Monday targets, and how many QC approved. A line turns green only after QC approves. Tap a row to see the list.',
          was: 'Reading each engineer’s WhatsApp post',
        },
      ],
    },
    {
      key: 'po',
      title: 'Make PO',
      icon: ShoppingCart,
      match: (p, s) => /\/stores$/.test(p) && /view=(indents|orders)/.test(s),
      steps: [
        { target: 'pm-make-po', route: () => '/home', optional: true, title: 'Indent from the store', body: 'The store keeper is short of material. Tap Make PO.' },
        {
          target: 'sheet', route: () => '/home', scene: 'make-po', side: 'left', title: 'Make the PO',
          body: 'Pick the supplier, rate and delivery date. A rate above the BOQ shows in orange. Head office approves it.',
          was: 'Indent mailed, PO made at head office',
        },
        { target: 'store-indents', route: page('stores?view=indents'), title: 'All indents', body: 'Every indent from the store. Make PO or turn it down.' },
        { target: 'store-orders', route: page('stores?view=orders'), title: 'Track orders', body: 'Every PO with its status and date. Download any PO as PDF.' },
      ],
    },
    {
      key: 'quality',
      title: 'QC and NCRs',
      icon: ClipboardCheck,
      match: (p) => /\/quality$/.test(p),
      steps: [
        tapNav('quality', 'Inspections', 'quality', 'Tap Inspections.'),
        {
          target: 'quality-tabs', route: page('quality'), title: 'QC on the whole site',
          body: <Points items={[['Waiting for QC', 'is QC keeping up?'], ['Rework', 'sent back to engineers'], ['NCRs', 'major faults, your decision'], ['Approved', 'passed this week']]} />,
        },
        { target: 'insp-faults', route: page('quality?tab=ncr'), scene: 'ncr', side: 'left', optional: true, title: 'An NCR', body: 'A major fault. Agree the fix with the engineer and QC. It closes only when QC says the fix holds.' },
      ],
    },
    {
      key: 'progress',
      title: 'Progress',
      icon: ChartNoAxesColumn,
      match: (p) => /\/progress$/.test(p),
      steps: [
        tapNav('progress', 'Progress', 'progress', 'Tap Progress.'),
        { target: 'progress-glance', route: page('progress'), title: 'Site at a glance', body: 'How many villas are done, going on, with QC and in rework.' },
        { target: 'progress-grid', route: page('progress'), title: 'Villa by stage', body: 'Each row is a villa, each box a stage. See where work is stuck.' },
      ],
    },
    {
      key: 'usage',
      title: 'Material use',
      icon: PackageSearch,
      match: (p) => /\/usage$/.test(p),
      steps: [
        tapNav('usage', 'Material use', 'usage', 'Tap Material use.'),
        { target: 'usage-engineers', route: page('usage'), title: 'Pick an engineer', body: 'See all villas, or only one engineer’s villas.' },
        { target: 'usage-split', route: page('usage'), title: 'Where it went', body: 'Used, rework, wasted, returned and moved. Wastage over the allowance is listed below.' },
      ],
    },
    {
      key: 'report',
      title: 'Weekly report',
      icon: FileText,
      match: () => false,
      steps: [
        { target: 'pm-report', route: () => '/home', title: 'Weekly report', body: 'Tap Weekly report.' },
        {
          target: 'sheet', route: () => '/home', scene: 'pm-report', side: 'left', title: 'Report is ready',
          body: 'Summary, key numbers and what changed since last week. Share it as it is.',
          was: 'Report made in Excel every week',
        },
      ],
    },
    {
      key: 'work',
      title: 'Work list and chat',
      icon: ListChecks,
      match: (p) => p.startsWith('/work') || p.startsWith('/chat'),
      steps: [
        tapPage('work', 'Work', '/work', 'Tap Work. Everything given to you is here.'),
        { target: 'work-tabs', route: () => '/work', title: 'Your work list', body: 'Mine: given to you. Waiting on others: you gave it. Done: finished.' },
        chatStep,
        helpStep,
      ],
    },
  ],
  takeaways: [
    'Open Home first. Only what needs you is there.',
    'Monday: check every engineer’s plan.',
    'Indent from the store? Make the PO. Head office approves.',
    'Watch QC, NCRs and material use by engineer.',
    'Friday: share the weekly report.',
  ],
}
