import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { DB, ID, User } from '@/types'

/** What a tour step can read: the person, their site and the live data */
export interface TourCtx {
  db: DB
  user: User
  projectId: ID
  /** `/projects/<id>`, the site's own pages hang off it */
  base: string
  /** Phone layout: no sidebar, a few tabs at the bottom */
  phone: boolean
}

/** Something the tour opens over a page and closes again: a villa, an inspection, a form */
export type SceneKey =
  | 'unit'
  | 'se-inspection'
  | 'headcount'
  | 'add-work'
  | 'se-request'
  | 'qc-inspection'
  | 'qc-recheck'
  | 'photo'
  | 'add-fault'
  | 'issue'
  | 'grn'
  | 'indent'
  | 'make-po'
  | 'ncr'
  | 'pm-report'
  | 'exec-report'
  | 'decision'

export interface TourStep {
  /** `data-tour` anchor to light up. No target: the card sits in the middle of the screen. */
  target?: string
  title: string
  body: ReactNode
  /** How it was done before Orbit, so people see what this replaces */
  was?: string
  /** What changes on a phone, where some pages open from Home instead of a tab */
  phone?: Partial<Omit<TourStep, 'phone'>>
  /** Page the step happens on. Opened for the person unless they are asked to tap there themselves. */
  route?: (c: TourCtx) => string
  /** What is open over the page, bottom first: an inspection, then a photo inside it */
  scene?: SceneKey | SceneKey[]
  /** The person taps the lit-up thing to go on. `done` says when they got there. */
  tap?: { label: string; done: (path: string, c: TourCtx) => boolean }
  /** Skipped when the anchor is not on screen (a list that is empty today) */
  optional?: boolean
  /** Preferred side for the card on a wide screen */
  side?: 'right' | 'left' | 'top' | 'bottom'
}

export interface TourChapter {
  key: string
  title: string
  icon: LucideIcon
  /** Pages this chapter explains, for the "How this page works" button */
  match: (path: string, search: string) => boolean
  steps: TourStep[]
}

/** One box on the flow map. Tapping it opens its chapter, at a step if one is named. */
export interface FlowNode {
  icon: LucideIcon
  title: string
  sub: string
  tone?: 'plain' | 'warn' | 'ok' | 'bad'
  go: [chapter: string, target?: string]
  /** A side path under this box: material coming in, work sent back */
  below?: { node: FlowNode; up?: string; down?: string }
}

export interface FlowLane {
  /** "Every morning", "When QC sends it back" */
  when: string
  nodes: FlowNode[]
  /** Boxes that stand alone, not one after another */
  loose?: boolean
}

export interface Tour {
  /** Shown on the first screen */
  title: string
  intro: (c: TourCtx) => ReactNode
  chapters: TourChapter[]
  /** The role's work drawn as one flow */
  flow: FlowLane[]
  /** Last screen: the few things to remember */
  takeaways: ReactNode[]
  /** About how long the whole tour takes */
  minutes: number
}
