import { describe, expect, it } from 'vitest'
import { checkHoursCap, hoursForWeek, weekKeyFor, weeklyHoursByUser } from './hours.ts'
import { shift, user } from './test-fixtures.ts'

const MONDAY = 1

describe('weekKeyFor', () => {
  it('anchors a date to its week start', () => {
    expect(weekKeyFor('2026-08-13', MONDAY)).toBe('2026-08-10')
    expect(weekKeyFor('2026-08-17', MONDAY)).toBe('2026-08-17')
  })

  it('attributes an overnight shift wholly to the day it starts', () => {
    // Sun 16 Aug 22:00 → Mon 17 Aug 02:00 belongs to the week of Mon 10 Aug, not the 17th.
    expect(weekKeyFor('2026-08-16', MONDAY)).toBe('2026-08-10')
  })

  it('follows the org week start', () => {
    expect(weekKeyFor('2026-08-16', 0)).toBe('2026-08-16')
    expect(weekKeyFor('2026-08-16', MONDAY)).toBe('2026-08-10')
  })
})

describe('hoursForWeek', () => {
  const assignments = [
    shift('a1', 'usr_ana', '2026-08-10', '08:30', '17:00'), // 8.5h, week of 10th
    shift('a2', 'usr_ana', '2026-08-12', '08:30', '17:00'), // 8.5h, week of 10th
    shift('a3', 'usr_ana', '2026-08-17', '08:30', '17:00'), // 8.5h, week of 17th
    shift('b1', 'usr_ben', '2026-08-10', '10:00', '18:00'), // someone else
  ]

  it('counts only that user in that week', () => {
    expect(hoursForWeek(assignments, 'usr_ana', '2026-08-10', MONDAY)).toBe(17)
    expect(hoursForWeek(assignments, 'usr_ana', '2026-08-17', MONDAY)).toBe(8.5)
    expect(hoursForWeek(assignments, 'usr_ben', '2026-08-10', MONDAY)).toBe(8)
  })

  it('returns zero for a week with nothing scheduled', () => {
    expect(hoursForWeek(assignments, 'usr_ana', '2026-08-24', MONDAY)).toBe(0)
  })

  it('counts an overnight shift once, at its full length', () => {
    const overnight = [shift('n1', 'usr_ana', '2026-08-14', '22:00', '02:00')]
    expect(hoursForWeek(overnight, 'usr_ana', '2026-08-10', MONDAY)).toBe(4)
  })

  it('totals every user in one pass', () => {
    expect(weeklyHoursByUser(assignments, '2026-08-10', MONDAY)).toEqual({
      usr_ana: 17,
      usr_ben: 8,
    })
  })
})

describe('checkHoursCap', () => {
  const ben = user('usr_ben', 'Ben Hall', { maxWeeklyHours: 25 })
  const existing = [
    shift('b1', 'usr_ben', '2026-08-10', '09:00', '17:00'), // 8h
    shift('b2', 'usr_ben', '2026-08-12', '09:00', '17:00'), // 8h
    shift('b3', 'usr_ben', '2026-08-14', '09:00', '17:00'), // 8h
  ]

  it('reports headroom when the shift fits', () => {
    const result = checkHoursCap({
      user: ben,
      assignments: existing,
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-11', start: '09:00', end: '10:00' },
    })
    expect(result).toMatchObject({ current: 24, projected: 25, max: 25, exceeds: false, overBy: 0 })
  })

  it('treats landing exactly on the cap as allowed', () => {
    const result = checkHoursCap({
      user: ben,
      assignments: existing,
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-11', start: '09:00', end: '10:00' },
    })
    expect(result.projected).toBe(result.max)
    expect(result.exceeds).toBe(false)
  })

  it('flags going over, with the amount', () => {
    const result = checkHoursCap({
      user: ben,
      assignments: existing,
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-11', start: '09:00', end: '12:00' },
    })
    expect(result).toMatchObject({ current: 24, projected: 27, exceeds: true, overBy: 2 })
  })

  it('ignores other weeks entirely', () => {
    const result = checkHoursCap({
      user: ben,
      assignments: existing,
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-17', start: '09:00', end: '17:00' },
    })
    expect(result).toMatchObject({ weekKey: '2026-08-17', current: 0, projected: 8, exceeds: false })
  })

  it('does not double-count the assignment being edited', () => {
    const result = checkHoursCap({
      user: ben,
      assignments: existing,
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-10', start: '09:00', end: '18:00' },
      excludeAssignmentIds: ['b1'],
    })
    expect(result).toMatchObject({ current: 16, projected: 25, exceeds: false })
  })

  it('keeps quarter-hour arithmetic exact', () => {
    const result = checkHoursCap({
      user: user('usr_cara', 'Cara Diaz', { maxWeeklyHours: 10 }),
      assignments: [
        shift('c1', 'usr_cara', '2026-08-10', '09:00', '12:15'),
        shift('c2', 'usr_cara', '2026-08-11', '09:00', '12:15'),
        shift('c3', 'usr_cara', '2026-08-12', '09:00', '12:10'),
      ],
      weekStartsOn: MONDAY,
      shift: { date: '2026-08-13', start: '09:00', end: '09:20' },
    })
    expect(result.current).toBe(9.67)
    expect(result.projected).toBe(10)
    expect(result.exceeds).toBe(false)
  })
})
