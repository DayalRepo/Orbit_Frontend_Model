import { getPlatform, type PlatformKind } from '@/platform/runtime'

export interface PlatformIconSpec {
  platform: PlatformKind
  xsSize: number
  smSize: number
  mdSize: number
  navSize: number
  navStroke: number
  navActiveStroke: number
  headerSize: number
  headerStroke: number
  inlineSize: number
  inlineStroke: number
  fabSize: number
  fabStroke: number
  emptySize: number
}

const SPECS: Record<PlatformKind, PlatformIconSpec> = {
  ios: {
    platform: 'ios',
    xsSize: 13,
    smSize: 15,
    mdSize: 18,
    navSize: 22,
    navStroke: 1.65,
    navActiveStroke: 2.0,
    headerSize: 20,
    headerStroke: 1.7,
    inlineSize: 16,
    inlineStroke: 1.75,
    fabSize: 24,
    fabStroke: 2.1,
    emptySize: 32,
  },
  android: {
    platform: 'android',
    xsSize: 14,
    smSize: 16,
    mdSize: 18,
    navSize: 22,
    navStroke: 1.85,
    navActiveStroke: 2.15,
    headerSize: 21,
    headerStroke: 1.9,
    inlineSize: 16,
    inlineStroke: 1.95,
    fabSize: 24,
    fabStroke: 2.2,
    emptySize: 32,
  },
  web: {
    platform: 'web',
    xsSize: 13,
    smSize: 15,
    mdSize: 18,
    navSize: 20,
    navStroke: 1.7,
    navActiveStroke: 2.0,
    headerSize: 19,
    headerStroke: 1.75,
    inlineSize: 16,
    inlineStroke: 1.8,
    fabSize: 26,
    fabStroke: 2.2,
    emptySize: 32,
  },
}

export function getPlatformIconSpec(): PlatformIconSpec {
  return SPECS[getPlatform()]
}
