import { describe, expect, it } from 'vitest'
import {
  addDays,
  dateKeysBetween,
  durationHours,
  durationMinutes,
  endMinutesFromStartOfDay,
  isOvernight,
  minutesFromTime,
  orderedWeekdays,
  parseDateKey,
  startOfWeekKey,
  timeFromMinutes,
  timeRangesOverlap,
  toDateKey,
  weekDateKeys,
  weekdayOf,
} from './dates.ts'

describe('date keys', () => {
  it('parses to local midnight rather than UTC', () => {
    const date = parseDateKey('2026-08-13')
    expect(date.getFullYear()).toBe(2026)
    expect(date.getMonth()).toBe(7)
    expect(date.getDate()).toBe(13)
    expect(date.getHours()).toBe(0)
  })

  it('round-trips through Date', () => {
    expect(toDateKey(parseDateKey('2026-08-13'))).toBe('2026-08-13')
  })

  it('crosses month and year boundaries', () => {
    expect(addDays('2026-08-31', 1)).toBe('2026-09-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
  })

  it('sorts chronologically as plain strings', () => {
    const keys = ['2026-08-13', '2026-01-02', '2025-12-31']
    expect([...keys].sort()).toEqual(['2025-12-31', '2026-01-02', '2026-08-13'])
  })

  it('lists an inclusive range', () => {
    expect(dateKeysBetween('2026-08-13', '2026-08-15')).toEqual([
      '2026-08-13',
      '2026-08-14',
      '2026-08-15',
    ])
  })
})

describe('weeks', () => {
  it('resolves the week start for a Monday-start org', () => {
    expect(weekdayOf('2026-08-13')).toBe(4)
    expect(startOfWeekKey('2026-08-13', 1)).toBe('2026-08-10')
    expect(startOfWeekKey('2026-08-10', 1)).toBe('2026-08-10')
    expect(startOfWeekKey('2026-08-16', 1)).toBe('2026-08-10')
  })

  it('resolves the week start for a Sunday-start org', () => {
    expect(startOfWeekKey('2026-08-13', 0)).toBe('2026-08-09')
    expect(startOfWeekKey('2026-08-16', 0)).toBe('2026-08-16')
  })

  it('puts a Sunday in the previous week when the week starts Monday', () => {
    expect(startOfWeekKey('2026-08-16', 1)).toBe('2026-08-10')
    expect(startOfWeekKey('2026-08-17', 1)).toBe('2026-08-17')
  })

  it('lists seven consecutive days', () => {
    expect(weekDateKeys('2026-08-10')).toHaveLength(7)
    expect(weekDateKeys('2026-08-10').at(-1)).toBe('2026-08-16')
  })

  it('orders weekday numbers from the org week start', () => {
    expect(orderedWeekdays(1)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(orderedWeekdays(0)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})

describe('times', () => {
  it('converts between minutes and HH:mm', () => {
    expect(minutesFromTime('08:30')).toBe(510)
    expect(timeFromMinutes(510)).toBe('08:30')
    expect(timeFromMinutes(1500)).toBe('01:00')
  })

  it('measures a same-day shift', () => {
    expect(durationMinutes('08:30', '17:00')).toBe(510)
    expect(durationHours('08:30', '17:00')).toBe(8.5)
  })

  it('measures an overnight shift', () => {
    expect(isOvernight('22:00', '02:00')).toBe(true)
    expect(durationMinutes('22:00', '02:00')).toBe(240)
    expect(durationHours('18:00', '02:30')).toBe(8.5)
  })

  it('treats an equal start and end as a full day rather than zero', () => {
    expect(isOvernight('09:00', '09:00')).toBe(true)
    expect(durationMinutes('09:00', '09:00')).toBe(1440)
  })

  it('projects an overnight end past midnight for comparison', () => {
    expect(endMinutesFromStartOfDay('22:00', '02:00')).toBe(1560)
    expect(endMinutesFromStartOfDay('08:30', '17:00')).toBe(1020)
  })

  it('detects overlapping ranges', () => {
    expect(timeRangesOverlap('08:00', '12:00', '11:00', '15:00')).toBe(true)
    expect(timeRangesOverlap('08:00', '12:00', '12:00', '15:00')).toBe(false)
    expect(timeRangesOverlap('22:00', '02:00', '23:00', '23:30')).toBe(true)
  })

  it('does not overlap an overnight shift with the same date early hours', () => {
    // 22:00–02:00 on the 17th runs into the 18th, so it cannot clash with a block placed
    // at 01:00–03:00 on the 17th. Both ranges are anchored to the date they start on.
    expect(timeRangesOverlap('22:00', '02:00', '01:00', '03:00')).toBe(false)
  })
})
