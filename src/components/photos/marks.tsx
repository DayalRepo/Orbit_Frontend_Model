import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Circle, MapPin, PenLine, Trash2, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { fullSize } from '@/utils/siteHelpers'
import { nowISO } from '@/data/clock'
import { cn } from '@/utils/format'
import type { ID, MarkColour, MarkTool, Photo, PhotoMark } from '@/types'

/**
 * Marks drawn on a photo: a numbered pin, an arrow, a circle or a freehand line, each
 * with an optional comment. Points are stored as fractions of the photo, so the same
 * marks sit right on a thumbnail, the full photo and the printed QC report.
 */

export const MARK_HEX: Record<MarkColour, string> = { red: '#E5322D', yellow: '#F2C200', blue: '#2F6BFF' }
const W = 1000

export const photoSrc = (p: Photo) => (p.thumb ? fullSize(p.thumb) : '')

/** Where a mark's number sits */
function anchor(m: PhotoMark): [number, number] {
  if (m.tool === 'circle' && m.points.length >= 2) return [Math.min(m.points[0][0], m.points[1][0]), Math.min(m.points[0][1], m.points[1][1])]
  return m.points[0]
}

function shape(m: PhotoMark, h: number, n: number, sw: number) {
  const c = MARK_HEX[m.colour]
  const P = m.points.map(([x, y]) => [x * W, y * h] as const)
  const badge = (x: number, y: number, r = sw * 3.4) => (
    <g key="b">
      <circle cx={x} cy={y} r={r} fill={c} stroke="#fff" strokeWidth={sw * 0.55} />
      <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={r * 1.15} fontWeight={600} fill={m.colour === 'yellow' ? '#1b1a18' : '#fff'} fontFamily="Inter, system-ui, sans-serif">{n}</text>
    </g>
  )
  const halo = { stroke: 'rgba(0,0,0,.35)', strokeWidth: sw * 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const line = { stroke: c, strokeWidth: sw, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (m.tool === 'pin') {
    const [x, y] = P[0]
    const r = sw * 4.2
    return <g>{<path d={`M${x} ${y} l${-r * 0.7} ${-r * 1.3} a${r} ${r} 0 1 1 ${r * 1.4} 0 z`} fill={c} stroke="#fff" strokeWidth={sw * 0.5} />}<text x={x} y={y - r * 1.9} dy="0.36em" textAnchor="middle" fontSize={r * 1.05} fontWeight={600} fill={m.colour === 'yellow' ? '#1b1a18' : '#fff'} fontFamily="Inter, system-ui, sans-serif">{n}</text></g>
  }
  if (m.tool === 'arrow' && P.length >= 2) {
    const [[x1, y1], [x2, y2]] = P
    const a = Math.atan2(y2 - y1, x2 - x1)
    const hl = sw * 4.5
    const head = `M${x2 - hl * Math.cos(a - 0.45)} ${y2 - hl * Math.sin(a - 0.45)} L${x2} ${y2} L${x2 - hl * Math.cos(a + 0.45)} ${y2 - hl * Math.sin(a + 0.45)}`
    return <g><path d={`M${x1} ${y1} L${x2} ${y2} ${head}`} {...halo} /><path d={`M${x1} ${y1} L${x2} ${y2} ${head}`} {...line} />{badge(x1, y1)}</g>
  }
  if (m.tool === 'circle' && P.length >= 2) {
    const [[x1, y1], [x2, y2]] = P
    const e = { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, rx: Math.abs(x2 - x1) / 2, ry: Math.abs(y2 - y1) / 2 }
    const [bx, by] = anchor(m)
    return <g><ellipse {...e} {...halo} /><ellipse {...e} {...line} />{badge(bx * W, by * h)}</g>
  }
  if (m.tool === 'pen' && P.length >= 2) {
    const d = P.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
    return <g><path d={d} {...halo} /><path d={d} {...line} />{badge(P[0][0], P[0][1])}</g>
  }
  return null
}

/** The marks over a photo shown at its own shape. `aspect` is height over width. */
export function MarkLayer({ marks, aspect, selected, className }: { marks: PhotoMark[]; aspect: number; selected?: ID | null; className?: string }) {
  const h = W * aspect
  const sw = W * 0.0065
  return (
    <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" className={cn('pointer-events-none absolute inset-0 size-full', className)} aria-hidden>
      {marks.map((m, i) => (
        <g key={m.id} opacity={selected && selected !== m.id ? 0.55 : 1}>{shape(m, h, i + 1, selected === m.id ? sw * 1.25 : sw)}</g>
      ))}
    </svg>
  )
}

/** The same marks as an SVG string, for the printed report */
export function marksSvg(marks: PhotoMark[], aspect: number) {
  const h = W * aspect
  const sw = W * 0.0065
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  const body = marks.map((m, i) => {
    const c = MARK_HEX[m.colour]
    const n = i + 1
    const P = m.points.map(([x, y]) => [x * W, y * h])
    const fg = m.colour === 'yellow' ? '#1b1a18' : '#fff'
    const badge = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="${sw * 3.4}" fill="${c}" stroke="#fff" stroke-width="${sw * 0.55}"/><text x="${x}" y="${y}" dy="0.36em" text-anchor="middle" font-size="${sw * 3.9}" font-weight="700" fill="${fg}" font-family="Inter, sans-serif">${n}</text>`
    const st = `fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`
    if (m.tool === 'pin') { const [x, y] = P[0]; const r = sw * 4.2; return `<path d="M${x} ${y} l${-r * 0.7} ${-r * 1.3} a${r} ${r} 0 1 1 ${r * 1.4} 0 z" fill="${c}" stroke="#fff" stroke-width="${sw * 0.5}"/><text x="${x}" y="${y - r * 1.9}" dy="0.36em" text-anchor="middle" font-size="${r * 1.05}" font-weight="700" fill="${fg}" font-family="Inter, sans-serif">${n}</text>` }
    if (m.tool === 'arrow' && P.length > 1) { const [[x1, y1], [x2, y2]] = P; const a = Math.atan2(y2 - y1, x2 - x1); const hl = sw * 4.5; return `<path d="M${x1} ${y1} L${x2} ${y2} M${x2 - hl * Math.cos(a - 0.45)} ${y2 - hl * Math.sin(a - 0.45)} L${x2} ${y2} L${x2 - hl * Math.cos(a + 0.45)} ${y2 - hl * Math.sin(a + 0.45)}" ${st}/>${badge(x1, y1)}` }
    if (m.tool === 'circle' && P.length > 1) { const [[x1, y1], [x2, y2]] = P; return `<ellipse cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" rx="${Math.abs(x2 - x1) / 2}" ry="${Math.abs(y2 - y1) / 2}" ${st}/>${badge(Math.min(x1, x2), Math.min(y1, y2))}` }
    if (m.tool === 'pen' && P.length > 1) return `<path d="${P.map(([x, y], k) => `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')}" ${st}/>${badge(P[0][0], P[0][1])}`
    return ''
  }).join('')
  return { svg: `<svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%">${body}</svg>`, comments: marks.map((m, i) => (m.comment ? `<li><b>${i + 1}.</b> ${esc(m.comment)}</li>` : '')).join('') }
}

/** Remember each photo's shape once it has loaded, so marks can be drawn before the image is open again */
const ASPECT = new Map<string, number>()
export function aspectOf(src: string) { return ASPECT.get(src) ?? 0.75 }
export function useAspect(src: string) {
  const [a, setA] = useState(() => ASPECT.get(src) ?? 0)
  useEffect(() => {
    if (!src || ASPECT.has(src)) { setA(ASPECT.get(src) ?? 0.75); return }
    const img = new Image()
    img.onload = () => { const v = img.naturalHeight / img.naturalWidth || 0.75; ASPECT.set(src, v); setA(v) }
    img.src = src
  }, [src])
  return a || 0.75
}

const TOOLS: { v: MarkTool; label: string; icon: React.ReactNode }[] = [
  { v: 'pin', label: 'Pin', icon: <MapPin size={17} /> },
  { v: 'arrow', label: 'Arrow', icon: <ArrowUpRight size={17} /> },
  { v: 'circle', label: 'Circle', icon: <Circle size={17} /> },
  { v: 'pen', label: 'Draw', icon: <PenLine size={17} /> },
]

/**
 * Mark up a photo: pick a tool, draw on the photo, write what is wrong next to the
 * number. Replaces drawing on a photo by hand and pasting it into a Word file.
 */
export function PhotoMarkup({ photo, me, onSave, onClose }: { photo: Photo; me: ID; onSave: (marks: PhotoMark[]) => void; onClose: () => void }) {
  const src = photoSrc(photo)
  const aspect = useAspect(src)
  const [marks, setMarks] = useState<PhotoMark[]>(photo.marks ?? [])
  const [tool, setTool] = useState<MarkTool>('circle')
  const [colour, setColour] = useState<MarkColour>('red')
  const [selected, setSelected] = useState<ID | null>(null)
  const [drawing, setDrawing] = useState<PhotoMark | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const inputs = useRef(new Map<ID, HTMLTextAreaElement>())
  const changed = JSON.stringify(marks) !== JSON.stringify(photo.marks ?? [])

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); setMarks((m) => m.slice(0, -1)) }
    }
    window.addEventListener('keydown', fn)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', fn); document.body.style.overflow = prev }
  }, [onClose])

  useEffect(() => { if (selected) inputs.current.get(selected)?.focus() }, [selected])

  const at = (e: RPointerEvent): [number, number] => {
    const r = box.current!.getBoundingClientRect()
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]
  }
  const down = (e: RPointerEvent) => {
    e.preventDefault()
    // Keep drawing when the finger leaves the photo; some pointers cannot be captured
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId) } catch { /* not capturable */ }
    const p = at(e)
    const m: PhotoMark = { id: `mk-${Date.now()}-${Math.floor(Math.random() * 1e4)}`, tool, colour, points: tool === 'pin' ? [p] : [p, p], byId: me, at: nowISO() }
    if (tool === 'pin') { setMarks((x) => [...x, m]); setSelected(m.id); return }
    draft(m)
  }
  // The mark being drawn lives in a ref too, so fast pointer events never read a stale one
  const live = useRef<PhotoMark | null>(null)
  const draft = (m: PhotoMark | null) => { live.current = m; setDrawing(m) }
  const move = (e: RPointerEvent) => {
    const d = live.current
    if (!d) return
    const p = at(e)
    if (d.tool === 'pen') {
      const last = d.points[d.points.length - 1]
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.004) draft({ ...d, points: [...d.points, p] })
    } else draft({ ...d, points: [d.points[0], p] })
  }
  const up = () => {
    const d = live.current
    if (!d) return
    const [a, b] = [d.points[0], d.points[d.points.length - 1]]
    const big = d.tool === 'pen' ? d.points.length > 3 : Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.025
    if (big) { setMarks((x) => [...x, d]); setSelected(d.id) }
    draft(null)
  }
  const shown = drawing ? [...marks, drawing] : marks

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Mark up ${photo.name}`} className="fixed inset-0 z-[90] flex animate-fade flex-col bg-[#111110] text-white md:flex-row">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-1 px-3 py-2 md:px-4">
          <div className="flex items-center gap-1 rounded-[10px] bg-white/10 p-1" role="radiogroup" aria-label="Tool">
            {TOOLS.map((t) => (
              <button key={t.v} type="button" role="radio" aria-checked={tool === t.v} aria-label={t.label} title={t.label} onClick={() => setTool(t.v)} className={cn('flex h-9 items-center gap-1.5 rounded-[7px] px-2.5 text-label font-medium transition-colors max-md:h-10', tool === t.v ? 'bg-white text-[#111110]' : 'text-white/80 hover:bg-white/10')}>
                {t.icon}<span className="max-sm:hidden">{t.label}</span>
              </button>
            ))}
          </div>
          <div className="ml-1 flex items-center gap-1.5 px-1.5" role="radiogroup" aria-label="Colour">
            {(Object.keys(MARK_HEX) as MarkColour[]).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={colour === c} aria-label={c} onClick={() => setColour(c)} className={cn('size-6 rounded-full ring-offset-2 ring-offset-[#111110] transition-shadow max-md:size-7', colour === c && 'ring-2 ring-white')} style={{ background: MARK_HEX[c] }} />
            ))}
          </div>
          <button type="button" onClick={() => setMarks((m) => m.slice(0, -1))} disabled={!marks.length} aria-label="Undo" title="Undo" className="ml-auto flex size-9 items-center justify-center rounded-[8px] text-white/80 hover:bg-white/10 disabled:opacity-30"><Undo2 size={17} /></button>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-9 items-center justify-center rounded-[8px] text-white/80 hover:bg-white/10"><X size={18} /></button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center p-3 md:p-6">
          {src ? (
            <div ref={box} className="relative touch-none select-none" style={{ aspectRatio: `1 / ${aspect}`, width: `min(100%, calc((100dvh - ${190}px) / ${aspect}))` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              <img src={src} alt={photo.name} draggable={false} className="size-full rounded-[6px] object-cover" />
              <MarkLayer marks={shown} aspect={aspect} selected={selected} />
            </div>
          ) : <p className="text-label text-white/70">This photo can’t be shown.</p>}
        </div>
        <p className="pb-2 text-center text-meta text-white/55 max-md:hidden">{tool === 'pin' ? 'Tap where the problem is' : tool === 'pen' ? 'Draw on the photo' : `Drag on the photo to draw ${tool === 'arrow' ? 'an arrow' : 'a circle'}`}</p>
      </div>

      <aside className="flex max-h-[38dvh] shrink-0 flex-col border-t border-white/10 bg-[#1a1a18] md:max-h-none md:w-[320px] md:border-l md:border-t-0">
        <div className="px-4 pb-2 pt-3">
          <h2 className="text-body font-semibold">Comments</h2>
          <p className="text-meta text-white/55">{marks.length ? 'Say what is wrong at each number.' : 'Draw on the photo, then say what is wrong.'}</p>
        </div>
        <ol className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
          {marks.map((m, i) => (
            <li key={m.id} onClick={() => setSelected(m.id)} className={cn('mb-2 flex gap-2 rounded-[10px] p-2 transition-colors', selected === m.id ? 'bg-white/10' : 'hover:bg-white/5')}>
              <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full text-micro font-semibold" style={{ background: MARK_HEX[m.colour], color: m.colour === 'yellow' ? '#1b1a18' : '#fff' }}>{i + 1}</span>
              <textarea
                ref={(el) => { if (el) inputs.current.set(m.id, el); else inputs.current.delete(m.id) }}
                rows={2}
                value={m.comment ?? ''}
                onChange={(e) => setMarks((x) => x.map((y) => (y.id === m.id ? { ...y, comment: e.target.value } : y)))}
                placeholder="e.g. Honeycombing here, hack and patch"
                aria-label={`Comment for mark ${i + 1}`}
                className="min-w-0 flex-1 resize-none rounded-[8px] bg-white/[.06] px-2.5 py-1.5 text-label text-white placeholder:text-white/35 outline-none focus:bg-white/10 max-md:text-[16px]"
              />
              <button type="button" aria-label={`Remove mark ${i + 1}`} onClick={(e) => { e.stopPropagation(); setMarks((x) => x.filter((y) => y.id !== m.id)) }} className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-[7px] text-white/50 hover:bg-white/10 hover:text-white"><Trash2 size={14} /></button>
            </li>
          ))}
        </ol>
        <div className="flex justify-end gap-2 border-t border-white/10 px-4 py-3 pb-[max(12px,var(--safe-bottom))]">
          <Button onClick={onClose} className="!bg-white/10 !text-white !shadow-none hover:!bg-white/15">Cancel</Button>
          <Button variant="primary" disabled={!changed} onClick={() => { onSave(marks.map((m) => ({ ...m, comment: m.comment?.trim() || undefined }))); onClose() }}>Save marks</Button>
        </div>
      </aside>
    </div>,
    document.body,
  )
}

/** Small count shown on a thumbnail that has marks */
export function MarkBadge({ n, className }: { n: number; className?: string }) {
  if (!n) return null
  return <span className={cn('pointer-events-none absolute bottom-1 left-1 inline-flex h-5 items-center gap-0.5 rounded-full bg-black/65 px-1.5 text-micro font-semibold text-white', className)}><PenLine size={10} />{n}</span>
}
