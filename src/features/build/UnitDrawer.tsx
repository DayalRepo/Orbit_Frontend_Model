import { useState } from 'react'
import { ArrowLeft, ChevronRight, Maximize2, Package, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Field, IconButton, Input } from '@/components/ui/controls'
import { Avatar, Status } from '@/components/ui/display'
import { Drawer, Sheet } from '@/components/ui/overlays'
import { act, askSurvey, setWaiting, startStage } from '@/store/build'
import { toast } from '@/store/ui'
import { cn, fmtDate } from '@/utils/format'
import { can, canMarkSurvey } from '@/utils/permissions'
import { useScope } from '@/utils/scope'
import type { InspectionKind, Unit } from '@/types'
import { StoresOverlays, openMaterialRequest } from '@/features/stores/state'
import { CELL, cellOf, currentOf, latestInspection, openInspection, plotOf, useBuildIndex, useBuildUI, waitText, wordsOf, type BuildIndex } from './model'
import { InspectionSheet, RequestSheet } from './InspectionSheet'

function WaitingSheet({ unitId, stageId, onClose }: { unitId: string; stageId: string; onClose: () => void }) {
  const [what, setWhat] = useState('')
  return (
    <Sheet
      title="Waiting for material"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!what.trim()} onClick={() => { act((db, me) => setWaiting(db, me, unitId, stageId, what.trim())); onClose() }}>Save</Button>
        </>
      }
    >
      <Field label="Waiting for" hint="Shows on the plan and the grid until the work starts.">
        {(id) => <Input id={id} autoFocus value={what} onChange={(e) => setWhat(e.target.value)} placeholder="e.g. Steel, 12 mm bars" />}
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        {['Steel, 12 mm bars', 'Cement', 'Blocks, 6 inch', 'Plaster sand', 'Ready mix slot'].map((x) => (
          <button key={x} onClick={() => setWhat(x)} className="rounded-full px-3 py-1 text-meta font-medium text-ink-2 shadow-[0_0_0_1px_var(--color-line-strong)] hover:bg-subtle">{x}</button>
        ))}
      </div>
    </Sheet>
  )
}

/** Where a unit is, said the way people on site say it */
export function whereOf(ix: BuildIndex, unit: Unit) {
  const zone = ix.zones.find((z) => z.id === unit.zoneId)
  if (unit.floor) return `${zone?.name}, Floor ${unit.floor} of ${ix.units.filter((u) => u.zoneId === unit.zoneId).length}`
  const p = plotOf(ix, unit)
  return `${zone?.name}, ${p.side === 0 ? 'north' : 'south'} side, plot ${p.slot + 1} of ${p.perSide}`
}

/** Every stage as one segment, so how far along it is reads at a glance */
export function StageStrip({ unit, ix }: { unit: Unit; ix: BuildIndex }) {
  const cur = currentOf(ix, unit)
  const stage = cur ? ix.stages[cur.index] : undefined
  return (
    <div>
      <div className="flex gap-[2px]" role="img" aria-label={`${unit.doneThrough} of ${ix.stages.length} stages approved`}>
        {ix.stages.map((s, k) => {
          const c = cellOf(ix, unit, k)
          return <span key={s.id} title={`${s.name}: ${CELL[c.state].label}`} className={cn('h-2 flex-1 first:rounded-l-full last:rounded-r-full', CELL[c.state].cls, k === cur?.index && 'h-3 -my-0.5')} />
        })}
      </div>
      <p className="mt-1.5 text-meta text-ink-2 tnum">
        {unit.doneThrough} of {ix.stages.length} stages approved{stage ? <> · Now <span className="font-medium text-ink">{stage.name}</span></> : null}
      </p>
    </div>
  )
}

export function UnitHeader({ unit, ix, compact }: { unit: Unit; ix: BuildIndex; compact?: boolean }) {
  const { db } = useScope()
  const engineer = db.users.find((u) => u.id === unit.engineerId)
  const qcId = ix.inspections.filter((i) => i.unitId === unit.id).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))[0]?.inspectorId
  const qc = db.users.find((u) => u.id === qcId)
  return (
    <>
      <div className="flex items-center gap-3">
        <span className={cn('flex shrink-0 items-center justify-center rounded-[10px] bg-inverse font-semibold tracking-[-0.02em] text-on-inverse tnum', compact ? 'h-11 min-w-11 px-2 text-[15px]' : 'h-14 min-w-14 px-2.5 text-[20px]')} aria-hidden>
          {unit.floor ?? unit.code}
        </span>
        <div className="min-w-0">
          <h2 className={cn('truncate font-semibold', compact ? 'text-[17px] leading-6' : 'text-title')}>{unit.name}</h2>
          <p className="truncate text-meta text-ink-2">{whereOf(ix, unit)} · {unit.typology}</p>
        </div>
      </div>
      <div className="mt-4"><StageStrip unit={unit} ix={ix} /></div>
      {unit.change && <p className="mt-3 rounded-control bg-tint-soft px-2.5 py-1.5 text-meta text-ink">Change: {unit.change}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex items-center gap-2"><Avatar user={engineer} size={24} /><span className="text-label"><span className="font-medium">{engineer?.name}</span> <span className="text-ink-2">· Site engineer</span></span></span>
        {qc && <span className="flex items-center gap-2"><Avatar user={qc} size={24} /><span className="text-label"><span className="font-medium">{qc.name}</span> <span className="text-ink-2">· QC</span></span></span>}
      </div>
    </>
  )
}

/** The stage in hand, and what the person looking can do about it */
export function UnitNow({ unit, ix }: { unit: Unit; ix: BuildIndex }) {
  const { db, user } = useScope()
  const [request, setRequest] = useState<InspectionKind | null>(null)
  const [waiting, setWaitingOpen] = useState(false)
  const project = db.projects.find((p) => p.id === unit.projectId)
  const cur = currentOf(ix, unit)
  const stage = cur ? ix.stages[cur.index] : undefined
  const insp = latestInspection(ix, cur?.record)
  const runsSite = user.id === unit.engineerId || user.id === project?.pmId || user.role === 'executive' || user.role === 'project_lead'
  const isQC = can(user, 'qc.inspect') || user.role === 'executive'
  const hasStore = db.boq.some((b) => b.projectId === unit.projectId)

  if (!cur || !stage) return <p className="rounded-panel bg-ok-soft p-4 text-label font-medium text-ok">Every stage approved. Ready for the buyers.</p>

  const s = cur.state
  const out: React.ReactNode[] = []
  if (runsSite) {
    if ((s === 'next' || s === 'waiting') && stage.by === 'survey') out.push(<Button key="sv" variant="primary" onClick={() => { act((db, me) => askSurvey(db, me, unit.id, stage.id)); toast('Survey team asked to mark') }}>Ask survey team to mark</Button>)
    else if ((s === 'next' || s === 'waiting') && stage.checkBefore) out.push(<Button key="cb" variant="primary" onClick={() => setRequest('before')}>Ask QC to check before start</Button>)
    else if (s === 'next' || s === 'waiting') out.push(<Button key="st" variant="primary" onClick={() => { act((db, me) => startStage(db, me, unit.id, stage.id)); toast(`${stage.name} started on ${unit.name}`) }}>{s === 'waiting' ? 'Material came, start' : 'Start work'}</Button>)
    if (s === 'in_progress') out.push(<Button key="rq" data-tour="unit-ask-qc" variant="primary" onClick={() => setRequest('after')}>Ask QC to inspect</Button>)
    if ((s === 'rework' || s === 'ncr') && insp) out.push(<Button key="fx" variant="primary" onClick={() => openInspection(insp.id)}>Fix faults</Button>)
    if (hasStore && stage.by !== 'survey' && s !== 'qc' && s !== 'rework' && s !== 'ncr') out.push(<Button key="mat" data-tour="unit-material" icon={<Package size={14} />} onClick={() => openMaterialRequest({ projectId: unit.projectId, unitId: unit.id, stageId: stage.id })}>Ask store for material</Button>)
    if ((s === 'next' || s === 'in_progress') && stage.by !== 'survey') out.push(<Button key="wt" data-tour="unit-waiting" onClick={() => setWaitingOpen(true)}>Waiting for material</Button>)
  }
  if (s === 'survey' && canMarkSurvey(user)) out.push(<Button key="mk" variant="primary" onClick={() => setRequest('survey')}>Marking done</Button>)
  if ((s === 'qc' || s === 'check_before') && insp && isQC) out.push(<Button key="in" variant="primary" onClick={() => openInspection(insp.id)}>Inspect</Button>)
  else if ((s === 'qc' || s === 'check_before' || s === 'rework' || s === 'ncr') && insp && !runsSite) out.push(<Button key="vw" onClick={() => openInspection(insp.id)}>Open {insp.code}</Button>)

  return (
    <div data-tour="unit-now" className="rounded-panel bg-surface p-4 shadow-card">
      <p className="text-meta font-medium text-ink-3">Now</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-lead font-semibold">{stage.name}</span>
        <Status tone={CELL[s].tone}>{CELL[s].label}</Status>
      </div>
      <p className="mt-1 text-meta text-ink-2">
        {s === 'waiting' && cur.record?.waitingFor ? `Waiting for ${cur.record.waitingFor.toLowerCase()}. ` : ''}
        {insp && insp.status === 'requested' ? `${insp.code} with ${db.users.find((u) => u.id === insp.inspectorId)?.name} for ${waitText(insp.requestedAt)}.` : ''}
        {insp && insp.status === 'rework' ? `${insp.observations.filter((o) => o.status === 'open').length} faults to fix from ${insp.code}.` : ''}
        {s === 'next' && stage.checkBefore ? 'QC checks steel and shuttering before work starts.' : ''}
        {s === 'next' && stage.by === 'survey' ? 'The survey team marks it, then QC checks the marking.' : ''}
        {stage.contractorId && s !== 'next' ? ` ${db.orgs.find((o) => o.id === stage.contractorId)?.name}.` : ''}
      </p>
      {out.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{out}</div>}
      {request && <RequestSheet unitId={unit.id} stageId={stage.id} kind={request} onClose={() => setRequest(null)} />}
      {waiting && <WaitingSheet unitId={unit.id} stageId={stage.id} onClose={() => setWaitingOpen(false)} />}
    </div>
  )
}

export function UnitSequence({ unit, ix }: { unit: Unit; ix: BuildIndex }) {
  const cur = currentOf(ix, unit)
  return (
    <ol>
      {ix.stages.map((s, k) => {
        const c = cellOf(ix, unit, k)
        const last = latestInspection(ix, c.record)
        const all = (c.record?.inspectionIds ?? []).map((iid) => ix.inspectionsById.get(iid)).filter(Boolean)
        return (
          <li key={s.id}>
            <button
              disabled={!last}
              onClick={() => last && openInspection(last.id)}
              className={cn('flex w-full items-center gap-3 rounded-control px-2 py-1.5 text-left', last && 'hover:bg-hover', k === cur?.index && 'bg-subtle')}
            >
              <span className={cn('size-3.5 shrink-0 rounded-[3px]', CELL[c.state].cls)} />
              <span className={cn('min-w-0 flex-1 truncate text-label', c.state === 'todo' && 'text-ink-3')}>{s.name}</span>
              <span className="shrink-0 text-meta text-ink-2">
                {c.state === 'done' ? (c.record?.approvedAt ? `Approved ${fmtDate(c.record.approvedAt)}` : 'Approved') : c.state === 'todo' || c.state === 'next' ? '' : CELL[c.state].label}
                {all.length > 0 && <span className="text-ink-3 max-md:hidden"> · {all.map((x) => x!.code).join(', ')}</span>}
              </span>
              {last && <ChevronRight size={14} className="shrink-0 text-ink-3" />}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

export function UnitDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { db } = useScope()
  const nav = useNavigate()
  const unit = db.units.find((u) => u.id === id)
  const ix = useBuildIndex(db, unit?.projectId)
  if (!unit || !ix) return null
  const project = db.projects.find((p) => p.id === unit.projectId)
  const page = () => {
    onClose()
    nav(`/projects/${unit.projectId}/units/${unit.id}`)
  }

  return (
    <Drawer label={unit.name} onClose={onClose}>
      <div className="flex items-center gap-2 px-3 pb-1 pt-[max(8px,var(--safe-top))] md:px-5 md:pt-3">
        <IconButton label="Back" onClick={onClose} className="md:hidden"><ArrowLeft size={19} /></IconButton>
        <p className="min-w-0 flex-1 truncate text-meta text-ink-2">
          <span className="font-medium text-ink">{wordsOf(ix).One}</span> · {project?.shortName}
        </p>
        <IconButton label={`Open the ${wordsOf(ix).one} page`} onClick={page}><Maximize2 size={16} /></IconButton>
        <IconButton label="Close" onClick={onClose} className="-mr-2 max-md:hidden"><X size={18} /></IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-[var(--safe-bottom)]">
        <div data-tour="unit-head" className="px-5 pb-4 pt-1"><UnitHeader unit={unit} ix={ix} compact /></div>
        <div className="mx-5"><UnitNow unit={unit} ix={ix} /></div>
        <div data-tour="unit-sequence" className="px-5 pb-6 pt-5">
          <div className="mb-2 flex items-baseline justify-between">
            <h3 className="text-label font-semibold">Sequence of work</h3>
            <button onClick={page} className="text-meta font-semibold text-tint">Materials and history</button>
          </div>
          <UnitSequence unit={unit} ix={ix} />
        </div>
      </div>
    </Drawer>
  )
}

/** Mounted once in the shell: a villa, an inspection or a store form can be opened from any screen */
export function BuildOverlays() {
  const { unitId, inspectionId, close } = useBuildUI()
  return (
    <>
      {unitId && <UnitDrawer id={unitId} onClose={close} />}
      {inspectionId && <InspectionSheet id={inspectionId} onClose={() => useBuildUI.setState({ inspectionId: null })} />}
      <StoresOverlays />
    </>
  )
}
