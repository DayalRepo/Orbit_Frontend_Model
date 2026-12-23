import * as THREE from 'three'
import { createProceduralTextures } from '../engine/textures'

export type LightingPreset = 'day' | 'golden' | 'evening'

/**
 * Adds rich community masterplan amenities (Clubhouse pavilion, Swimming Pool,
 * Central Landscaped Park, Grand Entry Gatehouse, Site Store Yard & Streetlamps)
 * around a villa community scene, returning a cleanup disposer.
 */
export function attachCommunityAmenities(
  root: THREE.Object3D,
  bounds: { w: number; d: number },
  dark: boolean,
  lighting: LightingPreset,
): () => void {
  const group = new THREE.Group()
  group.name = 'orbit-community-amenities'
  const tex = createProceduralTextures(dark)
  const disposables: Array<{ dispose: () => void }> = []

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res)
    return res
  }

  const boxGeo = track(new THREE.BoxGeometry(1, 1, 1))
  const cylGeo = track(new THREE.CylinderGeometry(0.03, 0.04, 1, 8))
  const sphereGeo = track(new THREE.IcosahedronGeometry(1, 1))

  const lawnMat = track(new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.92 }))
  const paverMat = track(new THREE.MeshStandardMaterial({ map: tex.paver, roughness: 0.85 }))
  const plasterMat = track(new THREE.MeshStandardMaterial({ map: tex.plaster, roughness: 0.72 }))
  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0xb7885a, roughness: 0.75 }))
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: lighting === 'evening' ? 0xf7d894 : 0x7eb4d6,
      emissive: lighting === 'evening' ? 0xc48b35 : 0x000000,
      emissiveIntensity: lighting === 'evening' ? 0.55 : 0,
      roughness: 0.18,
      metalness: 0.25,
    }),
  )
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      map: tex.water,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    }),
  )
  const slateMat = track(new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.65 }))
  const leafMat = track(new THREE.MeshStandardMaterial({ color: dark ? 0x4b7048 : 0x6f9e62, flatShading: true, roughness: 0.85 }))
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff3cf,
      emissive: lighting === 'evening' ? 0xffc864 : 0xffe4a0,
      emissiveIntensity: lighting === 'evening' ? 1.8 : 0.2,
    }),
  )

  const addBox = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(boxGeo, mat)
    m.scale.set(w, h, d)
    m.position.set(x, y + h / 2, z)
    m.castShadow = h > 0.08
    m.receiveShadow = true
    group.add(m)
    return m
  }

  const addTree = (x: number, z: number, scale = 1) => {
    const trunk = new THREE.Mesh(cylGeo, timberMat)
    trunk.scale.set(1 * scale, 0.35 * scale, 1 * scale)
    trunk.position.set(x, 0.175 * scale, z)
    group.add(trunk)
    const crown = new THREE.Mesh(sphereGeo, leafMat)
    crown.scale.set(0.22 * scale, 0.26 * scale, 0.22 * scale)
    crown.position.set(x, 0.42 * scale, z)
    crown.castShadow = true
    group.add(crown)
  }

  // Place Clubhouse + Pool + Central Park on the east edge of the site board
  const clubX = bounds.w / 2 + 1.8
  const clubZ = -bounds.d * 0.12

  // Landscaped Park & Clubhouse deck plinth
  addBox(lawnMat, 3.6, 0.06, 6.2, clubX, 0.01, clubZ)
  addBox(paverMat, 2.8, 0.07, 4.4, clubX, 0.02, clubZ - 0.5)

  // Contemporary 2-Storey Clubhouse Pavilion
  addBox(plasterMat, 2.0, 0.55, 1.5, clubX, 0.08, clubZ - 1.5)
  addBox(glassMat, 1.85, 0.38, 1.54, clubX, 0.16, clubZ - 1.5)
  addBox(slateMat, 2.25, 0.08, 1.75, clubX, 0.63, clubZ - 1.5)
  addBox(plasterMat, 1.5, 0.45, 1.15, clubX - 0.1, 0.71, clubZ - 1.5)
  addBox(glassMat, 1.38, 0.3, 1.18, clubX - 0.1, 0.78, clubZ - 1.5)
  addBox(timberMat, 1.75, 0.07, 1.4, clubX - 0.1, 1.16, clubZ - 1.5)

  // Swimming Pool + Deck
  addBox(plasterMat, 1.75, 0.09, 1.15, clubX, 0.07, clubZ + 0.55)
  addBox(waterMat, 1.55, 0.1, 0.95, clubX, 0.075, clubZ + 0.55)

  // Park trees around clubhouse & walking loop
  const treeOffsets: [number, number, number][] = [
    [clubX - 1.4, clubZ - 2.6, 1.1],
    [clubX + 1.4, clubZ - 2.5, 1.2],
    [clubX - 1.35, clubZ + 2.1, 1.0],
    [clubX + 1.35, clubZ + 2.2, 1.15],
    [clubX, clubZ + 2.5, 1.25],
    [clubX + 1.4, clubZ + 0.5, 0.95],
  ]
  for (const [tx, tz, ts] of treeOffsets) addTree(tx, tz, ts)

  // Grand Entry Gatehouse on the south entrance boulevard
  const gateZ = bounds.d / 2 + 0.7
  addBox(paverMat, 3.2, 0.06, 1.1, 0, 0.01, gateZ)
  addBox(plasterMat, 0.45, 0.65, 0.45, -1.2, 0.06, gateZ)
  addBox(plasterMat, 0.45, 0.65, 0.45, 1.2, 0.06, gateZ)
  addBox(timberMat, 3.1, 0.12, 0.62, 0, 0.71, gateZ)
  addBox(slateMat, 3.25, 0.06, 0.72, 0, 0.83, gateZ)
  addTree(-2.1, gateZ, 1.05)
  addTree(2.1, gateZ, 1.05)

  // Site Store & Material Yard on the southwest corner
  const storeX = -bounds.w / 2 - 1.4
  const storeZ = bounds.d * 0.25
  addBox(paverMat, 2.2, 0.05, 2.8, storeX, 0.01, storeZ)
  addBox(plasterMat, 1.5, 0.55, 1.1, storeX, 0.06, storeZ - 0.5)
  addBox(slateMat, 1.65, 0.08, 1.25, storeX, 0.61, storeZ - 0.5)
  // Stacked steel & cement pallets
  addBox(timberMat, 0.55, 0.18, 0.55, storeX - 0.4, 0.06, storeZ + 0.65)
  addBox(slateMat, 0.7, 0.12, 0.35, storeX + 0.35, 0.06, storeZ + 0.7)

  // Boulevard streetlamps along the south entrance & clubhouse avenue
  const lampPositions: [number, number][] = [
    [-2.5, gateZ - 0.5],
    [2.5, gateZ - 0.5],
    [clubX - 1.6, clubZ - 1.0],
    [clubX - 1.6, clubZ + 1.0],
  ]
  for (const [lx, lz] of lampPositions) {
    const pole = new THREE.Mesh(cylGeo, slateMat)
    pole.scale.set(0.7, 0.75, 0.7)
    pole.position.set(lx, 0.38, lz)
    group.add(pole)
    const globe = new THREE.Mesh(sphereGeo, lampGlowMat)
    globe.scale.set(0.06, 0.06, 0.06)
    globe.position.set(lx, 0.78, lz)
    group.add(globe)
  }

  root.add(group)

  return () => {
    root.remove(group)
    tex.dispose()
    for (const d of disposables) d.dispose()
  }
}
