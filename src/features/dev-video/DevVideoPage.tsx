import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Maximize, Minimize, Pause, Play, RotateCcw, Server, Volume2, VolumeX } from 'lucide-react'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { cn } from '@/utils/format'
import { AppStage } from './AppStage'
import { CHAPTERS, STEPS, stepMs } from './script'
import { SLIDE_H, SLIDE_W, Slide } from './slides'
import './dev-video.css'

/* A walkthrough for the developer building Orbit's backend, played like a video on a 1600 × 900 stage */

const STAGE_W = 1600
const STAGE_H = 900
const AREA = { w: SLIDE_W, h: SLIDE_H }
const SPEEDS = [0.75, 1, 1.25, 1.5]

const DURS = STEPS.map(stepMs)
const STARTS = DURS.reduce<number[]>((a, _d, i) => [...a, i === 0 ? 0 : a[i - 1] + DURS[i - 1]], [])
const TOTAL = DURS.reduce((a, b) => a + b, 0)
const CHAPTER_START = CHAPTERS.map((_, c) => STEPS.findIndex((s) => s.chapter === c))

const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A clear English voice for the narration, if the device has one */
function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  const by = (re: RegExp) => all.find((v) => re.test(v.name))
  return by(/Samantha|Daniel|Google US English|Natural/i) ?? all.find((v) => v.lang === 'en-US') ?? all[0] ?? null
}

/** Code-ish words read out the way a person would say them */
const spoken = (t: string) => t.replace(/\(.*?\)/g, '').replace(/\bdb\b/g, 'D B').replace(/\bRFI\b/g, 'R F I').replace(/\bNCR\b/g, 'N C R').replace(/\bBOQ\b/g, 'B O Q').replace(/\bPM\b/g, 'P M')

function useFit(ref: React.RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      setScale(Math.min(width / STAGE_W, height / STAGE_H))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return scale
}

export function DevVideoPage() {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [voice, setVoice] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [full, setFull] = useState(false)
  const [idle, setIdle] = useState(false)
  const fitRef = useRef<HTMLDivElement>(null)
  const scale = useFit(fitRef)
  const step = STEPS[index]
  const dur = DURS[index]
  const shots = useMemo(() => STEPS.map((s) => s.app ?? null), [])

  useEffect(() => {
    document.title = 'Orbit · Backend handover video'
  }, [])

  const spent = useRef(0)
  const go = useCallback((i: number) => {
    spent.current = 0
    setIndex(Math.max(0, Math.min(STEPS.length - 1, i)))
    setElapsed(0)
  }, [])

  // The clock: moves on when the step has been up long enough and the voice has finished
  const tick = useRef({ playing, speaking, index, speed, dur })
  tick.current = { playing, speaking, index, speed, dur }
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = now - last
      last = now
      const t = tick.current
      if (t.playing) {
        const next = Math.min(t.dur, spent.current + dt * t.speed)
        if (next >= t.dur && !t.speaking && t.index < STEPS.length - 1) {
          // Move on now, before the next frame can see the old step
          t.index += 1
          t.dur = DURS[t.index]
          spent.current = 0
          setIndex(t.index)
          setElapsed(0)
        } else {
          spent.current = next
          setElapsed(next)
          if (next >= t.dur && !t.speaking) setPlaying(false)
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Narration
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    speechSynthesis.cancel()
    setSpeaking(false)
    if (!voice || !started) return
    const u = new SpeechSynthesisUtterance(spoken(`${step.title}. ${step.body}`))
    const v = pickVoice()
    if (v) u.voice = v
    u.rate = Math.min(1.4, 0.98 * speed)
    u.onstart = () => setSpeaking(true)
    u.onend = () => setSpeaking(false)
    u.onerror = () => setSpeaking(false)
    speechSynthesis.speak(u)
    if (!tick.current.playing) speechSynthesis.pause()
    return () => speechSynthesis.cancel()
  }, [index, voice, started, speed, step.title, step.body])

  useEffect(() => {
    if (typeof speechSynthesis === 'undefined' || !voice) return
    if (playing) speechSynthesis.resume()
    else speechSynthesis.pause()
  }, [playing, voice])

  const play = useCallback(() => {
    setStarted(true)
    if (index === STEPS.length - 1 && elapsed >= dur) go(0)
    setPlaying((p) => !p)
  }, [index, elapsed, dur, go])

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()
  }, [])

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, select, textarea')) return
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); play() }
      else if (e.key === 'ArrowRight') { setStarted(true); go(index + 1) }
      else if (e.key === 'ArrowLeft') { setStarted(true); go(index - 1) }
      else if (e.key === 'f') toggleFull()
      else if (e.key === 'm') setVoice((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [play, go, index, toggleFull])

  // Controls fade away while it plays and the mouse rests
  useEffect(() => {
    let t = 0
    const wake = () => {
      setIdle(false)
      clearTimeout(t)
      t = window.setTimeout(() => setIdle(true), 2600)
    }
    wake()
    window.addEventListener('mousemove', wake)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousemove', wake)
    }
  }, [])
  const hideControls = playing && idle

  const now = STARTS[index] + elapsed
  const chapterIndex = step.chapter

  return (
    <div className={cn('flex h-dvh flex-col bg-canvas text-ink', hideControls && 'cursor-none')}>
      <div ref={fitRef} className="relative min-h-0 flex-1">
        <div
          className="absolute left-1/2 top-1/2 overflow-hidden bg-canvas"
          style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          {/* Top line */}
          <div className="absolute left-10 right-10 top-0 flex h-[64px] items-center gap-3">
            <OrbitLogo size={22} />
            <span className="text-[16px] font-semibold tracking-[-0.01em]">Orbit</span>
            <span className="text-[15px] text-ink-3">Backend handover</span>
            <span className="ml-auto text-[13px] tnum text-ink-3">{clock(now)} / {clock(TOTAL)}</span>
          </div>

          {/* What you look at */}
          <div className="dv-grid absolute left-10 top-[76px] overflow-hidden rounded-[18px] bg-subtle/60 shadow-[inset_0_0_0_1px_var(--color-line)]" style={{ width: SLIDE_W, height: SLIDE_H }}>
            {step.slide && (
              <div key={`${step.slide}`} className="absolute inset-0">
                <Slide slide={step.slide} reveal={step.reveal} />
              </div>
            )}
            <div className={cn('absolute inset-0 transition-opacity duration-500', step.app ? 'opacity-100' : 'pointer-events-none opacity-0')}>
              {started && <AppStage shots={shots} index={index} live={!playing} area={{ w: AREA.w - 40, h: AREA.h - 40 }} />}
              {!started && step.app && <div className="flex h-full items-center justify-center text-ink-3">Press play</div>}
            </div>
            {step.app && !playing && started && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-inverse px-3 py-1 text-[12px] font-medium text-on-inverse">
                Paused. The app is live: click around.
              </div>
            )}
          </div>

          {/* What is said */}
          <div className="absolute top-[76px] flex flex-col" style={{ left: 40 + SLIDE_W + 32, width: STAGE_W - SLIDE_W - 40 - 32 - 40, height: SLIDE_H }}>
            <div key={`k${index}`} className="dv-in text-[12px] font-semibold uppercase tracking-[0.08em] text-tint">
              {chapterIndex + 1} · {CHAPTERS[chapterIndex]}
            </div>
            <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-tint" style={{ width: `${(elapsed / dur) * 100}%` }} />
            </div>
            <h1 key={`t${index}`} className="dv-in mt-5 text-[30px] font-semibold leading-[36px] tracking-[-0.025em]" style={{ animationDelay: '80ms' }}>
              {step.title}
            </h1>
            <p key={`b${index}`} className="dv-in mt-4 text-[17px] leading-[27px] text-ink-2" style={{ animationDelay: '180ms' }}>
              {step.body}
            </p>
            {step.backend && (
              <div key={`s${index}`} className="dv-in mt-5 rounded-[14px] bg-inverse p-4 text-on-inverse" style={{ animationDelay: '420ms' }}>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-inverse/60">
                  <Server size={12} /> For the backend
                </div>
                <ul className="mt-2 space-y-2 text-[14px] leading-[20px]">
                  {step.backend.map((b) => (
                    <li key={b} className="flex gap-2"><span className="mt-[8px] size-1 shrink-0 rounded-full bg-on-inverse/60" />{b}</li>
                  ))}
                </ul>
              </div>
            )}
            {step.files && (
              <div key={`f${index}`} className="dv-in mt-4 flex flex-wrap gap-1.5" style={{ animationDelay: '560ms' }}>
                {step.files.map((f) => (
                  <span key={f} className="rounded-[6px] bg-surface px-2 py-1 font-mono text-[12px] text-ink-2 shadow-card">{f}</span>
                ))}
              </div>
            )}
          </div>

          {/* Chapters */}
          <div className="absolute bottom-0 left-10 right-10 flex h-[60px] items-start gap-1.5 pt-4">
            {CHAPTERS.map((c, i) => {
              const from = STARTS[CHAPTER_START[i]]
              const to = i < CHAPTERS.length - 1 ? STARTS[CHAPTER_START[i + 1]] : TOTAL
              const fill = Math.max(0, Math.min(1, (now - from) / (to - from)))
              return (
                <button
                  key={c}
                  onClick={() => { setStarted(true); go(CHAPTER_START[i]) }}
                  className="group min-w-0 text-left"
                  style={{ flex: to - from }}
                  title={c}
                >
                  <div className="h-[4px] overflow-hidden rounded-full bg-line">
                    <div className="h-full bg-tint" style={{ width: `${fill * 100}%` }} />
                  </div>
                  <div className={cn('mt-1.5 truncate text-[11px] font-medium', i === chapterIndex ? 'text-ink' : 'text-ink-3 group-hover:text-ink-2')}>{c}</div>
                </button>
              )
            })}
          </div>

          {!started && (
            <button
              onClick={play}
              className="absolute inset-0 flex flex-col items-center justify-end bg-gradient-to-t from-canvas via-canvas/40 to-transparent pb-[150px]"
              aria-label="Play the walkthrough"
            >
              <span className="flex items-center gap-3 rounded-full bg-tint py-3 pl-5 pr-6 text-[18px] font-semibold text-on-tint shadow-float">
                <Play size={22} fill="currentColor" /> Play the walkthrough · {Math.round(TOTAL / 60000)} min
              </span>
              <span className="mt-3 text-[14px] text-ink-2">Space to pause · ← → to step · F for full screen · M for voice</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className={cn('flex h-[56px] shrink-0 items-center gap-1 border-t border-line bg-surface px-3 transition-opacity duration-300', hideControls && 'opacity-0')}>
        <Ctl label={playing ? 'Pause' : 'Play'} onClick={play}>{playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}</Ctl>
        <Ctl label="Back one step" onClick={() => { setStarted(true); go(index - 1) }}><ChevronLeft size={18} /></Ctl>
        <Ctl label="Next step" onClick={() => { setStarted(true); go(index + 1) }}><ChevronRight size={18} /></Ctl>
        <Ctl label="Start again" onClick={() => { setStarted(true); go(0) }}><RotateCcw size={16} /></Ctl>
        <span className="mx-2 whitespace-nowrap text-[13px] tnum text-ink-2">{clock(now)} / {clock(TOTAL)}</span>
        <input
          type="range" min={0} max={STEPS.length - 1} value={index}
          onChange={(e) => { setStarted(true); go(Number(e.target.value)) }}
          className="mx-2 w-24 min-w-0 flex-1 accent-[var(--color-tint)]"
          aria-label="Step"
        />
        <span className="mr-2 hidden whitespace-nowrap text-[13px] tnum text-ink-3 lg:inline">Step {index + 1} of {STEPS.length}</span>
        <select
          value={speed} onChange={(e) => setSpeed(Number(e.target.value))}
          className="h-8 rounded-[8px] bg-subtle px-2 text-[13px] text-ink-2"
          aria-label="Speed"
        >
          {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
        <Ctl label={voice ? 'Turn voice off' : 'Turn voice on'} onClick={() => setVoice((v) => !v)} on={voice}>{voice ? <Volume2 size={18} /> : <VolumeX size={18} />}</Ctl>
        <Ctl label={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>{full ? <Minimize size={17} /> : <Maximize size={17} />}</Ctl>
        <Link to="/home" className="ml-1 hidden whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium text-ink-2 hover:bg-hover md:inline">Open the app</Link>
      </div>
    </div>
  )
}

function Ctl({ label, onClick, children, on }: { label: string; onClick: () => void; children: React.ReactNode; on?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn('flex size-9 shrink-0 items-center justify-center rounded-[8px] text-ink-2 hover:bg-hover hover:text-ink', on && 'bg-tint-soft text-tint')}>
      {children}
    </button>
  )
}
