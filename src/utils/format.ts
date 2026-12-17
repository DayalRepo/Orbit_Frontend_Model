import { todayIST } from '@/data/clock'
import type { ISODate, ISOTime } from '@/types'

const TZ = 'Asia/Kolkata'

/** ₹23.20 lakh, ₹1.84 crore, ₹48,000 */
export function inr(amount: number | undefined): string {
  if (amount === undefined) return ''
  if (amount >= 1_00_00_000) return `₹${(amount / 1_00_00_000).toFixed(2).replace(/\.00$/, '')} crore`
  if (amount >= 1_00_000) return `₹${(amount / 1_00_000).toFixed(2).replace(/\.00$/, '')} lakh`
  return `₹${amount.toLocaleString('en-IN')}`
}

export function inrFull(amount: number | undefined): string {
  if (amount === undefined) return ''
  return `₹${amount.toLocaleString('en-IN')}`
}

export function num(n: number): string {
  return n.toLocaleString('en-IN')
}

/** 03 Nov 2026 */
export function fmtDate(date: ISODate | ISOTime | undefined): string {
  if (!date) return '—'
  const d = date.length === 10 ? new Date(`${date}T12:00:00+05:30`) : new Date(date)
  const parts = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ }).format(d)
  return parts
}

export function fmtTime(at: ISOTime): string {
  return new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ })
    .format(new Date(at))
    .replace(' ', ' ')
}

export function toISTDate(at: ISOTime): ISODate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(at))
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

export function daysFromToday(date: ISODate): number {
  return daysBetween(todayIST(), date)
}

/** Today, Tomorrow, 2 days late, or a date */
export function dueLabel(date: ISODate): { text: string; overdue: boolean; today: boolean } {
  const d = daysFromToday(date)
  if (d < 0) return { text: `${-d} ${-d === 1 ? 'day' : 'days'} late`, overdue: true, today: false }
  if (d === 0) return { text: 'Today', overdue: false, today: true }
  if (d === 1) return { text: 'Tomorrow', overdue: false, today: false }
  if (d < 7) return { text: `In ${d} days`, overdue: false, today: false }
  return { text: fmtDate(date).slice(0, 6), overdue: false, today: false }
}

/** 2h ago, Yesterday, 3 Nov */
export function timeAgo(at: ISOTime): string {
  const mins = Math.floor((Date.now() - Date.parse(at)) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`
  const hrs = Math.floor(mins / 60)
  const dayDiff = daysBetween(toISTDate(at), todayIST())
  if (dayDiff === 0) return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`
  if (dayDiff === 1) return 'Yesterday'
  if (dayDiff < 7) return `${dayDiff} days ago`
  return fmtDate(at).slice(0, 6)
}

/** Message timestamp: time today, otherwise day and time */
export function chatTime(at: ISOTime): string {
  const dayDiff = daysBetween(toISTDate(at), todayIST())
  if (dayDiff === 0) return fmtTime(at)
  if (dayDiff === 1) return `Yesterday ${fmtTime(at)}`
  return `${fmtDate(at).slice(0, 6)}, ${fmtTime(at)}`
}

export function chatDay(at: ISOTime): string {
  const dayDiff = daysBetween(toISTDate(at), todayIST())
  if (dayDiff === 0) return 'Today'
  if (dayDiff === 1) return 'Yesterday'
  return fmtDate(at)
}

export function fileSize(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1000))} KB`
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}
