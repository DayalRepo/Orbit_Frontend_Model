import { useMemo } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, Printer, Send } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlays'
import { OrbitMark } from '@/components/ui/orbit'
import { act } from '@/store/build'
import { toast } from '@/store/ui'
import { cn, fmtDate } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { buildWeeklyReport, printReport, reportText, shareOnWhatsApp, snapshotsFor, type Change, type Kpi, type ListItem, type ProjectReport, type Tone } from '@/utils/weekly-report'
import type { ID } from '@/types'

const TEXT: Record<Tone, string> = { good: 'text-ok', bad: 'text-bad', neutral: 'text-ink-2' }
const SOFT: Record<Tone, string> = { good: 'bg-ok-soft text-ok', bad: 'bg-bad-soft text-bad', neutral: 'bg-subtle text-ink-2' }

function DeltaIcon({ tone, size = 13 }: { tone: Tone; size?: number }) {
  return tone === 'good' ? <ArrowUpRight size={size} strokeWidth={2.4} /> : tone === 'bad' ? <ArrowDownRight size={size} strokeWidth={2.4} /> : <Minus size={size} strokeWidth={2.4} />
}

function KpiTile({ k }: { k: Kpi }) {
  return (
    <div className="flex min-w-0 flex-col rounded-panel bg-surface px-3 py-2.5 shadow-card">
      <span className="truncate text-meta text-ink-2">{k.label}</span>
      <span className="mt-0.5 truncate text-[19px] font-semibold leading-6 tracking-[-0.015em] tnum">{k.value}</span>
      {k.sub && <span className="truncate text-meta text-ink-3">{k.sub}</span>}
      {k.delta && (
        <span className={cn('mt-1.5 inline-flex items-center gap-0.5 self-start truncate rounded-[5px] px-1.5 py-px text-micro font-semibold tnum', SOFT[k.delta.tone])}>
          {k.delta.tone !== 'neutral' && <DeltaIcon tone={k.delta.tone} size={11} />}{k.delta.text}
        </span>
      )}
    </div>
  )
}

function ChangeRow({ c }: { c: Change }) {
  return (
    <li className="flex gap-3 border-b border-line px-3.5 py-2.5 last:border-b-0">
      <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', SOFT[c.tone])}><DeltaIcon tone={c.tone} size={12} /></span>
      <span className="min-w-0">
        <span className="block text-label font-semibold">{c.text}</span>
        {c.detail && <span className="block text-meta text-ink-2">{c.detail}</span>}
      </span>
    </li>
  )
}

function ListBox({ title, rows, empty, tone }: { title: string; rows: ListItem[]; empty?: string; tone?: Tone }) {
  if (!rows.length && !empty) return null
  return (
    <section className="min-w-0 rounded-panel bg-surface shadow-card">
      <h4 className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2 text-label font-semibold">
        {title}
        {rows.length > 0 && <span className={cn('text-meta font-semibold tnum', tone ? TEXT[tone] : 'text-ink-3')}>{rows.length}</span>}
      </h4>
      {rows.length ? (
        <ul>
          {rows.map((r, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 border-b border-line px-3.5 py-2 last:border-b-0">
              <span className="min-w-0 text-label">{r.text}</span>
              {r.meta && <span className="shrink-0 text-meta text-ink-2 tnum">{r.meta}</span>}
            </li>
          ))}
        </ul>
      ) : <p className="px-3.5 py-2.5 text-meta text-ink-2">{empty}</p>}
    </section>
  )
}

function ProjectBlock({ r, many }: { r: ProjectReport; many: boolean }) {
  return (
    <article id={`report-${r.project.id}`} className="flex scroll-mt-4 flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {many && <h3 className="truncate text-[17px] font-semibold tracking-[-0.015em]">{r.project.name}</h3>}
          <p className="text-meta text-ink-2">{r.project.location} · {r.project.type}</p>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-meta font-semibold', SOFT[r.status.tone])}>{r.status.label}</span>
      </header>

      <div className="rounded-panel bg-ai-soft/50 px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-ai-line)]">
        <p className="mb-1.5 flex items-center gap-1.5 text-meta font-semibold text-ink"><OrbitMark size={14} className="text-ink" />Summary</p>
        <ul className="flex flex-col gap-1">
          {r.summary.map((s) => <li key={s} className="text-body leading-[22px] text-ink">{s}</li>)}
        </ul>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
        {r.kpis.map((k) => <KpiTile key={k.label} k={k} />)}
      </div>

      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
          <h4 className="text-[15px] font-semibold">Changes since the last report</h4>
          <span className="text-meta text-ink-2">{r.since ? `${fmtDate(r.since.at)}, sent by ${r.since.by}` : 'No report sent yet: last 7 days'}</span>
        </div>
        {r.changes.length
          ? <ul className="overflow-hidden rounded-panel bg-surface shadow-card">{r.changes.map((c) => <ChangeRow key={c.text} c={c} />)}</ul>
          : <p className="rounded-panel bg-surface px-3.5 py-3 text-label text-ink-2 shadow-card">Nothing recorded since the last report.</p>}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <ListBox title="Work stopped" rows={r.stopped} empty="No work is stopped." tone="bad" />
        <ListBox title="Waiting for a decision" rows={r.decisions} empty="Nothing is waiting." />
        <ListBox title="Next targets" rows={r.next} />
        <ListBox title={r.project.form === 'villa' ? 'Villas' : 'Towers'} rows={r.site} />
      </div>
    </article>
  )
}

/** Many projects: one line each, so the reader sees which ones to read first */
function AtAGlance({ reports }: { reports: ProjectReport[] }) {
  const pick = (r: ProjectReport, label: string) => r.kpis.find((k) => k.label === label)
  return (
    <section className="overflow-hidden rounded-panel bg-surface shadow-card">
      <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-3 border-b border-line bg-canvas/60 px-3.5 py-2 text-meta font-medium text-ink-2 sm:grid">
        <span>Project</span><span className="text-right">Progress</span><span className="text-right">Likely finish</span><span className="text-right">Stopped</span>
      </div>
      {reports.map((r) => {
        const prog = pick(r, 'Progress'), fin = pick(r, 'Likely finish'), stop = pick(r, 'Work stopped')
        return (
          <a key={r.project.id} href={`#report-${r.project.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`report-${r.project.id}`)?.scrollIntoView({ behavior: 'smooth' }) }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-line px-3.5 py-2.5 last:border-b-0 hover:bg-hover sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn('size-2 shrink-0 rounded-full', r.status.tone === 'good' ? 'bg-ok' : 'bg-bad')} />
              <span className="truncate text-label font-medium">{r.project.name}</span>
            </span>
            {[prog, fin, stop].map((k, i) => (
              <span key={i} className={cn('text-right text-label tnum', i > 0 && 'max-sm:hidden')}>
                {k?.value}
                {k?.delta && k.delta.tone !== 'neutral' && <span className={cn('ml-1.5 text-micro font-semibold', TEXT[k.delta.tone])}>{k.delta.text}</span>}
              </span>
            ))}
          </a>
        )
      })}
    </section>
  )
}

export function WeeklyReportSheet({ projectIds, onClose }: { projectIds: ID[]; onClose: () => void }) {
  const scope = useScope()
  const report = useMemo(() => buildWeeklyReport(scope, projectIds), [scope, projectIds])
  const many = report.projects.length > 1
  // Sending the report is what makes it "the last report" the next one compares with
  const sent = () => {
    const snaps = snapshotsFor(scope, projectIds)
    act((db) => { db.reportSnapshots.push(...snaps) })
    toast('Saved as the last report. The next one shows changes from today.')
  }

  return (
    <Sheet
      title={many ? 'All projects: report' : `${report.title}: report`}
      subtitle={`${fmtDate(report.generatedAt)} · prepared by ${report.by}`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button icon={<Printer size={15} />} onClick={() => { printReport(report, scope.db.company.name); sent() }}>Print or PDF</Button>
          <Button variant="primary" icon={<Send size={15} />} onClick={() => { shareOnWhatsApp(reportText(report)); sent() }}>Share on WhatsApp</Button>
        </>
      }
    >
      <div className="flex flex-col gap-8 pb-2">
        {many && <AtAGlance reports={report.projects} />}
        {report.projects.map((r) => <ProjectBlock key={r.project.id} r={r} many={many} />)}
        <p className="-mt-3 text-meta text-ink-3">Written by Orbit from the project’s records{scope.canSeeFinance ? '' : '. Money is left out for your role'}. Printing or sharing saves this as the last report.</p>
      </div>
    </Sheet>
  )
}
