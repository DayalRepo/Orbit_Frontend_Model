import * as THREE from 'three'

export interface ProceduralTextures {
  grass: THREE.CanvasTexture
  asphalt: THREE.CanvasTexture
  plaster: THREE.CanvasTexture
  water: THREE.CanvasTexture
  paver: THREE.CanvasTexture
  dispose: () => void
}

function makeCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeat = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function createProceduralTextures(dark: boolean): ProceduralTextures {
  const grass = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#3a4b35' : '#b7d0a6'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 1400; i++) {
        const x = (i * 73) % s
        const y = (i * 137) % s
        ctx.fillStyle = i % 3 === 0 ? (dark ? '#44593e' : '#c6ddb5') : dark ? '#31402d' : '#a4c093'
        ctx.fillRect(x, y, 3, 2)
      }
    },
    6,
  )

  const asphalt = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#2d2d2c' : '#585a5e'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 900; i++) {
        const x = (i * 97) % s
        const y = (i * 53) % s
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'
        ctx.fillRect(x, y, 2, 2)
      }
      // Subtle centre dashed lane markings
      ctx.fillStyle = 'rgba(245, 242, 232, 0.55)'
      for (let y = 12; y < s; y += 44) {
        ctx.fillRect(s / 2 - 2, y, 4, 22)
      }
    },
    3,
  )

  const plaster = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#f8f5ef'
      ctx.fillRect(0, 0, s, s)
      for (let i = 0; i < 1200; i++) {
        const x = (i * 61) % s
        const y = (i * 109) % s
        ctx.fillStyle = i % 2 === 0 ? 'rgba(180,170,155,0.08)' : 'rgba(255,255,255,0.12)'
        ctx.fillRect(x, y, 2, 2)
      }
    },
    2,
  )

  const water = makeCanvas(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s)
      grad.addColorStop(0, '#46a8d6')
      grad.addColorStop(0.5, '#6cc7e8')
      grad.addColorStop(1, '#3997c7')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'
      ctx.lineWidth = 2
      for (let y = 16; y < s; y += 28) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(s * 0.33, y - 8, s * 0.66, y + 8, s, y)
        ctx.stroke()
      }
    },
    2,
  )

  const paver = makeCanvas(
    256,
    (ctx, s) => {
      ctx.fillStyle = dark ? '#45433e' : '#ddd6c8'
      ctx.fillRect(0, 0, s, s)
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.25)' : 'rgba(120,110,95,0.22)'
      ctx.lineWidth = 2
      for (let y = 0; y < s; y += 32) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(s, y)
        ctx.stroke()
        const off = (y / 32) % 2 === 0 ? 0 : 16
        for (let x = off; x < s; x += 32) {
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y + 32)
          ctx.stroke()
        }
      }
    },
    4,
  )

  return {
    grass,
    asphalt,
    plaster,
    water,
    paver,
    dispose: () => {
      grass.dispose()
      asphalt.dispose()
      plaster.dispose()
      water.dispose()
      paver.dispose()
    },
  }
}
