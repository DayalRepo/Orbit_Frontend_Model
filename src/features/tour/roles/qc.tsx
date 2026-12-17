import { CircleCheck, ClipboardList, FileDown, Folder, House, Houses, ListChecks, MessageSquare, PenLine, RotateCcw, ShieldAlert } from 'lucide-react'
import type { Tour } from '../types'
import { Points, chatStep, helpStep, page, tapNav } from './shared'

/** QC engineer: checks before and after work, faults with marked photos, second looks */
export const qcTour: Tour = {
  title: 'Your QC work in Orbit',
  minutes: 4,
  intro: (c) => {
    const waiting = c.db.inspections.filter((i) => i.projectId === c.projectId && i.inspectorId === c.user.id && i.status === 'requested').length
    const site = c.db.projects.find((p) => p.id === c.projectId)?.shortName
    return `Hi ${c.user.name.split(' ')[0]}. You check work at ${site}. ${waiting} RFIs are waiting for you today. This shows how a check runs in Orbit, from RFI to approval.`
  },
  flow: [
    { when: 'Every morning', nodes: [{ icon: House, title: 'Open Home', sub: 'RFIs waiting for you', go: ['home'] }] },
    {
      when: 'Site raises RFI',
      nodes: [
        { icon: ClipboardList, title: 'Open the RFI', sub: 'Photos and note from site', go: ['check', 'sheet'] },
        { icon: ListChecks, title: 'Tick the checklist', sub: 'OK or Not OK', go: ['check', 'insp-checks'] },
        {
          icon: CircleCheck, title: 'All OK? Approve', sub: 'Villa goes to next stage', tone: 'ok', go: ['check', 'insp-approve'],
          below: { down: 'fault found', node: { icon: PenLine, title: 'Write fault, send back', sub: 'Photo, marks, fix date', tone: 'bad', go: ['check', 'insp-fault-form'] } },
        },
      ],
    },
    {
      when: 'Site fixes it',
      nodes: [
        { icon: RotateCcw, title: 'Check the fix', sub: 'Fix holds or not fixed', tone: 'warn', go: ['recheck'] },
        { icon: CircleCheck, title: 'Approve', sub: 'Plan line turns green', tone: 'ok', go: ['recheck', 'insp-approve'] },
      ],
    },
    {
      when: 'Any time',
      loose: true,
      nodes: [
        { icon: FileDown, title: 'PDF report', sub: 'On letterhead', go: ['check', 'insp-report'] },
        { icon: Houses, title: 'Villas', sub: 'Stage of every villa', go: ['units'] },
        { icon: Folder, title: 'Drawings', sub: 'Check against latest', go: ['more'] },
        { icon: MessageSquare, title: 'Chat', sub: 'Site, store and PM', go: ['more', 'nav-chat'] },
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
        { target: 'nav-home', route: () => '/home', side: 'right', title: 'Home = RFIs for you', body: 'Open Home every morning. It shows the RFIs waiting for you.' },
        {
          target: 'qc-waiting', route: () => '/home', title: 'Waiting for you',
          body: 'Every RFI from site comes here. Checks before start are on top. Then oldest first.',
          was: 'RFI messages in the QC WhatsApp group',
        },
        { target: 'qc-late', route: () => '/home', title: 'Rework past the date', body: 'Site did not fix these in time. Follow up with the engineer.' },
        { target: 'qc-counts', route: () => '/home', title: 'Sent back and NCRs', body: 'How many are with site for fixing. How many NCRs are open.' },
      ],
    },
    {
      key: 'check',
      title: 'Do a check',
      icon: ClipboardList,
      match: (p) => /\/quality$/.test(p),
      steps: [
        tapNav('quality', 'Inspections', 'quality', 'Tap Inspections. Every RFI on the site is here.'),
        {
          target: 'quality-tabs', route: page('quality'), title: 'Four lists',
          body: <Points items={[['Waiting for QC', 'to check'], ['Rework', 'sent back to site'], ['NCRs', 'major faults'], ['Approved', 'passed this week']]} />,
        },
        { target: 'quality-mine', route: page('quality'), title: 'Only mine', body: 'Keep this ticked to see only RFIs given to you.' },
        { target: 'sheet', route: page('quality'), scene: 'qc-inspection', side: 'left', title: 'One RFI', body: 'Tap any row and the RFI opens. Villa, stage and who asked are on top.' },
        { target: 'insp-request', route: page('quality'), scene: 'qc-inspection', side: 'left', optional: true, title: 'Site’s photos and note', body: 'What the engineer sent with the RFI. Tap a photo to see it big.' },
        {
          target: 'photo-markup', route: page('quality'), scene: ['qc-inspection', 'photo'], optional: true, title: 'Mark on the photo',
          body: 'Tap Mark up. Put pins, arrows and circles. Write a comment on each mark. Marks print on the report.',
          was: 'Photo marked by hand, pasted in a Word file',
        },
        {
          target: 'insp-checks', route: page('quality'), scene: 'qc-inspection', side: 'left', title: 'Checklist',
          body: 'Tap OK or Not OK for each point. Same checklist for every villa at this stage.',
          was: 'Paper checklist',
        },
        { target: 'insp-add-fault', route: page('quality'), scene: 'qc-inspection', side: 'left', title: 'Found a fault?', body: 'Tap Add fault.' },
        {
          target: 'insp-fault-form', route: page('quality'), scene: ['qc-inspection', 'add-fault'], side: 'left', title: 'Write the fault',
          body: <Points items={[['Fault', 'what is wrong, in short'], ['Minor', 'site fixes in 2 days'], ['Major', 'becomes an NCR, PM sees it'], ['Photo', 'add one, then mark it']]} />,
        },
        { target: 'insp-send-back', route: page('quality'), scene: 'qc-inspection', side: 'top', title: 'Send back', body: 'Faults written? Tap Send back. The engineer gets the list with fix dates.' },
        { target: 'insp-approve', route: page('quality'), scene: 'qc-inspection', side: 'top', title: 'Approve', body: 'Everything OK? Tap Approve. The villa moves to the next stage. For a check before start, it says Clear to start.' },
        {
          target: 'insp-report', route: page('quality'), scene: 'qc-inspection', side: 'top', title: 'PDF report',
          body: 'Need a report? Tap Report. Faults, photos and marks come on the letterhead.',
          was: 'Word letterhead made by hand, then PDF',
        },
      ],
    },
    {
      key: 'recheck',
      title: 'Check the fix',
      icon: RotateCcw,
      match: () => false,
      steps: [
        {
          target: 'insp-verify', route: page('quality'), scene: 'qc-recheck', side: 'left', optional: true, title: 'Site fixed it',
          body: 'The engineer marked it fixed, with a photo. Go and see. Then tap Fix holds or Not fixed.',
        },
        { target: 'insp-approve', route: page('quality'), scene: 'qc-recheck', side: 'top', title: 'Then approve', body: 'When every fix holds, tap Approve. The engineer’s plan line turns green.' },
        {
          target: 'quality-tabs', route: page('quality?tab=ncr'), title: 'NCRs',
          body: 'Major faults stay in NCRs until you close them. The PM sees every open NCR.',
        },
      ],
    },
    {
      key: 'units',
      title: 'Villas',
      icon: Houses,
      match: (p) => /\/units(\/|$)/.test(p),
      steps: [
        tapNav('units', 'Villas', 'units', 'Tap Villas.'),
        { target: 'units-map', route: page('units'), optional: true, side: 'left', title: 'Whole site', body: 'Every villa with its stage colour. Tap a villa to see all its checks.' },
        { target: 'units-tools', route: page('units'), title: 'Find a villa', body: 'Type the villa number. Or switch to List.' },
      ],
    },
    {
      key: 'more',
      title: 'Drawings and chat',
      icon: ShieldAlert,
      match: (p) => /\/documents$/.test(p) || p.startsWith('/chat'),
      steps: [
        { target: 'nav-documents', side: 'right', title: 'Drawings', body: 'Check work against the latest drawing. Latest one is on top.' },
        chatStep,
        helpStep,
      ],
    },
  ],
  takeaways: [
    'Open Home first. RFIs waiting for you are there.',
    'Open the RFI. Tick the checklist.',
    'Fault? Write it, add a photo, mark it, send back.',
    'All OK? Approve. The villa moves to the next stage.',
    'Site fixed it? Check the fix, then approve.',
  ],
}
