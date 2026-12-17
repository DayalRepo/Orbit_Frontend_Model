import { useEffect, useMemo, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { PERSONA_LABEL } from '@/data/users'
import { cn } from '@/utils/format'
import type { PersonaId } from '@/types'
import type { Box, OrbitBridge } from './EmbedBridge'
import type { AppShot } from './script'

/* The real app, one copy per persona and device, each in its own frame */

const DEVICE = {
  desktop: { w: 1440, h: 900 },
  phone: { w: 390, h: 844 },
} as const

type Device = keyof typeof DEVICE
export const frameKey = (s: Pick<AppShot, 'persona' | 'device'>) => `${s.persona}:${s.device ?? 'desktop'}`

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function bridgeOf(frame: HTMLIFrameElement | null, dead: () => boolean): Promise<OrbitBridge | null> {
  const until = performance.now() + 20000
  while (!dead() && performance.now() < until) {
    const b = frame?.contentWindow?.__orbit
    if (b) return b
    await sleep(80)
  }
  return null
}

interface FrameProps {
  persona: PersonaId
  device: Device
  /** Showing now */
  active: boolean
  shot: AppShot | null
  /** Changes every step, so the same shot twice in a row still plays */
  cue: number
  /** Paused: the person can use the app themselves */
  live: boolean
  /** Size of the area the frame must fit in */
  area: { w: number; h: number }
}

function Frame({ persona, device, active, shot, cue, live, area }: FrameProps) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [target, setTarget] = useState<string | null>(null)
  const [rect, setRect] = useState<Box | null>(null)
  const [path, setPath] = useState('/home')
  const [loading, setLoading] = useState(true)
  const [tapAt, setTapAt] = useState(0)
  const vp = DEVICE[device]
  const phone = device === 'phone'
  const chrome = phone ? 0 : 34
  const bezel = phone ? 12 : 0
  const scale = phone ? (area.h - bezel * 2 - 28) / vp.h : Math.min(area.w / vp.w, (area.h - chrome) / vp.h)
  const outerW = vp.w * scale + bezel * 2
  const outerH = vp.h * scale + chrome + bezel * 2

  // Play the step: open its page and sheets, then point at the part it is about
  useEffect(() => {
    if (!active || !shot) return
    let dead = false
    setTarget(null)
    setRect(null)
    ;(async () => {
      const b = await bridgeOf(ref.current, () => dead)
      if (!b || dead) return
      setLoading(false)
      const ok = await b.show({ route: shot.route, scenes: shot.scenes, target: shot.target })
      if (dead || !ok || !shot.target) return
      await sleep(500)
      if (dead) return
      setTarget(shot.target)
      if (shot.tap) {
        await sleep(1100)
        if (!dead) setTapAt(Date.now())
      }
    })()
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, cue])

  // Follow the part as the page scrolls and sheets slide in
  useEffect(() => {
    if (!active) return
    let raf = 0
    let last = ''
    const tick = () => {
      const w = ref.current?.contentWindow
      if (w) {
        try {
          const p = w.location.pathname + w.location.search.replace(/[?&]embed=[a-z_]+/, '').replace(/^&/, '?')
          setPath((x) => (x === p ? x : p))
        } catch {
          /* not loaded yet */
        }
        const r = target ? w.__orbit?.rect(target) ?? null : null
        const key = r ? `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}` : ''
        if (key !== last) {
          last = key
          setRect(r)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, target])

  const pad = 6
  const box = rect && {
    x: Math.max(4, rect.x - pad),
    y: Math.max(4, rect.y - pad),
    w: Math.min(vp.w - 8, rect.w + pad * 2),
    h: Math.min(vp.h - 8, rect.h + pad * 2),
  }
  // The pointer rests near the middle of what it points at, never off screen
  const cursor = box ? { x: Math.min(vp.w - 30, box.x + Math.min(box.w * 0.55, 220)), y: Math.min(vp.h - 30, box.y + Math.min(box.h * 0.5, 90)) } : null

  return (
    <div
      className={cn('absolute left-1/2 top-1/2 transition-opacity duration-500', active ? 'opacity-100' : 'pointer-events-none opacity-0')}
      style={{ width: outerW, height: outerH, transform: 'translate(-50%, -50%)', visibility: active ? 'visible' : 'hidden' }}
      aria-hidden={!active}
    >
      <div className={cn('relative h-full w-full overflow-hidden bg-canvas', phone ? 'rounded-[44px] bg-inverse p-3' : 'rounded-[14px] shadow-float')}>
        {!phone && (
          <div className="flex h-[34px] items-center gap-3 border-b border-line bg-subtle px-3">
            <span className="flex gap-1.5">{['#ec6a5e', '#f4bf4f', '#61c554'].map((c) => <span key={c} className="size-2.5 rounded-full" style={{ background: c }} />)}</span>
            <span className="flex min-w-0 flex-1 items-center justify-center gap-1.5 truncate rounded-[6px] bg-surface px-3 py-1 text-[12px] text-ink-2 shadow-card">
              <Lock size={11} className="text-ink-3" /> orbit.app{path}
            </span>
            <span className="rounded-full bg-tint-soft px-2 py-0.5 text-[11px] font-semibold text-tint">{PERSONA_LABEL[persona]}</span>
          </div>
        )}
        <div className={cn('relative overflow-hidden', phone && 'rounded-[34px]')} style={{ width: vp.w * scale, height: vp.h * scale }}>
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: vp.w, height: vp.h, transform: `scale(${scale})` }}>
            <iframe
              ref={ref}
              title={`Orbit as ${PERSONA_LABEL[persona]}`}
              src={`/home?embed=${persona}`}
              className={cn('block border-0 bg-canvas', !live && 'pointer-events-none')}
              style={{ width: vp.w, height: vp.h }}
              tabIndex={live ? 0 : -1}
            />
            {!live && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {box && (
                  <div
                    className="dv-spot absolute rounded-[14px]"
                    style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
                  />
                )}
                {cursor && (
                  <div className="dv-cursor absolute left-0 top-0" style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
                    {tapAt > 0 && <span key={tapAt} className="dv-tap absolute -left-5 -top-5 size-10 rounded-full" />}
                    <svg width={phone ? 40 : 28} height={phone ? 40 : 28} viewBox="0 0 24 24" className="drop-shadow-[0_2px_3px_rgb(0_0_0/0.35)]">
                      <path d="M4 2.5 L4 19 L8.6 14.9 L11.6 21.5 L14.4 20.3 L11.5 13.8 L17.8 13.6 Z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </div>
            )}
          </div>
          {loading && active && (
            <div className="absolute inset-0 flex items-center justify-center bg-canvas text-[14px] text-ink-3">Opening Orbit as {PERSONA_LABEL[persona]}…</div>
          )}
        </div>
      </div>
      {phone && <div className="absolute -bottom-6 left-0 right-0 text-center text-[12px] text-ink-3">Phone · 390 × 844</div>}
    </div>
  )
}

/**
 * Every frame the video will need, loaded a few steps before it is first shown
 * and then kept, so switching people is instant.
 */
export function AppStage({ shots, index, live, area }: { shots: (AppShot | null)[]; index: number; live: boolean; area: { w: number; h: number } }) {
  const current = shots[index]
  const [mounted, setMounted] = useState<string[]>([])

  const wanted = useMemo(() => {
    const keys: string[] = []
    for (let i = index; i < Math.min(shots.length, index + 4); i++) {
      const s = shots[i]
      if (s && !keys.includes(frameKey(s))) keys.push(frameKey(s))
    }
    return keys
  }, [shots, index])

  useEffect(() => {
    setMounted((m) => (wanted.every((k) => m.includes(k)) ? m : [...m, ...wanted.filter((k) => !m.includes(k))]))
  }, [wanted])

  return (
    <>
      {mounted.map((k) => {
        const [persona, device] = k.split(':') as [PersonaId, Device]
        const active = !!current && frameKey(current) === k
        return <Frame key={k} persona={persona} device={device} active={active} shot={active ? current : null} cue={index} live={live} area={area} />
      })}
    </>
  )
}
