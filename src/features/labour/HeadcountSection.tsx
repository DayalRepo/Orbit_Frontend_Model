import { useMemo, useState } from 'react'
import { Users } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { Avatar, Chip, Empty, Panel, Section } from '@/components/ui/display'
import { addDays, todayIST } from '@/data/clock'
import { contractorTotal, headcountTotal } from '@/store/flow'
import { cn, fmtDate, fmtTime } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import type { DB, Headcount, ID, Project } from '@/types'
import { HeadcountSheet } from './HeadcountSheet'

export const shortOrg = (name = '') => name.replace(/ (Structures|Finishes|MEP Services|Services|Waterproofing|Infra|Plumbing Works|Systems)$/, '')

const isSunday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0
const dayName = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })

/** Working days, newest first */
function lastDays(n: number) {
  const out: string[] = []
  for (let i = 0; out.length < n; i++) {
    const d = addDays(todayIST(), -i)
    if (!isSunday(d)) out.push(d)
  }
  return out
}

/** Totals by contractor, then by team within each, across a set of counts */
export function byContractor(counts: Headcount[]) {
  const m = new Map<ID, Map<string, number>>()
  for (const h of counts) for (const c of h.contractors) {
    if (!m.has(c.contractorId)) m.set(c.contractorId, new Map())
    const t = m.get(c.contractorId)!
    for (const x of c.teams) t.set(x.team, (t.get(x.team) ?? 0) + x.count)
  }
  return [...m.entries()]
    .map(([contractorId, teams]) => ({ contractorId, teams: [...teams.entries()].map(([team, count]) => ({ team, count })), total: [...teams.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total)
}

export function countsOn(db: DB, projectId: ID, date: string, engineerId?: ID) {
  return db.headcounts.filter((h) => h.projectId === projectId && h.date === date && (!engineerId || h.engineerId === engineerId))
}

/** Workers on site each day for two weeks, one bar a day */
function Trend({ db, projectId, engineerId, selected, onPick }: { db: DB; projectId: ID; engineerId?: ID; selected: string; onPick: (d: string) => void }) {
  const days = lastDays(12).reverse()
  const totals = days.map((d) => countsOn(db, projectId, d, engineerId).reduce((s, h) => s + headcountTotal(h), 0))
  const max = Math.max(1, ...totals)
  return (
    <div className="px-4 pb-3 pt-4">
      <div className="flex h-28 items-end gap-1.5" role="img" aria-label={`Workers on site over the last ${days.length} working days`}>
        {days.map((d, i) => (
          <button key={d} type="button" onClick={() => onPick(d)} title={`${fmtDate(d)}: ${totals[i]} workers`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className={cn('text-micro tnum', d === selected ? 'font-semibold text-ink' : 'text-ink-3 opacity-0 group-hover:opacity-100')}>{totals[i] || ''}</span>
            <span className={cn('w-full rounded-t-[4px] transition-colors', totals[i] ? (d === selected ? 'bg-tint' : 'bg-tint/35 group-hover:bg-tint/60') : 'bg-subtle')} style={{ height: `${Math.max(3, (totals[i] / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {days.map((d) => <span key={d} className={cn('min-w-0 flex-1 truncate text-center text-micro tnum', d === selected ? 'font-semibold text-ink' : 'text-ink-3')}>{d === todayIST() ? 'Today' : dayName(d).slice(0, 2)}</span>)}
      </div>
    </div>
  )
}

/**
 * Who was on site, by contractor and team. Engineers see and take their own count;
 * the project manager and the executive see every engineer's, and who has not counted.
 */
export function HeadcountSection({ project, scope }: { project: Project; scope: Scope }) {
  const { db, user } = scope
  const engineer = user.role === 'site_engineer'
  const today = todayIST()
  const [date, setDate] = useState(today)
  const [taking, setTaking] = useState(false)
  const [open, setOpen] = useState<ID | null>(null)
  const days = lastDays(7)
  const engineers = useMemo(() => project.siteManagerIds.map((id) => db.users.find((u) => u.id === id)!).filter(Boolean), [project, db.users])
  const counts = countsOn(db, project.id, date, engineer ? user.id : undefined)
  const total = counts.reduce((s, h) => s + headcountTotal(h), 0)
  const contractors = byContractor(counts)
  const mine = engineer ? counts[0] : undefined
  const missing = engineer ? [] : engineers.filter((e) => !counts.some((h) => h.engineerId === e.id))
  const columns = byContractor(db.headcounts.filter((h) => h.projectId === project.id && h.date >= addDays(today, -14))).map((c) => c.contractorId)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="no-scrollbar -mx-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {days.map((d, i) => <Chip key={d} active={date === d} onClick={() => setDate(d)}>{i === 0 ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : `${dayName(d)} ${Number(d.slice(8))}`}</Chip>)}
        </div>
        {engineer && date === today && (
          <Button data-tour="labour-take" size="sm" variant={mine ? 'secondary' : 'primary'} icon={<Users size={14} />} onClick={() => setTaking(true)}>{mine ? 'Change today’s count' : 'Take headcount'}</Button>
        )}
      </div>

      <Panel tour="labour-today">
        <div className="grid gap-4 p-4 md:grid-cols-[180px_minmax(0,1fr)] md:p-5">
          <div>
            <p className="text-[28px] font-semibold leading-8 tracking-[-0.02em] tnum">{total}</p>
            <p className="text-label font-medium">{engineer ? 'workers on your villas' : 'workers on site'}</p>
            <p className="mt-0.5 text-meta text-ink-2">
              {engineer
                ? mine ? `Counted at ${fmtTime(mine.at)}` : date === today ? 'Not counted yet today' : 'No count that day'
                : `${engineers.length - missing.length} of ${engineers.length} engineers counted`}
            </p>
          </div>
          {contractors.length ? (
            <ul className="flex flex-col gap-2">
              {contractors.map((c) => {
                const org = db.orgs.find((o) => o.id === c.contractorId)
                return (
                  <li key={c.contractorId} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-label font-semibold">{org?.name}</span>
                      <span className="shrink-0 text-label font-semibold tnum">{c.total}</span>
                    </div>
                    <span className="mt-1 block h-[6px] overflow-hidden rounded-r-[3px] bg-subtle"><span className="block h-full rounded-r-[3px] bg-tint/70" style={{ width: `${(c.total / Math.max(1, contractors[0].total)) * 100}%` }} /></span>
                    <p className="mt-1 truncate text-meta text-ink-2 tnum">{c.teams.map((t) => `${t.team} ${t.count}`).join(' · ')}</p>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Empty className="py-4" text={engineer && date === today ? 'Count the workers at the gate this morning.' : 'No count for this day.'} action={engineer && date === today ? <Button size="sm" variant="primary" onClick={() => setTaking(true)}>Take headcount</Button> : undefined} />
          )}
        </div>
        {!engineer && missing.length > 0 && (
          <p className="border-t border-line px-4 py-2.5 text-meta text-ink-2 md:px-5">
            <span className="font-semibold text-accent">Not counted {date === today ? 'yet' : 'that day'}:</span> {missing.map((e) => e.name).join(', ')}
          </p>
        )}
        {mine?.note && <p className="border-t border-line px-4 py-2.5 text-meta md:px-5">“{mine.note}”</p>}
      </Panel>

      {!engineer && (
        <Section tour="labour-engineers" title="By site engineer">
          <Panel>
            <div className="hidden items-center gap-3 border-b border-line bg-canvas/60 px-4 py-2 text-meta font-medium text-ink-2 md:grid" style={{ gridTemplateColumns: `minmax(160px,1.4fr) repeat(${columns.length}, minmax(64px,1fr)) 64px` }}>
              <span>Engineer</span>
              {columns.map((c) => <span key={c} className="truncate text-right">{shortOrg(db.orgs.find((o) => o.id === c)?.name)}</span>)}
              <span className="text-right">Total</span>
            </div>
            {engineers.map((e) => {
              const h = counts.find((x) => x.engineerId === e.id)
              const expanded = open === e.id && h
              return (
                <div key={e.id} className="border-b border-line last:border-b-0">
                  <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} disabled={!h} className="grid w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-hover disabled:hover:bg-transparent max-md:!grid-cols-[minmax(0,1fr)_auto]" style={{ gridTemplateColumns: `minmax(160px,1.4fr) repeat(${columns.length}, minmax(64px,1fr)) 64px` }}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar user={e} size={26} />
                      <span className="min-w-0">
                        <span className="block truncate text-label font-medium">{e.name}</span>
                        <span className="block truncate text-meta text-ink-2 md:hidden">{h ? h.contractors.map((c) => `${shortOrg(db.orgs.find((o) => o.id === c.contractorId)?.name)} ${contractorTotal(c.teams)}`).join(' · ') : 'Not counted'}</span>
                        {h && <span className="hidden text-meta text-ink-3 md:block">at {fmtTime(h.at)}</span>}
                      </span>
                    </span>
                    {columns.map((c) => {
                      const n = h?.contractors.find((x) => x.contractorId === c)
                      return <span key={c} className="hidden text-right text-label tnum md:block">{n ? contractorTotal(n.teams) : <span className="text-ink-3">–</span>}</span>
                    })}
                    <span className={cn('text-right text-label font-semibold tnum', !h && 'font-medium text-accent')}>{h ? headcountTotal(h) : 'None'}</span>
                  </button>
                  {expanded && (
                    <div className="grid gap-3 bg-canvas/50 px-4 py-3 sm:grid-cols-2 md:pl-[52px]">
                      {h.contractors.map((c) => (
                        <div key={c.contractorId} className="min-w-0">
                          <p className="text-meta font-semibold">{db.orgs.find((o) => o.id === c.contractorId)?.name}, {contractorTotal(c.teams)}</p>
                          <p className="text-meta text-ink-2 tnum">{c.teams.map((t) => `${t.team} ${t.count}`).join(' · ')}</p>
                        </div>
                      ))}
                      {h.note && <p className="text-meta sm:col-span-2">“{h.note}”</p>}
                    </div>
                  )}
                </div>
              )
            })}
          </Panel>
        </Section>
      )}

      <Section title="Last two weeks">
        <Panel><Trend db={db} projectId={project.id} engineerId={engineer ? user.id : undefined} selected={date} onPick={setDate} /></Panel>
        <p className="mt-2 text-meta text-ink-2">Workers counted each morning{engineer ? ' on your villas' : ', all engineers together'}. Tap a day to see it. Contractor bills use these counts.</p>
      </Section>

      {taking && <HeadcountSheet projectId={project.id} onClose={() => setTaking(false)} />}
    </div>
  )
}
