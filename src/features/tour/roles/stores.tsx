import { ArrowDownToLine, ArrowUpFromLine, HardHat, House, MessageSquare, Package, RotateCcw, Stamp, Truck, Warehouse } from 'lucide-react'
import type { Tour, TourStep } from '../types'
import { chatStep, helpStep } from './shared'

const store = (view: string) => (c: { base: string }) => `${c.base}/stores?view=${view}`

/** A store view from the sidebar's "In the store" list. On a phone the tour opens it. */
function tapView(view: string, label: string, text: string): TourStep {
  return {
    target: `nav-store-${view}`,
    route: store(view),
    side: 'right',
    tap: { label: `Tap ${label}`, done: (p, c) => p === `${c.base}/stores?view=${view}` },
    title: `Open ${label}`,
    body: text,
    // The phone has no side menu: the same list is a tab on top of the Store page
    phone: { target: 'store-tabs', tap: undefined, title: label, body: `${text} On the phone, tap ${label} on top of the Store page.` },
  }
}

/** Store keeper: issue to site, indent when short, receive trucks, take back leftovers */
export const storesTour: Tour = {
  title: 'Your store in Orbit',
  minutes: 4,
  intro: (c) => {
    const open = c.db.storeRequests.filter((r) => r.projectId === c.projectId && (r.status === 'open' || r.status === 'part_issued')).length
    const site = c.db.projects.find((p) => p.id === c.projectId)?.shortName
    return `Hi ${c.user.name.split(' ')[0]}. You run the ${site} store. ${open} requests are waiting to be issued. This shows how material moves in Orbit, from truck to villa and back.`
  },
  flow: [
    {
      when: 'Every day',
      nodes: [
        { icon: House, title: 'Open Home', sub: 'What to issue today', go: ['home'] },
        { icon: ArrowUpFromLine, title: 'Issue material', sub: 'To engineer and contractor', go: ['issue'] },
      ],
    },
    {
      when: 'Stock running short',
      nodes: [
        { icon: Stamp, title: 'Indent to PM', sub: 'Quantity, date, reason', tone: 'warn', go: ['indent'] },
        { icon: Package, title: 'PM makes PO', sub: 'Head office approves', go: ['indent', 'store-indents'] },
        { icon: ArrowDownToLine, title: 'Goods received', sub: 'Challan, vehicle, accepted', tone: 'ok', go: ['grn'] },
      ],
    },
    {
      when: 'After work is done',
      nodes: [
        { icon: RotateCcw, title: 'Take back leftovers', sub: 'Engineers send back', go: ['returns'] },
        { icon: HardHat, title: 'Contractor recovery', sub: 'Extra use charged back', go: ['returns', 'store-contractors'] },
      ],
    },
    {
      when: 'Any time',
      loose: true,
      nodes: [
        { icon: Warehouse, title: 'Stock', sub: 'Against the BOQ', go: ['home', 'store-left'] },
        { icon: MessageSquare, title: 'Chat', sub: 'Engineers and PM', go: ['more'] },
      ],
    },
  ],
  chapters: [
    {
      key: 'home',
      title: 'Home',
      icon: House,
      match: (p, s) => p.startsWith('/home') || (/\/stores$/.test(p) && (!s || /view=stock/.test(s))),
      steps: [
        { target: 'nav-home', route: () => '/home', side: 'right', title: 'Home = store today', body: 'Open Home every morning. It shows what to issue and what is running out.' },
        { target: 'store-glance', route: () => '/home', title: 'Store in one line', body: 'Runs out this week, orders coming, indents with PM. Tap a number to open it.' },
        {
          target: 'store-to-issue', route: () => '/home', title: 'To issue',
          body: 'Requests from engineers, oldest on top. Each shows villa, stage and quantity.',
          was: 'Requisition slips in RealX',
        },
        { target: 'store-returns', route: () => '/home', optional: true, title: 'Coming back', body: 'Leftover material engineers are sending back. Count it and take it in.' },
        { target: 'store-left', route: () => '/home', title: 'What is left', body: 'How many days each material lasts at last week’s speed. Orange means it runs out soon.' },
        { target: 'store-coming', route: () => '/home', title: 'Coming in', body: 'Orders on the way, with the date they should come.' },
      ],
    },
    {
      key: 'issue',
      title: 'Issue material',
      icon: ArrowUpFromLine,
      match: (p, s) => /\/stores$/.test(p) && /view=(requests|issues)/.test(s),
      steps: [
        { target: 'req-issue', route: () => '/home', optional: true, title: 'Tap Issue', body: 'Pick a request. Tap Issue.' },
        {
          target: 'sheet', route: () => '/home', scene: 'issue', side: 'left', title: 'Give material',
          body: 'Check the quantity. Pick who takes it, usually the contractor. Tap Issue. Stock goes down at once.',
          was: 'Issue note on paper, then RealX',
        },
        { ...tapView('requests', 'Requests', 'All requests, waiting and done.'), route: store('requests') },
        { target: 'nav-store-issues', route: store('issues'), side: 'right', optional: true, title: 'Issued', body: 'Every issue note, with villa and contractor. Nothing is lost.', phone: { target: 'store-tabs', body: 'Tap Issued on top to see every issue note.' } },
      ],
    },
    {
      key: 'indent',
      title: 'Indent when short',
      icon: Stamp,
      match: (p, s) => /\/stores$/.test(p) && /view=indents/.test(s),
      steps: [
        { target: 'stock-indent', route: () => '/home', optional: true, title: 'Running short?', body: 'Tap Indent next to the material.' },
        {
          target: 'sheet', route: () => '/home', scene: 'indent', side: 'left', title: 'Indent to PM',
          body: 'Material, quantity, needed by and why. The PM makes the PO. Head office approves it. You cannot go over the BOQ.',
          was: 'Indent mailed to head office',
        },
        tapView('indents', 'Indents', 'Every indent you made.'),
        { target: 'store-indents', route: store('indents'), title: 'Track your indents', body: 'See which indent became a PO, and which one is still with the PM.' },
      ],
    },
    {
      key: 'grn',
      title: 'Goods received',
      icon: Truck,
      match: (p, s) => /\/stores$/.test(p) && /view=(orders|receipts)/.test(s),
      steps: [
        tapView('orders', 'Orders', 'All orders coming to the site.'),
        { target: 'po-grn', route: store('orders'), optional: true, title: 'Truck came?', body: 'Find the order. Tap Goods received.' },
        {
          target: 'sheet', route: store('orders'), scene: 'grn', side: 'left', title: 'Goods received',
          body: 'Write how much came and how much you accepted. Bad material? Accept less, the rest goes back. Add challan number and vehicle.',
          was: 'GRN in RealX',
        },
        { ...tapView('receipts', 'Receipts', 'Every truck you received, with challan number.'), route: store('receipts') },
      ],
    },
    {
      key: 'returns',
      title: 'Leftovers and recovery',
      icon: RotateCcw,
      match: (p, s) => /\/stores$/.test(p) && /view=(returns|contractors)/.test(s),
      steps: [
        {
          target: 'store-returns-list', route: store('returns'), title: 'Leftovers from site',
          body: 'After QC approves, engineers send back what was not used. Count it. Tap Take back. Stock is corrected.',
        },
        tapView('contractors', 'Contractors', 'Material given to each contractor.'),
        {
          target: 'store-contractors', route: store('contractors'), title: 'Contractor recovery',
          body: 'What each contractor took, against what the work needs as per BOQ. Extra is charged back.',
          was: 'Reconciliation in Excel at month end',
        },
      ],
    },
    {
      key: 'more',
      title: 'Chat and help',
      icon: MessageSquare,
      match: (p) => p.startsWith('/chat'),
      steps: [chatStep, helpStep],
    },
  ],
  takeaways: [
    'Open Home first. See what to issue today.',
    'Request came? Tap Issue. Pick the contractor.',
    'Running short? Make an indent. PM makes the PO.',
    'Truck came? Tap Goods received. Write the challan.',
    'Leftovers back? Count them and tap Take back.',
  ],
}
