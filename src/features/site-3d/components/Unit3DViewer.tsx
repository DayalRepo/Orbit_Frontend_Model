import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { Layers, Moon, RotateCcw, Sun, Sunrise } from 'lucide-react'
import { cn } from '@/utils/format'
import { isDark, useTheme } from '@/store/theme'
import { createProceduralTextures } from '../engine/textures'
import type { LightingPreset } from '../models/communityEnhancer'
import type { Unit } from '@/types'

type CutawayMode = 'assembled' | 'exploded' | 'ground' | 'first' | 'terrace'

/**
 * Interactive single-villa / single-unit 3D cutaway inspector for UnitPage.
 * Builds a high-detail G+2 residential villa (3BHK or 4BHK) reflecting real
 * stage completion, interior room partitions in cutaway/exploded views,
 * Day/Golden/Evening lighting, and smooth touch orbit + pinch zoom.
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
  const [lighting, setLighting] = useState<LightingPreset>('day')
  const [resetTick, setResetTick] = useState(0)
  const [webglError, setWebglError] = useState(false)
  const themePref = useTheme((s) => s.pref)

  const completionRatio = totalStages > 0 ? Math.min(1, unit.doneThrough / totalStages) : 0.6
  const is4BHK = /4\s*bhk/i.test(unit.typology)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setWebglError(true)
      return
    }

    const dark = isDark()
    const w = el.clientWidth || 360
    const h = el.clientHeight || 320
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = lighting === 'evening' ? 0.9 : lighting === 'golden' ? 1.12 : 1.05
    el.innerHTML = ''
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const bgHex =
      lighting === 'evening'
        ? 0x161a26
        : lighting === 'golden'
          ? dark
            ? 0x26201c
            : 0xf7eee3
          : dark
            ? 0x1b1a18
            : 0xf3f1ec
    scene.background = new THREE.Color(bgHex)

    const camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 100)
    const target = new THREE.Vector3(0, 1.35, 0)
    let yaw = 0.72
    let pitch = 0.44
    let dist = is4BHK ? 10.6 : 9.8

    // Lighting setup tuned per preset
    const hemi = new THREE.HemisphereLight(
      lighting === 'evening' ? 0x6b82b8 : lighting === 'golden' ? 0xffdfb0 : 0xffffff,
      dark ? 0x242220 : 0xd9d2c5,
      lighting === 'evening' ? 0.65 : 1.05,
    )
    scene.add(hemi)

    const sun = new THREE.DirectionalLight(
      lighting === 'evening' ? 0x8ea8e6 : lighting === 'golden' ? 0xffb86b : 0xfff8ec,
      lighting === 'evening' ? 0.7 : 1.55,
    )
    sun.position.set(lighting === 'golden' ? 9 : 6, lighting === 'golden' ? 5 : 10, 7)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 30
    sun.shadow.camera.left = -6
    sun.shadow.camera.right = 6
    sun.shadow.camera.top = 6
    sun.shadow.camera.bottom = -6
    scene.add(sun)

    const tex = createProceduralTextures(dark)
    const disposables: Array<{ dispose: () => void }> = []
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res)
      return res
    }

    const box = track(new THREE.BoxGeometry(1, 1, 1))
    const cyl = track(new THREE.CylinderGeometry(0.06, 0.08, 1, 8))
    const blob = track(new THREE.IcosahedronGeometry(1, 1))

    const matGrass = track(new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.92 }))
    const matPaver = track(new THREE.MeshStandardMaterial({ map: tex.paver, roughness: 0.85 }))
    const matPlaster = track(new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.72 }))
    const matConcrete = track(new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.88 }))
    const matAccent = track(new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 0.6 }))
    const matTimber = track(new THREE.MeshStandardMaterial({ color: 0xb68454, roughness: 0.72 }))
    const matGlass = track(
      new THREE.MeshStandardMaterial({
        color: lighting === 'evening' ? 0xffe29c : 0x8bc0e0,
        emissive: lighting === 'evening' ? 0xd99b38 : 0x000000,
        emissiveIntensity: lighting === 'evening' ? 0.7 : 0,
        roughness: 0.18,
        metalness: 0.25,
      }),
    )
    const matRail = track(
      new THREE.MeshStandardMaterial({ color: 0xbfe0f5, transparent: true, opacity: 0.55, roughness: 0.15 }),
    )
    const matGhost = track(
      new THREE.MeshStandardMaterial({
        color: dark ? 0x55524c : 0xe4e0d8,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    )
    const matFloorTile = track(new THREE.MeshStandardMaterial({ color: 0xece6db, roughness: 0.55 }))
    const matPartition = track(new THREE.MeshStandardMaterial({ color: 0xe2ddd4, roughness: 0.8 }))
    const matLeaf = track(new THREE.MeshStandardMaterial({ color: 0x6c9c5e, flatShading: true, roughness: 0.85 }))
    const matNcrPin = track(
      new THREE.MeshStandardMaterial({ color: 0xcc3a2c, emissive: 0xcc3a2c, emissiveIntensity: 0.35 }),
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

    const villaW = is4BHK ? 3.5 : 3.0
    const villaD = is4BHK ? 3.9 : 3.4

    // 1. Plot plinth, compound wall, driveway & front lawn
    const baseGroup = new THREE.Group()
    addBox(baseGroup, matGrass, villaW + 2.4, 0.14, villaD + 2.8, 0, 0, 0)
    if (!isTowerFloor) {
      addBox(matPaver ? baseGroup : baseGroup, matPaver, 1.35, 0.16, 2.2, -villaW / 2 + 0.55, 0.01, villaD / 2 + 0.35)
      // Compound boundary wall (left, right, back)
      addBox(baseGroup, matPlaster, villaW + 2.35, 0.42, 0.1, 0, 0.14, -villaD / 2 - 1.35)
      addBox(baseGroup, matPlaster, 0.1, 0.42, villaD + 2.75, -villaW / 2 - 1.15, 0.14, 0)
      addBox(baseGroup, matPlaster, 0.1, 0.42, villaD + 2.75, villaW / 2 + 1.15, 0.14, 0)
      // Ornamental lawn trees
      for (const [tx, tz] of [
        [villaW / 2 + 0.55, villaD / 2 + 0.8],
        [-villaW / 2 - 0.65, -villaD / 2 - 0.6],
      ]) {
        const trunk = new THREE.Mesh(cyl, matTimber)
        trunk.scale.set(1, 0.45, 1)
        trunk.position.set(tx, 0.36, tz)
        baseGroup.add(trunk)
        const crown = new THREE.Mesh(blob, matLeaf)
        crown.scale.set(0.32, 0.38, 0.32)
        crown.position.set(tx, 0.72, tz)
        crown.castShadow = true
        baseGroup.add(crown)
      }
    }
    scene.add(baseGroup)

    const buildFloorLevel = (levelIdx: number, built: boolean, showInterior: boolean) => {
      const g = new THREE.Group()
      const slabH = 0.12
      const wallH = 1.05
      const wallMat = built ? matPlaster : matGhost

      // Slab + floor tiles
      addBox(g, built ? matConcrete : matGhost, villaW, slabH, villaD, 0, 0, 0)
      if (built) {
        addBox(g, matFloorTile, villaW - 0.18, 0.03, villaD - 0.18, 0, slabH, 0)
      }

      if (showInterior && built) {
        // Cutaway low interior room walls (living, kitchen, bedrooms, stair core)
        addBox(g, matPartition, 0.08, 0.52, villaD - 0.25, 0.15, slabH + 0.02, 0)
        addBox(g, matPartition, villaW - 0.25, 0.52, 0.08, 0, slabH + 0.02, -0.2)
        // Staircase core blocks
        for (let s = 0; s < 5; s++) {
          addBox(g, matTimber, 0.55, 0.12, 0.22, -villaW / 2 + 0.5, slabH + 0.03 + s * 0.1, -villaD / 2 + 0.45 + s * 0.2)
        }
        // Low exterior perimeter walls so interior is clearly visible
        addBox(g, matPlaster, villaW, 0.34, 0.1, 0, slabH, -villaD / 2 + 0.05)
        addBox(g, matPlaster, 0.1, 0.34, villaD, -villaW / 2 + 0.05, slabH, 0)
        addBox(g, matPlaster, 0.1, 0.34, villaD, villaW / 2 - 0.05, slabH, 0)
      } else {
        // Full architectural shell
        addBox(g, wallMat, villaW, wallH, villaD, 0, slabH, 0)
        if (built) {
          // Recessed dark window frames + glazing on front & sides
          addBox(g, matAccent, 1.05, 0.62, 0.08, 0.45, slabH + 0.22, villaD / 2 + 0.01)
          addBox(g, matGlass, 0.94, 0.52, 0.1, 0.45, slabH + 0.27, villaD / 2 + 0.02)
          addBox(g, matAccent, 0.08, 0.62, 1.15, villaW / 2 + 0.01, slabH + 0.22, 0)
          addBox(g, matGlass, 0.1, 0.52, 1.04, villaW / 2 + 0.02, slabH + 0.27, 0)

          if (levelIdx === 0) {
            // Timber main entry door & portico canopy
            addBox(g, matTimber, 0.62, 0.82, 0.1, -0.65, slabH, villaD / 2 + 0.02)
            addBox(g, matAccent, 1.45, 0.08, 0.72, -0.55, slabH + wallH - 0.08, villaD / 2 + 0.36)
          } else {
            // Cantilevered balcony slab + glass railing + timber louvers
            addBox(g, matConcrete, 1.6, 0.08, 0.62, -0.45, slabH, villaD / 2 + 0.31)
            addBox(g, matRail, 1.56, 0.36, 0.04, -0.45, slabH + 0.08, villaD / 2 + 0.6)
            addBox(g, matTimber, 0.38, wallH - 0.06, 0.08, -villaW / 2 + 0.3, slabH + 0.03, villaD / 2 + 0.03)
          }
        }
      }
      return g
    }

    const groundBuilt = completionRatio >= 0.22
    const firstBuilt = completionRatio >= 0.48
    const terraceBuilt = completionRatio >= 0.72

    const explodeGap = cutaway === 'exploded' ? 0.85 : 0
    const showGround = cutaway !== 'first' && cutaway !== 'terrace'
    const showFirst = !isTowerFloor && cutaway !== 'ground' && cutaway !== 'terrace'
    const showTerrace = !isTowerFloor && cutaway !== 'ground' && cutaway !== 'first'

    if (showGround) {
      const gf = buildFloorLevel(0, groundBuilt, cutaway === 'ground' || cutaway === 'exploded')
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
      const roofMat = terraceBuilt ? matPlaster : matGhost
      addBox(tf, terraceBuilt ? matConcrete : matGhost, villaW + 0.12, 0.12, villaD + 0.12, 0, 0, 0)
      // Parapet wall
      addBox(tf, roofMat, villaW + 0.12, 0.32, 0.1, 0, 0.12, villaD / 2 + 0.01)
      addBox(tf, roofMat, villaW + 0.12, 0.32, 0.1, 0, 0.12, -villaD / 2 - 0.01)
      addBox(tf, roofMat, 0.1, 0.32, villaD + 0.12, -villaW / 2 - 0.01, 0.12, 0)
      addBox(tf, roofMat, 0.1, 0.32, villaD + 0.12, villaW / 2 + 0.01, 0.12, 0)
      // Stair headroom + contemporary timber pergola + solar panel array
      addBox(tf, roofMat, 1.1, 0.72, 1.2, -villaW / 2 + 0.65, 0.12, -villaD / 2 + 0.7)
      if (terraceBuilt) {
        for (let b = 0; b < 5; b++) {
          addBox(tf, matTimber, 1.35, 0.06, 0.08, 0.45, 0.68, -0.6 + b * 0.3)
        }
        addBox(tf, matAccent, 0.9, 0.04, 0.6, -villaW / 2 + 0.65, 0.86, -villaD / 2 + 0.7)
      }
      tf.position.y = roofY
      scene.add(tf)
    }

    // Floating 3D NCR Alert Beacon if open NCRs exist on this unit
    let beacon: THREE.Mesh | null = null
    if (ncrCount > 0) {
      beacon = new THREE.Mesh(blob, matNcrPin)
      beacon.scale.set(0.22, 0.22, 0.22)
      beacon.position.set(villaW / 2 - 0.2, 3.6 + explodeGap * 2, villaD / 2 - 0.2)
      scene.add(beacon)
    }

    const updateCam = () => {
      camera.position.set(
        target.x + dist * Math.cos(pitch) * Math.sin(yaw),
        target.y + dist * Math.sin(pitch),
        target.z + dist * Math.cos(pitch) * Math.cos(yaw),
      )
      camera.lookAt(target)
    }
    updateCam()

    // Pointer & touch orbit + wheel zoom
    let dragging = false
    let lastX = 0
    let lastY = 0
    let autoSpin = true
    const dom = renderer.domElement
    dom.style.touchAction = 'none'

    const onDown = (e: PointerEvent) => {
      dragging = true
      autoSpin = false
      lastX = e.clientX
      lastY = e.clientY
      dom.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      yaw -= dx * 0.008
      pitch = Math.max(0.14, Math.min(1.35, pitch + dy * 0.007))
      updateCam()
    }
    const onUp = (e: PointerEvent) => {
      dragging = false
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId)
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      dist = Math.max(5.5, Math.min(16, dist + e.deltaY * 0.01))
      updateCam()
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
    })
    ro.observe(el)

    let raf = 0
    const animate = (t: number) => {
      raf = requestAnimationFrame(animate)
      if (autoSpin) {
        yaw += 0.0022
        updateCam()
      }
      if (beacon) {
        beacon.position.y = 3.55 + explodeGap * 2 + Math.sin(t * 0.004) * 0.12
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      dom.removeEventListener('pointerdown', onDown)
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('pointerup', onUp)
      dom.removeEventListener('pointercancel', onUp)
      dom.removeEventListener('wheel', onWheel)
      tex.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
    }
  }, [unit.id, unit.doneThrough, unit.typology, totalStages, isTowerFloor, is4BHK, cutaway, lighting, resetTick, themePref, ncrCount])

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
          ] as const).map(([mode, Icon, label]) => (
            <button
              key={mode}
              type="button"
              title={`${label} lighting`}
              onClick={() => setLighting(mode)}
              className={cn(
                'flex h-7 items-center gap-1 rounded-control px-2 text-micro font-medium transition-colors',
                lighting === mode ? 'bg-tint text-on-tint' : 'bg-subtle text-ink-2 hover:text-ink',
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
            className="flex size-7 items-center justify-center rounded-control bg-subtle text-ink-2 hover:text-ink"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>

      <div className="relative h-[300px] w-full sm:h-[340px]">
        <div ref={hostRef} className="size-full cursor-grab active:cursor-grabbing" />
        {ncrCount > 0 && (
          <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-bad px-2.5 py-1 text-micro font-semibold text-white shadow-float">
            {ncrCount} active {ncrCount === 1 ? 'NCR' : 'NCRs'}
          </span>
        )}
      </div>

      {!isTowerFloor && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line bg-canvas/70 px-3 py-2">
          <span className="mr-1 inline-flex items-center gap-1 text-micro font-medium text-ink-3">
            <Layers size={12} /> Cutaway:
          </span>
          {(
            [
              ['assembled', 'Full Villa'],
              ['exploded', 'Exploded'],
              ['ground', 'Ground Floor'],
              ['first', 'First Floor'],
              ['terrace', 'Terrace'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setCutaway(mode)}
              className={cn(
                'rounded-full px-2.5 py-1 text-micro font-medium transition-colors',
                cutaway === mode
                  ? 'bg-ink text-on-inverse'
                  : 'border border-line-strong bg-surface text-ink-2 hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
