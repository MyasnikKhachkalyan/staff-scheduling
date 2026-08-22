import type { DateKey, TimeKey, Weekday } from './types.ts'

const MINUTES_PER_DAY = 24 * 60

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toDateKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Local midnight, deliberately not `new Date('2026-08-13')` — that parses as UTC and
 * lands on the previous day for anyone west of Greenwich.
 */
export function parseDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, day)
}

export function todayKey(): DateKey {
  return toDateKey(new Date())
}

export function addDays(key: DateKey, days: number): DateKey {
  const date = parseDateKey(key)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

export function weekdayOf(key: DateKey): Weekday {
  return parseDateKey(key).getDay() as Weekday
}

export function startOfWeekKey(key: DateKey, weekStartsOn: Weekday): DateKey {
  const offset = (weekdayOf(key) - weekStartsOn + 7) % 7
  return addDays(key, -offset)
}

export function weekDateKeys(weekStartKey: DateKey): DateKey[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartKey, i))
}

export function dateKeysBetween(from: DateKey, to: DateKey): DateKey[] {
  const keys: DateKey[] = []
  for (let key = from; key <= to; key = addDays(key, 1)) keys.push(key)
  return keys
}

export function daysBetween(from: DateKey, to: DateKey): number {
  const ms = parseDateKey(to).getTime() - parseDateKey(from).getTime()
  return Math.round(ms / 86_400_000)
}

export function minutesFromTime(time: TimeKey): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number]
  return hours * 60 + minutes
}

export function timeFromMinutes(minutes: number): TimeKey {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  return `${pad(Math.floor(wrapped / 60))}:${pad(wrapped % 60)}`
}

/** An end at or before the start means the shift runs past midnight. */
export function isOvernight(start: TimeKey, end: TimeKey): boolean {
  return minutesFromTime(end) <= minutesFromTime(start)
}

export function durationMinutes(start: TimeKey, end: TimeKey): number {
  const from = minutesFromTime(start)
  const to = minutesFromTime(end)
  return to > from ? to - from : to + MINUTES_PER_DAY - from
}

export function durationHours(start: TimeKey, end: TimeKey): number {
  return durationMinutes(start, end) / 60
}

/** End time projected onto the start day's timeline, so overnight shifts compare correctly. */
export function endMinutesFromStartOfDay(start: TimeKey, end: TimeKey): number {
  return minutesFromTime(start) + durationMinutes(start, end)
}

export function timeRangesOverlap(
  aStart: TimeKey,
  aEnd: TimeKey,
  bStart: TimeKey,
  bEnd: TimeKey,
): boolean {
  const a0 = minutesFromTime(aStart)
  const a1 = endMinutesFromStartOfDay(aStart, aEnd)
  const b0 = minutesFromTime(bStart)
  const b1 = endMinutesFromStartOfDay(bStart, bEnd)
  return a0 < b1 && b0 < a1
}

/*
  Fixed locale rather than the viewer's: these strings are also baked into notification
  bodies by the API, so server- and client-rendered dates must read identically.
*/
const SHORT_DATE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const LONG_DATE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
const MONTH_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** `Mon 17 Aug` */
export function formatDateKeyShort(key: DateKey): string {
  return SHORT_DATE.format(parseDateKey(key))
}

/** `Monday 17 August` */
export function formatDateKeyLong(key: DateKey): string {
  return LONG_DATE.format(parseDateKey(key))
}

/** `17 Aug` */
export function formatDateKeyCompact(key: DateKey): string {
  return MONTH_DAY.format(parseDateKey(key))
}

/*
  The service serves a full `Time` — `08:30:00` — because that is what the scalar is. Nobody
  wants to read seconds off a rota, and `<input type="time">` shows minutes anyway, so this
  is the single place the two representations meet.
*/
export function formatTime(time: TimeKey): string {
  return time.slice(0, 5)
}

export function formatTimeRange(start: TimeKey, end: TimeKey): string {
  return `${formatTime(start)}–${formatTime(end)}`
}

export function formatWeekRange(weekStartKey: DateKey): string {
  const end = addDays(weekStartKey, 6)
  return `${formatDateKeyCompact(weekStartKey)} – ${formatDateKeyCompact(end)}`
}

export const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** Weekday numbers in display order for an org that starts its week on `weekStartsOn`. */
export function orderedWeekdays(weekStartsOn: Weekday): Weekday[] {
  return Array.from({ length: 7 }, (_, i) => ((weekStartsOn + i) % 7) as Weekday)
}
