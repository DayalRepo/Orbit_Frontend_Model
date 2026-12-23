import { lazy, Suspense, useEffect } from 'react'
import { ArrowLeft, Package } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, IconButton } from '@/components/ui/controls'
import { Empty, Panel, Section } from '@/components/ui/display'
import { AttachmentGallery } from '@/components/media/AttachmentGallery'
import { useOrbit } from '@/store/useOrbitStore'
import { fmtQty, unitUse } from '@/store/stores'
import { cn, fmtDate } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { openMaterialRequest } from '@/features/stores/ui'
import { RequestRow } from '@/features/stores/StoresSection'
import { currentOf, isTowerSite, useBuildIndex, wordsOf } from './model'
import { SiteMap } from './SiteMap'
import { PhotoStrip } from './InspectionSheet'
import { InspectionRow } from './QualitySection'
import { UnitHeader, UnitNow, UnitSequence } from './UnitDrawer'

const Unit3DViewer = lazy(() =>
  import('@/features/site-3d/components/Unit3DViewer').then((m) => ({ default: m.Unit3DViewer })),
)

/** Everything about one villa: where it is, its QC history, and the material it has had against its BOQ share */
export function UnitPage() {
  const { projectId, unitId } = useParams()
  const scope = useScope()
  const { db, user, allowed } = scope
  const nav = useNavigate()
  const setProject = useOrbit((s) => s.setProject)
  const project = allowed.projects.find((p) => p.id === projectId)
  const unit = db.units.find((u) => u.id === unitId && u.projectId === projectId)
  const ix = useBuildIndex(db, project ? project.id : undefined)

  useEffect(() => {
    if (project && scope.selection !== project.id) setProject(project.id)
  }, [project, scope.selection, setProject])

  if (!project || !unit || !ix) {
    return <Empty className="pt-24" text="You cannot open this unit." action={<Button onClick={() => nav('/projects')}>Back</Button>} />
  }

  const cur = currentOf(ix, unit)
  const stage = cur ? ix.stages[cur.index] : undefined
  const runsSite = user.id === unit.engineerId || user.id === project.pmId || user.role === 'executive'
  const inspections = ix.inspections.filter((i) => i.unitId === unit.id).sort((a, b) => (b.decidedAt ?? b.requestedAt).localeCompare(a.decidedAt ?? a.requestedAt))
  const items = db.boq.filter((b) => b.projectId === project.id)
  // Material for the stage in hand first, then everything this villa has had
  const rows = items
    .map((it) => ({ it, ...unitUse(db, it, unit), now: !!stage && !!it.stageIds?.includes(stage.id) }))
    .filter((r) => r.now || r.issued > 0 || r.asked > 0)
    .sort((a, b) => Number(b.now) - Number(a.now))
  const requests = db.storeRequests.filter((r) => r.unitId === unit.id)
  const issues = db.issueNotes.filter((n) => n.unitId === unit.id)

  const w = wordsOf(ix)
  const photos = inspections.flatMap((i) => i.photos.filter((p) => p.thumb)).slice(0, 8)
  const near = (u: typeof unit) => !unit.floor || Math.abs((u.floor ?? 0) - unit.floor) <= 3
  const unitNcrs = (db.ncrs ?? []).filter((n) => n.unitId === unit.id && n.status !== 'closed' && n.status !== 'void')
  const towerSite = isTowerSite(ix)

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-4 max-md:pb-28 md:px-8 md:py-7">
      <IconButton label={`Back to ${w.many}`} onClick={() => nav(`/projects/${project.id}/units`)} className="-ml-2 mb-1 md:hidden"><ArrowLeft size={18} /></IconButton>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
        <div className="min-w-0 space-y-4">
          <div className="rounded-panel bg-surface p-4 shadow-card md:p-5">
            <UnitHeader unit={unit} ix={ix} />
            {photos.length > 0 && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="mb-2 text-meta font-medium text-ink-3">Photos</p>
                <PhotoStrip photos={photos} size={88} />
              </div>
            )}
          </div>
          <Suspense fallback={<div className="flex h-[300px] items-center justify-center rounded-panel bg-subtle text-label text-ink-2">Loading 3D villa model…</div>}>
            <Unit3DViewer
              unit={unit}
              totalStages={ix.stages.length}
              activeStageName={stage?.name}
              statusLabel={cur ? cur.state.replace('_', ' ') : 'Completed'}
              isTowerFloor={towerSite}
              ncrCount={unitNcrs.length}
            />
          </Suspense>
        </div>
        <Section title="Where it is" action={<Link to={`/projects/${project.id}/units`} className="text-label font-medium text-tint hover:underline">All {w.many}</Link>} className="min-w-0">
          <SiteMap ix={ix} zones={[unit.zoneId]} only={near} focus={unit.id} dense legend={false} onOpen={(u) => nav(`/projects/${project.id}/units/${u.id}`)} />
          <div className="mt-4">
            <AttachmentGallery projectId={project.id} entityKind="unit" entityId={unit.id} />
          </div>
        </Section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6">
          <UnitNow unit={unit} ix={ix} />
          {items.length > 0 && (
            <>
          <Section
            title={`Material for this ${w.one}`}
            action={runsSite && items.length > 0 ? <Button size="sm" variant="ghost" icon={<Package size={14} />} onClick={() => openMaterialRequest({ projectId: project.id, unitId: unit.id, stageId: stage?.id })}>Ask store</Button> : undefined}
          >
            <Panel>
              {rows.length === 0 && <Empty text={`No material issued to this ${w.one} in Orbit yet.`} />}
              {rows.map(({ it, norm, issued, asked, now }) => {
                const used = issued + asked
                const over = norm > 0 && used > norm * 1.03
                return (
                  <div key={it.id} className="border-b border-line px-4 py-3 last:border-b-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-label font-medium">{it.name}{now && <span className="ml-2 rounded-[4px] bg-tint-soft px-1.5 py-px text-micro font-semibold text-tint">{stage?.name}</span>}</span>
                      <span className={cn('shrink-0 text-meta tnum', over ? 'font-semibold text-accent' : 'text-ink-2')}>{fmtQty(issued, it.unit)}{asked ? ` + ${fmtQty(asked, it.unit)} asked` : ''} of {fmtQty(norm, it.unit)}</span>
                    </div>
                    <span className="mt-1.5 flex h-[6px] overflow-hidden rounded-full bg-subtle">
                      <span className={cn('h-full', over ? 'bg-accent' : 'bg-ink-3/60')} style={{ width: `${norm ? Math.min(100, (issued / norm) * 100) : 0}%` }} />
                      <span className="h-full bg-warn/50" style={{ width: `${norm ? Math.min(100, (asked / norm) * 100) : 0}%` }} />
                    </span>
                    {over && <p className="mt-1 text-meta text-accent">Over this {w.one}'s BOQ share{unit.change ? `. ${unit.change}.` : '.'}</p>}
                  </div>
                )
              })}
            </Panel>
            <p className="mt-2 text-meta text-ink-2">The full bar is this {w.one}'s BOQ share for a {unit.typology}. Issues before the move from RealX count toward the project, not the {w.one}.</p>
          </Section>
            </>
          )}
          {requests.length > 0 && (
            <Section title="Material requests">
              <Panel>{requests.map((r) => <RequestRow key={r.id} r={r} db={db} keeper={false} />)}</Panel>
            </Section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Section title="Sequence of work">
            <Panel className="p-2"><UnitSequence unit={unit} ix={ix} /></Panel>
          </Section>
          <Section title="QC history">
            <Panel>{inspections.length ? inspections.map((i) => <InspectionRow key={i.id} i={i} db={db} />) : <Empty text="No inspections yet." />}</Panel>
          </Section>
          {issues.length > 0 && (
            <Section title="Issued from store">
              <Panel>
                {issues.map((n) => {
                  const it = db.boq.find((b) => b.id === n.itemId)!
                  return (
                    <div key={n.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
                      <span className="min-w-0"><span className="block truncate text-label">{it.name}, {fmtQty(n.qty, it.unit)}</span><span className="block text-meta text-ink-2">{n.code} · {n.takenBy}</span></span>
                      <span className="shrink-0 text-meta text-ink-2">{fmtDate(n.at)}</span>
                    </div>
                  )
                })}
              </Panel>
            </Section>
          )}
        </div>
      </div>
    </div>
  )
}
