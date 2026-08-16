import { durationHours, durationMinutes, endMinutesFromStartOfDay, minutesFromTime } from './dates.ts'
import type { Assignment, TimeKey } from './types.ts'

export interface ShiftTimes {
  start: TimeKey
  end: TimeKey
}

export function shiftHours(shift: ShiftTimes): number {
  return durationHours(shift.start, shift.end)
}

export function shiftMinutes(shift: ShiftTimes): number {
  return durationMinutes(shift.start, shift.end)
}

export function sameDuration(a: ShiftTimes, b: ShiftTimes): boolean {
  return shiftMinutes(a) === shiftMinutes(b)
}

/** Ties break on id so the opener and closer never flip between renders or requests. */
export function sortByStart<T extends Assignment>(assignments: T[]): T[] {
  return [...assignments].sort((a, b) => {
    const diff = minutesFromTime(a.start) - minutesFromTime(b.start)
    return diff !== 0 ? diff : a.id.localeCompare(b.id)
  })
}

export interface DayRoster<T extends Assignment = Assignment> {
  sorted: T[]
  opener?: T
  closer?: T
}

/**
 * First in / last out for a single date. This is what routes the opening checklist to the
 * person who unlocks and the closing checklist to the person who locks up.
 */
export function deriveRoster<T extends Assignment>(assignments: T[]): DayRoster<T> {
  const sorted = sortByStart(assignments)
  if (sorted.length === 0) return { sorted }

  const closer = [...sorted].sort((a, b) => {
    const diff =
      endMinutesFromStartOfDay(a.start, a.end) - endMinutesFromStartOfDay(b.start, b.end)
    return diff !== 0 ? diff : a.id.localeCompare(b.id)
  })[sorted.length - 1]

  return { sorted, opener: sorted[0], closer }
}

/** `8.5` → `8.5h`, `27` → `27h`. */
export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2).replace(/0+$/, '')}h`
}

/** `510` → `8h 30m`. */
export function formatShiftLength(shift: ShiftTimes): string {
  const minutes = shiftMinutes(shift)
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (remainder === 0) return `${hours}h`
  return hours === 0 ? `${remainder}m` : `${hours}h ${remainder}m`
}

export function shiftsOverlap(a: ShiftTimes, b: ShiftTimes): boolean {
  const a0 = minutesFromTime(a.start)
  const a1 = endMinutesFromStartOfDay(a.start, a.end)
  const b0 = minutesFromTime(b.start)
  const b1 = endMinutesFromStartOfDay(b.start, b.end)
  return a0 < b1 && b0 < a1
}
