import * as THREE from 'three'
import { createProceduralTextures } from '../engine/textures'
import type { ClimatePreset, LightingPreset } from '../engine/environment'

export type { ClimatePreset, LightingPreset }

export interface CommunityAmenitiesHandle {
  setClimate: (climate: ClimatePreset) => void
  dispose: () => void
}

/**
 * Adds grounded, photorealistic community masterplan architecture around a villa
 * community: expanded terrain plinth + perimeter wall, paved boulevard + curbs,
 * 2-storey glass Clubhouse Pavilion, caustics Swimming Pool, multi-frond Palm Trees,
 * Grand Entry Gatehouse, Site Store Yard, and evening-glowing Streetlamps.
 * Exposes `setClimate(climate)` to update lighting/emissives in place without rebuild.
 */
export function attachCommunityAmenities(
  root: THREE.Object3D,
  bounds: { w: number; d: number },
  dark: boolean,
  initialClimate: ClimatePreset,
): CommunityAmenitiesHandle {
  const group = new THREE.Group()
  group.name = 'orbit-community-amenities'
  const tex = createProceduralTextures(dark)
  const disposables: Array<{ dispose: () => void }> = []

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res)
    return res
  }

  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1))
  const cylGeo = track(new THREE.CylinderGeometry(0.032, 0.048, 1, 8))
  const sphereGeo = track(new THREE.IcosahedronGeometry(1, 1))
  const frondGeo = track(new THREE.BoxGeometry(0.36, 0.015, 0.09))
  const poolGlowGeo = track(new THREE.PlaneGeometry(0.95, 0.95))

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.grass,
      bumpMap: tex.grassBump,
      bumpScale: 0.03,
      roughness: 0.94,
    }),
  )
  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.asphalt,
      bumpMap: tex.asphaltBump,
      bumpScale: 0.015,
      roughness: 0.88,
    }),
  )
  const paverMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.paver,
      bumpMap: tex.paverBump,
      bumpScale: 0.025,
      roughness: 0.84,
    }),
  )
  const curbMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x62605b : 0xd9d4ca, roughness: 0.86 }))
  const plasterMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.plaster,
      bumpMap: tex.plasterBump,
      bumpScale: 0.015,
      roughness: 0.72,
    }),
  )
  const timberMat = track(new THREE.MeshStandardMaterial({ map: tex.timber, roughness: 0.72 }))
  const solarMat = track(new THREE.MeshStandardMaterial({ map: tex.solar, roughness: 0.22, metalness: 0.45 }))
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3574a8,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.14,
      metalness: 0.34,
    }),
  )
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.water,
      color: 0x38b6e6,
      roughness: 0.1,
      metalness: 0.22,
      transparent: true,
      opacity: 0.94,
    }),
  )
  const slateMat = track(new THREE.MeshStandardMaterial({ color: 0x313844, roughness: 0.58, metalness: 0.18 }))
  const leafMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x326634 : 0x3f823b, flatShading: true, roughness: 0.82 }))
  const palmFrondMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x2b5c2d : 0x357533, roughness: 0.76 }))
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff3cf,
      emissive: 0xffc864,
      emissiveIntensity: 0.2,
    }),
  )
  const spriteGlowMat = track(
    new THREE.SpriteMaterial({
      map: tex.lampGlow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.0,
    }),
  )
  const groundPoolMat = track(
    new THREE.MeshBasicMaterial({
      map: tex.lampGlow,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.0,
    }),
  )

  const addBox = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(boxGeo, mat)
    m.scale.set(w, h, d)
    m.position.set(x, y + h / 2, z)
    m.castShadow = h > 0.06
    m.receiveShadow = true
    group.add(m)
    return m
  }

  const addTree = (x: number, z: number, scale = 1) => {
    const trunk = new THREE.Mesh(cylGeo, timberMat)
    trunk.scale.set(1 * scale, 0.36 * scale, 1 * scale)
    trunk.position.set(x, 0.18 * scale, z)
    trunk.castShadow = true
    group.add(trunk)
    const crown1 = new THREE.Mesh(sphereGeo, leafMat)
    crown1.scale.set(0.24 * scale, 0.25 * scale, 0.24 * scale)
    crown1.position.set(x, 0.42 * scale, z)
    crown1.castShadow = true
    group.add(crown1)
    const crown2 = new THREE.Mesh(sphereGeo, leafMat)
    crown2.scale.set(0.17 * scale, 0.18 * scale, 0.17 * scale)
    crown2.position.set(x + 0.09 * scale, 0.52 * scale, z - 0.05 * scale)
    crown2.castShadow = true
    group.add(crown2)
  }

  const addPalm = (x: number, z: number, scale = 1) => {
    const h = 0.72 * scale
    const trunk = new THREE.Mesh(cylGeo, timberMat)
    trunk.scale.set(0.85 * scale, h, 0.85 * scale)
    trunk.position.set(x, h / 2, z)
    trunk.rotation.z = ((x * 7 + z) % 2 === 0 ? 1 : -1) * 0.06
    trunk.castShadow = true
    group.add(trunk)
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2
      const frond = new THREE.Mesh(frondGeo, palmFrondMat)
      frond.scale.set(scale, scale, scale)
      frond.position.set(x + Math.cos(ang) * 0.16 * scale, h + 0.02 * scale, z + Math.sin(ang) * 0.16 * scale)
      frond.rotation.y = -ang
      frond.rotation.z = -0.32
      frond.castShadow = true
      group.add(frond)
    }
  }

  // 1. Grounded Extended Community Terrain Plinth (eliminates floating clubhouse/gatehouse/store)
  const extW = bounds.w + 8.6
  const extD = bounds.d + 4.4
  const terrain = new THREE.Mesh(boxGeo, terrainMat)
  terrain.scale.set(extW, 0.14, extD)
  terrain.position.set(0.35, -0.075, 0.25)
  terrain.receiveShadow = true
  group.add(terrain)

  // Perimeter compound wall + pilasters
  const wallH = 0.16
  const northZ = -extD / 2 + 0.32
  const southZ = extD / 2 + 0.18
  const westX = -extW / 2 + 0.42
  const eastX = extW / 2 + 0.28
  addBox(plasterMat, extW - 0.15, wallH, 0.08, 0.35, 0, northZ)
  addBox(plasterMat, 0.08, wallH, extD - 0.15, westX, 0, 0.25)
  addBox(plasterMat, 0.08, wallH, extD - 0.15, eastX, 0, 0.25)
  // South wall left & right of entry gate
  const gateGap = 3.4
  const sideSpan = Math.max(0.5, (extW - gateGap) / 2 - 0.2)
  addBox(plasterMat, sideSpan, wallH, 0.08, westX + sideSpan / 2, 0, southZ)
  addBox(plasterMat, sideSpan, wallH, 0.08, eastX - sideSpan / 2, 0, southZ)

  // 2. South Entry Boulevard Asphalt Road + Raised Curbs + Sidewalks
  const gateZ = bounds.d / 2 + 0.9
  addBox(asphaltMat, 2.2, 0.02, 2.2, 0, 0, gateZ + 0.2)
  addBox(curbMat, 0.12, 0.045, 2.2, -1.16, 0, gateZ + 0.2)
  addBox(curbMat, 0.12, 0.045, 2.2, 1.16, 0, gateZ + 0.2)
  addBox(paverMat, 0.45, 0.035, 2.2, -1.44, 0, gateZ + 0.2)
  addBox(paverMat, 0.45, 0.035, 2.2, 1.44, 0, gateZ + 0.2)

  // 3. Clubhouse Pavilion + Swimming Pool + Central Park on East Edge
  const clubX = bounds.w / 2 + 2.1
  const clubZ = -bounds.d * 0.1
  addBox(paverMat, 3.4, 0.055, 5.8, clubX, 0.005, clubZ)
  addBox(curbMat, 3.48, 0.065, 0.08, clubX, 0.005, clubZ - 2.94)
  addBox(curbMat, 3.48, 0.065, 0.08, clubX, 0.005, clubZ + 2.94)

  // Contemporary 2-Storey Clubhouse Pavilion with solar roof & timber pergola
  addBox(plasterMat, 2.15, 0.56, 1.55, clubX, 0.06, clubZ - 1.55)
  addBox(glassMat, 1.98, 0.4, 1.59, clubX, 0.14, clubZ - 1.55)
  addBox(slateMat, 2.38, 0.08, 1.8, clubX, 0.62, clubZ - 1.55)
  addBox(plasterMat, 1.6, 0.46, 1.2, clubX - 0.1, 0.7, clubZ - 1.55)
  addBox(glassMat, 1.46, 0.32, 1.24, clubX - 0.1, 0.76, clubZ - 1.55)
  addBox(timberMat, 1.85, 0.07, 1.45, clubX - 0.1, 1.16, clubZ - 1.55)
  addBox(solarMat, 1.15, 0.03, 0.75, clubX - 0.1, 1.23, clubZ - 1.55)

  // Swimming Pool + Sun Deck Loungers
  addBox(plasterMat, 1.9, 0.08, 1.28, clubX, 0.055, clubZ + 0.65)
  addBox(waterMat, 1.68, 0.09, 1.06, clubX, 0.06, clubZ + 0.65)
  for (let l = 0; l < 3; l++) {
    addBox(timberMat, 0.16, 0.05, 0.38, clubX - 0.5 + l * 0.5, 0.065, clubZ + 1.52)
  }

  // Palms & shade trees framing the Clubhouse & Pool
  addPalm(clubX - 1.45, clubZ + 0.1, 1.05)
  addPalm(clubX + 1.45, clubZ + 0.1, 1.1)
  addPalm(clubX - 1.45, clubZ + 1.55, 0.95)
  addPalm(clubX + 1.45, clubZ + 1.55, 1.0)
  addTree(clubX - 1.45, clubZ - 2.5, 1.1)
  addTree(clubX + 1.45, clubZ - 2.4, 1.2)
  addTree(clubX, clubZ + 2.45, 1.15)

  // 4. Grand Entry Gatehouse Canopy + Palm Boulevard
  addBox(plasterMat, 0.48, 0.68, 0.48, -1.25, 0.02, gateZ)
  addBox(plasterMat, 0.48, 0.68, 0.48, 1.25, 0.02, gateZ)
  addBox(glassMat, 0.32, 0.34, 0.52, -1.25, 0.2, gateZ)
  addBox(timberMat, 3.35, 0.12, 0.68, 0, 0.7, gateZ)
  addBox(slateMat, 3.5, 0.06, 0.78, 0, 0.82, gateZ)
  addPalm(-2.2, gateZ, 1.15)
  addPalm(2.2, gateZ, 1.15)
  addTree(-3.2, gateZ - 0.3, 1.0)
  addTree(3.2, gateZ - 0.3, 1.0)

  // 5. Site Store & Material Yard on Southwest Corner
  const storeX = -bounds.w / 2 - 1.65
  const storeZ = bounds.d * 0.24
  addBox(paverMat, 2.35, 0.04, 3.0, storeX, 0.005, storeZ)
  addBox(plasterMat, 1.55, 0.56, 1.15, storeX, 0.045, storeZ - 0.55)
  addBox(slateMat, 1.72, 0.08, 1.32, storeX, 0.605, storeZ - 0.55)
  addBox(timberMat, 0.58, 0.2, 0.58, storeX - 0.42, 0.045, storeZ + 0.68)
  addBox(slateMat, 0.72, 0.14, 0.38, storeX + 0.38, 0.045, storeZ + 0.74)

  // 6. Boulevard Streetlamps with Warm Evening Glow Sprites & Ground Light Pools
  const lampPositions: [number, number][] = [
    [-1.7, gateZ - 0.6],
    [1.7, gateZ - 0.6],
    [clubX - 1.75, clubZ - 1.3],
    [clubX - 1.75, clubZ + 0.4],
    [clubX - 1.75, clubZ + 1.9],
    [storeX + 1.1, storeZ - 0.2],
  ]
  for (const [lx, lz] of lampPositions) {
    const pole = new THREE.Mesh(cylGeo, slateMat)
    pole.scale.set(0.65, 0.78, 0.65)
    pole.position.set(lx, 0.39, lz)
    pole.castShadow = true
    group.add(pole)
    const globe = new THREE.Mesh(sphereGeo, lampGlowMat)
    globe.scale.set(0.06, 0.06, 0.06)
    globe.position.set(lx, 0.8, lz)
    group.add(globe)

    const halo = new THREE.Sprite(spriteGlowMat)
    halo.position.set(lx, 0.8, lz)
    halo.scale.set(0.7, 0.7, 1)
    group.add(halo)

    const groundGlow = new THREE.Mesh(poolGlowGeo, groundPoolMat)
    groundGlow.rotation.x = -Math.PI / 2
    groundGlow.position.set(lx, 0.025, lz)
    group.add(groundGlow)
  }

  const setClimate = (climate: ClimatePreset) => {
    const evening = climate === 'evening'
    const golden = climate === 'golden'
    glassMat.color.setHex(evening ? 0xf5be58 : golden ? 0x6d99c4 : 0x3574a8)
    glassMat.emissive.setHex(evening ? 0xd49638 : golden ? 0x6b4519 : 0x000000)
    glassMat.emissiveIntensity = evening ? 0.85 : golden ? 0.18 : 0
    lampGlowMat.emissiveIntensity = evening ? 2.4 : golden ? 0.75 : 0.15
    spriteGlowMat.opacity = evening ? 0.88 : golden ? 0.25 : 0.0
    groundPoolMat.opacity = evening ? 0.55 : golden ? 0.16 : 0.0
  }

  setClimate(initialClimate)
  root.add(group)

  return {
    setClimate,
    dispose: () => {
      root.remove(group)
      tex.dispose()
      for (const d of disposables) d.dispose()
    },
  }
}
