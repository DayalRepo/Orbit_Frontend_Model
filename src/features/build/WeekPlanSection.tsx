import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, Copy, Plus, Share, X } from 'lucide-react'
import { Button, Field, IconButton, Input, MultiChoiceGroup, Segmented, Select } from '@/components/ui/controls'
import { Avatar, Empty, Panel, Section, Status } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { act, addPlanLines, removePlanLine, togglePlanLine } from '@/store/build'
import { toast } from '@/store/ui'
import { cn, fmtTime } from '@/utils/format'
import { shareOnWhatsApp } from '@/utils/weekly-report'
import type { DB, ID, PlanLine, Project, User, WeekPlan } from '@/types'
import { LINE, cellOf, currentOf, lineState, openUnit, thisWeekPlan, weekLabel, type BuildIndex, type LineState, wordsOf } from './model'

function lineText(ix: BuildIndex, l: PlanLine) {
  if (l.text) return `${l.text}${l.zoneId ? `, ${ix.zones.find((z) => z.id === l.zoneId)?.name}` : ''}`
  const unit = ix.units.find((u) => u.id === l.unitId)
  const stage = ix.stages.find((s) => s.id === l.stageId)
  return `${unit?.name ?? ''}, ${stage?.name ?? ''}`
}

export function planCounts(ix: BuildIndex, plan?: WeekPlan) {
  const c: Record<LineState, number> = { done: 0, qc: 0, rework: 0, in_progress: 0, waiting: 0, not_started: 0 }
  plan?.lines.forEach((l) => c[lineState(ix, l)]++)
  return { ...c, total: plan?.lines.length ?? 0 }
}

/** The plan as a WhatsApp post, for the groups that still run alongside Orbit */
function asText(ix: BuildIndex, plan: WeekPlan, who: string) {
  const mark: Record<LineState, string> = { done: '✅', qc: '🟡 with QC', rework: '🔴 rework', in_progress: '', waiting: '⏳ waiting', not_started: '' }
  return [`*${who}, ${weekLabel(plan.weekOf).toLowerCase()}*`, ...plan.lines.map((l, n) => {
    const st = lineState(ix, l)
    return `${n + 1}) ${lineText(ix, l)}${l.waitingFor && st !== 'done' ? ` (after ${l.waitingFor.toLowerCase()})` : ''}${mark[st] ? ` ${mark[st]}` : ''}`
  })].join('\n')
}

function PlanBar({ c }: { c: ReturnType<typeof planCounts> }) {
  const t = c.total || 1
  return (
    <span className="flex h-[8px] w-full overflow-hidden rounded-[3px] bg-subtle" role="img" aria-label={`${c.done} approved, ${c.qc} with QC, ${c.rework} rework, of ${c.total}`}>
      <span className="h-full bg-ok/75" style={{ width: `${(c.done / t) * 100}%` }} />
      <span className="h-full bg-warn/70" style={{ width: `${(c.qc / t) * 100}%` }} />
      <span className="h-full bg-bad/70" style={{ width: `${(c.rework / t) * 100}%` }} />
      <span className="h-full bg-ink-3/45" style={{ width: `${(c.in_progress / t) * 100}%` }} />
    </span>
  )
}

/** Add work to the week: pick a stage, then the villas that are at that stage */
function AddWork({ ix, engineerId, projectId, onClose }: { ix: BuildIndex; engineerId: ID; projectId: ID; onClose: () => void }) {
  const [mode, setMode] = useState<'villa' | 'other'>('villa')
  const w = wordsOf(ix)
  const mine = useMemo(() => ix.units.filter((u) => u.engineerId === engineerId), [ix, engineerId])
  // Stages my villas are at now, most villas first
  const atStage = useMemo(() => {
    const m = new Map<number, ID[]>()
    for (const u of mine) {
      const c = currentOf(ix, u)
      if (!c) continue
      m.set(c.index, [...(m.get(c.index) ?? []), u.id])
    }
    return m
  }, [ix, mine])
  const firstStage = [...atStage.entries()].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? 0
  const [stage, setStage] = useState(firstStage)
  const [picked, setPicked] = useState<ID[]>([])
  const [text, setText] = useState('')
  const [zone, setZone] = useState(ix.zones[0]?.id ?? '')
  const ready = atStage.get(stage) ?? []

  const save = () => {
    const lines: Omit<PlanLine, 'id'>[] = mode === 'villa'
      ? picked.map((unitId) => {
          const u = ix.units.find((x) => x.id === unitId)!
          const c = cellOf(ix, u, stage)
          return { unitId, stageId: ix.stages[stage].id, waitingFor: c.record?.waitingFor }
        })
      : [{ text: text.trim(), zoneId: zone || undefined }]
    act((db, me) => addPlanLines(db, me, projectId, engineerId, lines))
    toast(`Added ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} to this week`)
    onClose()
  }

  return (
    <Sheet
      title="Add to this week"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={mode === 'villa' ? !picked.length : !text.trim()} onClick={save}>
            {mode === 'villa' ? `Add ${picked.length || ''} ${picked.length === 1 ? w.one : w.many}` : 'Add'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'villa', label: `${w.One} work` }, { value: 'other', label: w.zone === 'road' ? 'Roads and common areas' : 'Common areas' }]} />
        {mode === 'villa' ? (
          <>
            <Field label="Stage">
              {(id) => (
                <Select id={id} value={String(stage)} onChange={(e) => { setStage(Number(e.target.value)); setPicked([]) }}>
                  {ix.stages.map((s, k) => (
                    <option key={s.id} value={k}>{s.name}{atStage.get(k)?.length ? `, ${atStage.get(k)!.length} ${w.many} at this stage` : ''}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={`${w.Many} at this stage`} hint={ready.length ? `Only ${w.many} where this is the next stage are shown.` : undefined}>
              {() =>
                ready.length ? (
                  <>
                    <MultiChoiceGroup
                      values={picked}
                      onChange={setPicked}
                      options={ready.map((uid) => {
                        const u = ix.units.find((x) => x.id === uid)!
                        const c = cellOf(ix, u, stage)
                        return { value: uid, label: u.code, meta: c.state === 'waiting' ? 'waiting' : c.state === 'rework' || c.state === 'ncr' ? 'rework' : c.state === 'qc' || c.state === 'check_before' ? 'with QC' : undefined }
                      })}
                    />
                    <button type="button" onClick={() => setPicked(picked.length === ready.length ? [] : ready)} className="mt-2 text-meta font-semibold text-tint">
                      {picked.length === ready.length ? 'Clear' : `Pick all ${ready.length}`}
                    </button>
                  </>
                ) : (
                  <p className="text-meta text-ink-2">None of your {w.many} are at this stage.</p>
                )
              }
            </Field>
          </>
        ) : (
          <>
            <Field label="Work" required>{(id) => <Input id={id} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Avenue plants work" />}</Field>
            <Field label="Road">
              {(id) => (
                <Select id={id} value={zone} onChange={(e) => setZone(e.target.value)}>
                  <option value="">No road</option>
                  {ix.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
                </Select>
              )}
            </Field>
          </>
        )}
      </div>
    </Sheet>
  )
}

/** One engineer's week: the Monday list, with what QC has approved since */
export function PlanList({ ix, plan, engineer, editable, compact }: { ix: BuildIndex; plan?: WeekPlan; engineer: User; editable: boolean; compact?: boolean }) {
  const [adding, setAdding] = useState(false)
  const c = planCounts(ix, plan)
  const lines = plan?.lines ?? []
  const shown = compact ? [...lines].sort((a, b) => (lineState(ix, a) === 'done' ? 1 : 0) - (lineState(ix, b) === 'done' ? 1 : 0)).slice(0, 6) : lines
  return (
    <>
      <Panel tour="plan-list">
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-label font-semibold">{c.done} of {c.total} approved by QC</span>
            <span className="block text-meta text-ink-2">{plan ? `${weekLabel(plan.weekOf)} · posted ${fmtTime(plan.postedAt)}` : 'No plan posted this week'}</span>
          </span>
          {plan && (
            <>
              <IconButton data-tour="plan-share" label="Copy as text" onClick={() => { navigator.clipboard?.writeText(asText(ix, plan, engineer.name)); toast('Plan copied') }}><Copy size={16} /></IconButton>
              <IconButton data-tour="plan-share" label="Share on WhatsApp" onClick={() => shareOnWhatsApp(asText(ix, plan, engineer.name))}><Share size={16} /></IconButton>
            </>
          )}
        </div>
        {c.total > 0 && <div className="border-b border-line px-4 py-2.5"><PlanBar c={c} /></div>}
        {lines.length === 0 && <Empty text={editable ? 'Nothing planned yet. Add what you will finish this week.' : 'Nothing planned yet.'} />}
        <ol>
          {shown.map((l) => {
            const st = lineState(ix, l)
            const unit = ix.units.find((u) => u.id === l.unitId)
            const n = lines.indexOf(l) + 1
            return (
              <li key={l.id} className="group flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                <span className="w-5 shrink-0 text-right text-meta text-ink-3 tnum">{n}</span>
                {l.text && editable ? (
                  <button
                    onClick={() => plan && act((db, me) => togglePlanLine(db, me, plan.id, l.id))}
                    aria-label={l.done ? 'Mark not done' : 'Mark done'}
                    className={cn('flex size-5 shrink-0 items-center justify-center rounded-[5px]', l.done ? 'bg-ok text-on-tint' : 'shadow-[inset_0_0_0_1.5px_var(--color-line-strong)]')}
                  >
                    {l.done && <Check size={13} strokeWidth={2.6} />}
                  </button>
                ) : null}
                <button disabled={!unit} onClick={() => unit && openUnit(unit.id)} className={cn('min-w-0 flex-1 text-left', unit && 'hover:text-tint')}>
                  <span className={cn('block text-label leading-snug', st === 'done' && 'text-ink-2')}>{lineText(ix, l)}</span>
                  {l.waitingFor && st !== 'done' && <span className="mt-0.5 line-clamp-2 text-meta leading-snug text-accent">After {l.waitingFor.toLowerCase()}</span>}
                </button>
                {!(l.text && editable) && <Status tone={LINE[st].tone} className="shrink-0">{LINE[st].label}</Status>}
                {editable && plan && !compact && (
                  <IconButton label="Remove from plan" onClick={() => act((db, me) => removePlanLine(db, me, plan.id, l.id))} className="-mr-2 opacity-0 group-hover:opacity-100 max-md:opacity-100">
                    <X size={14} />
                  </IconButton>
                )}
              </li>
            )
          })}
        </ol>
        {compact && lines.length > shown.length && <p className="border-t border-line px-4 py-2.5 text-meta text-ink-2">{lines.length - shown.length} more</p>}
        {editable && !compact && (
          <div className="border-t border-line px-3 py-2">
            <Button data-tour="plan-add" size="sm" variant="ghost" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Add work</Button>
          </div>
        )}
      </Panel>
      {adding && <AddWork ix={ix} engineerId={engineer.id} projectId={ix.projectId} onClose={() => setAdding(false)} />}
    </>
  )
}

/** Every engineer's week side by side: what they promised on Monday and what QC has passed */
export function EngineersTable({ ix, db, project, onPick }: { ix: BuildIndex; db: DB; project: Project; onPick: (id: ID) => void }) {
  const rows = project.siteManagerIds.map((id) => {
    const u = db.users.find((x) => x.id === id)!
    const plan = thisWeekPlan(db, project.id, id)
    return { u, plan, c: planCounts(ix, plan), villas: ix.units.filter((x) => x.engineerId === id).length }
  })
  return (
    <Panel>
      <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_64px_64px_64px] gap-3 border-b border-line px-4 py-2 text-micro font-medium text-ink-3 md:grid">
        <span>Site engineer</span><span>This week</span><span className="text-right">Approved</span><span className="text-right">With QC</span><span className="text-right">Rework</span>
      </div>
      {rows.map(({ u, plan, c, villas }) => (
        <button key={u.id} onClick={() => onPick(u.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-hover md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_64px_64px_64px]">
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar user={u} size={28} />
            <span className="min-w-0">
              <span className="line-clamp-2 text-label font-semibold leading-snug">{u.name}</span>
              <span className="block text-meta leading-snug text-ink-2">{villas} {wordsOf(ix).many}{plan ? '' : ' · no plan yet'}</span>
            </span>
          </span>
          <span className="min-w-0 max-md:col-span-2 max-md:row-start-2">
            <PlanBar c={c} />
            <span className="mt-1 block text-meta text-ink-2 md:hidden">{c.done} of {c.total} approved · {c.qc} with QC · {c.rework} rework</span>
          </span>
          <span className="text-right text-label font-semibold tnum max-md:col-start-2 max-md:row-start-1">{c.done}<span className="font-normal text-ink-3"> / {c.total}</span></span>
          <span className="hidden text-right text-label tnum md:block">{c.qc}</span>
          <span className={cn('hidden text-right text-label tnum md:block', c.rework > 0 && 'font-semibold text-bad')}>{c.rework}</span>
        </button>
      ))}
    </Panel>
  )
}

export function WeekPlanSection({ ix, db, project, user }: { ix: BuildIndex; db: DB; project: Project; user: User }) {
  const isEngineer = project.siteManagerIds.includes(user.id)
  // ?who= opens one engineer's week straight away, for links from Home
  const [params] = useSearchParams()
  const asked = params.get('who')
  const [who, setWho] = useState<ID | null>(isEngineer ? user.id : asked && project.siteManagerIds.includes(asked) ? asked : null)
  const engineer = who ? db.users.find((u) => u.id === who) : undefined
  const plan = who ? thisWeekPlan(db, project.id, who) : undefined

  if (engineer) {
    return (
      <div className="mx-auto flex max-w-[760px] flex-col gap-4">
        {!isEngineer && <button onClick={() => setWho(null)} className="self-start text-label font-medium text-tint">All site engineers</button>}
        <Section title={engineer.id === user.id ? 'My week' : `${engineer.name}'s week`}>
          <PlanList ix={ix} plan={plan} engineer={engineer} editable={engineer.id === user.id || user.id === project.pmId} />
        </Section>
        <p className="text-meta text-ink-2">A {wordsOf(ix).one} line turns green only when QC approves that stage, so Friday's count needs no report.</p>
      </div>
    )
  }
  return (
    <Section title="This week, by site engineer">
      <div data-tour="plan-engineers"><EngineersTable ix={ix} db={db} project={project} onPick={setWho} /></div>
    </Section>
  )
}
