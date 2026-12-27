import { useMemo, useState, type ReactNode } from 'react'
import { FileText, Film, Image as ImageIcon, Play } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Chip, Panel, Section } from '@/components/ui/display'
import { Sheet } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { fmtDate } from '@/utils/format'
import type { ID } from '@/types'
import { openInspection, type BuildIndex } from './model'

type SiteMediaKind = 'image' | 'video' | 'document'

interface SiteFeedItem {
  id: string
  kind: SiteMediaKind
  title: string
  meta: string
  src?: string
  inspectionId?: ID
  documentId?: ID
  at: string
}

/**
 * Organized "From site" media feed: inspection photos, uploaded site images,
 * site walkthrough videos, and latest drawings/documents from Cloudflare D1/R2.
 */
export function FromSite({
  ix,
  projectId,
  unitIds,
  limit = 8,
  title = 'From site',
  action,
}: {
  ix?: BuildIndex
  projectId?: ID
  unitIds?: ID[]
  limit?: number
  title?: string
  action?: ReactNode
}) {
  const nav = useNavigate()
  const db = useOrbit((s) => s.db)
  const [tab, setTab] = useState<'all' | SiteMediaKind>('all')
  const [preview, setPreview] = useState<SiteFeedItem | null>(null)
  const resolvedProjectId = projectId ?? ix?.projectId

  const items = useMemo<SiteFeedItem[]>(() => {
    const only = unitIds ? new Set(unitIds) : undefined
    const seen = new Set<string>()
    const out: SiteFeedItem[] = []

    if (ix) {
      const list = ix.inspections
        .filter((i) => !only || only.has(i.unitId))
        .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
      for (const i of list) {
        const p = i.photos.find((x) => x.thumb && !seen.has(x.thumb))
        if (!p?.thumb) continue
        seen.add(p.thumb)
        const unit = ix.units.find((u) => u.id === i.unitId)
        const stage = ix.stages.find((s) => s.id === i.stageId)
        out.push({
          id: `insp-${p.id}`,
          kind: 'image',
          src: p.thumb,
          inspectionId: i.id,
          title: `${unit?.name ?? 'Unit'} · ${stage?.name ?? 'Inspection'}`,
          meta: i.code,
          at: i.requestedAt,
        })
      }
    }

    if (resolvedProjectId) {
      for (const m of db.mediaAttachments ?? []) {
        if (m.projectId !== resolvedProjectId) continue
        const src = m.thumbUrl || m.url
        if (src && seen.has(src)) continue
        if (src) seen.add(src)
        out.push({
          id: `med-${m.id}`,
          kind: m.mediaType === 'video' ? 'video' : m.mediaType === 'document' ? 'document' : 'image',
          src,
          title: m.title || m.fileName,
          meta: `${m.entityKind.replace('_', ' ')} · ${fmtDate(m.createdAt)}`,
          at: m.createdAt,
        })
      }

      if (!only) {
        for (const d of db.documents.filter((x) => x.projectId === resolvedProjectId).slice(0, 6)) {
          out.push({
            id: `doc-${d.id}`,
            kind: 'document',
            documentId: d.id,
            title: d.name,
            meta: `${d.category}${d.revision ? ` · ${d.revision}` : ''} · ${fmtDate(d.at)}`,
            at: d.at,
          })
        }
      }
    }

    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  }, [ix, unitIds, resolvedProjectId, db.mediaAttachments, db.documents])

  const images = items.filter((x) => x.kind === 'image')
  const videos = items.filter((x) => x.kind === 'video')
  const docs = items.filter((x) => x.kind === 'document')

  const filtered = useMemo(() => {
    const base = tab === 'all' ? items : items.filter((x) => x.kind === tab)
    return base.slice(0, limit)
  }, [items, tab, limit])

  if (!items.length) return null

  const openItem = (item: SiteFeedItem) => {
    if (item.inspectionId) {
      openInspection(item.inspectionId)
      return
    }
    if (item.documentId && resolvedProjectId) {
      nav(`/projects/${resolvedProjectId}/documents`)
      return
    }
    setPreview(item)
  }

  return (
    <Section title={title} action={action}>
      {(videos.length > 0 || docs.length > 0) && (
        <div className="no-scrollbar mb-2.5 flex items-center gap-1.5 overflow-x-auto">
          <Chip active={tab === 'all'} count={items.length} onClick={() => setTab('all')}>All</Chip>
          {images.length > 0 && <Chip active={tab === 'image'} count={images.length} onClick={() => setTab('image')}>Images</Chip>}
          {videos.length > 0 && <Chip active={tab === 'video'} count={videos.length} onClick={() => setTab('video')}>Videos</Chip>}
          {docs.length > 0 && <Chip active={tab === 'document'} count={docs.length} onClick={() => setTab('document')}>Documents</Chip>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {filtered.map((s) =>
          s.kind === 'document' ? (
            <button
              key={s.id}
              type="button"
              onClick={() => openItem(s)}
              className="group flex aspect-[4/3] flex-col justify-between rounded-panel border border-line bg-surface p-3 text-left shadow-card transition-colors hover:bg-hover"
            >
              <span className="flex size-8 items-center justify-center rounded-control bg-subtle text-tint">
                <FileText size={16} />
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-ink">{s.title}</span>
                <span className="mt-0.5 block truncate text-[10.5px] text-ink-2 tnum">{s.meta}</span>
              </span>
            </button>
          ) : (
            <button
              key={s.id}
              type="button"
              onClick={() => openItem(s)}
              className="group relative aspect-[4/3] overflow-hidden rounded-panel bg-subtle shadow-card"
            >
              {s.src ? (
                <img src={s.src} alt={s.title} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
              ) : (
                <span className="flex size-full items-center justify-center text-ink-3">
                  {s.kind === 'video' ? <Film size={24} /> : <ImageIcon size={24} />}
                </span>
              )}
              {s.kind === 'video' && (
                <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-black/70 text-white">
                  <Play size={13} fill="currentColor" />
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-black/60 px-2 py-1.5 text-left">
                <span className="block truncate text-micro font-semibold text-white">{s.title}</span>
                <span className="block truncate text-[10px] text-white/80 tnum">{s.meta}</span>
              </span>
            </button>
          ),
        )}
      </div>

      {preview && (
        <Sheet title={preview.title} subtitle={preview.meta} onClose={() => setPreview(null)}>
          <Panel className="overflow-hidden">
            {preview.kind === 'video' && preview.src ? (
              <video src={preview.src} controls playsInline className="max-h-[60vh] w-full bg-black" />
            ) : preview.src ? (
              <img src={preview.src} alt={preview.title} className="max-h-[60vh] w-full object-contain bg-canvas" />
            ) : (
              <div className="p-6 text-center text-label text-ink-2">Preview unavailable for this attachment.</div>
            )}
          </Panel>
        </Sheet>
      )}
    </Section>
  )
}
