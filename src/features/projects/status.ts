import type { ProjectStatus } from '@/types'

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: 'neutral' | 'warn' | 'accent' }> = {
  on_track: { label: 'On time', tone: 'neutral' },
  at_risk: { label: 'May be late', tone: 'warn' },
  delayed: { label: 'Late', tone: 'accent' },
}
