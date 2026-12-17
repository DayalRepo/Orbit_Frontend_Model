import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Hand, Map as MapIcon, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, IconButton } from '@/components/ui/controls'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { useOrbit } from '@/store/useOrbitStore'
import { cn } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { hasUnits } from '@/features/build/model'
import { FlowMap } from './FlowMap'
import { closeAllScenes, closeScenesBeyond, findTarget, openScenes, waitForTarget } from './scenes'
import { tourSeen, useTour } from './store'
import { EMBED } from '@/app/embed'
import { TOURS } from './tours'
import type { Tour, TourCtx, TourStep } from './types'

/* ── Shared bits ──────────────────────────────────────────────────── */

const phoneQuery = '(max-width: 767px)'
function usePhone() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(phoneQuery)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(phoneQuery).matches,
  )
}

function useTourCtx(): TourCtx | null {
  const scope = useScope()
  const phone = usePhone()
  // The executive looks across projects: their tour walks through the villa site, where every flow has data
  const project = scope.selected ?? scope.allowed.projects.find((p) => hasUnits(scope.db, p.id)) ?? scope.allowed.projects[0]
  return useMemo(() => (project ? { db: scope.db, user: scope.user, projectId: project.id, base: `/projects/${project.id}`, phone } : null), [scope.db, scope.user, project, phone])
}

const here = () => window.location.pathname + window.location.search
function isAt(want: string) {
  const [path, query] = want.split('?')
  return window.location.pathname === path && (!query || window.location.search === `?${query}`)
}

/* ── Placing the card next to what it explains ───────────────────── */

interface Box { x: number; y: number; w: number; h: number }
type Side = 'right' | 'left' | 'top' | 'bottom'

const near = (a: Box, b: Box, d = 0.5) => Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d && Math.abs(a.w - b.w) < d && Math.abs(a.h - b.h) < d
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The screen with a rounded hole cut out, as one even-odd path */
function cutout(b: Box, vw: number, vh: number, r = 12) {
  const k = Math.min(r, b.w / 2, b.h / 2)
  const { x, y, w, h } = b
  return `M0 0H${vw}V${vh}H0Z M${x + k} ${y}H${x + w - k}Q${x + w} ${y} ${x + w} ${y + k}V${y + h - k}Q${x + w} ${y + h} ${x + w - k} ${y + h}H${x + k}Q${x} ${y + h} ${x} ${y + h - k}V${y + k}Q${x} ${y} ${x + k} ${y}Z`
}

function overlap(a: Box, b: Box) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Beside the lit-up part, on the side asked for if it fits, else wherever it covers least */
function placeCard(hole: Box | null, w: number, h: number, vw: number, vh: number, phone: boolean, side?: Side) {
  const m = phone ? 8 : 16
  if (!hole) return { left: (vw - w) / 2, top: Math.max(m, (vh - h) / 2), cover: 0 }
  if (phone) {
    // Docked to the top or bottom edge, away from the lit-up part
    const up = hole.y + hole.h / 2 > vh * 0.52
    return { left: m, top: up ? m + 4 : vh - h - m, cover: 0 }
  }
  const gap = 14
  const cx = (x: number) => Math.min(Math.max(m, x), vw - w - m)
  const cy = (y: number) => Math.min(Math.max(m, y), vh - h - m)
  const at: Record<Side, { left: number; top: number }> = {
    bottom: { left: cx(hole.x + hole.w / 2 - w / 2), top: cy(hole.y + hole.h + gap) },
    top: { left: cx(hole.x + hole.w / 2 - w / 2), top: cy(hole.y - gap - h) },
    right: { left: cx(hole.x + hole.w + gap), top: cy(hole.y + hole.h / 2 - h / 2) },
    left: { left: cx(hole.x - gap - w), top: cy(hole.y + hole.h / 2 - h / 2) },
  }
  const order: Side[] = [...(side ? [side] : []), 'bottom', 'right', 'top', 'left']
  const corners = [
    { left: vw - w - m, top: vh - h - m },
    { left: m, top: vh - h - m },
    { left: vw - w - m, top: m + 56 },
    { left: m, top: m + 56 },
  ]
  const spots = [...order.map((s) => at[s]), ...corners]
  const cover = (p: { left: number; top: number }) => overlap({ x: p.left, y: p.top, w, h }, hole)
  const best = spots.find((p) => cover(p) === 0) ?? spots.reduce((a, b) => (cover(b) < cover(a) ? b : a))
  return { ...best, cover: cover(best) }
}

/** The full-width card first; a narrower one when that keeps the lit-up part clear */
const CARD_WIDTHS = [340, 288]
function placeWide(hole: Box | null, h: number, measuredW: number, vw: number, vh: number, side?: Side) {
  let pick = { ...placeCard(hole, CARD_WIDTHS[0], h, vw, vh, false, side), width: CARD_WIDTHS[0] }
  if (!hole || pick.cover === 0) return pick
  for (const w of CARD_WIDTHS.slice(1)) {
    // A narrower card wraps more: grow the height in step with the width lost
    const p = placeCard(hole, w, (h * measuredW) / w, vw, vh, false, side)
    if (p.cover < pick.cover) pick = { ...p, width: w }
  }
  return pick
}

/* ── One step: the dimmed screen, the lit-up part and the card ────── */

function Spotlight({ tour, ctx }: { tour: Tour; ctx: TourCtx }) {
  const t = useTour()
  const navigate = useNavigate()
  const location = useLocation()
  const chapter = tour.chapters[t.chapter]
  const raw = chapter.steps[t.step]
  const step: TourStep = ctx.phone && raw.phone ? { ...raw, ...raw.phone } : raw
  const key = `${t.chapter}.${t.step}`

  const [status, setStatus] = useState<'finding' | 'ready' | 'missing'>('finding')
  const [hole, setHole] = useState<Box | null>(null)
  // Where the hole is drawn: it glides from the last part to the new one
  const [drawn, setDrawn] = useState<Box | null>(null)
  const drawnRef = useRef<Box | null>(null)
  const [nudge, setNudge] = useState(0)
  const el = useRef<HTMLElement | null>(null)
  const tappedAlready = useRef(false)
  const card = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 340, h: 180 })
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })

  const last = t.step === chapter.steps.length - 1
  const lastChapter = t.chapter === tour.chapters.length - 1

  const next = () => {
    if (!last) return t.move({ chapter: t.chapter, step: t.step + 1, dir: 1 })
    if (t.single) return t.end()
    if (!lastChapter) return t.move({ chapter: t.chapter + 1, step: 0, dir: 1 })
    t.setPhase('end')
  }
  const back = () => {
    if (t.step > 0) return t.move({ chapter: t.chapter, step: t.step - 1, dir: -1 })
    if (t.single) return
    if (t.chapter > 0) return t.move({ chapter: t.chapter - 1, step: tour.chapters[t.chapter - 1].steps.length - 1, dir: -1 })
    t.setPhase('map')
  }
  const canBack = t.step > 0 || !t.single
  const nav = useRef({ next, back })
  nav.current = { next, back }

  // Get to the step: open its page and whatever it shows, then find the part to light up
  useEffect(() => {
    let dead = false
    const cancelled = () => dead
    setStatus('finding')
    el.current = null
    tappedAlready.current = !!step.tap?.done(here(), ctx)
    ;(async () => {
      closeScenesBeyond(step.scene)
      const want = step.route?.(ctx)
      if (step.tap && step.target) {
        // They tap it themselves when they can see it. On a phone some links are not in the tab bar.
        const seen = await waitForTarget(step.target, 700, cancelled)
        if (dead) return
        if (!seen && want && !isAt(want)) {
          tappedAlready.current = true
          navigate(want)
        }
      } else if (want && !isAt(want)) navigate(want)
      await openScenes(step.scene, ctx, cancelled)
      if (dead) return
      const found = step.target ? await waitForTarget(step.target, 5000, cancelled) : null
      if (dead) return
      if (!found) {
        if (step.optional) return t.dir === 1 ? nav.current.next() : nav.current.back()
        setStatus('missing')
        return
      }
      // Bring it into view, clear of the top bar and of the card on a phone
      const r = found.getBoundingClientRect()
      const top = ctx.phone ? 64 : 72
      const bottom = window.innerHeight - (ctx.phone ? 96 : 24)
      if (r.top < top || r.bottom > bottom) {
        found.style.scrollMarginTop = `${top + 8}px`
        found.scrollIntoView({ block: ctx.phone || r.height > (bottom - top) * 0.7 ? 'start' : 'center', behavior: 'smooth' })
      }
      el.current = found
      setStatus('ready')
    })()
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, t.persona, ctx.phone])

  // Follow the part as the page scrolls, a drawer slides in or a list grows
  useEffect(() => {
    if (status !== 'ready' || !step.target) return
    let raf = 0
    let lastTick = performance.now()
    const tick = () => {
      // Re-find it if it was redrawn, or hidden when the screen went from wide to phone
      if (!el.current?.isConnected || !el.current.getClientRects().length) el.current = findTarget(step.target!)
      const r = el.current?.getBoundingClientRect()
      if (r && r.width > 0 && r.height > 0) {
        const pad = step.target === 'sheet' ? 2 : 6
        const x = Math.max(4, r.left - pad)
        const y = Math.max(4, r.top - pad)
        const b: Box = { x, y, w: Math.min(window.innerWidth - 4, r.right + pad) - x, h: Math.min(window.innerHeight - 4, r.bottom + pad) - y }
        setHole((p) => (p && near(p, b) ? p : b))
        const cur = drawnRef.current
        // Glide by time, not by frame: a slow phone catches up instead of trailing behind
        const now = performance.now()
        const k = 1 - Math.exp(-(now - lastTick) / 70)
        lastTick = now
        let d = !cur || reducedMotion() ? b : { x: cur.x + (b.x - cur.x) * k, y: cur.y + (b.y - cur.y) * k, w: cur.w + (b.w - cur.w) * k, h: cur.h + (b.h - cur.h) * k }
        if (near(d, b, 0.75)) d = b
        if (!cur || !near(cur, d, 0.1)) {
          drawnRef.current = d
          setDrawn(d)
        }
      }
      if (window.innerWidth !== vp.w || window.innerHeight !== vp.h) setVp({ w: window.innerWidth, h: window.innerHeight })
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [status, key, step.target, step.optional, vp.w, vp.h])

  // A tap step goes on by itself once they get there
  useEffect(() => {
    if (step.tap && !tappedAlready.current && step.tap.done(location.pathname + location.search, ctx)) nav.current.next()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search])

  useLayoutEffect(() => {
    const r = card.current?.getBoundingClientRect()
    if (r && (Math.abs(r.width - size.w) > 1 || Math.abs(r.height - size.h) > 1)) setSize({ w: r.width, h: r.height })
  })

  useEffect(() => {
    card.current?.querySelector<HTMLButtonElement>('[data-tour-next]')?.focus({ preventScroll: true })
  }, [key, status])

  // Arrows move, Escape ends. Other keys wait, so shortcuts cannot jump away mid-step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inCard = e.target instanceof Node && !!card.current?.contains(e.target)
      if (e.key === 'Escape') t.end()
      else if (e.key === 'ArrowRight') nav.current.next()
      else if (e.key === 'ArrowLeft') nav.current.back()
      else if (inCard && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return
      else if (e.key === 'Tab') return
      e.stopImmediatePropagation()
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [t])

  // Leaving the steps (to the map, the end, or out): close what the tour opened
  useEffect(() => () => closeAllScenes(), [])

  const shown = status === 'ready' && hole ? drawn ?? hole : null
  const target = status === 'ready' ? hole : null
  const pos = ctx.phone ? { ...placeCard(target, size.w, size.h, vp.w, vp.h, true), width: undefined } : placeWide(target, size.h, size.w, vp.w, vp.h, step.side)
  const tapping = !!step.tap && status === 'ready' && !tappedAlready.current
  const body = step.body
  const Icon = chapter.icon
  const dim = 'rgb(14 13 11 / 0.58)'
  const shake = () => setNudge((n) => n + 1)

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[100] [&>*]:pointer-events-auto" aria-live="polite">
      {/* Blocks the page around the lit-up part. The part itself takes taps only when the step asks for one. */}
      {shown ? (
        <>
          <div onClick={shake} className="fixed inset-x-0 top-0" style={{ height: shown.y }} />
          <div onClick={shake} className="fixed inset-x-0 bottom-0" style={{ top: shown.y + shown.h }} />
          <div onClick={shake} className="fixed left-0" style={{ top: shown.y, height: shown.h, width: shown.x }} />
          <div onClick={shake} className="fixed right-0" style={{ top: shown.y, height: shown.h, left: shown.x + shown.w }} />
          {!tapping && <div onClick={shake} className="fixed" style={{ left: shown.x, top: shown.y, width: shown.w, height: shown.h }} />}
          <svg aria-hidden className="!pointer-events-none fixed inset-0" width={vp.w} height={vp.h}>
            <path d={cutout(shown, vp.w, vp.h)} fill={dim} fillRule="evenodd" />
          </svg>
          <div
            aria-hidden
            className={cn('!pointer-events-none fixed rounded-[12px] shadow-[0_0_0_2px_var(--color-tint)]', tapping && 'tour-pulse')}
            style={{ left: shown.x, top: shown.y, width: shown.w, height: shown.h }}
          />
        </>
      ) : (
        <div onClick={shake} className="fixed inset-0 animate-fade" style={{ background: dim }} />
      )}

      <div
        ref={card}
        key={nudge}
        role="dialog"
        aria-modal="true"
        aria-label={`${chapter.title}: ${step.title}`}
        className={cn(
          'fixed flex flex-col rounded-sheet bg-raised p-4 shadow-float motion-safe:transition-[left,top] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.32,0.72,0.22,1)]',
          ctx.phone && 'w-[calc(100vw-16px)]',
          nudge > 0 && 'tour-nudge',
        )}
        style={{ left: pos.left, top: pos.top, width: pos.width }}
      >
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-tint-soft text-tint"><Icon size={13} strokeWidth={2} /></span>
          <span className="min-w-0 flex-1 truncate text-meta font-medium text-ink-2">
            {chapter.title}
            {!t.single && <span className="text-ink-3"> · part {t.chapter + 1} of {tour.chapters.length}</span>}
          </span>
          {!t.single && (
            <IconButton label="See the whole week" onClick={() => t.setPhase('map')} className="-my-1 !size-7 max-md:!size-9"><MapIcon size={15} /></IconButton>
          )}
          <IconButton label="Close the tour" onClick={t.end} className="-my-1 -mr-1.5 !size-7 max-md:!size-9"><X size={16} /></IconButton>
        </div>

        <h2 className="mt-2.5 text-[16px] font-semibold leading-[22px] text-ink">{step.title}</h2>
        <div className="mt-1 text-[14px] leading-[21px] text-ink-2">{status === 'finding' ? <span className="text-ink-3">Opening…</span> : body}</div>
        {step.was && status !== 'finding' && (
          <p className="mt-2.5 flex items-start gap-2 rounded-control bg-subtle px-2.5 py-1.5 text-meta text-ink-2">
            <span className="shrink-0 font-semibold text-ink-3">Before</span>
            <span className="min-w-0">{step.was}</span>
          </p>
        )}

        {tapping && (
          <p className="mt-3 flex items-center gap-2 self-start rounded-control bg-tint-soft px-2.5 py-1.5 text-meta font-semibold text-tint">
            <Hand size={14} /> {step.tap!.label}
          </p>
        )}

        <div className="mt-4 flex items-center gap-2">
          <span className="flex flex-1 items-center gap-1" aria-label={`Step ${t.step + 1} of ${chapter.steps.length}`}>
            {chapter.steps.map((_, i) => (
              <span key={i} className={cn('h-1.5 rounded-full transition-all', i === t.step ? 'w-4 bg-tint' : i < t.step ? 'w-1.5 bg-tint/45' : 'w-1.5 bg-line-strong')} />
            ))}
          </span>
          {canBack && (
            <IconButton label="Back" onClick={back} className="!size-8 max-md:!size-10"><ArrowLeft size={16} /></IconButton>
          )}
          {last && t.single && !lastChapter && (
            <Button size="sm" onClick={() => t.go(t.chapter + 1)}>Next part</Button>
          )}
          <Button size="sm" variant="primary" data-tour-next onClick={next}>
            {last && (t.single || lastChapter) ? 'Done' : tapping ? 'Skip' : 'Next'}
            {!(last && (t.single || lastChapter)) && !tapping && <ArrowRight size={14} />}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/* ── Before and after: the week as one flow, and what to remember ── */

function Screen({ children, label, onClose }: { children: React.ReactNode; label: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 animate-fade bg-[rgb(14_13_11/0.58)] backdrop-blur-[2px]" />
      <div className="relative flex max-h-[94dvh] w-full max-w-[880px] animate-rise flex-col overflow-hidden rounded-t-sheet bg-canvas shadow-float md:rounded-sheet">{children}</div>
    </div>,
    document.body,
  )
}

function MapScreen({ tour, ctx }: { tour: Tour; ctx: TourCtx }) {
  const t = useTour()
  const midway = t.chapter > 0 || t.step > 0
  return (
    <Screen label={tour.title} onClose={t.end}>
      <div className="flex items-start gap-3 px-5 pb-1 pt-5 md:px-7 md:pt-6">
        <OrbitLogo size={26} />
        <div className="min-w-0 flex-1">
          <h2 className="text-title font-semibold tracking-[-0.01em]">{tour.title}</h2>
          <p className="mt-1 max-w-[620px] text-body text-ink-2">{tour.intro(ctx)}</p>
        </div>
        <IconButton label="Close" onClick={t.end} className="-mr-2 -mt-1 shrink-0"><X size={18} /></IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-7">
        <FlowMap tour={tour} onPick={(chapter, step) => t.go(chapter, step)} />
      </div>
      <div className="flex items-center gap-2 border-t border-line bg-surface px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-7">
        <p className="mr-auto text-meta text-ink-3 max-md:hidden">About {tour.minutes} minutes. Open it again from the ? at the top.</p>
        <Button onClick={t.end} className="max-md:flex-1">Not now</Button>
        {midway && <Button onClick={() => t.setPhase('step')} className="max-md:flex-1">Back to part {t.chapter + 1}</Button>}
        <Button variant="primary" onClick={() => t.go(0)} className="max-md:flex-1">{midway ? 'Start over' : 'Start the tour'}</Button>
      </div>
    </Screen>
  )
}

function EndScreen({ tour }: { tour: Tour }) {
  const t = useTour()
  return (
    <Screen label="Tour done" onClose={t.end}>
      <div className="mx-auto flex w-full max-w-[520px] flex-col px-5 py-7 md:px-7">
        <span className="flex size-11 items-center justify-center rounded-full bg-ok-soft text-ok"><Check size={22} strokeWidth={2.4} /></span>
        <h2 className="mt-4 text-title font-semibold tracking-[-0.01em]">That is your week</h2>
        <ul className="mt-4 flex flex-col gap-2.5">
          {tour.takeaways.map((line, i) => (
            <li key={i} className="flex gap-3 text-body">
              <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-subtle text-micro font-semibold text-ink-2 tnum">{i + 1}</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <div className="mt-7 flex gap-2">
          <Button onClick={() => t.start(t.persona!)} className="max-md:flex-1">See the week again</Button>
          <Button variant="primary" onClick={t.end} className="max-md:flex-1">Done</Button>
        </div>
      </div>
    </Screen>
  )
}

/** Mounted once in the shell. Offers itself on the first visit to Home, then waits for the ? button. */
export function TourOverlay() {
  const t = useTour()
  const persona = useOrbit((s) => s.persona)
  const ctx = useTourCtx()
  const { pathname } = useLocation()

  // A new person signed in: their tour, not the last one
  useEffect(() => {
    if (t.persona && t.persona !== persona) t.end()
  }, [persona, t])

  useEffect(() => {
    if (!EMBED && !t.persona && TOURS[persona] && pathname === '/home' && !tourSeen(persona)) t.start(persona)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persona, pathname])

  const tour = t.persona ? TOURS[t.persona] : undefined
  if (!tour || !ctx) return null
  if (t.phase === 'map') return <MapScreen tour={tour} ctx={ctx} />
  if (t.phase === 'end') return <EndScreen tour={tour} />
  return <Spotlight tour={tour} ctx={ctx} />
}
