import { useMemo, type ReactNode } from 'react'
import { Section } from '@/components/ui/display'
import type { ID } from '@/types'
import { openInspection, type BuildIndex } from './model'

/**
 * The latest photos sent with inspections, newest first. Each opens the
 * inspection it came with, so a picture always leads to the work behind it.
 */
export function FromSite({ ix, unitIds, limit = 8, title = 'From site', action }: { ix: BuildIndex; unitIds?: ID[]; limit?: number; title?: string; action?: ReactNode }) {
  const shots = useMemo(() => {
    const only = unitIds ? new Set(unitIds) : undefined
    const seen = new Set<string>()
    const out: { id: string; src: string; inspection: string; caption: string; when: string }[] = []
    const list = ix.inspections.filter((i) => !only || only.has(i.unitId)).sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
    for (const i of list) {
      const p = i.photos.find((x) => x.thumb && !seen.has(x.thumb))
      if (!p?.thumb) continue
      // Different pictures side by side, not the same one twice
      seen.add(p.thumb)
      const unit = ix.units.find((u) => u.id === i.unitId)
      const stage = ix.stages.find((s) => s.id === i.stageId)
      out.push({ id: p.id, src: p.thumb, inspection: i.id, caption: `${unit?.name ?? ''} · ${stage?.name ?? ''}`, when: i.code })
      if (out.length >= limit) break
    }
    // Whole rows of four only, so the grid never ends half empty
    return out.length >= 4 ? out.slice(0, Math.floor(out.length / 4) * 4) : out
  }, [ix, unitIds, limit])

  if (!shots.length) return null
  return (
    <Section title={title} action={action}>
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {shots.map((s) => (
        <button key={s.id} type="button" onClick={() => openInspection(s.inspection)} className="group relative aspect-[4/3] overflow-hidden rounded-panel bg-subtle shadow-card">
          <img src={s.src} alt={s.caption} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
          <span className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1.5 text-left">
            <span className="block truncate text-micro font-semibold text-white">{s.caption}</span>
            <span className="block truncate text-[10px] text-white/75 tnum">{s.when}</span>
          </span>
        </button>
      ))}
    </div>
    </Section>
  )
}
