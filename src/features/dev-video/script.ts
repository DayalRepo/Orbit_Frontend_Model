import type { SceneKey } from '@/features/tour/types'
import type { PersonaId } from '@/types'

export type SlideKey =
  | 'title' | 'replace' | 'now' | 'stack' | 'target' | 'roles' | 'access' | 'model-build' | 'machine'
  | 'model-store' | 'rules' | 'trail' | 'phases' | 'swap' | 'design' | 'files' | 'end'

/** The real app in a frame, signed in as one persona */
export interface AppShot {
  persona: PersonaId
  device?: 'desktop' | 'phone'
  /** `{site}` is the persona's project, e.g. `{site}/quality` */
  route: string
  scenes?: SceneKey[]
  /** `data-tour` anchor to point at */
  target?: string
  /** Show a tap on the target */
  tap?: boolean
}

export interface Step {
  chapter: number
  title: string
  body: string
  /** What this means for the server */
  backend?: string[]
  /** Files to read */
  files?: string[]
  slide?: SlideKey
  /** For slides built up over several steps: how much is showing */
  reveal?: number
  app?: AppShot
}

export const CHAPTERS = [
  'Introduction',
  'How it runs today',
  'Roles and access',
  'The site loop: villas, stages, QC',
  'Week plan and headcount',
  'Store and purchasing',
  'Overviews, reports and AI',
  'Activity, notifications, chat, files',
  'What you will build',
  'Wrap-up',
]

const SITE = '{site}'

export const STEPS: Step[] = [
  /* ── 0 Introduction ── */
  {
    chapter: 0, slide: 'title',
    title: 'Orbit: backend handover',
    body: 'Orbit runs a construction site from one app. The front end is done and fully clickable. This video shows what we built, why it works the way it does, and what the server has to do to make it real.',
  },
  {
    chapter: 0, slide: 'replace',
    title: 'What it replaces',
    body: 'Our client builds villas and towers around Hyderabad. Today a site runs on WhatsApp groups, a tool called RealX, paper and Excel. Targets, inspections, QC reports, material and labour all sit in different places, so nobody sees the whole site.',
  },
  {
    chapter: 0, app: { persona: 'executive', route: '/home', target: 'exec-summary' },
    title: 'This is the real app',
    body: 'Every frame like this one is the actual Orbit interface, running live on its demo data. This is the executive’s Home: a morning summary across every project.',
    backend: ['The summary is written by template code from the records today. In production an LLM can write it from the same records.'],
  },

  /* ── 1 How it runs today ── */
  {
    chapter: 1, slide: 'now', reveal: 1,
    title: 'There is no server yet',
    body: 'The whole app runs in the browser. One Zustand store holds a single object, db, with every record in it. It is saved to localStorage, so the demo survives a refresh. On first load a seed builds realistic data for seven projects.',
    backend: ['No auth, no API, not one fetch call.', 'The persona switcher in the account menu stands in for login.'],
    files: ['src/store/useOrbitStore.ts', 'src/data/seed.ts'],
  },
  {
    chapter: 1, slide: 'now', reveal: 2,
    title: 'Every change is a plain function',
    body: 'Screens never edit records directly. They call actions like requestInspection(db, actor, input). Each one checks its rules, changes records, writes an activity line and sends notifications. These functions are your spec.',
    backend: ['Port each action to one endpoint. Keep the checks, keep the side effects.'],
    files: ['src/store/build.ts', 'src/store/stores.ts', 'src/store/flow.ts'],
  },
  {
    chapter: 1, slide: 'stack',
    title: 'The stack',
    body: 'React 19 and TypeScript, built with Vite. Tailwind 4 for styling, React Router 7 for pages, Zustand with Immer for state, three.js for the 3D site model. No backend libraries and no tests yet.',
    backend: ['Use any server stack you like. src/types/index.ts is the contract between us.'],
  },
  {
    chapter: 1, slide: 'target',
    title: 'What it needs to become',
    body: 'Keep the screens and swap the store’s insides for API calls. Behind the API: Postgres for records, object storage for photos and drawings, a job queue, realtime for chat and notifications, and an LLM for summaries and Ask Orbit.',
  },

  /* ── 2 Roles and access ── */
  {
    chapter: 2, slide: 'roles',
    title: 'One project, five roles',
    body: 'The executive sees every project. Everyone else works on exactly one. Site engineers, QC and the store keeper are posted to one site and never switch, so their app opens straight into it.',
    backend: ['A user belongs to projects (User.projectIds). Site engineers also own units (Unit.engineerId).'],
  },
  {
    chapter: 2, app: { persona: 'project_manager', route: '/home', target: 'pm-needs' },
    title: 'Project manager',
    body: 'The PM runs the site through other people. Home shows only what needs them: NCRs to decide, indents to turn into POs, engineers with no plan this week.',
  },
  {
    chapter: 2, app: { persona: 'site_engineer', device: 'phone', route: '/home', target: 'home-week' },
    title: 'Site engineer, on a phone',
    body: 'Site engineers live on their phones. Their tabs are their site: week plan, villas, store. There is no project list, because they only ever have one.',
    backend: ['Phones on site lose signal. Plan an offline queue with safe retries; the app already shows a “No internet” banner.'],
  },
  {
    chapter: 2, app: { persona: 'qc', route: '/home', target: 'qc-waiting' },
    title: 'QC engineer',
    body: 'QC sees the inspections waiting for them. Checks before work starts come first, then oldest first.',
  },
  {
    chapter: 2, app: { persona: 'stores', route: '/home', target: 'store-to-issue' },
    title: 'Store keeper',
    body: 'The store sees requests to issue, what will run out at last week’s rate of use, and what is on the way.',
  },
  {
    chapter: 2, slide: 'access',
    title: 'Access is only cosmetic today',
    body: 'permissions.ts says what each role may do. scope.ts decides what each role may see, and strips money fields for anyone without finance access. Both run in the browser, so anyone can get around them.',
    backend: ['Move both to the server. Never send budgets, rates or PO totals to a role that cannot see money.', 'Take the actor from the session, never from the request.'],
    files: ['src/utils/permissions.ts', 'src/utils/scope.ts'],
  },

  /* ── 3 The site loop ── */
  {
    chapter: 3, slide: 'model-build',
    title: 'Units walk through stages',
    body: 'A project has zones (a road of villas, or a tower) and units (a villa, or one floor of a tower). Every unit walks the same sequence of stages. Each stage has a QC checklist, and some must be checked before work starts.',
    backend: ['Unit.doneThrough counts stages approved in a row. Stages with no UnitStage row are worked out from it, so 400 villas × 30 stages needs no rows on day one.'],
    files: ['src/types/index.ts', 'src/features/build/model.ts'],
  },
  {
    chapter: 3, app: { persona: 'site_engineer', route: `${SITE}/units`, target: 'units-map' },
    title: 'My villas',
    body: 'The site engineer’s villas on the site plan, each coloured by the stage it is at.',
  },
  {
    chapter: 3, app: { persona: 'site_engineer', route: `${SITE}/units`, scenes: ['unit'], target: 'unit-head' },
    title: 'One villa, every stage',
    body: 'Each bar is a stage. Green means QC approved it. The buttons below change with the state of the current stage.',
  },
  {
    chapter: 3, app: { persona: 'site_engineer', route: `${SITE}/units`, scenes: ['unit'], target: 'unit-ask-qc', tap: true },
    title: 'Raise an RFI',
    body: 'On this site, RFI means Request for Inspection, not request for information. The engineer adds photos and a note, and QC gets it straight away.',
    backend: [
      'requestInspection(): creates RFI-####, gives it to the QC with the fewest open checks, copies the stage checklist, notifies QC.',
      'Naming trap: db.rfis is the older table for consultant questions. Site RFIs live in db.inspections.',
    ],
  },
  {
    chapter: 3, slide: 'machine',
    title: 'Stage states',
    body: 'A stage can be waiting, with survey, checked before start, in progress, with QC, in rework or approved. Only QC approval moves a unit forward, and that approval is what lets the work be billed.',
    backend: ['Approve only when every check is OK or N/A and every fault is closed (canApprove).', 'Run each move in one transaction, with the state check inside it.'],
  },
  {
    chapter: 3, app: { persona: 'qc', route: `${SITE}/quality`, scenes: ['qc-inspection'], target: 'insp-checks' },
    title: 'QC does the check',
    body: 'QC opens the RFI, sees the site’s photos and ticks the stage checklist: OK, Not OK or N/A. Every villa gets the same checklist at the same stage.',
  },
  {
    chapter: 3, app: { persona: 'qc', route: `${SITE}/quality`, scenes: ['qc-inspection', 'photo'], target: 'photo-markup', tap: true },
    title: 'Marks on the photo',
    body: 'QC draws pins, arrows and circles, with a comment on each. Marks are stored as fractions of the photo’s width and height, so they line up at any size.',
    backend: ['Photos are small JPEG data-URIs inside records today. You need uploads to object storage, thumbnails and signed URLs.'],
  },
  {
    chapter: 3, app: { persona: 'qc', route: `${SITE}/quality`, scenes: ['qc-inspection', 'add-fault'], target: 'insp-fault-form' },
    title: 'Faults and NCRs',
    body: 'A minor fault gets two days to fix. A major fault gets a week and becomes an NCR that the PM sees. The engineer fixes it, marks it fixed with a photo, and asks QC again.',
    backend: ['Fix-by date comes from severity (fixByFor). NCRs have their own series: NCR-001.', 'A reinspection adds one to round and clears only the checks that failed.'],
  },
  {
    chapter: 3, app: { persona: 'site_engineer', route: `${SITE}/quality?tab=rework`, scenes: ['se-inspection'], target: 'insp-faults' },
    title: 'Rework, from the engineer’s side',
    body: 'The engineer sees each fault with QC’s marked photo and its fix date. Faults past their date turn orange on everyone’s Home.',
    backend: ['“Overdue” is worked out when screens draw. A daily job should flag it and notify.'],
  },

  /* ── 4 Week plan and headcount ── */
  {
    chapter: 4, app: { persona: 'site_engineer', route: `${SITE}/plan`, target: 'plan-list' },
    title: 'The Monday target list',
    body: 'Each engineer picks a stage, ticks villas and posts the week’s targets. A line turns green only when QC approves that villa at that stage, never by ticking it.',
    backend: ['One WeekPlan per engineer per week (weekOf is the Monday). A PlanLine is a unit and stage, or free text for roads.', 'Line state comes from inspections. Don’t store it.'],
  },
  {
    chapter: 4, app: { persona: 'site_engineer', route: `${SITE}/labour`, scenes: ['headcount'], target: 'sheet' },
    title: 'Morning headcount',
    body: 'At the gate each morning the engineer counts workers by contractor and team. Contractor bills are made from these numbers.',
    backend: ['One count per engineer per day. Saving again replaces it: upsert on project, engineer and date.'],
  },
  {
    chapter: 4, app: { persona: 'project_manager', route: `${SITE}/plan`, target: 'plan-engineers' },
    title: 'The PM’s view of the week',
    body: 'The PM sees every engineer’s targets against what QC approved, in one table.',
  },

  /* ── 5 Store and purchasing ── */
  {
    chapter: 5, slide: 'model-store',
    title: 'Material is held to the BOQ',
    body: 'The BOQ, the bill of quantities, sets how much of each material the project may use. Nothing can be ordered beyond it. Material moves through a chain of documents, each with its own code.',
    backend: ['stock = received − issued + returned. balance = BOQ − ordered − indented (itemStats).', 'BOQItem.carried holds the totals imported from RealX, so old and new history add up.'],
    files: ['src/store/stores.ts'],
  },
  {
    chapter: 5, app: { persona: 'site_engineer', route: `${SITE}/stores?view=stock`, scenes: ['se-request'], target: 'sheet' },
    title: 'The engineer asks the store',
    body: 'Every material request is tied to a villa and a stage, so we know where every bag went. The form shows that villa’s share of the BOQ.',
  },
  {
    chapter: 5, app: { persona: 'stores', route: '/home', scenes: ['issue'], target: 'sheet' },
    title: 'The store issues it',
    body: 'The store issues against the request and records who took it, usually the contractor. Contractor recovery is later worked out from these issue notes.',
    backend: ['issueAgainst(): never more than asked for, never more than in stock. Lock the row: two issues can race for the last bags.'],
  },
  {
    chapter: 5, app: { persona: 'project_manager', route: '/home', scenes: ['make-po'], target: 'sheet' },
    title: 'Indent, PO, approval',
    body: 'When stock runs short the store sends an indent to the PM. The PM makes the PO with supplier, rate and date. A rate above the BOQ shows orange. Head office approves it.',
    backend: ['Every store PO goes to the executive today (approverId is hard-coded). Build approval routing.', 'If a PO is turned down, its indents go back to pending.'],
  },
  {
    chapter: 5, app: { persona: 'stores', route: `${SITE}/stores?view=orders`, scenes: ['grn'], target: 'sheet' },
    title: 'Goods received',
    body: 'When the truck comes, the store records what came and what was accepted, with the challan number and vehicle. Engineers waiting for that material are told.',
    backend: ['Received can’t pass ordered minus already received. Accepted can’t pass received.'],
  },
  {
    chapter: 5, app: { persona: 'project_manager', route: `${SITE}/usage`, target: 'usage-split' },
    title: 'Where the material went',
    body: 'After QC approves, engineers record what went into the work, into rework, into waste, back to the store or to another villa. The PM sees it split by engineer.',
    files: ['src/store/flow.ts'],
  },
  {
    chapter: 5, app: { persona: 'stores', route: `${SITE}/stores?view=contractors`, target: 'store-contractors' },
    title: 'Contractor recovery',
    body: 'What each contractor was issued is compared with what their QC-approved work should have used, plus allowed wastage. The extra is charged back.',
    backend: ['reconcile() does the maths. A saved reconciliation is a frozen snapshot: draft, shared, agreed or disputed, then to billing.'],
  },
  {
    chapter: 5, slide: 'rules',
    title: 'Rules the server must own',
    body: 'Today every rule is checked in the browser. Before real people use Orbit, each one has to hold on the server, inside a transaction.',
  },

  /* ── 6 Overviews, reports and AI ── */
  {
    chapter: 6, app: { persona: 'executive', route: '/projects/p-meadows', target: 'project-model' },
    title: 'The project page',
    body: 'The executive’s view of one project: a 3D model of the site coloured by stage, and below it budget, spent, committed and likely cost.',
    backend: ['Money is typed in on Project.money today. In production it should add up from POs, bills and payments.'],
  },
  {
    chapter: 6, app: { persona: 'executive', route: '/insights', target: 'insights-body' },
    title: 'Insights',
    body: 'Every number here opens the records behind it. Counts show recorded work; they are never a score for a person.',
    backend: ['Worked out in the browser from the records in view (src/utils/insights.ts). Fine at first; move it server-side as data grows.'],
  },
  {
    chapter: 6, app: { persona: 'project_manager', route: '/home', scenes: ['pm-report'], target: 'sheet' },
    title: 'The weekly report',
    body: 'One tap gives the PM a report ready to share. It shows what changed since the last one by comparing with the numbers saved when that one went out.',
    backend: ['ReportSnapshot keeps the metrics at send time. A weekly job can make and send these.'],
  },
  {
    chapter: 6, app: { persona: 'executive', route: '/ask' },
    title: 'Ask Orbit',
    body: 'People ask in plain words and get an answer with the records it came from. Today it matches keywords. There is no model behind it.',
    backend: ['Connect an LLM with retrieval over the person’s scoped records. Keep the answer shape: text, items, sources as record refs, suggested actions.'],
    files: ['src/utils/mock-ai.ts', 'src/utils/mock-ai-villa.ts'],
  },

  /* ── 7 Activity, notifications, chat, files ── */
  {
    chapter: 7, app: { persona: 'project_manager', route: '/chat' },
    title: 'Chat',
    body: 'Chat replaces the WhatsApp groups. Messages can link to records, and a message can be turned into a task or a problem.',
    backend: ['Needs realtime delivery, read state (readBy), attachments and push notifications.'],
  },
  {
    chapter: 7, slide: 'trail',
    title: 'Every action leaves a trail',
    body: 'Each action does three things: changes records, adds an activity line, and notifies the people involved. The bell, the Home cards and each record’s history are built on these.',
    backend: [
      'Send notifications on to push and SMS or WhatsApp. Site staff won’t keep a tab open.',
      'PDFs (PO, QC report, weekly report) are HTML on letterhead opened for printing. Render them on the server to share and archive.',
    ],
  },

  /* ── 8 What you will build ── */
  {
    chapter: 8, slide: 'phases',
    title: 'What to build, in order',
    body: 'Start with sign-in, users and the schema. Then the site loop, then the store, then the live and smart parts. Each phase can go to site on its own.',
  },
  {
    chapter: 8, slide: 'swap',
    title: 'How the front end plugs in',
    body: 'Components call store actions, never the database. Replace each action’s body with an API call and keep its signature. The data shapes stay the same, so the screens don’t change.',
  },
  {
    chapter: 8, slide: 'design',
    title: 'Design choices that touch you',
    body: 'A few product decisions shape the data. Each screen exists for one role’s job, every number links to its records, and the words match what people say on site.',
  },
  {
    chapter: 8, slide: 'files',
    title: 'Where to start reading',
    body: 'Start with the types, then the three store files. The tours in src/features/tour/roles describe each role’s week in plain words, and they match what the screens do.',
  },

  /* ── 9 Wrap-up ── */
  {
    chapter: 9, slide: 'end',
    title: 'Next: the docs pack',
    body: 'Next we hand over detailed written docs, made to paste into Claude or ChatGPT so you can ask them anything about Orbit. Thanks for watching.',
  },
]

/** How long a step stays up at normal speed: long enough to read it */
export function stepMs(s: Step) {
  const words = [s.title, s.body, ...(s.backend ?? [])].join(' ').split(/\s+/).length
  return Math.min(19000, Math.max(6500, 2200 + words * 290))
}
