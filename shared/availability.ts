import { timeRangesOverlap, weekdayOf } from './dates.ts'
import type { Availability, DateKey, ID, TimeKey } from './types.ts'

export function availabilityOn(
  entries: Availability[],
  userId: ID,
  date: DateKey,
): Availability[] {
  const weekday = weekdayOf(date)
  return entries.filter(
    (entry) =>
      entry.userId === userId &&
      (entry.scope === 'date' ? entry.date === date : entry.weekday === weekday),
  )
}

/**
 * Returns the blocking entry, if any. Passing shift times narrows a partial-day block to a
 * real clash; without them, any block on that date counts.
 */
export function findUnavailability(
  entries: Availability[],
  userId: ID,
  date: DateKey,
  shift?: { start: TimeKey; end: TimeKey },
): Availability | undefined {
  return availabilityOn(entries, userId, date).find((entry) => {
    if (entry.allDay || !entry.start || !entry.end) return true
    if (!shift) return true
    return timeRangesOverlap(entry.start, entry.end, shift.start, shift.end)
  })
}

export function isUnavailable(
  entries: Availability[],
  userId: ID,
  date: DateKey,
  shift?: { start: TimeKey; end: TimeKey },
): boolean {
  return findUnavailability(entries, userId, date, shift) !== undefined
}

export function describeUnavailability(entry: Availability): string {
  const window = entry.allDay || !entry.start ? 'All day' : `${entry.start}–${entry.end}`
  return entry.reason ? `${window} · ${entry.reason}` : window
}
