import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERSONA_USER } from '@/data/users'
import { hasUnits } from '@/features/build/model'
import { closeScenesBeyond, findTarget, openScenes, waitForTarget } from '@/features/tour/scenes'
import type { SceneKey, TourCtx } from '@/features/tour/types'
import { useOrbit } from '@/store/useOrbitStore'

export interface FrameView {
  /** Page to show. `{site}` is the persona's project, e.g. `{site}/quality` */
  route: string
  /** What is open over the page, bottom first: the same scenes the guided tours use */
  scenes?: SceneKey[]
  /** `data-tour` anchor the video points at */
  target?: string
}

export interface Box { x: number; y: number; w: number; h: number }

/** What the developer video can ask of an app running in its frame */
export interface OrbitBridge {
  show: (view: FrameView) => Promise<boolean>
  rect: (target: string) => Box | null
}

declare global {
  interface Window {
    __orbit?: OrbitBridge
  }
}

function ctx(): TourCtx {
  const s = useOrbit.getState()
  const user = s.db.users.find((u) => u.id === PERSONA_USER[s.persona])!
  const sel = s.projectByPersona[s.persona]
  const projectId = sel && sel !== 'all' ? sel : (s.db.projects.find((p) => hasUnits(s.db, p.id))?.id ?? s.db.projects[0].id)
  return { db: s.db, user, projectId, base: `/projects/${projectId}`, phone: window.innerWidth < 768 }
}

const here = () => window.location.pathname + window.location.search

/**
 * Mounted only in embed mode. Opens pages and sheets the way a person would, by
 * reusing the guided tours' scene openers, and reports where things are on screen
 * so the video can point at them. It only opens things; it never changes data.
 */
export function EmbedBridge() {
  const navigate = useNavigate()
  const nav = useRef(navigate)
  nav.current = navigate

  useEffect(() => {
    let gen = 0
    let shown: { key: string; el: HTMLElement } | null = null

    window.__orbit = {
      async show({ route, scenes, target }) {
        const mine = ++gen
        const cancelled = () => mine !== gen
        const c = ctx()
        const path = route.replace('{site}', c.base)
        closeScenesBeyond(scenes)
        // Replace, not push: frames share the page's history, and the Back button belongs to the video
        if (here() !== path) nav.current(path, { replace: true })
        await openScenes(scenes, c, cancelled)
        if (cancelled()) return false
        shown = null
        if (!target) {
          if (!scenes?.length) window.scrollTo({ top: 0 })
          return true
        }
        const el = await waitForTarget(target, 5000, cancelled)
        if (!el || cancelled()) return false
        const r = el.getBoundingClientRect()
        if (r.top < 70 || r.bottom > window.innerHeight - 20) {
          el.style.scrollMarginTop = '84px'
          el.scrollIntoView({ block: r.height > window.innerHeight * 0.6 ? 'start' : 'center', behavior: 'smooth' })
        }
        shown = { key: target, el }
        return true
      },
      rect(target) {
        const el = shown?.key === target && shown.el.isConnected ? shown.el : findTarget(target)
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { x: r.left, y: r.top, w: r.width, h: r.height }
      },
    }
    window.parent?.postMessage({ type: 'orbit-embed-ready' }, window.location.origin)
    return () => {
      gen++
      delete window.__orbit
    }
  }, [])

  return null
}
