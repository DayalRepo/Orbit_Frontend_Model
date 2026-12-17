import { Status } from '@/components/ui/display'
import { LINE } from '@/features/build/model'
import type { TourCtx, TourStep } from '../types'

/** A page of this person's site: `page('plan')` is `/projects/<id>/plan` */
export const page = (section: string) => (c: TourCtx) => (section ? `${c.base}/${section}` : c.base)

/** A step where the person taps a link in the menu themselves */
export function tapNav(key: string, label: string, section: string, text: string): TourStep {
  return {
    target: `nav-${key}`,
    route: page(section),
    side: 'right',
    tap: { label: `Tap ${label}`, done: (p, c) => p.startsWith(`${c.base}/${section}`) },
    title: `Open ${label}`,
    body: text,
  }
}

/** Same, for a page outside the site: Work, Insights, Projects */
export function tapPage(key: string, label: string, path: string, text: string): TourStep {
  return {
    target: `nav-${key}`,
    route: () => path,
    side: 'right',
    tap: { label: `Tap ${label}`, done: (p) => p.startsWith(path) },
    title: `Open ${label}`,
    body: text,
  }
}

/** The colours a plan line and a villa stage show, drawn with the real tags */
export function Legend() {
  const rows: { s: keyof typeof LINE; text: string }[] = [
    { s: 'in_progress', text: 'Work started.' },
    { s: 'qc', text: 'RFI raised. QC not checked yet.' },
    { s: 'rework', text: 'QC sent it back. Fix it.' },
    { s: 'waiting', text: 'Stopped. Material not come.' },
    { s: 'done', text: 'QC approved. Done.' },
  ]
  return (
    <ul className="mt-1 flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.s} className="flex items-center gap-2.5">
          <Status tone={LINE[r.s].tone} className="w-[78px] shrink-0">{LINE[r.s].label}</Status>
          <span className="text-meta text-ink-2">{r.text}</span>
        </li>
      ))}
    </ul>
  )
}

/** A short list inside a card */
export function Points({ items }: { items: [string, string][] }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map(([k, v]) => (
        <li key={k}><b className="font-semibold text-ink">{k}:</b> {v}</li>
      ))}
    </ul>
  )
}

export const chatStep: TourStep = {
  target: 'nav-chat',
  side: 'right',
  title: 'Chat',
  body: 'Talk to your team here. Like WhatsApp, but the work stays with it.',
  was: 'Many WhatsApp groups',
}

export const helpStep: TourStep = {
  target: 'help',
  title: 'Help is here',
  body: 'Forgot something? Tap ? on any page. It shows how that page works.',
}
