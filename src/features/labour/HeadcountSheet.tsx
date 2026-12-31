import { useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button, Field, Input, Stepper, Textarea } from '@/components/ui/controls'
import { Sheet } from '@/components/ui/overlays'
import { teamsOf } from '@/utils/siteHelpers'
import { todayIST } from '@/data/clock'
import { act } from '@/store/build'
import { contractorTotal, headcountTotal, saveHeadcount } from '@/store/flow'
import { toast } from '@/store/ui'
import { fmtDate } from '@/utils/format'
import { useScope } from '@/utils/scope'
import type { DB, Headcount, HeadcountTeam, ID } from '@/types'

/** Contractors whose crews are on this engineer's units right now, busiest first */
export function liveContractors(db: DB, projectId: ID, engineerId: ID): ID[] {
  const seq = db.sequences[projectId] ?? []
  const mine = new Set(db.units.filter((u) => u.projectId === projectId && u.engineerId === engineerId).map((u) => u.id))
  const n = new Map<ID, number>()
  for (const us of db.unitStages) {
    if (!mine.has(us.unitId) || !['in_progress', 'qc', 'rework', 'check_before'].includes(us.status)) continue
    const c = seq.find((s) => s.id === us.stageId)?.contractorId
    if (c) n.set(c, (n.get(c) ?? 0) + 1)
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
}

export function lastCount(db: DB, projectId: ID, engineerId: ID, before?: string): Headcount | undefined {
  return db.headcounts
    .filter((h) => h.projectId === projectId && h.engineerId === engineerId && (!before || h.date < before))
    .sort((a, b) => b.date.localeCompare(a.date))[0]
}

type Draft = { contractorId: ID; teams: HeadcountTeam[] }[]

/**
 * The morning count at the gate. Starts from the last count so most mornings are
 * a few taps on the steppers; contractors working on the engineer's units are offered.
 */
export function HeadcountSheet({ projectId, onClose }: { projectId: ID; onClose: () => void }) {
  const { db, user } = useScope()
  const today = todayIST()
  const existing = db.headcounts.find((h) => h.projectId === projectId && h.engineerId === user.id && h.date === today)
  const previous = lastCount(db, projectId, user.id, today)
  const live = useMemo(() => liveContractors(db, projectId, user.id), [db, projectId, user.id])

  const orgDiscipline = (cid: ID) => db.orgs.find((o) => o.id === cid)?.discipline
  const [draft, setDraft] = useState<Draft>(() => {
    const from = existing ?? previous
    const base: Draft = from
      ? from.contractors.map((c) => {
          const defaults = teamsOf(c.contractorId, orgDiscipline(c.contractorId))
          return {
            contractorId: c.contractorId,
            teams: defaults
              .map((team) => ({ team, count: c.teams.find((t) => t.team === team)?.count ?? 0 }))
              .concat(c.teams.filter((t) => !defaults.includes(t.team))),
          }
        })
      : []
    for (const c of live) {
      if (!base.some((x) => x.contractorId === c)) {
        base.push({ contractorId: c, teams: teamsOf(c, orgDiscipline(c)).map((team) => ({ team, count: 0 })) })
      }
    }
    return base
  })
  const [note, setNote] = useState(existing?.note ?? '')
  const [newTeam, setNewTeam] = useState<Record<ID, string>>({})
  const contractors = db.orgs.filter((o) => o.type === 'contractor')
  const notListed = contractors.filter((o) => !draft.some((d) => d.contractorId === o.id))
  const total = headcountTotal({ contractors: draft })

  const setCount = (cid: ID, team: string, count: number) =>
    setDraft((d) => d.map((c) => (c.contractorId === cid ? { ...c, teams: c.teams.map((t) => (t.team === team ? { ...t, count } : t)) } : c)))
  const addTeam = (cid: ID) => {
    const name = (newTeam[cid] ?? '').trim()
    if (!name) return
    setDraft((d) => d.map((c) => (c.contractorId === cid && !c.teams.some((t) => t.team.toLowerCase() === name.toLowerCase()) ? { ...c, teams: [...c.teams, { team: name, count: 1 }] } : c)))
    setNewTeam({ ...newTeam, [cid]: '' })
  }

  return (
    <Sheet
      title={existing ? 'Change today’s headcount' : 'Today’s headcount'}
      subtitle={existing ? `Counted at ${new Date(existing.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : previous ? `Filled from your count on ${fmtDate(previous.date)}. Change what is different.` : 'Count each contractor’s workers by team.'}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-label font-semibold tnum">{total} {total === 1 ? 'worker' : 'workers'}</span>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={total <= 0} onClick={() => {
            const n = act((db, me) => saveHeadcount(db, me, { projectId, contractors: draft, note: note.trim() }))
            toast(`Headcount saved: ${n} workers on site`)
            onClose()
          }}>{existing ? 'Save' : 'Send headcount'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {draft.map((c) => {
          const org = db.orgs.find((o) => o.id === c.contractorId)
          const sub = contractorTotal(c.teams)
          const working = live.includes(c.contractorId)
          return (
            <section key={c.contractorId} className="rounded-panel p-3 shadow-card">
              <div className="mb-2 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-label font-semibold">{org?.name ?? 'Contractor'}</h3>
                  <p className="truncate text-meta text-ink-2">{working ? `On your villas now · ${org?.discipline ?? ''}` : org?.discipline}</p>
                </div>
                <span className="shrink-0 text-label font-semibold tnum">{sub}</span>
                <button type="button" aria-label={`Remove ${org?.name}`} onClick={() => setDraft((d) => d.filter((x) => x.contractorId !== c.contractorId))} className="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-control text-ink-3 hover:bg-hover hover:text-ink">
                  <X size={14} />
                </button>
              </div>
              <div className="flex flex-col divide-y divide-line">
                {c.teams.map((t) => (
                  <div key={t.team} className="flex items-center justify-between gap-3 py-1.5">
                    <span className="min-w-0 truncate text-label">{t.team}</span>
                    <Stepper value={t.count} onChange={(v) => setCount(c.contractorId, t.team, v)} max={500} />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Input aria-label={`Another team for ${org?.name}`} value={newTeam[c.contractorId] ?? ''} onChange={(e) => setNewTeam({ ...newTeam, [c.contractorId]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addTeam(c.contractorId)} placeholder="Another team, e.g. Welders" className="h-9" />
                <Button size="sm" icon={<Plus size={13} />} disabled={!(newTeam[c.contractorId] ?? '').trim()} onClick={() => addTeam(c.contractorId)}>Add</Button>
              </div>
            </section>
          )
        })}
        {notListed.length > 0 && (
          <div>
            <p className="mb-1.5 text-label font-medium">Add a contractor</p>
            <div className="flex flex-wrap gap-2">
              {notListed.map((o) => (
                <button key={o.id} type="button" onClick={() => setDraft((d) => [...d, { contractorId: o.id, teams: teamsOf(o.id).map((team) => ({ team, count: 0 })) }])} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface px-3 text-label font-medium text-tint shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-tint-soft max-md:h-10">
                  <Plus size={13} />{o.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Note">{(id) => <Textarea id={id} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Pinnacle plasterers short, 6 went to the other site" />}</Field>
      </div>
    </Sheet>
  )
}
