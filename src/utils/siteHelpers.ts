import { addDays } from '@/data/clock'
import type { BOQItem, ID, Organisation, Project } from '@/types'

/** Monday (YYYY-MM-DD) of the week containing `date`. */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((day + 6) % 7))
}

const DEFAULT_GANGS = ['Skilled', 'Helpers']

/** Generic construction trade gangs matched by contractor discipline or org metadata. */
export function teamsOf(_contractorId: ID, discipline?: string): string[] {
  const d = (discipline || '').toLowerCase()
  if (/struct|civil|rcc|concrete|mason/.test(d)) return ['Masons', 'Bar benders', 'Carpenters', 'Helpers']
  if (/finish|plaster|tile|paint/.test(d)) return ['Masons', 'Plasterers', 'Tilers', 'Painters', 'Helpers']
  if (/mep|elec|plumb|hvac/.test(d)) return ['Electricians', 'Plumbers', 'Helpers']
  if (/waterproof|coat/.test(d)) return ['Applicators', 'Helpers']
  if (/road|landscap|infra/.test(d)) return ['Road gang', 'Helpers']
  return DEFAULT_GANGS
}

/** Resolve the best matching vendor dynamically from live organization records. */
export function vendorFor(item: Pick<BOQItem, 'code' | 'group'>, vendors?: Organisation[]): ID | undefined {
  if (!vendors || vendors.length === 0) return undefined
  const group = item.group.toLowerCase()
  const matched = vendors.find((v) => {
    const disc = `${v.discipline} ${v.name}`.toLowerCase()
    if (group.includes('steel') && /steel|rebar|tmt/.test(disc)) return true
    if (group.includes('cement') && /cement|concrete|rmc|agg/.test(disc)) return true
    if (group.includes('mason') && /block|sand|mason|plaster/.test(disc)) return true
    if (group.includes('finish') && /tile|paint|putty|waterproof|finish/.test(disc)) return true
    if (group.includes('service') && /pipe|elec|plumb|conduit|mep/.test(disc)) return true
    return false
  })
  return matched?.id ?? vendors[0]?.id
}

export type StockName =
  | 'aerial-site'
  | 'bare-room'
  | 'blockwork'
  | 'concrete-pour'
  | 'engineer'
  | 'plaster'
  | 'rebar-slab'
  | 'scaffold'
  | 'store-cement'
  | 'tiling'
  | 'tower-crane'
  | 'villa-finished'
  | 'villa-frame'

/** Generic architectural placeholder asset path (bundled in public/stock/). */
export function stockAsset(name: StockName, size: 'sm' | 'lg' = 'sm'): string {
  return `/stock/${name}${size === 'sm' ? '-sm' : ''}.jpg`
}

/** Convert backend R2/public key (e.g. `public/project-photos/x.jpg`) into a renderable URL. */
export function resolveMediaUrl(keyOrUrl?: string | null): string | undefined {
  if (!keyOrUrl) return undefined
  if (keyOrUrl.startsWith('http://') || keyOrUrl.startsWith('https://') || keyOrUrl.startsWith('/') || keyOrUrl.startsWith('blob:') || keyOrUrl.startsWith('data:')) {
    return keyOrUrl
  }
  if (keyOrUrl.startsWith('public/')) {
    return `/${keyOrUrl.slice('public/'.length)}`
  }
  return `/${keyOrUrl}`
}

/** Resolves a project's live photoUrl from Cloudflare D1, falling back to a generic form-based architectural preview. */
export function projectImage(project?: Pick<Project, 'id' | 'form' | 'photoUrl'> | null): string {
  const fromDb = resolveMediaUrl(project?.photoUrl)
  if (fromDb) return fromDb
  if (project?.form === 'tower') return stockAsset('tower-crane')
  if (project?.form === 'midrise') return stockAsset('plaster')
  return stockAsset('aerial-site')
}

export function projectImagePosition(): string {
  return '50% 38%'
}

/** Full-resolution version of a thumbnail URL for the photo viewer. */
export function fullSize(thumb: string): string {
  return thumb.startsWith('/stock/') ? thumb.replace(/-sm\.jpg$/, '.jpg') : thumb
}
