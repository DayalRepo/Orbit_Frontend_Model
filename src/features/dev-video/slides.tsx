import type { CSSProperties, ReactNode } from 'react'
import {
  ArrowRight, Bell, Box as BoxIcon, Check, ClipboardCheck, Cloud, Code2, Database, FileText, HardDrive, History, KeyRound, Link2,
  ListChecks, Lock, MessageSquare, Package, Phone, Radio, ScanLine, Shield, Sparkles, Timer, Truck, Users, Warehouse,
} from 'lucide-react'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { cn } from '@/utils/format'
import type { SlideKey } from './script'

/* Every slide draws on a 1100 × 740 canvas. Parts arrive one after another. */

export const SLIDE_W = 1100
export const SLIDE_H = 740

const d = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` })

type Tone = 'plain' | 'tint' | 'ok' | 'warn' | 'bad' | 'ai'
const TONE: Record<Tone, string> = {
  plain: 'bg-surface shadow-card',
  tint: 'bg-tint-soft shadow-[0_0_0_1px_var(--color-tint-line)]',
  ok: 'bg-ok-soft shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-ok)_35%,transparent)]',
  warn: 'bg-warn-soft shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-warn)_35%,transparent)]',
  bad: 'bg-bad-soft shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-bad)_35%,transparent)]',
  ai: 'bg-ai-soft shadow-[0_0_0_1px_var(--color-ai-line)]',
}

function Node({ x, y, w, h, title, sub, lines, tone = 'plain', delay = 0, icon, code }: {
  x: number; y: number; w: number; h?: number; title: ReactNode; sub?: ReactNode; lines?: ReactNode[]; tone?: Tone; delay?: number; icon?: ReactNode; code?: string
}) {
  return (
    <div className={cn('dv-in absolute rounded-[12px] px-4 py-3', TONE[tone])} style={{ left: x, top: y, width: w, height: h, ...d(delay) }}>
      <div className="flex items-center gap-2">
        {icon && <span className="text-ink-2">{icon}</span>}
        <span className="text-[17px] font-semibold tracking-[-0.01em]">{title}</span>
        {code && <span className="ml-auto rounded-full bg-subtle px-2 py-0.5 font-mono text-[11px] text-ink-2">{code}</span>}
      </div>
      {sub && <div className="mt-0.5 text-[13px] leading-[18px] text-ink-2">{sub}</div>}
      {lines && (
        <div className="mt-2 space-y-0.5 font-mono text-[12px] leading-[17px] text-ink-2">
          {lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      )}
    </div>
  )
}

/** Lines between nodes, drawn in as the slide builds */
function Wires({ paths }: { paths: { d: string; delay?: number; dashed?: boolean; label?: { x: number; y: number; text: string } }[] }) {
  return (
    <svg className="pointer-events-none absolute inset-0" width={SLIDE_W} height={SLIDE_H} viewBox={`0 0 ${SLIDE_W} ${SLIDE_H}`}>
      <defs>
        <marker id="dv-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="var(--color-ink-3)" />
        </marker>
      </defs>
      {paths.map((p, i) => (
        <g key={i}>
          <path
            d={p.d} pathLength={1} fill="none" stroke="var(--color-ink-3)" strokeWidth={1.6} markerEnd="url(#dv-arrow)"
            className={p.dashed ? 'dv-draw-dash' : 'dv-draw'} style={d(p.delay ?? 0)}
          />
          {p.label && (
            <text x={p.label.x} y={p.label.y} textAnchor="middle" className="dv-in fill-[var(--color-ink-2)] text-[12px] font-medium" style={d((p.delay ?? 0) + 200)}>
              {p.label.text}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

function Heading({ kicker, children }: { kicker?: string; children: ReactNode }) {
  return (
    <div className="dv-in absolute left-10 top-8">
      {kicker && <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3">{kicker}</div>}
      <div className="mt-1 text-[26px] font-semibold tracking-[-0.02em]">{children}</div>
    </div>
  )
}

function Mono({ children }: { children: ReactNode }) {
  return <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[0.86em] text-ink">{children}</code>
}

/* ── Slides ── */

function Title() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
      <svg className="dv-spin pointer-events-none absolute" width="620" height="620" viewBox="0 0 620 620" aria-hidden>
        <ellipse cx="310" cy="310" rx="300" ry="120" fill="none" stroke="var(--color-line-strong)" strokeDasharray="2 8" />
        <ellipse cx="310" cy="310" rx="300" ry="120" fill="none" stroke="var(--color-line)" transform="rotate(60 310 310)" />
        <ellipse cx="310" cy="310" rx="300" ry="120" fill="none" stroke="var(--color-line)" transform="rotate(120 310 310)" />
        <circle cx="610" cy="310" r="6" fill="var(--color-tint)" />
      </svg>
      <div className="dv-in" style={d(100)}><OrbitLogo size={84} /></div>
      <div className="dv-in mt-5 text-[64px] font-semibold leading-none tracking-[-0.04em]" style={d(250)}>Orbit</div>
      <div className="dv-in mt-3 text-[26px] text-ink-2" style={d(400)}>Backend handover</div>
      <div className="dv-in mt-10 flex gap-2" style={d(700)}>
        {['React prototype, about 27,000 lines of TypeScript', '5 roles', '7 demo projects; Palm Meadows runs the villa flow', 'No server yet'].map((t) => (
          <span key={t} className="rounded-full bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 shadow-card">{t}</span>
        ))}
      </div>
    </div>
  )
}

const REPLACE: [string, string, string][] = [
  ['WhatsApp group', 'Monday targets typed as free text', 'Week plan: villa + stage lines'],
  ['WhatsApp QC group', 'RFIs posted as messages', 'Inspections, with a checklist per stage'],
  ['Word, then PDF', 'QC photos marked by hand, pasted on letterhead', 'Photo markup and a PDF made for you'],
  ['RealX', 'Requisitions, issue notes, GRNs', 'Store, held to the BOQ'],
  ['Paper', 'Labour count at the gate', 'Headcount by contractor and team'],
  ['Excel', 'Material reconciliation, weekly reports', 'Material use, recovery, weekly report'],
]

function Replace() {
  return (
    <>
      <Heading kicker="Before and after">What Orbit replaces on site</Heading>
      <div className="absolute left-10 right-10 top-[120px] space-y-3">
        {REPLACE.map(([tool, what, now], i) => (
          <div key={tool} className="dv-in grid grid-cols-[1fr_40px_1fr] items-center gap-3" style={d(200 + i * 260)}>
            <div className="rounded-[12px] bg-surface px-4 py-3 shadow-card">
              <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-3">{tool}</div>
              <div className="text-[16px]">{what}</div>
            </div>
            <ArrowRight className="mx-auto text-ink-3" size={22} />
            <div className="rounded-[12px] bg-tint-soft px-4 py-3 shadow-[0_0_0_1px_var(--color-tint-line)]">
              <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-tint">Orbit</div>
              <div className="text-[16px]">{now}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function Now({ reveal = 1 }: { reveal?: number }) {
  return (
    <>
      <Heading kicker="Today">Everything runs in one browser tab</Heading>
      <div className="dv-in absolute left-10 top-[110px] h-[420px] w-[1020px] rounded-[16px] border border-dashed border-line-strong" style={d(100)}>
        <span className="absolute -top-3 left-4 bg-canvas px-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3">Browser</span>
      </div>
      <Node x={70} y={150} w={260} title="Screens" sub="React pages and sheets" lines={['src/features/*', 'src/components/*']} icon={<BoxIcon size={18} />} delay={250} />
      <Node x={420} y={150} w={280} title="useOrbit store" sub="Zustand + Immer. One object: db" lines={['db.units, db.inspections,', 'db.boq, db.storePOs, …', '40+ collections']} icon={<Database size={18} />} tone="tint" delay={450} />
      <Node x={790} y={150} w={220} title="localStorage" sub="key orbit-demo-v1" lines={['saved on every change']} icon={<HardDrive size={18} />} delay={650} />
      <Node x={420} y={380} w={280} title="Seed" sub="Seven projects of believable data, made on first load" lines={['src/data/seed.ts → createSeed()']} icon={<Sparkles size={18} />} delay={850} />
      <Node x={70} y={380} w={260} title="Scope" sub="Filters db by role and project, strips money" lines={['src/utils/scope.ts']} icon={<Shield size={18} />} delay={1000} />
      <Wires paths={[
        { d: 'M330 200 L420 200', delay: 600, label: { x: 375, y: 190, text: 'actions' } },
        { d: 'M700 200 L790 200', delay: 800, label: { x: 745, y: 190, text: 'persist' } },
        { d: 'M560 380 L560 290', delay: 1000 },
        { d: 'M420 420 L330 420', delay: 1150 },
        { d: 'M200 380 L200 290', delay: 1250, label: { x: 245, y: 340, text: 'what you may see' } },
      ]} />
      {reveal >= 2 ? (
        <div className="absolute left-10 top-[560px] grid w-[1020px] grid-cols-[1.15fr_1fr] gap-4">
          <div className="dv-in rounded-[12px] bg-inverse p-4 font-mono text-[14px] leading-[22px] text-on-inverse" style={d(100)}>
            <div className="text-on-inverse/60">// a screen raising an RFI</div>
            <div>buildAct((db, me) =&gt;</div>
            <div className="pl-4">requestInspection(db, me, {'{'}</div>
            <div className="pl-8">unitId, stageId, kind: 'after', photos,</div>
            <div className="pl-4">{'}'}))</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              [<Check size={16} key="i" />, 'Checks the rules'],
              [<Database size={16} key="i" />, 'Changes records'],
              [<History size={16} key="i" />, 'Adds an activity line'],
              [<Bell size={16} key="i" />, 'Notifies people'],
            ].map(([icon, text], i) => (
              <div key={i} className="dv-in flex items-center gap-2 rounded-[12px] bg-surface px-3 shadow-card" style={d(300 + i * 200)}>
                <span className="text-tint">{icon}</span><span className="text-[15px] font-medium">{text}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="dv-in absolute left-10 top-[570px] w-[1020px] rounded-[12px] bg-bad-soft px-5 py-4 text-[17px]" style={d(1400)}>
          <b>No server. No sign-in. No sharing between devices.</b> Each browser has its own copy of the data. The persona switcher stands in for login.
        </div>
      )}
    </>
  )
}

const STACK: [string, string, string][] = [
  ['React', '19', 'UI'],
  ['TypeScript', '7', 'Strict types; src/types is the contract'],
  ['Vite', '8', 'Dev server and build'],
  ['Tailwind CSS', '4', 'Styling; colour tokens in globals.css'],
  ['React Router', '7', 'Pages, lazy loaded'],
  ['Zustand + Immer', '5 / 11', 'One store, mutations on drafts'],
  ['zustand/persist', '', 'Saves the store to localStorage'],
  ['three.js', '0.187', '3D site model'],
  ['lucide-react', '', 'Icons'],
]

function Stack() {
  return (
    <>
      <Heading kicker="In package.json">The front-end stack</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-3 gap-3">
        {STACK.map(([name, v, what], i) => (
          <div key={name} className="dv-in rounded-[12px] bg-surface p-5 shadow-card" style={d(150 + i * 120)}>
            <div className="flex items-baseline gap-2">
              <span className="text-[20px] font-semibold tracking-[-0.01em]">{name}</span>
              {v && <span className="font-mono text-[13px] text-ink-3">{v}</span>}
            </div>
            <div className="mt-1 text-[15px] text-ink-2">{what}</div>
          </div>
        ))}
      </div>
      <div className="dv-in absolute bottom-10 left-10 right-10 rounded-[12px] bg-subtle px-5 py-4 text-[16px] text-ink-2" style={d(1400)}>
        <b className="text-ink">Not in the repo yet:</b> a server, a database, sign-in, file storage, tests, CI. That is the job.
      </div>
    </>
  )
}

function Target() {
  const right = [
    { t: 'Postgres', s: 'All records. Shapes from src/types', i: <Database size={18} /> },
    { t: 'Object storage', s: 'Photos, drawings, PDFs', i: <HardDrive size={18} /> },
    { t: 'Job queue', s: 'Overdue rework, stock-outs, weekly reports', i: <Timer size={18} /> },
    { t: 'Realtime', s: 'Chat and live notifications', i: <Radio size={18} /> },
    { t: 'Push, SMS, WhatsApp', s: 'Reach people off the app', i: <Bell size={18} /> },
    { t: 'LLM', s: 'Summaries and Ask Orbit, with sources', i: <Sparkles size={18} />, tone: 'ai' as Tone },
    { t: 'RealX import', s: 'BOQ lines and running totals', i: <FileText size={18} /> },
  ]
  return (
    <>
      <Heading kicker="Production">What it needs to become</Heading>
      <Node x={40} y={150} w={250} title="Web app" sub="Desktop: executive, PM" icon={<BoxIcon size={18} />} delay={150} />
      <Node x={40} y={300} w={250} title="Phone (PWA)" sub="Site engineer, QC, store. Must cope with no signal." icon={<Phone size={18} />} delay={300} />
      <div className="dv-in absolute left-[40px] top-[460px] w-[250px] text-[13px] text-ink-3" style={d(400)}>The screens you see in this video. They stay.</div>
      <div className="dv-in absolute left-[380px] top-[130px] w-[300px] rounded-[16px] bg-inverse p-5 text-on-inverse" style={d(550)}>
        <div className="flex items-center gap-2 text-[18px] font-semibold"><Cloud size={18} /> API server</div>
        <div className="mt-3 space-y-2 text-[14px]">
          {[
            [<KeyRound size={15} key="k" />, 'Sign-in (phone OTP suits site staff)'],
            [<Users size={15} key="u" />, 'Roles and project membership'],
            [<Lock size={15} key="l" />, 'Money fields stripped by role'],
            [<Code2 size={15} key="c" />, 'Domain actions, ported from src/store'],
            [<History size={15} key="h" />, 'Activity log and notifications'],
          ].map(([i, t], n) => (
            <div key={n} className="dv-in flex items-center gap-2 rounded-[8px] bg-on-inverse/10 px-3 py-2" style={d(700 + n * 120)}>{i}{t}</div>
          ))}
        </div>
      </div>
      {right.map((r, n) => (
        <Node key={r.t} x={770} y={110 + n * 86} w={300} title={r.t} sub={r.s} icon={r.i} tone={r.tone} delay={1300 + n * 120} />
      ))}
      <Wires paths={[
        { d: 'M290 190 L380 230', delay: 700, label: { x: 335, y: 196, text: 'HTTPS' } },
        { d: 'M290 340 L380 300', delay: 800, label: { x: 335, y: 345, text: 'WebSocket' } },
        ...right.map((_, n) => ({ d: `M680 ${300} C 725 300, 725 ${145 + n * 86}, 770 ${145 + n * 86}`, delay: 1300 + n * 120 })),
      ]} />
    </>
  )
}

const ROLES = [
  { role: 'Executive', who: 'Arvind Rao', scope: 'All projects', does: ['Approves POs and decisions', 'Sees money', 'Insights, weekly report'], bound: false },
  { role: 'Project manager', who: 'Vikram Goud', scope: 'One project', does: ['Turns indents into POs', 'Decides NCRs', 'Watches plans, QC, material'], bound: false },
  { role: 'Site engineer', who: 'Mahesh Chowdary', scope: 'One site, own villas', does: ['Week plan, headcount', 'Raises RFIs, fixes faults', 'Asks for material, accounts for it'], bound: true },
  { role: 'QC engineer', who: 'Anitha Reddy', scope: 'One site', does: ['Checks RFIs on a checklist', 'Faults with marked photos', 'Approves, raises NCRs'], bound: true },
  { role: 'Store keeper', who: 'Naresh Kumar', scope: 'One site', does: ['Issues material', 'Indents, goods received', 'Returns, contractor recovery'], bound: true },
]

function Roles() {
  return (
    <>
      <Heading kicker="Demo personas">One project, five roles</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-5 gap-3">
        {ROLES.map((r, i) => (
          <div key={r.role} className="dv-in flex h-[430px] flex-col rounded-[14px] bg-surface p-4 shadow-card" style={d(150 + i * 180)}>
            <div className="text-[18px] font-semibold tracking-[-0.01em]">{r.role}</div>
            <div className="text-[13px] text-ink-3">{r.who}</div>
            <div className={cn('mt-3 self-start rounded-full px-2.5 py-1 text-[12px] font-semibold', r.bound ? 'bg-warn-soft text-warn' : 'bg-tint-soft text-tint')}>{r.scope}</div>
            <div className="mt-4 space-y-2.5 text-[14px] leading-[19px]">
              {r.does.map((x) => <div key={x} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-ok" />{x}</div>)}
            </div>
            {r.bound && <div className="mt-auto text-[12px] text-ink-3">Posted to one site. Never picks a project.</div>}
          </div>
        ))}
      </div>
      <div className="dv-in absolute bottom-10 left-10 right-10 text-[15px] text-ink-2" style={d(1300)}>
        Also in <Mono>RoleKey</Mono>, with no screens yet: survey, procurement, commercial, package manager, safety, contractor, consultant.
      </div>
    </>
  )
}

const MATRIX: [string, string, boolean[]][] = [
  ['finance.view', 'See money', [true, true, false, false, false]],
  ['stores.approve', 'Approve store POs', [true, false, false, false, false]],
  ['stores.order', 'Make POs from indents', [true, true, false, false, false]],
  ['build.plan', 'Week plan, start stages', [false, false, true, false, false]],
  ['qc.inspect', 'Check and decide RFIs', [false, false, false, true, false]],
  ['stores.act', 'Issue, indent, receive', [false, false, false, false, true]],
  ['dpr.review', 'Review daily reports', [true, true, false, false, false]],
]

function Access() {
  return (
    <>
      <Heading kicker="src/utils/permissions.ts · scope.ts">Who may do what, and see what</Heading>
      <div className="dv-in absolute left-10 top-[120px] w-[620px] overflow-hidden rounded-[14px] bg-surface shadow-card" style={d(150)}>
        <div className="grid grid-cols-[1fr_repeat(5,64px)] border-b border-line bg-subtle px-4 py-2 text-[12px] font-semibold text-ink-2">
          <span>Action</span>{['Exec', 'PM', 'SE', 'QC', 'Store'].map((r) => <span key={r} className="text-center">{r}</span>)}
        </div>
        {MATRIX.map(([key, label, on], i) => (
          <div key={key} className="dv-in grid grid-cols-[1fr_repeat(5,64px)] items-center border-b border-line px-4 py-2.5 last:border-0" style={d(300 + i * 110)}>
            <span><span className="font-mono text-[13px]">{key}</span><span className="ml-2 text-[13px] text-ink-3">{label}</span></span>
            {on.map((y, n) => <span key={n} className="flex justify-center">{y ? <span className="size-3 rounded-full bg-tint" /> : <span className="size-3 rounded-full bg-line" />}</span>)}
          </div>
        ))}
      </div>
      <div className="dv-in absolute left-[690px] top-[120px] w-[370px] rounded-[14px] bg-surface p-5 shadow-card" style={d(900)}>
        <div className="flex items-center gap-2 text-[17px] font-semibold"><Lock size={17} /> Stripped without finance.view</div>
        <div className="mt-3 space-y-1.5 font-mono text-[13px] text-ink-2">
          <div>Project.money</div>
          <div>PurchaseOrder.total, lines[].unitPrice</div>
          <div>Approval.amount, priceCheck</div>
          <div>Issue.financialImpact</div>
          <div>Store PO rates on the printed PO</div>
        </div>
      </div>
      <div className="dv-in absolute left-[690px] top-[400px] w-[370px] rounded-[14px] bg-bad-soft p-5" style={d(1200)}>
        <div className="text-[17px] font-semibold">Today this runs in the browser</div>
        <div className="mt-2 text-[15px] leading-[22px]">Anyone with dev tools can read every record. On the server, check role and project on every read and every write.</div>
      </div>
    </>
  )
}

function ModelBuild() {
  return (
    <>
      <Heading kicker="src/types/index.ts">The site loop data model</Heading>
      <Node x={40} y={110} w={300} title="Project" lines={['form: villa | tower | midrise', 'pmId, plan dates, money?']} delay={100} />
      <Node x={40} y={270} w={300} title="Zone" sub="A road of villas, or a tower" lines={["kind: 'road' | 'tower'"]} delay={250} />
      <Node x={40} y={440} w={300} title="Unit" sub="A villa, or one floor of a tower" lines={['code, typology (3BHK…)', 'engineerId', 'doneThrough: stages approved in a row']} tone="tint" delay={400} />
      <Node x={400} y={110} w={320} title="StageDef" code="sequences[projectId]" sub="Same order for every unit" lines={['by: contractor | survey', 'checkBefore?, beforeChecklist[]', 'checklist[], contractorId']} delay={550} />
      <Node x={400} y={340} w={320} title="UnitStage" sub="Live state of one stage on one unit" lines={['status (see next slide)', 'waitingFor?, photos[]', 'made when work starts']} tone="tint" delay={700} />
      <Node x={780} y={240} w={290} title="Inspection" code="RFI-1042" sub="Request for inspection" lines={['kind: before | after | survey', 'status, round, inspectorId', 'checks[]: ok | fault | na']} tone="warn" delay={900} />
      <Node x={780} y={480} w={290} title="Observation" code="NCR-003" sub="A fault QC found" lines={['severity: minor 2d | major 7d', 'status: open | fixed | closed', 'photo + marks, fixedPhoto']} tone="bad" delay={1050} />
      <Node x={400} y={580} w={320} title="WeekPlan → PlanLine" sub="One per engineer per Monday" lines={['unitId + stageId, or free text']} delay={1200} />
      <Wires paths={[
        { d: 'M190 192 L190 270', delay: 300 },
        { d: 'M190 345 L190 440', delay: 450 },
        { d: 'M340 150 L400 150', delay: 600 },
        { d: 'M340 500 L400 420', delay: 750 },
        { d: 'M560 222 L560 340', delay: 800 },
        { d: 'M720 400 L780 330', delay: 950 },
        { d: 'M925 360 L925 480', delay: 1100 },
        { d: 'M400 620 C 360 620, 360 560, 340 540', delay: 1300, dashed: true },
      ]} />
    </>
  )
}

const STATES: { k: string; label: string; x: number; y: number; tone: Tone }[] = [
  { k: 'waiting', label: 'waiting', x: 30, y: 300, tone: 'plain' },
  { k: 'survey', label: 'survey', x: 190, y: 150, tone: 'plain' },
  { k: 'check_before', label: 'check_before', x: 190, y: 450, tone: 'warn' },
  { k: 'in_progress', label: 'in_progress', x: 420, y: 300, tone: 'tint' },
  { k: 'qc', label: 'qc', x: 640, y: 300, tone: 'warn' },
  { k: 'rework', label: 'rework', x: 640, y: 500, tone: 'bad' },
  { k: 'approved', label: 'approved', x: 880, y: 300, tone: 'ok' },
]

function Machine() {
  return (
    <>
      <Heading kicker="UnitStageStatus · src/store/build.ts">How one stage moves</Heading>
      {STATES.map((s, i) => (
        <div key={s.k} className={cn('dv-in absolute flex h-[60px] w-[170px] items-center justify-center rounded-full font-mono text-[15px] font-semibold', TONE[s.tone])} style={{ left: s.x, top: s.y, ...d(150 + i * 130) }}>
          {s.label}
        </div>
      ))}
      <Wires paths={[
        { d: 'M200 315 L240 210', delay: 400, label: { x: 160, y: 250, text: 'ask survey' } },
        { d: 'M360 180 C 430 180, 480 230, 505 300', delay: 550, label: { x: 470, y: 200, text: 'QC checks marking' } },
        { d: 'M200 345 L240 450', delay: 600, label: { x: 160, y: 410, text: 'check first' } },
        { d: 'M360 480 C 430 480, 480 420, 505 360', delay: 700, label: { x: 475, y: 470, text: 'cleared to start' } },
        { d: 'M200 330 L420 330', delay: 800, label: { x: 310, y: 320, text: 'start' } },
        { d: 'M590 330 L640 330', delay: 900, label: { x: 615, y: 290, text: 'RFI' } },
        { d: 'M810 330 L880 330', delay: 1000, label: { x: 845, y: 290, text: 'approve' } },
        { d: 'M700 360 L700 500', delay: 1100, label: { x: 650, y: 440, text: 'send back' } },
        { d: 'M760 500 L760 360', delay: 1200, label: { x: 845, y: 440, text: 'fixed, ask again' } },
      ]} />
      <div className="dv-in absolute bottom-8 left-10 right-10 grid grid-cols-3 gap-3 text-[14px] leading-[20px]" style={d(1400)}>
        <div className="rounded-[12px] bg-surface p-4 shadow-card"><b>Approve needs</b> every check OK or N/A and every fault closed.</div>
        <div className="rounded-[12px] bg-surface p-4 shadow-card"><b>On approve</b> doneThrough moves on, the engineer is told it <i>can be billed</i>.</div>
        <div className="rounded-[12px] bg-surface p-4 shadow-card"><b>On send back</b> major faults become NCRs and the PM is told.</div>
      </div>
    </>
  )
}

function ModelStore() {
  return (
    <>
      <Heading kicker="src/store/stores.ts · flow.ts">Material, document by document</Heading>
      <div className="dv-in absolute left-[40px] top-[105px] text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3" style={d(100)}>Buying: store → PM → head office → gate</div>
      <Node x={40} y={130} w={220} title="Indent" code="IND" sub="Store asks the PM. ≤ BOQ balance" delay={200} icon={<Warehouse size={17} />} />
      <Node x={310} y={130} w={220} title="StorePO" code="PO" sub="PM picks supplier, rate, date" delay={350} icon={<Package size={17} />} />
      <Node x={580} y={130} w={220} title="Approval" code="APPR" sub="Head office decides" delay={500} icon={<ClipboardCheck size={17} />} tone="warn" />
      <Node x={850} y={130} w={220} title="GoodsReceipt" code="GRN" sub="Received, accepted, challan" delay={650} icon={<Truck size={17} />} />
      <div className="dv-in absolute left-[350px] top-[300px] w-[400px] rounded-[16px] bg-inverse px-6 py-5 text-on-inverse" style={d(800)}>
        <div className="text-[20px] font-semibold">BOQItem</div>
        <div className="mt-1 font-mono text-[13px] leading-[20px] text-on-inverse/80">
          <div>boqQty, rate, wastagePct</div>
          <div>perUnit: {'{'} 3BHK: 2.4, 4BHK: 2.8 {'}'}</div>
          <div>carried: from RealX</div>
        </div>
      </div>
      <div className="dv-in absolute left-[40px] top-[490px] text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3" style={d(900)}>On site: engineer → store → villa</div>
      <Node x={40} y={515} w={220} title="StoreRequest" code="MRQ" sub="For a unit and stage" delay={1000} icon={<ListChecks size={17} />} />
      <Node x={310} y={515} w={220} title="IssueNote" code="MIN" sub="Who took it, which contractor" delay={1150} icon={<ArrowRight size={17} />} />
      <Node x={580} y={515} w={220} title="MaterialUse" sub="used, rework, wasted, returned, moved" delay={1300} icon={<ScanLine size={17} />} />
      <Node x={850} y={515} w={220} title="Reconciliation" sub="Per contractor. Extra is charged back" delay={1450} icon={<Users size={17} />} tone="tint" />
      <Wires paths={[
        { d: 'M260 175 L310 175', delay: 350 }, { d: 'M530 175 L580 175', delay: 500 }, { d: 'M800 175 L850 175', delay: 650 },
        { d: 'M960 225 C 960 300, 800 340, 750 350', delay: 850, label: { x: 905, y: 300, text: 'stock up' } },
        { d: 'M260 560 L310 560', delay: 1150 }, { d: 'M530 560 L580 560', delay: 1300 }, { d: 'M800 560 L850 560', delay: 1450 },
        { d: 'M420 515 C 420 470, 470 450, 500 420', delay: 1250, label: { x: 395, y: 470, text: 'stock down' } },
        { d: 'M690 515 C 690 470, 660 450, 640 420', delay: 1400, dashed: true, label: { x: 735, y: 470, text: 'returns' } },
      ]} />
      <div className="dv-in absolute bottom-6 left-10 right-10 rounded-[12px] bg-surface px-5 py-3 font-mono text-[14px] shadow-card" style={d(1600)}>
        stock = received − issued + returned &nbsp;·&nbsp; balance = boqQty − ordered − indented
      </div>
    </>
  )
}

const RULES: [string, string, string][] = [
  ['QC gate', 'A stage is done only when QC approves it. Approve needs every check OK or N/A and every fault closed.', 'build.ts · canApprove'],
  ['BOQ cap', 'Indent no more than the BOQ balance. Issue no more than asked for, or than in stock.', 'stores.ts · raiseIndent, issueAgainst'],
  ['Receipts', 'Received ≤ ordered minus received so far. Accepted ≤ received.', 'stores.ts · receiveGoods'],
  ['Approvals', 'Every store PO waits for head office. Turned down → its indents go back to pending.', 'stores.ts · syncStorePO'],
  ['Headcount', 'One count per engineer per day. Saving again replaces it.', 'flow.ts · saveHeadcount'],
  ['Codes', 'RFI-1042, NCR-003, MRQ, MIN, IND, PO, GRN: sequential per series, safe when two people save at once.', 'db.counters'],
  ['Actor', 'Who did it comes from the session. Check role and project on every call.', 'permissions.ts'],
  ['Money', 'Never send money fields to a role without finance.view.', 'scope.ts'],
]

function Rules() {
  return (
    <>
      <Heading kicker="Enforce inside a transaction">Rules the server must own</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-2 gap-3">
        {RULES.map(([t, body, ref], i) => (
          <div key={t} className="dv-in flex gap-3 rounded-[12px] bg-surface p-4 shadow-card" style={d(150 + i * 140)}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tint-soft text-[13px] font-semibold text-tint">{i + 1}</span>
            <div>
              <div className="text-[16px] font-semibold">{t}</div>
              <div className="text-[14px] leading-[20px] text-ink-2">{body}</div>
              <div className="mt-1 font-mono text-[12px] text-ink-3">{ref}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function Trail() {
  return (
    <>
      <Heading kicker="Cross-cutting">One action, three results</Heading>
      <div className="dv-in absolute left-[40px] top-[200px] w-[260px] rounded-[16px] bg-inverse p-5 text-on-inverse" style={d(100)}>
        <div className="text-[13px] uppercase tracking-[0.06em] text-on-inverse/60">Any action</div>
        <div className="mt-1 font-mono text-[16px]">decideInspection(…)</div>
      </div>
      <Node x={420} y={120} w={300} title="Records change" sub="inspection.status, unitStage.status, unit.doneThrough" icon={<Database size={17} />} delay={400} />
      <Node x={420} y={270} w={300} title="Activity line" sub="who, what, when, which record" lines={['db.activity → record history, feeds']} icon={<History size={17} />} delay={600} />
      <Node x={420} y={440} w={300} title="Notification" sub="userId, kind, title, body, ref" lines={['db.notifications → bell, Home']} icon={<Bell size={17} />} delay={800} />
      <Wires paths={[
        { d: 'M300 240 C 360 240, 360 160, 420 160', delay: 300 },
        { d: 'M300 250 L420 310', delay: 500 },
        { d: 'M300 260 C 360 260, 360 480, 420 480', delay: 700 },
      ]} />
      <div className="absolute left-[770px] top-[110px] w-[300px] space-y-2.5">
        <div className="dv-in text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-3" style={d(900)}>Browser today → server tomorrow</div>
        {[
          [<HardDrive size={15} key="a" />, 'Photos as data-URIs', 'Object storage, thumbnails'],
          [<FileText size={15} key="b" />, 'PDFs: HTML opened to print', 'Rendered and filed on the server'],
          [<Bell size={15} key="c" />, 'Notifications in the db', 'Push, SMS, WhatsApp'],
          [<MessageSquare size={15} key="d" />, 'Chat in one browser', 'Realtime for everyone'],
          [<Timer size={15} key="e" />, 'Dates shifted to “today” on load', 'Real clock, Asia/Kolkata'],
          [<Link2 size={15} key="f" />, 'Links as RecordRef {kind, id}', 'Keep them: the screens rely on them'],
        ].map(([icon, a, b], i) => (
          <div key={i} className="dv-in rounded-[12px] bg-surface px-3 py-2.5 shadow-card" style={d(1000 + i * 140)}>
            <div className="flex items-center gap-2 text-[14px] text-ink-2">{icon}{a}</div>
            <div className="mt-0.5 pl-[23px] text-[14px] font-semibold">{b}</div>
          </div>
        ))}
      </div>
    </>
  )
}

const PHASES: [string, string[]][] = [
  ['1 · Foundation', ['Sign-in, users, roles', 'Project membership', 'Schema from src/types', 'Reads with scope and money stripping', 'Load the seed as test data']],
  ['2 · Site loop', ['Units, stages, inspections', 'Faults, NCRs, reinspection', 'Week plans, headcount', 'Photo upload', 'Notifications']],
  ['3 · Store', ['BOQ, RealX import', 'Requests, issues', 'Indents, POs, approvals', 'GRN, use, returns', 'Reconciliation']],
  ['4 · Live and smart', ['Realtime chat', 'Push, SMS, WhatsApp', 'Jobs: overdue, stock-outs', 'Weekly report snapshots', 'LLM summaries, Ask Orbit', 'PDFs on the server']],
  ['5 · Field-ready', ['Offline queue on phones', 'Safe retries (idempotent writes)', 'Audit trail', 'Backups, monitoring']],
]

function Phases() {
  return (
    <>
      <Heading kicker="Suggested order">What to build</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-5 gap-3">
        {PHASES.map(([t, items], i) => (
          <div key={t} className={cn('dv-in h-[520px] rounded-[14px] p-4', i === 0 ? 'bg-tint-soft shadow-[0_0_0_1px_var(--color-tint-line)]' : 'bg-surface shadow-card')} style={d(150 + i * 220)}>
            <div className="text-[17px] font-semibold tracking-[-0.01em]">{t}</div>
            <div className="mt-3 space-y-2.5 text-[14px] leading-[19px]">
              {items.map((x, n) => (
                <div key={x} className="dv-in flex gap-2" style={d(300 + i * 220 + n * 80)}><span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink-3" />{x}</div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function Swap() {
  return (
    <>
      <Heading kicker="Front end ↔ server">How the screens plug in</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-2 gap-4">
        <div className="dv-in rounded-[14px] bg-surface p-5 shadow-card" style={d(150)}>
          <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-ink-3">Today</div>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-[14px] leading-[22px]">{`// in a component
buildAct((db, me) =>
  requestInspection(db, me, {
    unitId, stageId, kind: 'after', photos,
  }))

// the store re-renders every screen`}</pre>
        </div>
        <div className="dv-in rounded-[14px] bg-inverse p-5 text-on-inverse" style={d(450)}>
          <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-on-inverse/60">Tomorrow</div>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-[14px] leading-[22px]">{`await api.post('/inspections', {
  unitId, stageId, kind: 'after', photoIds,
})

// server: same checks, same writes,
//         same activity, same notifications
// client: refresh what is on screen`}</pre>
        </div>
      </div>
      <div className="absolute left-10 right-10 top-[440px] grid grid-cols-3 gap-3">
        {[
          ['Keep the shapes', 'Return records shaped like src/types. Screens read fields by name.'],
          ['One endpoint per action', 'useOrbitStore.ts, build.ts, stores.ts and flow.ts hold every write.'],
          ['Derived stays derived', 'Line state, stock, balance and overdue are computed. Don’t store them twice.'],
        ].map(([t, b], i) => (
          <div key={t} className="dv-in rounded-[12px] bg-surface p-4 shadow-card" style={d(800 + i * 180)}>
            <div className="text-[16px] font-semibold">{t}</div>
            <div className="mt-1 text-[14px] leading-[20px] text-ink-2">{b}</div>
          </div>
        ))}
      </div>
    </>
  )
}

function Design() {
  const cards: [string, string, string][] = [
    ['Screens per role', 'A section exists for a role only if that role needs it. Site people never pick a project.', 'src/features/projects/sections.ts'],
    ['Every number opens its records', 'Counts link to the items behind them. APIs should return ids and refs, not just totals.', 'RecordRef'],
    ['Site words', 'RFI is a request for inspection. Indent, GRN, challan, BOQ, NCR are words the site already uses.', 'design.md'],
    ['Money by role', 'Budgets and rates appear only for roles with finance.view.', 'scope.ts'],
  ]
  return (
    <>
      <Heading kicker="Briefly">Design choices that touch the data</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-2 gap-4">
        {cards.map(([t, b, ref], i) => (
          <div key={t} className="dv-in rounded-[14px] bg-surface p-6 shadow-card" style={d(150 + i * 200)}>
            <div className="text-[19px] font-semibold tracking-[-0.01em]">{t}</div>
            <div className="mt-2 text-[15px] leading-[22px] text-ink-2">{b}</div>
            <div className="mt-3 font-mono text-[12px] text-ink-3">{ref}</div>
          </div>
        ))}
      </div>
    </>
  )
}

const FILES: [string, string][] = [
  ['src/types/index.ts', 'Every record shape. Start here.'],
  ['src/store/useOrbitStore.ts', 'Tasks, issues, approvals, chat, notifications'],
  ['src/store/build.ts', 'Stages, RFIs, faults, NCRs, week plans'],
  ['src/store/stores.ts', 'BOQ, requests, issues, indents, POs, GRN, recovery'],
  ['src/store/flow.ts', 'Material use, returns, headcount'],
  ['src/utils/permissions.ts, scope.ts', 'Who may do and see what'],
  ['src/data/*', 'The seed: realistic test data'],
  ['src/utils/mock-ai*.ts', 'Stand-ins for the LLM'],
  ['src/features/tour/roles/*', 'Each role’s week in plain words'],
  ['PRODUCT.md, design.md', 'Product rules and voice'],
]

function Files() {
  return (
    <>
      <Heading kicker="Reading order">Where to start</Heading>
      <div className="absolute left-10 right-10 top-[120px] grid grid-cols-2 gap-x-4 gap-y-2.5">
        {FILES.map(([f, what], i) => (
          <div key={f} className="dv-in rounded-[12px] bg-surface px-4 py-3 shadow-card" style={d(150 + i * 110)}>
            <div className="font-mono text-[14px] font-medium">{f}</div>
            <div className="text-[14px] text-ink-2">{what}</div>
          </div>
        ))}
      </div>
    </>
  )
}

function End() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
      <div className="dv-in" style={d(100)}><OrbitLogo size={64} /></div>
      <div className="dv-in mt-6 text-[44px] font-semibold leading-[52px] tracking-[-0.03em]" style={d(250)}>Over to you</div>
      <div className="dv-in mt-3 max-w-[640px] text-[20px] leading-[30px] text-ink-2" style={d(450)}>
        Next: detailed written docs, ready to paste into Claude or ChatGPT, so you can ask anything about Orbit.
      </div>
      <div className="dv-in mt-8 flex gap-2" style={d(700)}>
        {['Open /home to try every role', 'Account menu → switch persona', 'Account menu → reset demo'].map((t) => (
          <span key={t} className="rounded-full bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 shadow-card">{t}</span>
        ))}
      </div>
    </div>
  )
}

export function Slide({ slide, reveal }: { slide: SlideKey; reveal?: number }) {
  switch (slide) {
    case 'title': return <Title />
    case 'replace': return <Replace />
    case 'now': return <Now reveal={reveal} />
    case 'stack': return <Stack />
    case 'target': return <Target />
    case 'roles': return <Roles />
    case 'access': return <Access />
    case 'model-build': return <ModelBuild />
    case 'machine': return <Machine />
    case 'model-store': return <ModelStore />
    case 'rules': return <Rules />
    case 'trail': return <Trail />
    case 'phases': return <Phases />
    case 'swap': return <Swap />
    case 'design': return <Design />
    case 'files': return <Files />
    case 'end': return <End />
  }
}
