import type { ISODate, ISOTime } from '@/types'

const IST = 'Asia/Kolkata'
const DAY = 86_400_000

/** Today's calendar date in India, regardless of the browser's timezone */
export function todayIST(): ISODate {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date())
}

export function addDays(date: ISODate, days: number): ISODate {
  const t = Date.parse(`${date}T00:00:00Z`) + days * DAY
  return new Date(t).toISOString().slice(0, 10)
}

/** Seed helper: calendar date `offset` days from today */
export function D(offset = 0): ISODate {
  return addDays(todayIST(), offset)
}

/** Seed helper: IST timestamp `offset` days from today at hh:mm */
export function T(offset: number, hhmm: string): ISOTime {
  return `${D(offset)}T${hhmm}:00+05:30`
}

/**
 * Seed helper: timestamp about `hours` working hours ago. Scaled to the site day, so
 * "this afternoon" messages don't land at 3 am when the demo is opened early or late.
 */
export function H(hours: number): ISOTime {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: IST }).format(new Date()))
  if (hour < 10) return new Date(Date.parse(T(-1, '19:00')) - hours * 3_600_000).toISOString()
  const base = Math.min(Date.now(), Date.parse(T(0, '19:00')))
  const scale = Math.min(1, (hour - 8) / 11)
  return new Date(base - hours * scale * 3_600_000).toISOString()
}

export function nowISO(): ISOTime {
  return new Date().toISOString()
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

/**
 * Moves every date in the demo forward by `days`, so "overdue 2d" stays true on
 * whichever day the demo is opened. Only whole-string dates match; prose is untouched.
 */
export function rollForward<T>(value: T, days: number): T {
  if (typeof value === 'string') {
    if (DATE_RE.test(value)) return addDays(value, days) as T
    if (TIME_RE.test(value)) return new Date(Date.parse(value) + days * DAY).toISOString() as T
    return value
  }
  if (Array.isArray(value)) return value.map((v) => rollForward(v, days)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, rollForward(v, days)]),
    ) as T
  }
  return value
}
