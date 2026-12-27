import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Cloud, Layers, Moon, RotateCcw, Sun, Sunrise } from 'lucide-react'
import { cn } from '@/utils/format'
import { isDark, useTheme } from '@/store/theme'
import { createProceduralTextures } from '../engine/textures'
import { createSceneEnvironment, type ClimatePreset } from '../engine/environment'
import type { Unit } from '@/types'

type CutawayMode = 'assembled' | 'exploded' | 'ground' | 'first' | 'terrace'

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Photorealistic single-villa / tower-floor 3D cutaway inspector for UnitPage.
 * Features procedural PBR textures + bump maps, Sky Dome + PMREM IBL reflections,
 * 4 live climate presets (Day, Golden, Evening, Overcast) updated in place,
 * distinct 3BHK / 4BHK architectural massing & interior cutaway rooms,
 * structural tower-floor context (no grass lawn on high-rises), two-finger
 * pinch-zoom + pan touch gestures, on-demand RAF, and WebGL context recovery.
 */
export function Unit3DViewer({
  unit,
  totalStages,
  activeStageName,
  statusLabel,
  isTowerFloor = false,
  ncrCount = 0,
}: {
  unit: Unit
  totalStages: number
  activeStageName?: string
  statusLabel: string
  isTowerFloor?: boolean
  ncrCount?: number
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [cutaway, setCutaway] = useState<CutawayMode>('assembled')
  const [climate, setClimate] = useState<ClimatePreset>('day')
  const [resetTick, setResetTick] = useState(0)
  const [webglError, setWebglError] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const themePref = useTheme((s) => s.pref)

  const climateRef = useRef<ClimatePreset>(climate)
  climateRef.current = climate
  const liveRef = useRef<{ applyClimate: (c: ClimatePreset) => void } | null>(null)

  const completionRatio = totalStages > 0 ? Math.min(1, unit.doneThrough / totalStages) : 0.6
  const is4BHK = /4\s*bhk/i.test(unit.typology)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'default' })
    } catch {
      setWebglError(true)
      return
    }

    const dark = isDark()
    const w = el.clientWidth || 360
    const h = el.clientHeight || 320
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h)
    el.innerHTML = ''
    el.appendChild(renderer.domElement)

    const onContextLost = (ev: Event) => {
      ev.preventDefault()
      setContextLost(true)
    }
    const onContextRestored = () => {
      setContextLost(false)
      renderer.shadowMap.needsUpdate = true
    }
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false)
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 140)
    const target = new THREE.Vector3(0, isTowerFloor ? 1.05 : 1.45, 0)
    let yaw = 0.72
    let pitch = 0.44
    let dist = isTowerFloor ? 9.2 : is4BHK ? 11.2 : 10.2

    const env = createSceneEnvironment(scene, renderer, 6.8, dark, climateRef.current, -0.02)

    const tex = createProceduralTextures(dark)
    const disposables: Array<{ dispose: () => void }> = []
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res)
      return res
    }

    const box = track(new THREE.BoxGeometry(1, 1, 1))
    const cyl = track(new THREE.CylinderGeometry(0.055, 0.08, 1, 8))
    const blob = track(new THREE.IcosahedronGeometry(1, 1))

    const matGrass = track(new THREE.MeshStandardMaterial({ map: tex.grass, bumpMap: tex.grassBump, bumpScale: 0.03, roughness: 0.92 }))
    const matPaver = track(new THREE.MeshStandardMaterial({ map: tex.paver, bumpMap: tex.paverBump, bumpScale: 0.025, roughness: 0.84 }))
    const matAsphalt = track(new THREE.MeshStandardMaterial({ map: tex.asphalt, bumpMap: tex.asphaltBump, bumpScale: 0.015, roughness: 0.88 }))
    const matPlaster = track(new THREE.MeshStandardMaterial({ map: tex.plaster, bumpMap: tex.plasterBump, bumpScale: 0.018, roughness: 0.72 }))
    const matConcrete = track(new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.88 }))
    const matAccent = track(new THREE.MeshStandardMaterial({ color: 0x393c42, roughness: 0.56, metalness: 0.18 }))
    const matTimber = track(new THREE.MeshStandardMaterial({ map: tex.timber, roughness: 0.7 }))
    const matSolar = track(new THREE.MeshStandardMaterial({ map: tex.solar, roughness: 0.22, metalness: 0.45 }))
    const matGlass = track(
      new THREE.MeshStandardMaterial({
        color: 0x3574a8,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.14,
        metalness: 0.36,
      }),
    )
    const matRail = track(
      new THREE.MeshStandardMaterial({ color: 0x7cb8de, transparent: true, opacity: 0.6, roughness: 0.14, metalness: 0.22 }),
    )
    const matGhost = track(
      new THREE.MeshStandardMaterial({
        color: dark ? 0x5a6270 : 0xb8c0cc,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      }),
    )
    const matFloorTile = track(new THREE.MeshStandardMaterial({ color: 0xe8dfd0, roughness: 0.48 }))
    const matPartition = track(new THREE.MeshStandardMaterial({ color: 0xd9d2c7, roughness: 0.8 }))
    const matFurniture = track(new THREE.MeshStandardMaterial({ color: 0x9c7f63, roughness: 0.82 }))
    const matLeaf = track(new THREE.MeshStandardMaterial({ color: dark ? 0x326634 : 0x3f823b, flatShading: true, roughness: 0.82 }))
    const matNcrPin = track(
      new THREE.MeshStandardMaterial({ color: 0xcc3a2c, emissive: 0xcc3a2c, emissiveIntensity: 0.45 }),
    )

    const addBox = (
      parent: THREE.Object3D,
      mat: THREE.Material,
      bw: number,
      bh: number,
      bd: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new THREE.Mesh(box, mat)
      m.scale.set(bw, bh, bd)
      m.position.set(x, y + bh / 2, z)
      m.castShadow = !mat.transparent
      m.receiveShadow = true
      parent.add(m)
      return m
    }

    const villaW = isTowerFloor ? 4.2 : is4BHK ? 3.6 : 3.05
    const villaD = isTowerFloor ? 3.4 : is4BHK ? 4.0 : 3.45

    // 1. Base context: Villa landscaped plot + road vs High-Rise structural tower podium + adjacent ghost floors
    const baseGroup = new THREE.Group()
    if (isTowerFloor) {
      // Structural concrete podium slab + ghost lower floor & ghost upper floor framing this floor
      addBox(baseGroup, matConcrete, villaW + 1.4, 0.16, villaD + 1.4, 0, -0.02, 0)
      addBox(baseGroup, matGhost, villaW, 0.9, villaD, 0, 1.38, 0)
    } else {
      addBox(baseGroup, matGrass, villaW + 2.6, 0.14, villaD + 3.0, 0, 0, 0)
      // Front street strip + curb
      addBox(baseGroup, matAsphalt, villaW + 2.6, 0.04, 1.15, 0, 0.06, villaD / 2 + 2.05)
      addBox(baseGroup, matConcrete, villaW + 2.6, 0.07, 0.1, 0, 0.08, villaD / 2 + 1.48)
      // Paver driveway & walkway
      addBox(baseGroup, matPaver, 1.42, 0.16, 2.25, -villaW / 2 + 0.58, 0.01, villaD / 2 + 0.36)
      // Compound boundary wall (left, right, back) + gate pillars
      addBox(baseGroup, matPlaster, villaW + 2.55, 0.44, 0.1, 0, 0.14, -villaD / 2 - 1.45)
      addBox(baseGroup, matPlaster, 0.1, 0.44, villaD + 2.95, -villaW / 2 - 1.25, 0.14, 0)
      addBox(baseGroup, matPlaster, 0.1, 0.44, villaD + 2.95, villaW / 2 + 1.25, 0.14, 0)
      addBox(baseGroup, matAccent, 0.18, 0.58, 0.18, -villaW / 2 - 0.18, 0.14, villaD / 2 + 1.42)
      addBox(baseGroup, matAccent, 0.18, 0.58, 0.18, -villaW / 2 + 1.35, 0.14, villaD / 2 + 1.42)

      // Ornamental lawn trees
      for (const [tx, tz] of [
        [villaW / 2 + 0.62, villaD / 2 + 0.82],
        [-villaW / 2 - 0.68, -villaD / 2 - 0.68],
        [villaW / 2 + 0.55, -villaD / 2 - 0.55],
      ]) {
        const trunk = new THREE.Mesh(cyl, matTimber)
        trunk.scale.set(1, 0.48, 1)
        trunk.position.set(tx, 0.38, tz)
        trunk.castShadow = true
        baseGroup.add(trunk)
        const crown = new THREE.Mesh(blob, matLeaf)
        crown.scale.set(0.32, 0.38, 0.32)
        crown.position.set(tx, 0.74, tz)
        crown.castShadow = true
        baseGroup.add(crown)
      }
    }
    scene.add(baseGroup)

    // Stage-accurate progress flags
    const groundBuilt = completionRatio >= 0.2
    const firstBuilt = completionRatio >= 0.42
    const terraceBuilt = completionRatio >= 0.62
    const wallsFinished = completionRatio >= 0.72

    const buildFloorLevel = (levelIdx: number, built: boolean, showInterior: boolean) => {
      const g = new THREE.Group()
      const slabH = 0.12
      const wallH = 1.06
      const wallMat = built ? (wallsFinished ? matPlaster : matConcrete) : matGhost

      addBox(g, built ? matConcrete : matGhost, villaW, slabH, villaD, 0, 0, 0)
      if (built) {
        addBox(g, matFloorTile, villaW - 0.18, 0.03, villaD - 0.18, 0, slabH, 0)
      }

      if (showInterior && built) {
        // Interior cutaway room partitions (Living, Kitchen, Bedrooms, Bath)
        addBox(g, matPartition, 0.08, 0.54, villaD - 0.24, 0.15, slabH + 0.02, 0)
        addBox(g, matPartition, villaW - 0.24, 0.54, 0.08, 0, slabH + 0.02, -0.22)
        // Architectural furniture massing (sofa / bed / kitchen island)
        addBox(g, matFurniture, 0.85, 0.22, 0.42, 0.82, slabH + 0.03, 0.65)
        addBox(g, matFurniture, 0.92, 0.2, 0.82, 0.85, slabH + 0.03, -0.9)
        addBox(g, matTimber, 0.9, 0.28, 0.35, -0.7, slabH + 0.03, -0.95)
        // Staircase core
        for (let s = 0; s < 5; s++) {
          addBox(g, matTimber, 0.55, 0.12, 0.22, -villaW / 2 + 0.5, slabH + 0.03 + s * 0.1, -villaD / 2 + 0.45 + s * 0.2)
        }
        // Low exterior perimeter walls
        addBox(g, matPlaster, villaW, 0.34, 0.1, 0, slabH, -villaD / 2 + 0.05)
        addBox(g, matPlaster, 0.1, 0.34, villaD, -villaW / 2 + 0.05, slabH, 0)
        addBox(g, matPlaster, 0.1, 0.34, villaD, villaW / 2 - 0.05, slabH, 0)
      } else if (built && !wallsFinished) {
        // RCC columns frame + slab in progress
        for (const px of [-1, 0, 1]) {
          for (const pz of [-1, 1]) {
            addBox(g, matConcrete, 0.18, wallH, 0.18, px * (villaW / 2 - 0.12), slabH, pz * (villaD / 2 - 0.12))
          }
        }
        addBox(g, matConcrete, villaW, 0.1, villaD, 0, slabH + wallH - 0.1, 0)
      } else {
        // Full architectural shell
        addBox(g, wallMat, villaW, wallH, villaD, 0, slabH, 0)
        if (built) {
          addBox(g, matAccent, 1.12, 0.64, 0.08, 0.48, slabH + 0.22, villaD / 2 + 0.01)
          addBox(g, matGlass, 1.0, 0.54, 0.1, 0.48, slabH + 0.27, villaD / 2 + 0.02)
          addBox(g, matAccent, 0.08, 0.64, 1.2, villaW / 2 + 0.01, slabH + 0.22, 0)
          addBox(g, matGlass, 0.1, 0.54, 1.08, villaW / 2 + 0.02, slabH + 0.27, 0)
          addBox(g, matAccent, 0.08, 0.58, 0.95, -villaW / 2 - 0.01, slabH + 0.24, -0.25)
          addBox(g, matGlass, 0.1, 0.48, 0.84, -villaW / 2 - 0.02, slabH + 0.29, -0.25)

          if (levelIdx === 0 && !isTowerFloor) {
            // Timber main entry door & cantilevered portico canopy
            addBox(g, matTimber, 0.64, 0.84, 0.1, -0.68, slabH, villaD / 2 + 0.02)
            addBox(g, matAccent, 1.52, 0.08, 0.78, -0.58, slabH + wallH - 0.08, villaD / 2 + 0.39)
          } else {
            // Cantilevered balcony slab + frameless glass railing + vertical timber louvers
            addBox(g, matConcrete, 1.68, 0.08, 0.65, -0.45, slabH, villaD / 2 + 0.32)
            addBox(g, matRail, 1.62, 0.36, 0.04, -0.45, slabH + 0.08, villaD / 2 + 0.62)
            addBox(g, matTimber, 0.38, wallH - 0.06, 0.08, -villaW / 2 + 0.3, slabH + 0.03, villaD / 2 + 0.03)
          }
        }
      }
      return g
    }

    const explodeGap = cutaway === 'exploded' ? 0.85 : 0
    const showGround = cutaway !== 'first' && cutaway !== 'terrace'
    const showFirst = !isTowerFloor && cutaway !== 'ground' && cutaway !== 'terrace'
    const showTerrace = !isTowerFloor && cutaway !== 'ground' && cutaway !== 'first'

    if (showGround) {
      const gf = buildFloorLevel(0, groundBuilt, isTowerFloor ? cutaway === 'exploded' || cutaway === 'ground' : cutaway === 'ground' || cutaway === 'exploded')
      gf.position.y = 0.15
      scene.add(gf)
    }

    if (showFirst) {
      const ff = buildFloorLevel(1, firstBuilt, cutaway === 'first' || cutaway === 'exploded')
      ff.position.y = 0.15 + 1.18 + explodeGap
      scene.add(ff)
    }

    if (showTerrace) {
      const tf = new THREE.Group()
      const roofY = 0.15 + 2.36 + explodeGap * 2
      const roofMat = terraceBuilt ? (wallsFinished ? matPlaster : matConcrete) : matGhost
      addBox(tf, terraceBuilt ? matConcrete : matGhost, villaW + 0.12, 0.12, villaD + 0.12, 0, 0, 0)
      addBox(tf, roofMat, villaW + 0.12, 0.32, 0.1, 0, 0.12, villaD / 2 + 0.01)
      addBox(tf, roofMat, villaW + 0.12, 0.32, 0.1, 0, 0.12, -villaD / 2 - 0.01)
      addBox(tf, roofMat, 0.1, 0.32, villaD + 0.12, -villaW / 2 - 0.01, 0.12, 0)
      addBox(tf, roofMat, 0.1, 0.32, villaD + 0.12, villaW / 2 + 0.01, 0.12, 0)
      addBox(tf, roofMat, 1.15, 0.74, 1.22, -villaW / 2 + 0.68, 0.12, -villaD / 2 + 0.72)
      if (terraceBuilt) {
        for (let b = 0; b < 5; b++) {
          addBox(tf, matTimber, 1.4, 0.06, 0.08, 0.48, 0.7, -0.6 + b * 0.3)
        }
        // Rooftop solar photovoltaic array
        addBox(tf, matSolar, 1.0, 0.04, 0.68, -villaW / 2 + 0.68, 0.88, -villaD / 2 + 0.72)
      }
      tf.position.y = roofY
      scene.add(tf)
    }

    let beacon: THREE.Mesh | null = null
    if (ncrCount > 0) {
      beacon = new THREE.Mesh(blob, matNcrPin)
      beacon.scale.set(0.22, 0.22, 0.22)
      beacon.position.set(villaW / 2 - 0.2, (isTowerFloor ? 1.85 : 3.6) + explodeGap * 2, villaD / 2 - 0.2)
      scene.add(beacon)
    }

    const applyGlassClimate = (c: ClimatePreset) => {
      const evening = c === 'evening'
      const golden = c === 'golden'
      matGlass.color.setHex(evening ? 0xffe29c : golden ? 0xc2d5e8 : 0x8bc0e0)
      matGlass.emissive.setHex(evening ? 0xd99b38 : golden ? 0x5c3b16 : 0x000000)
      matGlass.emissiveIntensity = evening ? 0.82 : golden ? 0.18 : 0
    }
    applyGlassClimate(climateRef.current)

    let raf = 0
    let autoSpin = !reducedMotion()
    const renderNow = () => {
      camera.position.set(
        target.x + dist * Math.cos(pitch) * Math.sin(yaw),
        target.y + dist * Math.sin(pitch),
        target.z + dist * Math.cos(pitch) * Math.cos(yaw),
      )
      camera.lookAt(target)
      renderer.render(scene, camera)
    }

    const requestFrame = () => {
      if (!raf) raf = requestAnimationFrame(animate)
    }

    const animate = (t: number) => {
      raf = 0
      if (autoSpin) yaw += 0.0022
      if (beacon) {
        beacon.position.y = (isTowerFloor ? 1.85 : 3.55) + explodeGap * 2 + Math.sin(t * 0.004) * 0.1
      }
      renderNow()
      if (autoSpin || beacon) {
        raf = requestAnimationFrame(animate)
      }
    }

    liveRef.current = {
      applyClimate: (c: ClimatePreset) => {
        env.update(c, isDark())
        applyGlassClimate(c)
        requestFrame()
      },
    }

    // Multi-touch orbit, two-finger pinch-zoom & pan, and wheel zoom
    const pointers = new Map<number, { x: number; y: number }>()
    let prevPinch = 0
    const dom = renderer.domElement
    dom.style.touchAction = 'none'

    const pinchCenter = () => {
      const ps = [...pointers.values()]
      return {
        x: (ps[0].x + ps[1].x) / 2,
        y: (ps[0].y + ps[1].y) / 2,
        d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y),
      }
    }

    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      autoSpin = false
      dom.setPointerCapture(e.pointerId)
      if (pointers.size === 2) prevPinch = pinchCenter().d
    }
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      if (pointers.size === 2) {
        const before = pinchCenter()
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const after = pinchCenter()
        if (prevPinch > 0 && after.d > 0) {
          dist = Math.max(4.8, Math.min(18, dist * (prevPinch / after.d)))
        }
        target.x = Math.max(-2.5, Math.min(2.5, target.x - (after.x - before.x) * 0.006))
        target.y = Math.max(0.4, Math.min(3.5, target.y + (after.y - before.y) * 0.006))
        prevPinch = after.d
        requestFrame()
        return
      }
      const dx = e.clientX - prev.x
      const dy = e.clientY - prev.y
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      yaw -= dx * 0.008
      pitch = Math.max(0.12, Math.min(1.36, pitch + dy * 0.007))
      requestFrame()
    }
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId)
      if (pointers.size < 2) prevPinch = 0
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      dist = Math.max(4.8, Math.min(18, dist + e.deltaY * 0.01))
      requestFrame()
    }

    dom.addEventListener('pointerdown', onDown)
    dom.addEventListener('pointermove', onMove)
    dom.addEventListener('pointerup', onUp)
    dom.addEventListener('pointercancel', onUp)
    dom.addEventListener('wheel', onWheel, { passive: false })

    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth || 360
      const nh = el.clientHeight || 320
      camera.aspect = nw / nh
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh)
      requestFrame()
    })
    ro.observe(el)

    requestFrame()

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      liveRef.current = null
      dom.removeEventListener('pointerdown', onDown)
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('pointerup', onUp)
      dom.removeEventListener('pointercancel', onUp)
      dom.removeEventListener('wheel', onWheel)
      dom.removeEventListener('webglcontextlost', onContextLost)
      dom.removeEventListener('webglcontextrestored', onContextRestored)
      env.dispose()
      tex.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }, [unit.id, unit.doneThrough, unit.typology, totalStages, isTowerFloor, is4BHK, cutaway, resetTick, themePref, ncrCount])

  useEffect(() => {
    liveRef.current?.applyClimate(climate)
  }, [climate])

  if (webglError) {
    return (
      <div className="flex h-[260px] items-center justify-center rounded-panel bg-subtle p-4 text-center text-label text-ink-2">
        3D preview unavailable on this WebGL context.
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-panel bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-label font-semibold leading-snug text-ink">
            {unit.name} · 3D {isTowerFloor ? 'Floor' : unit.typology} Model
          </p>
          <p className="text-meta leading-snug text-ink-2">
            {statusLabel}{activeStageName ? ` · ${activeStageName}` : ''} · {Math.round(completionRatio * 100)}% built
          </p>
        </div>

        <div className="flex items-center gap-1">
          {([
            ['day', Sun, 'Day'],
            ['golden', Sunrise, 'Golden'],
            ['evening', Moon, 'Evening'],
            ['overcast', Cloud, 'Overcast'],
          ] as const).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              title={`${label} climate`}
              onClick={() => setClimate(mode)}
              className={cn(
                'flex h-7 items-center gap-1 rounded-control px-2 text-micro font-medium transition-colors max-md:h-9',
                climate === mode ? 'bg-tint text-on-tint' : 'bg-subtle text-ink-2 hover:text-ink',
              )}
            >
              <Icon size={12} />
              <span className="max-sm:hidden">{label}</span>
            </button>
          ))}
          <button
            type="button"
            title="Reset 3D camera"
            onClick={() => {
              setCutaway('assembled')
              setResetTick((n) => n + 1)
            }}
            className="flex size-7 items-center justify-center rounded-control bg-subtle text-ink-2 hover:text-ink max-md:size-9"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <div className="relative h-[300px] w-full sm:h-[340px]">
        <div ref={hostRef} className="size-full cursor-grab active:cursor-grabbing" />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-canvas/85 px-4 text-center text-meta text-ink-2">
            Restoring 3D graphics context…
          </div>
        )}
        {ncrCount > 0 && (
          <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-bad px-2.5 py-1 text-micro font-semibold text-white shadow-float">
            {ncrCount} active {ncrCount === 1 ? 'NCR' : 'NCRs'}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-line bg-canvas/70 px-3 py-2">
        <span className="mr-1 inline-flex items-center gap-1 text-micro font-medium text-ink-3">
          <Layers size={12} /> View:
        </span>
        {(isTowerFloor
          ? ([
              ['assembled', 'Full Floor'],
              ['ground', 'Interior Cutaway'],
            ] as const)
          : ([
              ['assembled', 'Full Villa'],
              ['exploded', 'Exploded'],
              ['ground', 'Ground Floor'],
              ['first', 'First Floor'],
              ['terrace', 'Terrace'],
            ] as const)
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => setCutaway(mode)}
            className={cn(
              'rounded-full px-2.5 py-1 text-micro font-medium transition-colors max-md:py-1.5',
              cutaway === mode
                ? 'bg-ink text-on-inverse'
                : 'border border-line-strong bg-surface text-ink-2 hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
