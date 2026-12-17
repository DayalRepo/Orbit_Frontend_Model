import { getPlatform, type PlatformKind } from '@/platform/runtime'

export interface PlatformIconSpec {
  platform: PlatformKind
  navSize: number
  navStroke: number
  navActiveStroke: number
  headerSize: number
  headerStroke: number
  inlineSize: number
  inlineStroke: number
  fabSize: number
  fabStroke: number
}

const SPECS: Record<PlatformKind, PlatformIconSpec> = {
  ios: {
    platform: 'ios',
    navSize: 22,
    navStroke: 1.65,
    navActiveStroke: 2.0,
    headerSize: 20,
    headerStroke: 1.7,
    inlineSize: 16,
    inlineStroke: 1.75,
    fabSize: 24,
    fabStroke: 2.1,
  },
  android: {
    platform: 'android',
    navSize: 22,
    navStroke: 1.85,
    navActiveStroke: 2.15,
    headerSize: 21,
    headerStroke: 1.9,
    inlineSize: 16,
    inlineStroke: 1.95,
    fabSize: 24,
    fabStroke: 2.2,
  },
  web: {
    platform: 'web',
    navSize: 20,
    navStroke: 1.7,
    navActiveStroke: 2.0,
    headerSize: 19,
    headerStroke: 1.75,
    inlineSize: 16,
    inlineStroke: 1.8,
    fabSize: 26,
    fabStroke: 2.2,
  },
}

export function getPlatformIconSpec(): PlatformIconSpec {
  return SPECS[getPlatform()]
}
