import * as THREE from 'three'

export interface ProceduralTextures {
  grass: THREE.CanvasTexture
  grassBump: THREE.CanvasTexture
  asphalt: THREE.CanvasTexture
  asphaltBump: THREE.CanvasTexture
  plaster: THREE.CanvasTexture
  plasterBump: THREE.CanvasTexture
  water: THREE.CanvasTexture
  paver: THREE.CanvasTexture
  paverBump: THREE.CanvasTexture
  concrete: THREE.CanvasTexture
  timber: THREE.CanvasTexture
  solar: THREE.CanvasTexture
  lampGlow: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = 4,
  isColor = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 4
  return tex
}

export function createProceduralTextures(dark: boolean): ProceduralTextures {
  const grass = makeCanvas(
    512,
    (ctx, s) => {
      const g = ctx.createLinearGradient(0, 0, s, s)
      g.addColorStop(0, dark ? '#34462f' : '#8cb477')
      g.addColorStop(0.5, dark ? '#3c5036' : '#9cc285')
      g.addColorStop(1, dark ? '#2d3d29' : '#7fa86b')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 4500; i++) {
        const x = (i * 73 + (i % 19) * 11) % s
        const y = (i * 137 + (i % 13) * 7) % s
        ctx.fillStyle =
          i % 4 === 0
            ? dark ? 'rgba(92,126,80,0.45)' : 'rgba(182,216,154,0.5)'
            : i % 3 === 0
              ? dark ? 'rgba(30,45,26,0.45)' : 'rgba(92,130,74,0.38)'
              : dark ? 'rgba(65,88,58,0.35)' : 'rgba(148,184,124,0.4)'
        ctx.fillRect(x, y, 2 + (i % 3), 5 + (i % 4))
      }
    },
    6,
  )

  const grassBump = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 2400; i++) {
        const x = (i * 73) % s
        const y = (i * 137) % s
        const v = 96 + (i % 64)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(x, y, 2, 3)
      }
    },
    6,
    false,
  )

  const asphalt = makeCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#2a2b2f' : '#4a4e54'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 5200; i++) {
        const x = (i * 97 + (i % 23) * 7) % s
        const y = (i * 53 + (i % 17) * 9) % s
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(0,0,0,0.12)'
        ctx.fillRect(x, y, 2, 2)
      }
      // Subtle tyre wear tracks
      ctx.fillStyle = 'rgba(20, 22, 26, 0.14)'
      ctx.fillRect(s * 0.2, 0, s * 0.16, s)
      ctx.fillRect(s * 0.64, 0, s * 0.16, s)
      // Edge stripes
      ctx.fillStyle = 'rgba(246, 244, 236, 0.35)'
      ctx.fillRect(14, 0, 5, s)
      ctx.fillRect(s - 19, 0, 5, s)
      // Dashed centre line
      ctx.fillStyle = 'rgba(250, 246, 234, 0.68)'
      for (let y = 16; y < s; y += 64) {
        ctx.fillRect(s / 2 - 4, y, 8, 34)
      }
    },
    3,
  )

  const asphaltBump = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#7e7e7e'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 3200; i++) {
        const x = (i * 89) % s
        const y = (i * 47) % s
        const v = 90 + (i % 78)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(x, y, 2, 2)
      }
    },
    3,
    false,
  )

  const plaster = makeCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = '#f6f2ea'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 3600; i++) {
        const x = (i * 61) % s
        const y = (i * 109) % s
        ctx.fillStyle = i % 2 === 0 ? 'rgba(176,165,148,0.09)' : 'rgba(255,255,255,0.14)'
        ctx.fillRect(x, y, 3, 2)
      }
      // Faint architectural stucco joints
      ctx.strokeStyle = 'rgba(160,148,132,0.08)'
      ctx.lineWidth = 1
      for (let y = 64; y < s; y += 64) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(s, y)
        ctx.stroke()
      }
    },
    2,
  )

  const plasterBump = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 2000; i++) {
        const x = (i * 59) % s
        const y = (i * 101) % s
        const v = 112 + (i % 34)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(x, y, 2, 2)
      }
    },
    2,
    false,
  )

  const water = makeCanvas(
    512,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s)
      grad.addColorStop(0, '#2c93c4')
      grad.addColorStop(0.5, '#52bbe0')
      grad.addColorStop(1, '#2684b6')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      // Pool tile caustic shimmer
      ctx.strokeStyle = 'rgba(255,255,255,0.24)'
      ctx.lineWidth = 2.5
      for (let y = 18; y < s; y += 34) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(s * 0.25, y - 10, s * 0.55, y + 12, s, y)
        ctx.stroke()
      }
      ctx.strokeStyle = 'rgba(180,242,255,0.16)'
      ctx.lineWidth = 1.5
      for (let x = 32; x < s; x += 64) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, s)
        ctx.stroke()
      }
    },
    2,
  )

  const paver = makeCanvas(
    512,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#45433e' : '#d8cfc0'
      ctx.fillRect(0, 0, s, s)
      const step = 48
      for (let y = 0; y < s; y += step) {
        const row = y / step
        const off = row % 2 === 0 ? 0 : step / 2
        for (let x = -step; x < s + step; x += step) {
          const shade = ((row * 7 + x) % 3) * 6 - 6
          ctx.fillStyle = dark
            ? `rgb(${68 + shade},${66 + shade},${61 + shade})`
            : `rgb(${214 + shade},${205 + shade},${190 + shade})`
          ctx.fillRect(x + off + 2, y + 2, step - 4, step - 4)
        }
      }
    },
    4,
  )

  const paverBump = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#383838'
      ctx.fillRect(0, 0, s, s)
      const step = 32
      for (let y = 0; y < s; y += step) {
        const off = (y / step) % 2 === 0 ? 0 : step / 2
        for (let x = -step; x < s + step; x += step) {
          ctx.fillStyle = '#d4d4d4'
          ctx.fillRect(x + off + 2, y + 2, step - 4, step - 4)
        }
      }
    },
    4,
    false,
  )

  const concrete = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#5a5853' : '#cbc7be'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 1800; i++) {
        const x = (i * 67) % s
        const y = (i * 113) % s
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
        ctx.fillRect(x, y, 3, 2)
      }
    },
    2,
  )

  const timber = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#a87447'
      ctx.fillRect(0, 0, s, s)
      for (let y = 0; y < s; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? 'rgba(84,48,22,0.22)' : 'rgba(220,175,130,0.14)'
        ctx.fillRect(0, y, s, 4)
      }
    },
    2,
  )

  const solar = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#182b4d'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = 'rgba(180,210,250,0.38)'
      ctx.lineWidth = 2
      for (let x = 0; x <= s; x += 32) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, s)
        ctx.stroke()
      }
      for (let y = 0; y <= s; y += 64) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(s, y)
        ctx.stroke()
      }
    },
    1,
  )

  const lampGlow = makeCanvas(
    128,
    (ctx, s) => {
      const r = s / 2
      const grad = ctx.createRadialGradient(r, r, 2, r, r, r)
      grad.addColorStop(0, 'rgba(255, 232, 168, 0.95)')
      grad.addColorStop(0.35, 'rgba(255, 198, 92, 0.48)')
      grad.addColorStop(1, 'rgba(255, 180, 60, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
    },
    1,
  )
  lampGlow.wrapS = THREE.ClampToEdgeWrapping
  lampGlow.wrapT = THREE.ClampToEdgeWrapping

  return {
    grass,
    grassBump,
    asphalt,
    asphaltBump,
    plaster,
    plasterBump,
    water,
    paver,
    paverBump,
    concrete,
    timber,
    solar,
    lampGlow,
    dispose: () => {
      grass.dispose()
      grassBump.dispose()
      asphalt.dispose()
      asphaltBump.dispose()
      plaster.dispose()
      plasterBump.dispose()
      water.dispose()
      paver.dispose()
      paverBump.dispose()
      concrete.dispose()
      timber.dispose()
      solar.dispose()
      lampGlow.dispose()
    },
  }
}
