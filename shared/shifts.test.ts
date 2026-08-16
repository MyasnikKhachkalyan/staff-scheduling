import { describe, expect, it } from 'vitest'
import { deriveRoster, formatHours, formatShiftLength, sameDuration, sortByStart } from './shifts.ts'
import { shift } from './test-fixtures.ts'

describe('deriveRoster', () => {
  it('picks the earliest start as opener and the latest end as closer', () => {
    const roster = deriveRoster([
      shift('mid', 'usr_ben', '2026-08-17', '10:00', '18:00'),
      shift('open', 'usr_ana', '2026-08-17', '08:30', '17:00'),
      shift('close', 'usr_cara', '2026-08-17', '12:00', '22:00'),
    ])
    expect(roster.opener?.id).toBe('open')
    expect(roster.closer?.id).toBe('close')
    expect(roster.sorted.map((s) => s.id)).toEqual(['open', 'mid', 'close'])
  })

  it('treats an overnight shift as the closer even though its end time reads early', () => {
    const roster = deriveRoster([
      shift('day', 'usr_ana', '2026-08-17', '08:30', '17:00'),
      shift('night', 'usr_ben', '2026-08-17', '18:00', '02:00'),
    ])
    expect(roster.closer?.id).toBe('night')
  })

  it('breaks ties deterministically so the opener never flips between reads', () => {
    const a = shift('aaa', 'usr_ana', '2026-08-17', '09:00', '17:00')
    const b = shift('bbb', 'usr_ben', '2026-08-17', '09:00', '17:00')
    expect(deriveRoster([b, a]).opener?.id).toBe('aaa')
    expect(deriveRoster([a, b]).opener?.id).toBe('aaa')
  })

  it('is the same person when only one is on', () => {
    const roster = deriveRoster([shift('solo', 'usr_ana', '2026-08-17', '09:00', '17:00')])
    expect(roster.opener?.id).toBe('solo')
    expect(roster.closer?.id).toBe('solo')
  })

  it('has no opener or closer on an empty day', () => {
    expect(deriveRoster([])).toEqual({ sorted: [] })
  })

  it('does not mutate the input order', () => {
    const list = [
      shift('b', 'usr_ben', '2026-08-17', '10:00', '18:00'),
      shift('a', 'usr_ana', '2026-08-17', '08:30', '17:00'),
    ]
    sortByStart(list)
    expect(list.map((s) => s.id)).toEqual(['b', 'a'])
  })
})

describe('formatting', () => {
  it('compares durations across midnight', () => {
    expect(sameDuration({ start: '18:00', end: '02:30' }, { start: '08:30', end: '17:00' })).toBe(
      true,
    )
    expect(sameDuration({ start: '09:00', end: '17:00' }, { start: '09:00', end: '18:00' })).toBe(
      false,
    )
  })

  it('renders shift lengths', () => {
    expect(formatShiftLength({ start: '08:30', end: '17:00' })).toBe('8h 30m')
    expect(formatShiftLength({ start: '09:00', end: '17:00' })).toBe('8h')
    expect(formatShiftLength({ start: '09:00', end: '09:45' })).toBe('45m')
  })

  it('renders weekly hours without trailing noise', () => {
    expect(formatHours(27)).toBe('27h')
    expect(formatHours(27.5)).toBe('27.5h')
    expect(formatHours(9.666666)).toBe('9.67h')
  })
})
