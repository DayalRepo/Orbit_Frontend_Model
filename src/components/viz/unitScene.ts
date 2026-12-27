import * as THREE from 'three'
import { currentOf, isTowerSite, plotOf, type BuildIndex, type CellState } from '@/features/build/model'
import { createProceduralTextures } from '@/features/site-3d/engine/textures'
import type { ClimatePreset } from '@/features/site-3d/engine/environment'
import type { Project, Unit } from '@/types'

/**
 * Site models built from real units: every villa from its own stages, every
 * tower floor from its own. One instanced mesh per material, so 400 villas
 * cost a handful of draw calls. Scale: 1 unit is 10 metres.
 */

export type ColourMode = 'stage' | 'attention'

export interface UnitBounds {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
}

export interface UnitScene {
  group: THREE.Group
  hits: THREE.Object3D[]
  bounds: Map<string, UnitBounds>
  halfW: number
  halfD: number
  /** Towers turn on the board; a villa plan reads best held still from the south */
  kind: 'villas' | 'towers'
  setClimate?: (climate: ClimatePreset) => void
  disposeTextures?: () => void
}

/** Vivid, high-contrast status colours legible on Android & iOS in both Light and Dark themes. */
export const STATE_HEX: Partial<Record<CellState, number>> = {
  in_progress: 0x2563eb,
  qc: 0xeab308,
  check_before: 0xeab308,
  survey: 0xeab308,
  rework: 0xef4444,
  ncr: 0xb91c1c,
  waiting: 0xf97316,
}

const ATTENTION: CellState[] = ['qc', 'check_before', 'survey', 'rework', 'ncr', 'waiting']
const ACTIVE: CellState[] = ['in_progress', ...ATTENTION]

export const LEGEND_STAGE: { label: string; hex: number }[] = [
  { label: 'Going on', hex: STATE_HEX.in_progress! },
  { label: 'With QC', hex: STATE_HEX.qc! },
  { label: 'Rework', hex: STATE_HEX.rework! },
  { label: 'Waiting for material', hex: STATE_HEX.waiting! },
]
export const LEGEND_ATTENTION = LEGEND_STAGE.slice(1)

export const hexCss = (h: number) => `#${h.toString(16).padStart(6, '0')}`

/* ── Palette ──────────────────────────────────────────────────────── */

function palette(dark: boolean) {
  return {
    board: dark ? 0x202722 : 0x7ca665,
    road: dark ? 0x272b33 : 0x3c414a,
    marking: dark ? 0x9ca3af : 0xf8fafc,
    plot: dark ? 0x3b362e : 0xd2c0a5,
    earth: dark ? 0x5c4632 : 0xb88b5d,
    lawn: dark ? 0x2f5e36 : 0x4f9147,
    concrete: dark ? 0x8a9099 : 0x9ea4ad,
    block: dark ? 0xa37c5b : 0xc4916a,
    plaster: dark ? 0xd9d3c7 : 0xf2ece1,
    paint: dark ? 0xe3d4bc : 0xe9d6b8,
    trim: dark ? 0x374151 : 0x6c4631,
    glass: dark ? 0x437fb0 : 0x2f6fa3,
    timber: dark ? 0x8f592c : 0x9c5f30,
    steel: dark ? 0x6e7685 : 0x5e6673,
    leaf: dark ? 0x2f6b38 : 0x3d803c,
    trunk: dark ? 0x6e4e35 : 0x7d593c,
    clay: dark ? 0x4b515c : 0xc7c2b8,
    ghost: dark ? 0x5a6270 : 0xb8c0cc,
    ink: dark ? '#e5e7eb' : '#ffffff',
  }
}

/* ── Instanced batches ────────────────────────────────────────────── */

type Part = 'solid' | 'glass' | 'ghost' | 'leaf' | 'road' | 'solar'

const BOX = new THREE.BoxGeometry(1, 1, 1)
const BLOB = new THREE.IcosahedronGeometry(1, 1)

class Batch {
  private items: Record<Part, { m: THREE.Matrix4; c: THREE.Color }[]> = { solid: [], glass: [], ghost: [], leaf: [], road: [], solar: [] }
  private q = new THREE.Quaternion()

  /** A box whose y is its underside, placed in `frame` (a villa's plot, say) */
  box(part: Part, color: number | THREE.Color, w: number, h: number, d: number, x: number, y: number, z: number, frame?: THREE.Matrix4) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), this.q, new THREE.Vector3(w, h, d))
    if (frame) m.premultiply(frame)
    this.items[part].push({ m, c: color instanceof THREE.Color ? color : new THREE.Color(color) })
  }

  tree(x: number, z: number, s: number, pal: ReturnType<typeof palette>, frame?: THREE.Matrix4) {
    this.box('solid', pal.trunk, 0.04 * s, 0.22 * s, 0.04 * s, x, 0, z, frame)
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.34 * s, z), this.q, new THREE.Vector3(0.2 * s, 0.24 * s, 0.2 * s))
    if (frame) m.premultiply(frame)
    this.items.leaf.push({ m, c: new THREE.Color(pal.leaf) })
  }

  build(parent: THREE.Object3D, dark: boolean) {
    const tex = createProceduralTextures(dark)
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0.32 })
    const mats: Record<Part, THREE.Material> = {
      solid: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }),
      glass: glassMat,
      ghost: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.34, depthWrite: false }),
      leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, flatShading: true }),
      road: new THREE.MeshStandardMaterial({ map: tex.asphalt, bumpMap: tex.asphaltBump, bumpScale: 0.015, color: dark ? 0x7c828c : 0x8b919c, roughness: 0.88 }),
      solar: new THREE.MeshStandardMaterial({ map: tex.solar, roughness: 0.24, metalness: 0.42 }),
    }
    for (const part of Object.keys(this.items) as Part[]) {
      const list = this.items[part]
      if (!list.length) {
        mats[part].dispose()
        continue
      }
      const mesh = new THREE.InstancedMesh(part === 'leaf' ? BLOB.clone() : BOX.clone(), mats[part], list.length)
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m)
        mesh.setColorAt(i, it.c)
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.castShadow = part !== 'ghost' && part !== 'road'
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      parent.add(mesh)
    }
    return {
      setClimate: (climate: ClimatePreset) => {
        const evening = climate === 'evening'
        const golden = climate === 'golden'
        glassMat.emissive.setHex(evening ? 0xc88a32 : golden ? 0x523414 : 0x000000)
        glassMat.emissiveIntensity = evening ? 0.65 : golden ? 0.14 : 0
      },
      disposeTextures: () => tex.dispose(),
    }
  }
}

/** Invisible, pickable boxes, one per unit, in one instanced mesh */
function hitMesh(list: { id: string; b: UnitBounds }[]) {
  const mesh = new THREE.InstancedMesh(BOX.clone(), new THREE.MeshBasicMaterial(), list.length)
  const q = new THREE.Quaternion()
  list.forEach(({ b }, i) => mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y + b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d))))
  mesh.instanceMatrix.needsUpdate = true
  mesh.computeBoundingSphere()
  mesh.visible = false
  mesh.userData = { unitIds: list.map((x) => x.id) }
  return mesh
}

function roundedBoard(group: THREE.Group, halfW: number, halfD: number, color: number) {
  const r = Math.min(0.6, halfW * 0.08)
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
  const board = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))
  board.rotation.x = Math.PI / 2
  board.receiveShadow = true
  board.castShadow = true
  group.add(board)
}

/** A flat label for a road or tower, drawn once to a small texture */
function label(text: string, color: string, width: number) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 128
  const g = c.getContext('2d')!
  g.font = '600 64px "Inter Variable", system-ui, sans-serif'
  g.fillStyle = color
  g.textBaseline = 'middle'
  g.fillText(text, 8, 68)
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 4
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

interface Look {
  mode: ColourMode
  highlight?: Set<string>
  dark: boolean
}

/** How a unit is tinted: by its state in hand, dimmed when it is not one of the units asked for */
function tinter(look: Look, pal: ReturnType<typeof palette>) {
  const board = new THREE.Color(pal.board)
  return (unitId: string, hex: number) => {
    const c = new THREE.Color(hex)
    if (look.highlight && look.highlight.size && !look.highlight.has(unitId)) c.lerp(board, 0.62)
    return c
  }
}

function stateOf(ix: BuildIndex, u: Unit) {
  const cur = currentOf(ix, u)
  return { index: cur?.index ?? ix.stages.length, state: cur?.state, active: !!cur && ACTIVE.includes(cur.state), attention: !!cur && ATTENTION.includes(cur.state) }
}

/* ── Villas: roads of G+2 houses, each from its own stages ────────── */

const PLOT_W = 1.2 // 12 m frontage
const PLOT_D = 1.5 // 15 m deep
const ROAD_W = 0.9 // 9 m road
const SPINE = 1.4 // cross road between blocks of roads
const STOREY = 0.3 // 3 m
const HOUSE_W = 0.88
const HOUSE_D = 0.94
const HOUSE_Z = -0.12 // set back from the front boundary

function buildVillas(ix: BuildIndex, look: Look): UnitScene {
  const pal = palette(look.dark)
  const tint = tinter(look, pal)
  const group = new THREE.Group()
  const batch = new Batch()
  const bounds = new Map<string, UnitBounds>()
  const at = (id: string) => ix.stages.findIndex((s) => s.id === id)
  const S = { s1: at('st-s1'), s2: at('st-s2'), s3: at('st-s3'), stair: at('st-stair'), block: at('st-block'), plext: at('st-plext'), paint: at('st-paint'), hand: at('st-hand'), pcc: at('st-pcc'), plinth: at('st-plinth') }
  const passed = (u: Unit, k: number) => k >= 0 && u.doneThrough > k

  // Roads in blocks, laid out so the board reads wide on a card held at an angle
  const roads = ix.zones.length || 1
  const perSide = Math.max(1, ...ix.units.map((u) => plotOf(ix, u).perSide))
  const bandW = perSide * PLOT_W
  const bandD = PLOT_D * 2 + ROAD_W
  let cols = 1
  let best = Infinity
  for (let c = 1; c <= roads; c++) {
    const rows = Math.ceil(roads / c)
    const ratio = (c * bandW + (c - 1) * SPINE) / (rows * bandD * 0.62)
    const score = Math.abs(Math.log(ratio / 2.1))
    if (score < best) [best, cols] = [score, c]
  }
  const rows = Math.ceil(roads / cols)
  const totalW = cols * bandW + (cols - 1) * SPINE
  const totalD = rows * bandD
  const halfW = totalW / 2 + 0.9
  const halfD = totalD / 2 + 0.9
  const roadCentre = (r: number) => {
    const col = Math.floor(r / rows)
    const row = r % rows
    return { x: -totalW / 2 + col * (bandW + SPINE) + bandW / 2, z: -totalD / 2 + row * bandD + bandD / 2 }
  }

  // Roads with textured asphalt, raised curbs, sidewalks, and cross spines
  ix.zones.forEach((z, r) => {
    const c = roadCentre(r)
    const roadLen = bandW + (cols > 1 ? SPINE : 1.2)
    batch.box('road', 0xffffff, roadLen, 0.015, ROAD_W, c.x, 0, c.z)
    // Raised concrete curbs along both sides of each villa avenue
    batch.box('solid', pal.concrete, roadLen, 0.028, 0.045, c.x, 0, c.z - ROAD_W / 2 - 0.02)
    batch.box('solid', pal.concrete, roadLen, 0.028, 0.045, c.x, 0, c.z + ROAD_W / 2 + 0.02)
    const tag = label(z.name, pal.ink, 2.4)
    tag.position.set(c.x - bandW / 2 + 1.25, 0.022, c.z)
    group.add(tag)
  })
  for (let col = 1; col < cols; col++) {
    const x = -totalW / 2 + col * (bandW + SPINE) - SPINE / 2
    batch.box('road', 0xffffff, ROAD_W, 0.014, totalD, x, 0, 0)
    batch.box('solid', pal.concrete, 0.045, 0.028, totalD, x - ROAD_W / 2 - 0.02, 0, 0)
    batch.box('solid', pal.concrete, 0.045, 0.028, totalD, x + ROAD_W / 2 + 0.02, 0, 0)
    for (let t = 0; t < rows * 2; t++) batch.tree(x - ROAD_W / 2 - 0.16, -totalD / 2 + (t + 0.5) * (totalD / (rows * 2)), 1.05, pal)
  }

  const frame = new THREE.Matrix4()
  const hits: { id: string; b: UnitBounds }[] = []
  for (const u of ix.units) {
    const p = plotOf(ix, u)
    const c = roadCentre(p.road)
    const x = c.x - bandW / 2 + PLOT_W * (p.slot + 0.5)
    const z = c.z + (p.side === 0 ? -1 : 1) * (ROAD_W / 2 + PLOT_D / 2)
    // Every house faces its road
    frame.makeRotationY(p.side === 0 ? 0 : Math.PI).setPosition(x, 0, z)
    const st = stateOf(ix, u)
    const stateHex = st.state ? STATE_HEX[st.state] : undefined
    const slabs = [S.s1, S.s2, S.s3].filter((k) => passed(u, k)).length
    const walls = passed(u, S.block)
    const plastered = passed(u, S.plext)
    const painted = passed(u, S.paint)
    const handed = u.doneThrough >= ix.stages.length
    const attention = look.mode === 'attention'
    const body = attention ? (st.attention && stateHex ? stateHex : pal.clay) : painted ? pal.paint : plastered ? pal.plaster : walls ? pal.block : pal.concrete

    // The plot, its gate and drive
    batch.box('solid', tint(u.id, handed || painted ? pal.lawn : passed(u, 1) ? pal.earth : pal.plot), PLOT_W - 0.05, 0.02, PLOT_D - 0.05, 0, 0, 0, frame)
    batch.box('solid', tint(u.id, pal.concrete), 0.26, 0.024, 0.4, 0.38, 0, PLOT_D / 2 - 0.22, frame)

    // Foundations until the first slab is cast
    if (slabs === 0) {
      const pad = passed(u, S.plinth) ? 0.07 : passed(u, S.pcc) ? 0.03 : 0
      if (pad) batch.box('solid', tint(u.id, attention && stateHex && st.attention ? stateHex : pal.concrete), HOUSE_W, pad, HOUSE_D, 0, 0.02, HOUSE_Z, frame)
      if (look.mode === 'stage' && st.active && stateHex && st.index <= Math.max(S.plinth, 0)) {
        batch.box('solid', tint(u.id, stateHex), HOUSE_W + 0.04, 0.03, HOUSE_D + 0.04, 0, 0.02 + pad, HOUSE_Z, frame)
      }
    }

    // Storeys standing: frame only, then walls, plaster, paint
    const base = 0.09
    for (let k = 0; k < slabs; k++) {
      const top = k === 2
      const d = top ? HOUSE_D * 0.66 : HOUSE_D
      const zc = top ? HOUSE_Z - HOUSE_D * 0.17 : HOUSE_Z
      const y = base + k * STOREY
      if (walls || attention) {
        batch.box('solid', tint(u.id, body), HOUSE_W, STOREY - 0.025, d, 0, y, zc, frame)
        if (plastered && !attention) {
          batch.box('glass', tint(u.id, pal.glass), HOUSE_W * 0.56, 0.13, 0.012, -0.08, y + 0.08, zc + d / 2, frame)
          batch.box('glass', tint(u.id, pal.glass), HOUSE_W * 0.4, 0.12, 0.012, 0.1, y + 0.09, zc - d / 2, frame)
          if (k === 0) batch.box('solid', tint(u.id, pal.timber), 0.18, 0.22, 0.012, 0.28, y, zc + d / 2 + 0.004, frame)
        }
      } else {
        for (const px of [-1, 1]) for (const pz of [-1, 1]) batch.box('solid', tint(u.id, pal.concrete), 0.05, STOREY - 0.025, 0.05, (px * (HOUSE_W - 0.05)) / 2, y, zc + (pz * (d - 0.05)) / 2, frame)
      }
      batch.box('solid', tint(u.id, attention ? body : walls ? pal.trim : pal.concrete), HOUSE_W + 0.05, 0.028, d + 0.05, 0, y + STOREY - 0.028, zc, frame)
    }
    const builtTop = base + slabs * STOREY

    // Terrace parapet, stair headroom, pergola & rooftop solar once roof slab is cast
    const is4BHK = /4\s*bhk/i.test(u.typology)
    if (slabs === 3) {
      const d = HOUSE_D * (is4BHK ? 0.74 : 0.66)
      const zc = HOUSE_Z - HOUSE_D * (is4BHK ? 0.13 : 0.17)
      const head = passed(u, S.stair)
      batch.box('solid', tint(u.id, body), HOUSE_W, 0.06, 0.02, 0, builtTop, zc + d / 2, frame)
      batch.box('solid', tint(u.id, body), HOUSE_W, 0.06, 0.02, 0, builtTop, zc - d / 2, frame)
      if (head) batch.box('solid', tint(u.id, body), 0.3, 0.24, 0.3, HOUSE_W / 2 - 0.17, builtTop, zc - d / 2 + 0.17, frame)
      // Front terrace railing on the first floor roof
      batch.box('glass', tint(u.id, pal.glass), HOUSE_W * 0.86, 0.06, 0.014, 0, base + 2 * STOREY, HOUSE_Z + HOUSE_D / 2, frame)
      // Carport pergola & rooftop solar array on finished villas
      if ((painted || handed) && !attention) {
        batch.box('solid', tint(u.id, pal.timber), 0.34, 0.025, 0.28, 0.28, base + STOREY - 0.02, HOUSE_Z + HOUSE_D / 2 + 0.14, frame)
        if (is4BHK) {
          batch.box('solid', tint(u.id, pal.timber), 0.42, 0.025, 0.24, -0.18, base + 2 * STOREY + 0.14, HOUSE_Z + HOUSE_D / 2 - 0.14, frame)
        }
        batch.box('solar', 0xffffff, 0.38, 0.02, 0.24, -0.15, builtTop + 0.03, zc - 0.06, frame)
      }
    }

    // The work in hand, in its state's colour: the storey going up, or the roof while finishing
    if (look.mode === 'stage' && st.active && stateHex && st.index > Math.max(S.plinth, 0)) {
      const slabStage = [S.s1, S.s2, S.s3].indexOf(st.index)
      if (slabStage >= 0) {
        const top = slabStage === 2
        const d = top ? HOUSE_D * 0.66 : HOUSE_D
        const zc = top ? HOUSE_Z - HOUSE_D * 0.17 : HOUSE_Z
        const y = base + slabStage * STOREY
        for (const px of [-1, 1]) for (const pz of [-1, 1]) batch.box('solid', tint(u.id, pal.concrete), 0.05, STOREY - 0.03, 0.05, (px * (HOUSE_W - 0.05)) / 2, y, zc + (pz * (d - 0.05)) / 2, frame)
        batch.box('solid', tint(u.id, stateHex), HOUSE_W + 0.06, 0.035, d + 0.06, 0, y + STOREY - 0.035, zc, frame)
      } else {
        const d = slabs === 3 ? HOUSE_D * 0.66 : HOUSE_D
        const zc = slabs === 3 ? HOUSE_Z - HOUSE_D * 0.17 : HOUSE_Z
        batch.box('solid', tint(u.id, stateHex), HOUSE_W + 0.02, 0.03, d + 0.02, 0, builtTop + (slabs === 3 ? 0.06 : 0), zc, frame)
      }
    } else if (attention && st.attention && stateHex && slabs < 3) {
      // Nothing standing yet to colour: a marker over the plot
      batch.box('solid', tint(u.id, stateHex), HOUSE_W, 0.05, HOUSE_D, 0, builtTop, HOUSE_Z, frame)
    }

    // Storeys still to come, as pale massing
    if (slabs < 3) {
      const full = base + 3 * STOREY
      const from = slabs === 0 ? base : builtTop
      batch.box('ghost', pal.ghost, HOUSE_W, full - from, HOUSE_D, 0, from, HOUSE_Z, frame)
    }

    if (handed && !attention) {
      batch.tree(-0.42, 0.5, 0.8, pal, frame)
      batch.tree(0.44, -0.6, 0.9, pal, frame)
    }

    const b: UnitBounds = { x, y: 0, z, w: PLOT_W - 0.02, h: base + 3 * STOREY + 0.28, d: PLOT_D - 0.02 }
    bounds.set(u.id, b)
    hits.push({ id: u.id, b })
  }

  // Avenue trees round the edge
  for (let t = 0; t < Math.round(totalW / 1.6); t++) {
    const x = -totalW / 2 + (t + 0.5) * (totalW / Math.round(totalW / 1.6))
    batch.tree(x, -halfD + 0.35, 1, pal)
    batch.tree(x, halfD - 0.35, 1, pal)
  }

  const builtBatch = batch.build(group, look.dark)
  roundedBoard(group, halfW, halfD, pal.board)
  return { group, hits: [hitMesh(hits)], bounds, halfW, halfD, kind: 'villas', ...builtBatch }
}

/* ── Towers: every floor from its own stages ──────────────────────── */

const FLOOR_H = 0.3 // 3 m

function buildTowers(ix: BuildIndex, project: Project, look: Look): UnitScene {
  const pal = palette(look.dark)
  const tint = tinter(look, pal)
  const group = new THREE.Group()
  const batch = new Batch()
  const bounds = new Map<string, UnitBounds>()
  const hits: { id: string; b: UnitBounds }[] = []
  const at = (id: string) => ix.stages.findIndex((s) => s.id === id)
  const S = { col: at('st-col'), slab: at('st-slab'), block: at('st-block'), doors: at('st-doors'), paint: at('st-paint'), hand: at('st-hand') }
  const passed = (u: Unit | undefined, k: number) => !!u && k >= 0 && u.doneThrough > k
  const attention = look.mode === 'attention'

  const tall = project.form === 'tower'
  const W = tall ? 3.0 : 2.6 // 30 m by 22 m towers, 26 m by 18 m blocks
  const D = tall ? 2.2 : 1.8
  const gap = tall ? 2.6 : 2.2
  const floors = Math.max(2, project.floors)
  const towers = project.towers
  const span = towers.length * W + (towers.length - 1) * gap
  const halfW = span / 2 + 1.8
  const halfD = D / 2 + 2.2
  const podium = 0.14

  towers.forEach((t, i) => {
    const x = -span / 2 + i * (W + gap) + W / 2
    const zone = ix.zones.find((z) => z.towerId === t.id) ?? ix.zones.find((z) => z.name === t.name)
    const byFloor = new Map(ix.units.filter((u) => u.zoneId === zone?.id).map((u) => [u.floor ?? 0, u]))
    batch.box('solid', pal.trim, W + 0.72, podium, D + 0.72, x, 0, 0)
    const tag = label(t.name, pal.ink, 2.4)
    tag.position.set(x - W / 2 + 0.45, podium + 0.015, D / 2 + 0.3)
    group.add(tag)

    let structural = 0
    for (let n = 1; n <= floors; n++) {
      const u = byFloor.get(n)
      const y = podium + (n - 1) * FLOOR_H
      const st = u ? stateOf(ix, u) : undefined
      const hex = st?.state ? STATE_HEX[st.state] : undefined
      const id = u?.id ?? `${t.id}-${n}`
      const slab = passed(u, S.slab)
      const cols = passed(u, S.col)
      if (slab) structural = n

      if (slab) {
        if (attention) {
          batch.box('solid', tint(id, st?.attention && hex ? hex : pal.clay), W, FLOOR_H - 0.02, D, x, y, 0)
        } else if (passed(u, S.doors) || passed(u, S.paint)) {
          batch.box('glass', tint(id, pal.glass), W - 0.08, FLOOR_H * 0.72, D - 0.08, x, y, 0)
          batch.box('solid', tint(id, passed(u, S.hand) ? pal.paint : pal.plaster), W + 0.02, FLOOR_H * 0.28, D + 0.02, x, y + FLOOR_H * 0.72, 0)
        } else if (passed(u, S.block)) {
          batch.box('solid', tint(id, pal.block), W - 0.06, FLOOR_H - 0.045, D - 0.06, x, y, 0)
          batch.box('solid', tint(id, pal.trim), W + 0.02, 0.045, D + 0.02, x, y + FLOOR_H - 0.045, 0)
        } else {
          for (const px of [-0.5, -0.17, 0.17, 0.5]) for (const pz of [-0.5, 0, 0.5]) batch.box('solid', tint(id, pal.concrete), 0.07, FLOOR_H - 0.04, 0.07, x + px * (W - 0.08), y, pz * (D - 0.08))
          batch.box('solid', tint(id, pal.concrete), W, 0.04, D, x, y + FLOOR_H - 0.04, 0)
        }
        if (!attention && st?.active && hex) batch.box('solid', tint(id, hex), W + 0.06, FLOOR_H * 0.2, D + 0.06, x, y, 0)
      } else if (cols || (st?.active && st.index <= S.slab)) {
        // Columns up, slab in hand: the working level
        const colHex = !cols && hex ? hex : pal.concrete
        for (const px of [-0.5, -0.17, 0.17, 0.5]) for (const pz of [-0.5, 0, 0.5]) batch.box('solid', tint(id, colHex), 0.07, FLOOR_H - 0.04, 0.07, x + px * (W - 0.08), y, pz * (D - 0.08))
        if (cols && hex && st?.active) batch.box('solid', tint(id, hex), W + 0.04, 0.045, D + 0.04, x, y + FLOOR_H - 0.045, 0)
        structural = Math.max(structural, n - 0.5)
      }
      const b: UnitBounds = { x, y, z: 0, w: W + 0.08, h: FLOOR_H, d: D + 0.08 }
      if (u) {
        bounds.set(u.id, b)
        hits.push({ id: u.id, b })
      }
    }

    // Floors still to come, and a crane while the tower is going up
    const topY = podium + Math.ceil(structural) * FLOOR_H
    const fullY = podium + floors * FLOOR_H
    if (topY < fullY - 0.01) {
      batch.box('ghost', pal.ghost, W, fullY - topY, D, x, topY, 0)
      const cx = x + W / 2 + 0.35
      const cz = -D / 2 - 0.3
      const ch = topY + 1.4
      batch.box('solid', pal.concrete, 0.35, 0.05, 0.35, cx, podium, cz)
      batch.box('solid', pal.steel, 0.09, ch - podium, 0.09, cx, podium, cz)
      batch.box('solid', pal.steel, 3.2, 0.06, 0.06, cx - 0.9, ch, cz)
      batch.box('solid', pal.steel, 0.3, 0.16, 0.12, cx + 0.55, ch - 0.16, cz)
      batch.box('solid', pal.steel, 0.012, 0.6, 0.012, cx - 1.8, ch - 0.6, cz)
    } else {
      batch.box('solid', pal.plaster, W * 0.4, 0.3, D * 0.4, x, fullY, 0)
    }
  })

  // Lawns and trees front and back, and the entry road
  for (const z of [-halfD + 0.5, halfD - 0.5]) {
    batch.box('solid', pal.lawn, halfW * 2 - 0.6, 0.016, 0.6, 0, 0, z)
    const n = Math.floor(halfW * 1.4)
    for (let k = 0; k < n; k++) batch.tree(-halfW + 0.6 + (k * (halfW * 2 - 1.2)) / Math.max(1, n - 1), z, 1.3 + ((k * 37) % 5) * 0.1, pal)
  }
  batch.box('road', 0xffffff, halfW * 2 - 0.6, 0.014, 0.72, 0, 0, D / 2 + 1.05)

  const builtBatch = batch.build(group, look.dark)
  roundedBoard(group, halfW, halfD, pal.board)
  return { group, hits: [hitMesh(hits)], bounds, halfW, halfD, kind: 'towers', ...builtBatch }
}

export function buildUnitScene(ix: BuildIndex, project: Project, look: Look): UnitScene {
  return isTowerSite(ix) ? buildTowers(ix, project, look) : buildVillas(ix, look)
}

/** Counts for the card's resting line */
export function unitSummary(ix: BuildIndex) {
  let qc = 0
  let rework = 0
  let waiting = 0
  let done = 0
  for (const u of ix.units) {
    const s = currentOf(ix, u)?.state
    if (!s) done++
    else if (s === 'qc' || s === 'check_before' || s === 'survey') qc++
    else if (s === 'rework' || s === 'ncr') rework++
    else if (s === 'waiting') waiting++
  }
  return { total: ix.units.length, qc, rework, waiting, done }
}
