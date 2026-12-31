/**
 * Site photos for the demo: free-licence stock pictures (see public/stock/CREDITS.md)
 * standing in for what engineers and QC upload. Each stage gets the picture that
 * looks like that work, so an inspection or a chat photo shows the right kind of job.
 */

export type StockName =
  | 'aerial-site' | 'bare-room' | 'blockwork' | 'concrete-pour' | 'engineer' | 'plaster' | 'rebar-slab'
  | 'scaffold' | 'store-cement' | 'tiling' | 'tower-crane' | 'villa-finished' | 'villa-frame'

const BY_STAGE: Record<string, StockName[]> = {
  'st-setout': ['aerial-site'],
  'st-exc': ['aerial-site'],
  'st-pcc': ['concrete-pour'],
  'st-ftg': ['rebar-slab', 'concrete-pour'],
  'st-plinth': ['concrete-pour'],
  'st-col': ['rebar-slab', 'scaffold'],
  'st-slab': ['rebar-slab', 'concrete-pour'],
  'st-s1': ['rebar-slab', 'concrete-pour'],
  'st-s2': ['rebar-slab', 'villa-frame'],
  'st-s3': ['concrete-pour', 'villa-frame'],
  'st-stair': ['villa-frame'],
  'st-block': ['blockwork', 'villa-frame'],
  'st-elec': ['bare-room'],
  'st-plumb': ['bare-room'],
  'st-plint': ['plaster', 'bare-room'],
  'st-plext': ['scaffold', 'plaster'],
  'st-wp': ['bare-room'],
  'st-screed': ['bare-room'],
  'st-putty': ['plaster'],
  'st-primer': ['plaster'],
  'st-tile': ['tiling'],
  'st-doors': ['villa-finished'],
  'st-paint': ['villa-finished', 'plaster'],
  'st-hand': ['villa-finished'],
}

export function stock(name: StockName, size: 'sm' | 'lg' = 'sm') {
  return `/stock/${name}${size === 'sm' ? '-sm' : ''}.jpg`
}

/** Illustrative project image for places without an uploaded site photo. */
export function projectStock(projectId: string, size: 'sm' | 'lg' = 'sm') {
  const images: Record<string, StockName> = {
    'p-treasor': 'rebar-slab',
    'p-skyrena': 'tower-crane',
    'p-sunnyside': 'plaster',
    'p-altus': 'tiling',
    'p-oakshir': 'villa-frame',
    'p-nature': 'blockwork',
    'p-meadows': 'aerial-site',
  }
  return stock(images[projectId] ?? 'aerial-site', size)
}

/** Official Hallmark project imagery where available; Palm Meadows uses a representative site photo. */
const PROJECT_IMAGES: Record<string, string> = {
  'p-treasor': '/project-photos/treasor.jpg',
  'p-skyrena': '/project-photos/skyrena.jpg',
  'p-sunnyside': '/project-photos/sunnyside.jpg',
  'p-altus': '/project-photos/altus.jpg',
  'p-oakshir': '/project-photos/oakshir.jpg',
  'p-nature': '/project-photos/nature-nest.jpg',
}

export function projectImage(projectId: string) {
  return PROJECT_IMAGES[projectId] ?? projectStock(projectId)
}

/** Keeps video play buttons and marketing copy outside the small identity crop. */
export function projectImagePosition(projectId: string) {
  return ({ 'p-sunnyside': '25% 30%', 'p-oakshir': '25% 30%', 'p-nature': '20% 55%' } as Record<string, string>)[projectId] ?? '50% 38%'
}

/** A believable photo of a stage's work; `n` picks between the stage's pictures */
export function stageStock(stageId: string, n = 0, size: 'sm' | 'lg' = 'sm') {
  const list = BY_STAGE[stageId] ?? ['villa-frame']
  return stock(list[n % list.length], size)
}

/** The larger version of a stock thumbnail, for a photo viewer */
export function fullSize(thumb: string) {
  return thumb.startsWith('/stock/') ? thumb.replace(/-sm\.jpg$/, '.jpg') : thumb
}
