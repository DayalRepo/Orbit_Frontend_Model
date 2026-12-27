import * as THREE from 'three'
import { isNativePlatform } from '@/platform/runtime'

export type ClimatePreset = 'day' | 'golden' | 'evening' | 'overcast'
export type LightingPreset = ClimatePreset

interface ClimateSpec {
  skyTop: string
  skyMid: string
  skyHorizon: string
  sunDisc: string
  cloudAlpha: number
  fogHex: number
  fogDensity: number
  hemiSky: number
  hemiGround: number
  hemiIntensity: number
  sunColor: number
  sunIntensity: number
  sunAzimuth: number
  sunElevation: number
  fillColor: number
  fillIntensity: number
  exposure: number
  shadowOpacity: number
}

function getSpec(climate: ClimatePreset, dark: boolean): ClimateSpec {
  switch (climate) {
    case 'golden':
      return {
        skyTop: dark ? '#1f2947' : '#3d639c',
        skyMid: dark ? '#63433f' : '#cf8c5c',
        skyHorizon: dark ? '#b86e3d' : '#f2c18a',
        sunDisc: '#fff1c9',
        cloudAlpha: 0.24,
        fogHex: dark ? 0x241d17 : 0xebd3b6,
        fogDensity: 0.004,
        hemiSky: 0xffd59e,
        hemiGround: dark ? 0x261f1a : 0x6e5947,
        hemiIntensity: 0.72,
        sunColor: 0xffad5c,
        sunIntensity: 1.85,
        sunAzimuth: 1.15,
        sunElevation: 0.38,
        fillColor: 0x8fb0e3,
        fillIntensity: 0.32,
        exposure: 0.96,
        shadowOpacity: 0.28,
      }
    case 'evening':
      return {
        skyTop: '#0b1021',
        skyMid: '#182442',
        skyHorizon: '#2a3a5e',
        sunDisc: '#d7e3ff',
        cloudAlpha: 0.14,
        fogHex: 0x131b2e,
        fogDensity: 0.0045,
        hemiSky: 0x6a89c7,
        hemiGround: 0x181c28,
        hemiIntensity: 0.62,
        sunColor: 0xa2bdf5,
        sunIntensity: 0.95,
        sunAzimuth: -0.9,
        sunElevation: 0.58,
        fillColor: 0xffc67d,
        fillIntensity: 0.35,
        exposure: 0.94,
        shadowOpacity: 0.26,
      }
    case 'overcast':
      return {
        skyTop: dark ? '#2d333d' : '#7f90a3',
        skyMid: dark ? '#3e4652' : '#a8b5c4',
        skyHorizon: dark ? '#505863' : '#cfd7e0',
        sunDisc: '#eef2f6',
        cloudAlpha: 0.36,
        fogHex: dark ? 0x2d3238 : 0xcbd3dc,
        fogDensity: 0.0045,
        hemiSky: dark ? 0x9aa4b2 : 0xe2ebf5,
        hemiGround: dark ? 0x242624 : 0x7d7a72,
        hemiIntensity: 0.95,
        sunColor: 0xeaf0f6,
        sunIntensity: 0.9,
        sunAzimuth: -0.45,
        sunElevation: 0.95,
        fillColor: 0xcbd8e8,
        fillIntensity: 0.38,
        exposure: 0.9,
        shadowOpacity: 0.18,
      }
    case 'day':
    default:
      return {
        skyTop: dark ? '#1a2f52' : '#3a7bc8',
        skyMid: dark ? '#2d466b' : '#7eb4e6',
        skyHorizon: dark ? '#415266' : '#d5e6f5',
        sunDisc: '#fffbe8',
        cloudAlpha: 0.22,
        fogHex: dark ? 0x1f242b : 0xdce8f2,
        fogDensity: 0.003,
        hemiSky: 0xd9ebff,
        hemiGround: dark ? 0x2d2c28 : 0x7b7565,
        hemiIntensity: 0.78,
        sunColor: 0xfff6e5,
        sunIntensity: 1.65,
        sunAzimuth: -0.68,
        sunElevation: 0.86,
        fillColor: 0xc4dcff,
        fillIntensity: 0.32,
        exposure: 0.92,
        shadowOpacity: 0.24,
      }
  }
}

function drawSkyCanvas(canvas: HTMLCanvasElement, spec: ClimateSpec) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height

  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0.0, spec.skyTop)
  grad.addColorStop(0.36, spec.skyMid)
  grad.addColorStop(0.56, spec.skyHorizon)
  grad.addColorStop(1.0, spec.skyHorizon)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Soft solar / lunar halo on the sky dome
  const sunX = w * (0.5 + (spec.sunAzimuth / (Math.PI * 2)))
  const sunY = h * (0.48 - spec.sunElevation * 0.26)
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 64)
  halo.addColorStop(0, spec.sunDisc)
  halo.addColorStop(0.28, `${spec.sunDisc}88`)
  halo.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, w, h)

  // Subtle wispy clouds band
  ctx.fillStyle = `rgba(255,255,255,${spec.cloudAlpha})`
  for (let i = 0; i < 16; i++) {
    const cx = ((i * 79 + 31) % w)
    const cy = h * (0.26 + ((i * 17) % 18) * 0.011)
    const rx = 28 + (i % 4) * 18
    const ry = 7 + (i % 3) * 4
    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

export interface SceneEnvironment {
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  fill: THREE.DirectionalLight
  shadowPlane: THREE.Mesh
  update: (climate: ClimatePreset, dark: boolean) => void
  dispose: () => void
}

/**
 * Sets up photorealistic physically-based lighting, ACES filmic tone mapping,
 * gradient Sky Dome with wispy clouds, procedural PMREM IBL reflections,
 * atmospheric exponential fog, and soft shadows — updatable in place without
 * ever recreating the WebGLRenderer.
 */
export function createSceneEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  reach: number,
  dark: boolean,
  initialClimate: ClimatePreset,
  shadowPlaneY = -0.13,
): SceneEnvironment {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const skyCanvas = document.createElement('canvas')
  skyCanvas.width = 512
  skyCanvas.height = 256
  const skyTex = new THREE.CanvasTexture(skyCanvas)
  skyTex.colorSpace = THREE.SRGBColorSpace
  skyTex.mapping = THREE.EquirectangularReflectionMapping

  const skyRadius = Math.max(120, reach * 7.5)
  const skyGeo = new THREE.SphereGeometry(skyRadius, 28, 16)
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false })
  const skyMesh = new THREE.Mesh(skyGeo, skyMat)
  skyMesh.name = 'orbit-sky-dome'
  scene.add(skyMesh)

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  let envRT: THREE.WebGLRenderTarget | null = null

  const hemi = new THREE.HemisphereLight(0xffffff, 0xc8c0b2, 1.25)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight(0xfff6e5, 2.0)
  sun.castShadow = true
  const shadowSize = isNativePlatform() || (typeof window !== 'undefined' && window.innerWidth < 768) ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  const shadowBound = reach * 1.3
  Object.assign(sun.shadow.camera, {
    left: -shadowBound,
    right: shadowBound,
    top: shadowBound,
    bottom: -shadowBound,
    near: 0.1,
    far: Math.max(40, reach * 6),
  })
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.015
  sun.shadow.radius = 3.2
  scene.add(sun)

  const fill = new THREE.DirectionalLight(0xd4e5ff, 0.45)
  fill.position.set(reach * 0.7, reach * 0.8, -reach * 0.9)
  scene.add(fill)

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.16 })
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(skyRadius * 1.4, skyRadius * 1.4), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = shadowPlaneY
  shadowPlane.receiveShadow = true
  scene.add(shadowPlane)

  const update = (climate: ClimatePreset, isDarkTheme: boolean) => {
    const spec = getSpec(climate, isDarkTheme)
    drawSkyCanvas(skyCanvas, spec)
    skyTex.needsUpdate = true

    if (envRT) envRT.dispose()
    envRT = pmrem.fromEquirectangular(skyTex)
    scene.environment = envRT.texture
    // Keep subtle IBL reflections without washing out architectural colors
    if ('environmentIntensity' in scene) {
      ;(scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.42
    }

    // Distant linear fog keeps the entire villa/tower model 100% crisp under telephoto FOV=22°
    scene.fog = new THREE.Fog(spec.fogHex, Math.max(55, reach * 3.4), Math.max(150, reach * 9.5))
    renderer.toneMappingExposure = spec.exposure

    hemi.color.setHex(spec.hemiSky)
    hemi.groundColor.setHex(spec.hemiGround)
    hemi.intensity = spec.hemiIntensity

    const dist = reach * 1.85
    const cosEl = Math.cos(spec.sunElevation)
    sun.position.set(
      Math.sin(spec.sunAzimuth) * cosEl * dist,
      Math.sin(spec.sunElevation) * dist,
      Math.cos(spec.sunAzimuth) * cosEl * dist,
    )
    sun.color.setHex(spec.sunColor)
    sun.intensity = spec.sunIntensity

    fill.color.setHex(spec.fillColor)
    fill.intensity = spec.fillIntensity
    shadowMat.opacity = spec.shadowOpacity
    renderer.shadowMap.needsUpdate = true
  }

  update(initialClimate, dark)

  return {
    sun,
    hemi,
    fill,
    shadowPlane,
    update,
    dispose: () => {
      if (envRT) envRT.dispose()
      pmrem.dispose()
      skyTex.dispose()
      skyGeo.dispose()
      skyMat.dispose()
      sun.shadow.map?.dispose()
      shadowPlane.geometry.dispose()
      shadowMat.dispose()
      scene.remove(skyMesh, hemi, sun, fill, shadowPlane)
      scene.environment = null
      scene.fog = null
    },
  }
}
