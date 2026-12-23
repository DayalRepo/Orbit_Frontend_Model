import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import * as THREE from 'three'
import { ArrowUpRight, LocateFixed, Minus, Moon, Pause, Play, Plus, Search, Sun, Sunrise, TriangleAlert } from 'lucide-react'
import { cn } from '@/utils/format'
import { isDark, useTheme } from '@/store/theme'
import { CELL, currentOf, isTowerSite, wordsOf, type BuildIndex } from '@/features/build/model'
import type { Project, ProjectStatus, Tower } from '@/types'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { isNativePlatform } from '@/platform/runtime'
import { attachCommunityAmenities, type LightingPreset } from '@/features/site-3d/models/communityEnhancer'
import { buildUnitScene, hexCss, LEGEND_ATTENTION, LEGEND_STAGE, unitSummary, type ColourMode, type UnitBounds } from './unitScene'

export type { ColourMode } from './unitScene'

/**
 * A physical-model view of a project, built from real data, like an
 * architect's maquette on a site board. Finished floors are solid plaster and
 * glass, the working level takes the project's status colour, and floors still
 * to come are pale frosted massing. Given a project's units, every villa and
 * every tower floor is built from its own stages and can be picked and opened.
 * Drag to turn and tilt, right-drag or Shift-drag to move, pinch or ⌘-scroll to zoom.
 */

type FloorState = 'done' | 'current' | 'next'

interface FloorHit {
  tower: string
  label: string
  state: FloorState
}

function makeKit() {
  const std = (color: number, opts: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...opts })
  // The model sits on the page, so its board and roads follow light or dark
  const dark = isDark()
  return {
    unit: new THREE.BoxGeometry(1, 1, 1),
    pyramid: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4),
    blob: new THREE.IcosahedronGeometry(1, 1),
    board: std(dark ? 0x2a2926 : 0xf1efea),
    road: std(dark ? 0x3b3935 : 0xdcd9d2),
    lawn: std(0xd5e3c9),
    sand: std(0xefe8db),
    leaf: std(0xa8c49b, { flatShading: true }),
    trunk: std(0xb8a28b),
    plaster: std(0xfdfcf9),
    concrete: std(0xe3e2df),
    glass: std(0xb5cfe3, { roughness: 0.3 }),
    water: std(0x9fd3e6, { roughness: 0.25 }),
    timber: std(0xc9a27d),
    roof: std(0xd6a88c, { flatShading: true }),
    steel: std(0x9c9ca3),
    railing: std(0xcfe2ee, { transparent: true, opacity: 0.55, depthWrite: false }),
    ghost: std(dark ? 0x4a4843 : 0xeceae5, { roughness: 1, transparent: true, opacity: 0.45, depthWrite: false }),
    hidden: new THREE.MeshBasicMaterial(),
    working: {
      on_track: std(0x63bf8a),
      at_risk: std(0xeab54d),
      delayed: std(0xee7b73),
    } as Record<ProjectStatus, THREE.MeshStandardMaterial>,
  }
}

type Kit = ReturnType<typeof makeKit>
type Tag = Record<string, unknown>

/** A box whose y is its underside, so storeys stack by simple addition */
function block(kit: Kit, parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(kit.unit, mat)
  m.scale.set(w, h, d)
  m.position.set(x, y + h / 2, z)
  m.castShadow = !mat.transparent
  m.receiveShadow = true
  parent.add(m)
  return m
}

/** An invisible target over a floor, so taps read the floor and not its parts */
function target(kit: Kit, parent: THREE.Object3D, hits: THREE.Mesh[], w: number, h: number, d: number, x: number, y: number, z: number, data: Tag) {
  const m = new THREE.Mesh(kit.unit, kit.hidden)
  m.visible = false
  m.scale.set(w, h, d)
  m.position.set(x, y + h / 2, z)
  m.userData = data
  parent.add(m)
  hits.push(m)
}

function tree(kit: Kit, parent: THREE.Object3D, x: number, z: number, s = 1) {
  block(kit, parent, kit.trunk, 0.03 * s, 0.12 * s, 0.03 * s, x, 0, z)
  const crown = new THREE.Mesh(kit.blob, kit.leaf)
  crown.scale.set(0.12 * s, 0.14 * s, 0.12 * s)
  crown.position.set(x, 0.2 * s, z)
  crown.castShadow = true
  parent.add(crown)
}

/* ── Towers and blocks ────────────────────────────────────────────── */

const TOWER_W = 1.2
const TOWER_D = 1

/** The level being worked on. A tower at its top level has topped out. */
function parseLevel(t: Tower, floors: number): number {
  const m = t.currentLevel.match(/(?:L|Floor )(\d+)/i)
  if (m) return Math.min(floors, Number(m[1]))
  const s = t.currentLevel.toLowerCase()
  if (s.includes('finish') || s.includes('handover')) return floors
  return Math.round(floors / 2)
}

function buildTower(kit: Kit, parent: THREE.Object3D, hits: THREE.Mesh[], t: Tower, p: Project, x: number, tag: Tag = {}) {
  const floors = Math.max(2, p.floors)
  const level = parseLevel(t, floors)
  const toppedOut = level >= floors
  const standing = toppedOut ? floors : Math.max(0, level - 1)
  const fh = Math.min(0.24, 3.6 / floors)
  const [w, d] = [TOWER_W, TOWER_D]
  const base = 0.1

  block(kit, parent, kit.plaster, w + 0.5, base, d + 0.5, x, 0, 0)

  for (let i = 0; i < floors; i++) {
    const n = i + 1
    const state: FloorState = toppedOut || n < level ? 'done' : n === level ? 'current' : 'next'
    const y = base + i * fh
    if (state === 'done') {
      block(kit, parent, kit.glass, w - 0.08, fh * 0.78, d - 0.08, x, y, 0)
      block(kit, parent, kit.plaster, w, fh * 0.22, d, x, y + fh * 0.78, 0)
    } else if (state === 'current') {
      block(kit, parent, kit.working[p.status], w - 0.03, fh, d - 0.03, x, y, 0)
    }
    target(kit, parent, hits, w, fh, d, x, y, 0, { tower: t.name, label: `Floor ${n}`, state, ...tag })
  }

  const built = standing * fh
  if (built > 0) {
    for (const px of [-w / 2, -w / 6, w / 6, w / 2]) {
      for (const pz of [-d / 2, d / 2]) block(kit, parent, kit.plaster, 0.05, built, 0.05, x + px * 0.97, base, pz * 0.97)
    }
    for (const pz of [-d / 6, d / 6]) {
      for (const px of [-w / 2, w / 2]) block(kit, parent, kit.plaster, 0.05, built, 0.05, x + px * 0.97, base, pz)
    }
  }

  if (toppedOut) {
    const top = base + floors * fh
    block(kit, parent, kit.plaster, w * 0.45, 0.14, d * 0.45, x, top, 0)
    return
  }

  const workingTop = base + level * fh
  block(kit, parent, kit.ghost, w, base + floors * fh - workingTop, d, x, workingTop, 0)

  // a tower crane stands beside anything still going up
  const cx = x + w / 2 + 0.2
  const cz = -d / 2 - 0.16
  const ch = workingTop + 0.75
  block(kit, parent, kit.concrete, 0.2, 0.03, 0.2, cx, base, cz)
  block(kit, parent, kit.steel, 0.05, ch - base, 0.05, cx, base, cz)
  block(kit, parent, kit.steel, 1.5, 0.035, 0.035, cx - 0.42, ch, cz)
  block(kit, parent, kit.steel, 0.14, 0.09, 0.07, cx + 0.26, ch - 0.09, cz)
  block(kit, parent, kit.steel, 0.008, 0.34, 0.008, cx - 0.82, ch - 0.34, cz)
}

/* ── Villas ───────────────────────────────────────────────────────── */

const STOREYS = [
  { label: 'Ground floor', w: 1, d: 0.8, x: 0 },
  { label: 'First floor', w: 1, d: 0.8, x: 0 },
  { label: 'Second floor', w: 0.66, d: 0.66, x: -0.17 },
]
const STOREY_H = 0.27
const PLOT_D = 1.7
const VILLA_PITCH = 1.42

/** The storey being worked on: 0–2 for G+2 structure, 3 once the shell is done */
function villaStage(t: Tower): number {
  const s = t.currentLevel.toLowerCase()
  if (s.includes('plinth')) return 0
  if (s.includes('first')) return 1
  if (s.includes('second')) return 2
  return 3
}

function buildVilla(kit: Kit, parent: THREE.Object3D, hits: THREE.Mesh[], t: Tower, p: Project, x: number, z: number, facing: number, tag: Tag = {}) {
  const stage = villaStage(t)
  const complete = stage >= STOREYS.length
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = facing
  parent.add(g)

  const hz = -0.1
  block(kit, g, complete ? kit.lawn : kit.sand, 1.34, 0.02, PLOT_D, 0, 0, 0)
  block(kit, g, kit.road, 0.3, 0.024, 0.56, 0.3, 0, 0.58)
  block(kit, g, kit.concrete, 1.06, 0.05, 0.86, 0, 0.012, hz)

  let y = 0.062
  STOREYS.forEach((s, i) => {
    const state: FloorState = i < stage ? 'done' : i === stage ? 'current' : 'next'
    const front = hz + s.d / 2
    const back = hz - s.d / 2
    if (state === 'done') {
      block(kit, g, kit.plaster, s.w, STOREY_H - 0.03, s.d, s.x, y, hz)
      block(kit, g, kit.plaster, s.w + 0.08, 0.03, s.d + 0.08, s.x, y + STOREY_H - 0.03, hz)
      if (i === 0) {
        block(kit, g, kit.glass, 0.46, 0.16, 0.012, -0.2, y + 0.03, front)
        block(kit, g, kit.timber, 0.3, 0.24, 0.012, 0.3, y, front)
      } else {
        block(kit, g, kit.glass, s.w * 0.62, 0.14, 0.012, s.x - s.w * 0.08, y + 0.05, front)
      }
      block(kit, g, kit.glass, s.w * 0.5, 0.13, 0.012, s.x, y + 0.06, back)
      block(kit, g, kit.glass, 0.012, 0.13, s.d * 0.4, s.x - s.w / 2, y + 0.06, hz)
      block(kit, g, kit.glass, 0.012, 0.13, s.d * 0.4, s.x + s.w / 2, y + 0.06, hz)
      if (i === 1) {
        block(kit, g, kit.plaster, 0.62, 0.02, 0.16, -0.1, y, front + 0.08)
        block(kit, g, kit.railing, 0.62, 0.09, 0.008, -0.1, y + 0.02, front + 0.16)
      }
    } else if (state === 'current') {
      for (const px of [-s.w / 2, s.w / 2]) {
        for (const pz of [back, front]) block(kit, g, kit.concrete, 0.05, STOREY_H - 0.03, 0.05, s.x + px * 0.94, y, pz + (pz === back ? 0.03 : -0.03))
      }
      block(kit, g, kit.working[p.status], s.w + 0.04, 0.035, s.d + 0.04, s.x, y + STOREY_H - 0.035, hz)
    } else {
      block(kit, g, kit.ghost, s.w, STOREY_H, s.d, s.x, y, hz)
    }
    target(kit, g, hits, s.w, STOREY_H, s.d, s.x, y, hz, { tower: t.name, label: s.label, state, ...tag })
    y += STOREY_H
  })

  const top = STOREYS[STOREYS.length - 1]
  const roof = new THREE.Mesh(kit.pyramid, complete ? kit.roof : kit.ghost)
  roof.scale.set(top.w + 0.14, 0.2, top.d + 0.14)
  roof.position.set(top.x, y + 0.1, hz)
  roof.castShadow = complete
  g.add(roof)

  if (complete) {
    // a pergola on the first-floor terrace, and a finished garden
    const py = 0.062 + STOREY_H * 2
    for (const pz of [hz - 0.24, hz + 0.24]) block(kit, g, kit.timber, 0.02, 0.15, 0.02, 0.4, py, pz)
    for (let k = 0; k < 4; k++) block(kit, g, kit.timber, 0.3, 0.012, 0.022, 0.3, py + 0.15, hz - 0.24 + (k * 0.48) / 3)
    block(kit, g, kit.water, 0.56, 0.024, 0.2, -0.2, 0, -0.68)
    tree(kit, g, -0.46, 0.52, 1.1)
    tree(kit, g, -0.14, 0.64, 0.8)
    tree(kit, g, 0.52, -0.66, 1)
  } else {
    // material stacked in the front yard
    block(kit, g, kit.concrete, 0.2, 0.05, 0.12, -0.3, 0.02, 0.56)
    block(kit, g, kit.timber, 0.16, 0.035, 0.08, -0.3, 0.07, 0.56)
  }
}

function buildVillaRow(kit: Kit, parent: THREE.Object3D, hits: THREE.Mesh[], t: Tower, p: Project, count: number, x: number, z: number, facing: number, tag: Tag = {}) {
  for (let i = 0; i < count; i++) {
    buildVilla(kit, parent, hits, t, p, x + (i - (count - 1) / 2) * VILLA_PITCH, z, facing, tag)
  }
}

/* ── The site board ───────────────────────────────────────────────── */

function buildBoard(kit: Kit, group: THREE.Group, halfW: number, halfD: number) {
  const r = 0.28
  const s = new THREE.Shape()
  s.moveTo(-halfW + r, -halfD)
  s.lineTo(halfW - r, -halfD)
  s.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r)
  s.lineTo(halfW, halfD - r)
  s.quadraticCurveTo(halfW, halfD, halfW - r, halfD)
  s.lineTo(-halfW + r, halfD)
  s.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r)
  s.lineTo(-halfW, -halfD + r)
  s.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD)
  const board = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), kit.board)
  board.rotation.x = Math.PI / 2
  board.castShadow = true
  board.receiveShadow = true
  group.add(board)
}

/** Lays out a project's site and returns how far the board reaches */
function buildSite(kit: Kit, group: THREE.Group, hits: THREE.Mesh[], p: Project, list: Tower[]) {
  if (p.form === 'villa') {
    const perRow = 3
    const pairs = Math.ceil(list.length / 2)
    const halfW = (perRow * VILLA_PITCH) / 2 + 0.2
    const halfD = list.length === 1 ? 1.4 : pairs * 2.15 + 0.15
    list.forEach((t, i) => {
      const pair = Math.floor(i / 2)
      // one row sits behind its road, two rows face each other across it
      const zc = list.length === 1 ? 0.85 : (pair - (pairs - 1) / 2) * 4.3
      const z = zc + (i % 2 ? 1.25 : -1.25)
      buildVillaRow(kit, group, hits, t, p, perRow, 0, z, i % 2 ? Math.PI : 0)
      if (i % 2 === 0) {
        block(kit, group, kit.road, halfW * 2, 0.012, 0.7, 0, 0, zc)
        for (let k = -3; k <= 3; k++) block(kit, group, kit.plaster, 0.26, 0.004, 0.025, k * 0.62, 0.012, zc)
      }
    })
    buildBoard(kit, group, halfW, halfD)
    return { halfW, halfD }
  }

  const spacing = TOWER_W + 1.15
  const offset = ((list.length - 1) * spacing) / 2
  const halfW = offset + TOWER_W / 2 + 0.9
  const halfD = TOWER_D / 2 + 0.9
  list.forEach((t, i) => buildTower(kit, group, hits, t, p, i * spacing - offset))

  for (const z of [-halfD + 0.26, halfD - 0.26]) {
    block(kit, group, kit.lawn, halfW * 2 - 0.28, 0.014, 0.34, 0, 0, z)
    const trees = Math.floor(halfW * 2.2)
    for (let k = 0; k < trees; k++) {
      tree(kit, group, -halfW + 0.34 + (k * (halfW * 2 - 0.68)) / Math.max(1, trees - 1), z, 0.95 + ((k * 37) % 5) * 0.09)
    }
  }
  buildBoard(kit, group, halfW, halfD)
  return { halfW, halfD }
}

/* ── Stage: lights, camera, fit and the view people steer ─────────── */

const FOV = 22

/** Where the camera is: kept across rebuilds so changing colours does not jump the view */
interface Cam {
  angle: number
  goal: number
  tilt: number
  zoom: number
  panX: number
  panZ: number
}

const ZOOM_MIN = 0.12
const ZOOM_MAX = 1.5
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function createStage(
  el: HTMLElement,
  group: THREE.Group,
  view: { halfWidth: number; halfDepth: number; insetTop: number; insetBottom: number; limitX: number; limitZ: number },
  cam: Cam,
) {
  const scene = new THREE.Scene()
  scene.add(group)
  const height = new THREE.Box3().setFromObject(group).max.y

  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6e1d8, 1.75))
  const reach = Math.max(view.halfWidth, view.halfDepth, height) * 1.25
  const sun = new THREE.DirectionalLight(0xfff5e8, 1.9)
  sun.position.set(-reach * 0.7, reach * 1.5, reach * 0.9)
  sun.castShadow = true
  const shadowSize = isNativePlatform() || window.innerWidth < 768 ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: reach * 5 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.012
  sun.shadow.radius = 4
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xffffff, 0.5)
  scene.add(fill)

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.13
  floor.receiveShadow = true
  scene.add(floor)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 800)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  // The model stays still and the camera moves, so shadows only need baking once
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const onContextLost = (ev: Event) => {
    ev.preventDefault()
  }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false)
  el.appendChild(renderer.domElement)

  const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  let w = 0
  let h = 0
  // Frame the model in the space the card's header and readout leave free
  const fit = (tilt: number) => {
    const sinT = Math.sin(tilt)
    const cosT = Math.cos(tilt)
    const low = -view.halfDepth * sinT
    const high = Math.max(height * cosT, view.halfDepth * sinT)
    const free = Math.max(0.4, (h - view.insetTop - view.insetBottom) / Math.max(1, h))
    const dist = Math.max((high - low) / free / 2 / tan, view.halfWidth / (tan * Math.max(0.2, camera.aspect))) * 1.06
    return { dist, fy: (high + low) / 2 / cosT }
  }
  const size = () => {
    w = el.clientWidth
    h = el.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.setViewOffset(w, h, 0, (view.insetBottom - view.insetTop) / 2, w, h)
  }
  size()

  const ray = new THREE.Raycaster()
  const ndc = (x: number, y: number) => {
    const r = el.getBoundingClientRect()
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
  }
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const place = () => {
    const f = fit(cam.tilt)
    const d = f.dist * cam.zoom
    // Zoomed in, look at the ground rather than mid-air
    const focus = new THREE.Vector3(cam.panX, f.fy * Math.min(1, cam.zoom), cam.panZ)
    const sinT = Math.sin(cam.tilt)
    const cosT = Math.cos(cam.tilt)
    camera.position.set(focus.x + Math.sin(cam.angle) * cosT * d, focus.y + sinT * d, focus.z + Math.cos(cam.angle) * cosT * d)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    return d
  }

  const stage = {
    scene,
    resize: size,
    render() {
      if (!w || !h) return
      place()
      fill.position.copy(camera.position)
      renderer.render(scene, camera)
    },
    /** What is under a point: a unit id for unit scenes, or the floor tag for the older model */
    pick(x: number, y: number, hits: THREE.Object3D[]): Tag | undefined {
      if (!w || !h) return undefined
      place()
      ray.setFromCamera(ndc(x, y), camera)
      const hit = ray.intersectObjects(hits, false)[0]
      if (!hit) return undefined
      const ids = hit.object.userData.unitIds as string[] | undefined
      if (ids && hit.instanceId !== undefined) return { unitId: ids[hit.instanceId] }
      return hit.object.userData
    },
    /** Zoom about a point on the screen, keeping the ground under it still */
    zoomAt(x: number, y: number, factor: number) {
      place()
      ray.setFromCamera(ndc(x, y), camera)
      const p = new THREE.Vector3()
      const old = cam.zoom
      const next = clamp(old * factor, ZOOM_MIN, ZOOM_MAX)
      if (ray.ray.intersectPlane(ground, p)) {
        cam.panX += (p.x - cam.panX) * (1 - next / old)
        cam.panZ += (p.z - cam.panZ) * (1 - next / old)
      }
      cam.zoom = next
      stage.clampPan()
    },
    /** Move the board with the pointer, in screen pixels */
    pan(dx: number, dy: number) {
      const d = place()
      const k = (2 * d * tan) / Math.max(1, h)
      const a = cam.angle
      const s = Math.max(0.3, Math.sin(cam.tilt))
      cam.panX += -Math.cos(a) * dx * k - (Math.sin(a) * dy * k) / s
      cam.panZ += Math.sin(a) * dx * k - (Math.cos(a) * dy * k) / s
      stage.clampPan()
    },
    clampPan() {
      cam.panX = clamp(cam.panX, -view.limitX, view.limitX)
      cam.panZ = clamp(cam.panZ, -view.limitZ, view.limitZ)
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      renderer.dispose()
      sun.shadow.map?.dispose()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose()
          const m = o.material as THREE.Material & { map?: THREE.Texture | null }
          m.map?.dispose()
          m.dispose()
        }
      })
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement)
    },
  }
  return stage
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export interface ModelApi {
  reset(): void
  zoomBy(factor: number): void
  flyTo(unitId: string): void
  setPreset(preset: 'aerial' | 'street' | 'top'): void
}

interface SiteModelProps {
  project: Project
  towers?: Tower[]
  height?: number
  className?: string
  /** Older floor read-out for projects without units */
  onFloor?: (hit: FloorHit) => void
  /** Build from real units: every villa, or every floor of every tower */
  ix?: BuildIndex
  /** Units to emphasise; the rest are dimmed */
  highlight?: string[]
  mode?: ColourMode
  lighting?: LightingPreset
  paused?: boolean
  selected?: string | null
  hovered?: string | null
  onHover?: (unitId: string | null) => void
  onPick?: (unitId: string | null) => void
  apiRef?: MutableRefObject<ModelApi | null>
}

function startCam(villaPlan: boolean, form: Project['form']): Cam {
  const angle = villaPlan ? 0 : -0.55
  return { angle, goal: angle, tilt: villaPlan ? 0.86 : form === 'villa' ? 0.56 : 0.36, zoom: 1, panX: 0, panZ: 0 }
}

export function SiteModel({
  project, towers, height = 260, className, onFloor, ix, highlight, mode = 'stage', lighting = 'day', paused = false, selected, hovered, onHover, onPick, apiRef,
}: SiteModelProps) {
  const mount = useRef<HTMLDivElement>(null)
  const cb = useRef({ onFloor, onHover, onPick })
  cb.current = { onFloor, onHover, onPick }
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const list = towers ?? project.towers
  const villaPlan = !!ix && !isTowerSite(ix)
  const camRef = useRef<{ key: string; cam: Cam }>({ key: '', cam: startCam(villaPlan, project.form) })
  if (camRef.current.key !== project.id) camRef.current = { key: project.id, cam: startCam(villaPlan, project.form) }
  const live = useRef<{ bounds: Map<string, UnitBounds>; sel: THREE.LineSegments; hov: THREE.LineSegments; dirty: () => void } | null>(null)
  const [active, setActive] = useState(false)
  const [pointing, setPointing] = useState(false)
  const activeRef = useRef(false)
  activeRef.current = active
  const highlightKey = highlight?.join(',') ?? ''

  useEffect(() => {
    const el = mount.current
    if (!el) return
    const cam = camRef.current.cam
    const group = new THREE.Group()
    let hits: THREE.Object3D[] = []
    let halfW: number
    let halfD: number
    let bounds = new Map<string, UnitBounds>()
    if (ix && ix.units.length) {
      const built = buildUnitScene(ix, project, { mode, highlight: highlight?.length ? new Set(highlight) : undefined, dark: isDark() })
      group.add(built.group)
      hits = built.hits
      bounds = built.bounds
      halfW = built.halfW
      halfD = built.halfD
    } else {
      const kit = makeKit()
      const meshes: THREE.Mesh[] = []
      ;({ halfW, halfD } = buildSite(kit, group, meshes, project, list))
      hits = meshes
    }
    let disposeAmenities: (() => void) | null = null
    if (project.form === 'villa') {
      disposeAmenities = attachCommunityAmenities(group, { w: halfW * 2, d: halfD * 2 }, isDark(), lighting)
      halfW += 2.2
      halfD += 1.4
    }
    const turning = !villaPlan
    const reach = Math.hypot(halfW, halfD)
    const stage = createStage(el, group, {
      halfWidth: turning ? reach : halfW,
      halfDepth: turning ? reach : halfD,
      insetTop: 84,
      insetBottom: ix ? 64 : 28,
      limitX: halfW,
      limitZ: halfD,
    }, cam)
    if (lighting === 'golden') {
      stage.scene.background = new THREE.Color(isDark() ? 0x241e19 : 0xf9f1e6)
    } else if (lighting === 'evening') {
      stage.scene.background = new THREE.Color(0x161b28)
    }

    // Selection and hover outlines, moved rather than rebuilt
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1))
    const outline = (color: number, opacity: number) => {
      const l = new THREE.LineSegments(edges.clone(), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false }))
      l.renderOrder = 10
      l.visible = false
      stage.scene.add(l)
      return l
    }
    const dark = isDark()
    const sel = outline(dark ? 0x5b84f6 : 0x2563eb, 1)
    const hov = outline(dark ? 0xecebe7 : 0x1b1a18, 0.45)
    edges.dispose()

    let dirty = true
    const markDirty = () => {
      dirty = true
    }
    live.current = { bounds, sel, hov, dirty: markDirty }
    const ro = new ResizeObserver(() => {
      stage.resize()
      dirty = true
    })
    ro.observe(el)

    const still = reducedMotion()
    const pointers = new Map<number, { x: number; y: number }>()
    let moved = 0
    let inside = false
    let panMode = false
    let pinch = 0
    let lastHover: string | null = null
    let hoverFrame = 0

    const center = () => {
      const ps = [...pointers.values()]
      return { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2, d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) }
    }
    const down = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      el.setPointerCapture(e.pointerId)
      moved = 0
      panMode = e.button === 1 || e.button === 2 || e.shiftKey
      if (pointers.size === 2) pinch = center().d
    }
    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) {
        // Hovering with a mouse: read the unit under it, once a frame
        if (e.pointerType !== 'mouse' || !ix) return
        cancelAnimationFrame(hoverFrame)
        const { clientX, clientY } = e
        hoverFrame = requestAnimationFrame(() => {
          const id = (stage.pick(clientX, clientY, hits)?.unitId as string | undefined) ?? null
          if (id !== lastHover) {
            lastHover = id
            el.style.cursor = id ? 'pointer' : ''
            cb.current.onHover?.(id)
          }
        })
        return
      }
      if (pointers.size === 2) {
        const before = center()
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const after = center()
        if (pinch > 0 && after.d > 0) stage.zoomAt(after.x, after.y, pinch / after.d)
        stage.pan(after.x - before.x, after.y - before.y)
        pinch = after.d
        moved += 10
        dirty = true
        return
      }
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      moved += Math.abs(dx) + Math.abs(dy)
      if (moved < 4) return
      if (panMode) stage.pan(dx, dy)
      else {
        cam.goal -= dx * 0.008
        cam.tilt = clamp(cam.tilt + dy * 0.004, 0.28, 1.3)
      }
      dirty = true
    }
    const up = (e: PointerEvent) => {
      const wasSingle = pointers.size === 1
      pointers.delete(e.pointerId)
      if (pointers.size < 2) pinch = 0
      if (!wasSingle || moved > 6) return
      // A tap: read what is under it
      const hit = stage.pick(e.clientX, e.clientY, hits)
      if (ix) cb.current.onPick?.((hit?.unitId as string | undefined) ?? null)
      else if (hit?.tower) cb.current.onFloor?.(hit as unknown as FloorHit)
    }
    const cancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      pinch = 0
    }
    const enter = () => {
      inside = true
    }
    const leave = () => {
      inside = false
      if (lastHover) {
        lastHover = null
        cb.current.onHover?.(null)
      }
    }
    const wheel = (e: WheelEvent) => {
      // Trackpad pinch and ⌘ or Ctrl scroll always zoom; plain scroll only once the model is in use
      if (!(e.ctrlKey || e.metaKey || activeRef.current)) return
      e.preventDefault()
      stage.zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)))
      dirty = true
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', menu)

    if (apiRef) {
      apiRef.current = {
        reset() {
          const s = startCam(villaPlan, project.form)
          cam.goal = s.angle
          cam.tilt = s.tilt
          cam.zoom = s.zoom
          cam.panX = 0
          cam.panZ = 0
          dirty = true
        },
        zoomBy(f: number) {
          const r = el.getBoundingClientRect()
          stage.zoomAt(r.left + r.width / 2, r.top + r.height / 2, f)
          dirty = true
        },
        flyTo(unitId: string) {
          const b = bounds.get(unitId)
          if (!b) return
          cam.panX = b.x
          cam.panZ = b.z
          cam.zoom = 0.28
          cam.tilt = villaPlan ? 0.62 : 0.45
          dirty = true
        },
        setPreset(preset: 'aerial' | 'street' | 'top') {
          if (preset === 'top') {
            cam.tilt = 1.28
            cam.zoom = 0.92
          } else if (preset === 'street') {
            cam.tilt = 0.34
            cam.zoom = 0.48
          } else {
            const s = startCam(villaPlan, project.form)
            cam.tilt = s.tilt
            cam.zoom = s.zoom
          }
          dirty = true
        },
      }
    }

    let raf = 0
    const tick = () => {
      // Turn slowly on its own, unless paused, held, pointed at, or motion is reduced
      if (!pausedRef.current && !still && !inside && pointers.size === 0) {
        cam.goal -= 0.0018
        dirty = true
      }
      if (Math.abs(cam.goal - cam.angle) > 1e-4) {
        cam.angle += (cam.goal - cam.angle) * (still ? 1 : 0.12)
        dirty = true
      }
      if (dirty) {
        dirty = false
        stage.render()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      cancelAnimationFrame(hoverFrame)
      ro.disconnect()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', menu)
      if (apiRef) apiRef.current = null
      live.current = null
      disposeAmenities?.()
      stage.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, project.status, project.form, list.map((t) => `${t.id}:${t.currentLevel}`).join(), ix, mode, lighting, highlightKey])

  // Move the outlines when the selection or hover changes
  useEffect(() => {
    const l = live.current
    if (!l) return
    const put = (line: THREE.LineSegments, id: string | null | undefined, pad: number) => {
      const b = id ? l.bounds.get(id) : undefined
      line.visible = !!b
      if (b) {
        line.position.set(b.x, b.y + b.h / 2, b.z)
        line.scale.set(b.w + pad, b.h + pad, b.d + pad)
      }
    }
    put(l.sel, selected, 0.06)
    put(l.hov, hovered && hovered !== selected ? hovered : null, 0.02)
    l.dirty()
  }, [selected, hovered, ix, mode, highlightKey])

  // Once someone uses the model, gestures belong to it until they tap elsewhere
  useEffect(() => {
    if (!active) return
    const off = (e: PointerEvent) => !mount.current?.contains(e.target as Node) && setActive(false)
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [active])

  return (
    <div
      ref={mount}
      style={{ height }}
      onPointerDown={() => {
        setActive(true)
        setPointing(true)
      }}
      onPointerUp={() => setPointing(false)}
      className={cn('w-full select-none', active ? 'touch-none' : 'touch-pan-y', pointing ? 'cursor-grabbing' : 'cursor-grab', className)}
    />
  )
}

/* ── The card that hosts a model, with its read-out and controls ──── */

function ControlButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className="flex size-7 items-center justify-center rounded-[7px] text-ink-2 transition-colors hover:bg-hover hover:text-ink max-md:size-9"
    >
      {children}
    </button>
  )
}

/** White card that hosts a site model, with a header, a live read-out and view controls */
export function SiteModelCard({ project, towers, height, title, sub, children, className, ix, onUnit, highlight }: {
  project: Project
  towers?: Tower[]
  height?: number
  title?: string
  sub?: string
  children?: ReactNode
  className?: string
  /** Build from real units, so every villa or floor can be read and opened */
  ix?: BuildIndex
  /** Called with a unit's id from its Open button */
  onUnit?: (unitId: string) => void
  /** Units to emphasise, e.g. one engineer's own */
  highlight?: string[]
}) {
  const [hit, setHit] = useState<FloorHit | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [mode, setMode] = useState<ColourMode>('stage')
  const [lighting, setLighting] = useState<LightingPreset>('day')
  const [statusFilter, setStatusFilter] = useState<'all' | 'ncr' | 'rework' | 'waiting' | 'qc' | 'done'>('all')
  const [jumpQuery, setJumpQuery] = useState('')
  const units = !!ix && ix.units.length > 0
  const villaPlan = units && !isTowerSite(ix!)
  const [paused, setPaused] = useState(() => villaPlan || reducedMotion())
  const api = useRef<ModelApi | null>(null)
  // Rebuild the scene when the colours change, so the board matches the page
  const pref = useTheme((s) => s.pref)
  const themeKey = `${pref}-${isDark() ? 'd' : 'l'}`
  const shown = towers ?? project.towers
  const words = units ? wordsOf(ix!) : undefined

  const effectiveHighlight = (() => {
    if (!units || statusFilter === 'all') return highlight
    const matched = ix!.units
      .filter((u) => {
        const st = currentOf(ix!, u)?.state
        if (statusFilter === 'done') return !st
        return st === statusFilter
      })
      .map((u) => u.id)
    if (!highlight?.length) return matched
    const hSet = new Set(highlight)
    return matched.filter((id) => hSet.has(id))
  })()

  function handleJumpToUnit() {
    if (!units || !jumpQuery.trim()) return
    const q = jumpQuery.trim().toLowerCase()
    const found = ix!.units.find(
      (u) => u.code.toLowerCase() === q || u.name.toLowerCase().includes(q),
    )
    if (found) {
      setSelected(found.id)
      api.current?.flyTo(found.id)
    }
  }

  useEffect(() => {
    if (!selected) return
    const fn = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null)
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [selected])

  const focusId = selected ?? hovered
  const focus = units && focusId ? ix!.units.find((u) => u.id === focusId) : undefined
  const cur = focus ? currentOf(ix!, focus) : undefined
  const sum = units ? unitSummary(ix!) : undefined

  let readout: ReactNode
  if (focus) {
    const stage = cur ? ix!.stages[cur.index] : undefined
    const state = cur ? CELL[cur.state] : undefined
    readout = (
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 truncate">
          <span className="font-semibold text-ink">{focus.name}</span>
          <span className="text-ink-2">{stage ? ` · ${stage.name}` : ' · All stages approved'}</span>
          {state && <span className="text-ink-2"> · {cur!.state === 'next' ? 'Can start' : state.label}</span>}
        </span>
        {selected === focus.id && onUnit && (
          <button
            type="button"
            onClick={() => onUnit(focus.id)}
            className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-[7px] px-1.5 py-0.5 text-label font-semibold text-tint hover:bg-tint-soft"
          >
            Open <ArrowUpRight size={13} />
          </button>
        )}
      </span>
    )
  } else if (units && sum && words) {
    readout = (
      <span className="truncate text-ink-2">
        {sum.total} {sum.total === 1 ? words.one : words.many} · {sum.qc} with QC · {sum.rework} rework · {sum.waiting} waiting
        <span className="text-ink-3 max-md:hidden"> · Click a {words.one} to read it</span>
      </span>
    )
  } else {
    readout = (
      <span className="truncate text-ink-2">
        {hit ? `${hit.tower} · ${hit.label}: ${hit.state === 'done' ? 'done' : hit.state === 'current' ? 'work going on' : 'not started'}` : shown.map((t) => `${t.name} at ${t.currentLevel}`).join(' · ')}
      </span>
    )
  }
  const legend = units ? (mode === 'stage' ? LEGEND_STAGE : LEGEND_ATTENTION) : []

  return (
    <div className={cn('overflow-hidden rounded-panel bg-surface shadow-card', className)}>
      {/* Isolated relative container for the 3D canvas + top/bottom overlays so they NEVER overlap the toolbar below */}
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 bg-linear-to-b from-surface via-surface/80 to-transparent p-3 pb-5 sm:p-4 sm:pb-6">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">{title ?? project.name}</p>
            <p className="text-meta leading-snug text-ink-2">{sub ?? `${project.stage} · ${project.progress}%`}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className={cn(
              'rounded-full px-2 py-0.5 text-micro font-semibold',
              project.status === 'delayed' ? 'bg-bad-soft text-bad' : project.status === 'at_risk' ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok',
            )}>
              {project.status === 'delayed' ? 'Late' : project.status === 'at_risk' ? 'May be late' : 'On time'}
            </span>
            <div className="pointer-events-auto flex items-center gap-1">
              {units && (
                <div role="radiogroup" aria-label="Colours" className="flex rounded-control bg-subtle p-0.5 max-md:hidden">
                  {(['stage', 'attention'] as ColourMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={mode === m}
                      onClick={() => setMode(m)}
                      className={cn('h-6 rounded-[6px] px-2 text-micro font-medium transition-colors', mode === m ? 'bg-raised text-ink shadow-[0_0_0_1px_var(--color-line-strong)]' : 'text-ink-2 hover:text-ink')}
                    >
                      {m === 'stage' ? 'Stage' : 'Needs attention'}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center rounded-control bg-surface/95 shadow-card backdrop-blur">
                {units && (
                  <span className="md:hidden">
                    <ControlButton label={mode === 'stage' ? 'Show only what needs attention' : 'Colour by stage'} pressed={mode === 'attention'} onClick={() => setMode(mode === 'stage' ? 'attention' : 'stage')}>
                      <TriangleAlert size={14} className={mode === 'attention' ? 'text-accent' : undefined} />
                    </ControlButton>
                  </span>
                )}
                <ControlButton
                  label={`Lighting: ${lighting}`}
                  onClick={() => setLighting((l) => (l === 'day' ? 'golden' : l === 'golden' ? 'evening' : 'day'))}
                >
                  {lighting === 'day' ? <Sun size={14} /> : lighting === 'golden' ? <Sunrise size={14} /> : <Moon size={14} />}
                </ControlButton>
                <ControlButton label="Zoom out" onClick={() => api.current?.zoomBy(1.35)}><Minus size={14} /></ControlButton>
                <ControlButton label="Zoom in" onClick={() => api.current?.zoomBy(1 / 1.35)}><Plus size={14} /></ControlButton>
                <ControlButton label="Reset view" onClick={() => { setStatusFilter('all'); api.current?.reset() }}><LocateFixed size={14} /></ControlButton>
                {!reducedMotion() && (
                  <ControlButton label={paused ? 'Turn the model' : 'Stop turning'} onClick={() => setPaused(!paused)}>
                    {paused ? <Play size={13} /> : <Pause size={13} />}
                  </ControlButton>
                )}
              </div>
            </div>
          </div>
        </div>

        <ErrorBoundary
          fallback={() => (
            <div className="flex h-[220px] items-center justify-center bg-canvas px-4 text-center text-meta text-ink-2">
              3D view unavailable on this device. Open Villas or Towers below to see every unit.
            </div>
          )}
        >
          <SiteModel
            key={themeKey}
            project={project}
            towers={towers}
            height={height}
            onFloor={setHit}
            ix={units ? ix : undefined}
            highlight={effectiveHighlight}
            mode={mode}
            lighting={lighting}
            paused={paused}
            selected={selected}
            hovered={hovered}
            onHover={setHovered}
            onPick={setSelected}
            apiRef={api}
          />
        </ErrorBoundary>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col gap-1 bg-linear-to-t from-surface via-surface/85 to-transparent px-3 pb-2.5 pt-5 sm:px-4">
          {legend.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-ink-2" aria-hidden>
              {legend.map((l) => (
                <span key={l.label} className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[3px]" style={{ background: hexCss(l.hex) }} />
                  {l.label}
                </span>
              ))}
            </div>
          )}
          <div className="min-w-0 text-meta leading-snug" aria-live="polite">{readout}</div>
        </div>
      </div>

      {units && (
        <div className="flex flex-col gap-2 border-t border-line bg-canvas/85 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:pb-0">
            {(
              [
                ['all', 'All'],
                ['ncr', 'NCR'],
                ['rework', 'Rework'],
                ['waiting', 'Waiting'],
                ['qc', 'With QC'],
                ['done', 'Done'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-micro font-medium transition-colors',
                  statusFilter === val
                    ? 'bg-ink text-on-inverse'
                    : 'border border-line-strong bg-surface text-ink-2 hover:text-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <div className="flex shrink-0 rounded-control bg-subtle p-0.5 text-micro">
              {(['aerial', 'street', 'top'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => api.current?.setPreset(p)}
                  className="rounded-[5px] px-2.5 py-1 capitalize text-ink-2 hover:bg-surface hover:text-ink"
                >
                  {p}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleJumpToUnit()
              }}
              className="relative min-w-0 flex-1 sm:w-36 sm:flex-none"
            >
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="text"
                value={jumpQuery}
                onChange={(e) => setJumpQuery(e.target.value)}
                placeholder={`Jump to ${words?.one ?? 'unit'} #`}
                className="h-8 w-full rounded-control border border-line-strong bg-surface pl-7 pr-2 font-code text-micro text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none"
              />
            </form>
          </div>
        </div>
      )}
      {children}
    </div>
  )
}
