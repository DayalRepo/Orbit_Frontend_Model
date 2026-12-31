import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronRight, Flame, HardHat, Plus, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Empty, Panel, Section, Status } from '@/components/ui/display'
import { AllClearDoodle } from '@/components/ui/illustrations'
import { WorkRow } from '@/components/records/WorkRow'
import { cn, fmtDate } from '@/utils/format'
import type { Scope } from '@/utils/scope'
import { rank, toWorkItems } from '@/utils/work-items'
import type { SafetyInspection, SafetyInspectionKind } from '@/types'
import { OrbitSummary } from '@/features/home/DaySummary'
import { SafetyFormSheet, SafetyRecordRow } from './SafetySection'

function KpiCell({ to, value, label, note, alert }: { to: string; value: number | string; label: string; note: string; alert?: boolean }) {
  return (
    <Link to={to} className="group flex min-w-0 flex-col justify-between px-2 py-3 transition-colors hover:bg-hover sm:px-3.5">
      <span className={cn('text-[19px] font-semibold leading-none tracking-[-0.02em] tnum sm:text-[22px]', alert ? 'text-accent' : 'text-ink')}>{value}</span>
      <span className="mt-1.5 truncate text-[11px] font-semibold leading-tight text-ink sm:text-[12.5px]">{label}</span>
      <span className="mt-0.5 truncate text-[10.5px] leading-tight text-ink-2 sm:text-meta">{note}</span>
    </Link>
  )
}

function SeeAll({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="inline-flex min-h-8 items-center gap-0.5 rounded-control px-1.5 text-label font-semibold text-tint hover:bg-tint-soft">
      <span>{label}</span>
      <ChevronRight size={15} strokeWidth={2} />
    </Link>
  )
}

export function SafetyHome({ scope }: { scope: Scope }) {
  const { db, view, selected, allowed } = scope
  const primaryProject = selected ?? allowed.projects[0]
  const [creating, setCreating] = useState<SafetyInspectionKind | null>(null)
  const [selectedRec, setSelectedRec] = useState<SafetyInspection | null>(null)

  const projectIds = useMemo(() => new Set(view.projects.map((p) => p.id)), [view.projects])
  const records = useMemo(
    () => (db.safetyInspections ?? []).filter((r) => projectIds.has(r.projectId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db.safetyInspections, projectIds],
  )
  const items = useMemo(() => toWorkItems(view, db, false), [view, db])
  const openHazards = useMemo(
    () => items.filter((i) => i.kind === 'issue' && !i.isDone && db.issues.find((x) => x.id === i.ref.id)?.category === 'Safety').sort(rank),
    [items, db.issues],
  )
  const activePtws = records.filter((r) => r.kind === 'ptw' && r.status === 'active')
  const openNcrs = (view.ncrs ?? []).filter((n) => n.status !== 'closed' && n.status !== 'void')
  const minSafeDays = view.projects.length ? Math.min(...view.projects.map((p) => p.safeDays)) : 0
  const base = primaryProject ? `/projects/${primaryProject.id}` : '/projects'

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-7 px-4 py-4 md:px-8 md:py-8">
      <h1 className="sr-only">Safety Home</h1>
      <OrbitSummary projectId={selected?.id ?? 'all'} />

      <Panel>
        <div className="flex items-center gap-3 border-b border-line px-3.5 py-3 sm:px-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-ok-soft text-ok">
            <ShieldCheck size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">
              {selected ? `${selected.shortName} Safety & HSE` : `Site Safety · ${view.projects.length} projects`}
            </p>
            <p className="truncate text-meta text-ink-2 tnum">
              {records.length} inspections & permits · {openHazards.length} open hazards
            </p>
          </div>
          {primaryProject && (
            <Link
              to={`${base}/safety`}
              aria-label="Open safety hub"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2.5 text-label font-semibold text-tint transition-colors hover:bg-tint-soft sm:min-h-9 sm:px-3"
            >
              <HardHat size={15} strokeWidth={1.9} />
              <span className="max-sm:sr-only">Safety hub</span>
              <ArrowUpRight size={14} strokeWidth={2} />
            </Link>
          )}
        </div>
        <div className="grid grid-cols-4 divide-x divide-line">
          <KpiCell to={`${base}/safety`} value={minSafeDays} label="Safe days" note="Incident free" />
          <KpiCell to="/work" value={openHazards.length} label="Hazards" alert={openHazards.length > 0} note={openHazards.length ? 'Open issues' : 'Clear'} />
          <KpiCell to={`${base}/safety`} value={activePtws.length} label="Active PTW" note={activePtws.length ? 'Permits live' : 'None'} />
          <KpiCell to={`${base}/ncrs`} value={openNcrs.length} label="Open NCRs" alert={openNcrs.length > 0} note="Quality/HSE" />
        </div>
      </Panel>

      <Section
        title={openHazards.length ? `Open safety hazards · ${openHazards.length}` : 'Open safety hazards'}
        action={
          <div className="flex items-center gap-2">
            {primaryProject && (
              <Button size="sm" icon={<Plus size={13} />} onClick={() => setCreating('hazard_audit')}>
                Log hazard
              </Button>
            )}
            <SeeAll to="/work" label="All work" />
          </div>
        }
      >
        <Panel>
          {openHazards.length === 0 ? (
            <Empty text="No open safety hazards on site." illustration={<AllClearDoodle width={92} />} />
          ) : (
            openHazards.slice(0, 5).map((item) => <WorkRow key={item.ref.id} item={item} showProject={view.projects.length > 1} />)
          )}
        </Panel>
      </Section>

      <Section
        title={activePtws.length ? `Active Permits-to-Work (PTW) · ${activePtws.length}` : 'Active Permits-to-Work (PTW)'}
        action={
          <div className="flex items-center gap-2">
            {primaryProject && (
              <Button size="sm" icon={<Flame size={13} />} onClick={() => setCreating('ptw')}>
                Issue PTW
              </Button>
            )}
            <SeeAll to={`${base}/safety`} label="See all" />
          </div>
        }
      >
        <Panel>
          {activePtws.length === 0 ? (
            <Empty text="No active Permits-to-Work right now." />
          ) : (
            activePtws.slice(0, 5).map((r) => <SafetyRecordRow key={r.id} rec={r} scope={scope} onSelect={setSelectedRec} />)
          )}
        </Panel>
      </Section>

      <Section
        title="Recent safety walks & toolbox talks"
        action={
          primaryProject ? (
            <Button size="sm" variant="primary" icon={<Plus size={13} />} onClick={() => setCreating('inspection')}>
              Log inspection
            </Button>
          ) : undefined
        }
      >
        <Panel>
          {records.filter((r) => r.kind !== 'ptw').length === 0 ? (
            <Empty text="No safety walks or toolbox talks logged yet." />
          ) : (
            records.filter((r) => r.kind !== 'ptw').slice(0, 6).map((r) => <SafetyRecordRow key={r.id} rec={r} scope={scope} onSelect={setSelectedRec} />)
          )}
        </Panel>
      </Section>

      {openNcrs.length > 0 && (
        <Section title={`Open NCRs · ${openNcrs.length}`} action={<SeeAll to={`${base}/ncrs`} label="All NCRs" />}>
          <Panel>
            {openNcrs.slice(0, 4).map((ncr) => (
              <Link key={ncr.id} to={`/projects/${ncr.projectId}/ncrs`} className="flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 hover:bg-hover sm:px-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-code text-meta font-semibold text-ink-2">{ncr.ncrCode}</span>
                    <Status tone={ncr.severity === 'critical' ? 'bad' : 'accent'}>{ncr.severity}</Status>
                  </div>
                  <p className="mt-0.5 truncate text-[14px] font-semibold text-ink">{ncr.title}</p>
                  <p className="mt-0.5 truncate text-meta text-ink-2">{ncr.location} · Fix by {fmtDate(ncr.fixBy)}</p>
                </div>
                <ChevronRight size={15} className="shrink-0 text-ink-3" />
              </Link>
            ))}
          </Panel>
        </Section>
      )}

      {creating && primaryProject && <SafetyFormSheet projectId={primaryProject.id} initialKind={creating} scope={scope} onClose={() => setCreating(null)} />}
      {selectedRec && primaryProject && (
        <SafetyFormSheet projectId={selectedRec.projectId} initialKind={selectedRec.kind} scope={scope} onClose={() => setSelectedRec(null)} />
      )}
    </div>
  )
}
