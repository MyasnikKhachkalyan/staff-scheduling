import { describe, expect, it } from 'vitest'
import { evaluateSwap, findSwapCandidates, type SwapContext, type SwapRejectionCode } from './swaps.ts'
import { ROLE_BA, block, shift, user } from './test-fixtures.ts'

const TODAY = '2026-08-13'
const MONDAY = 1

const ana = user('usr_ana', 'Ana Silva')
const ben = user('usr_ben', 'Ben Hall')

function context(overrides: Partial<SwapContext> = {}): SwapContext {
  const from = shift('a1', ana.id, '2026-08-17', '08:30', '17:00')
  const to = shift('b1', ben.id, '2026-08-19', '09:30', '18:00')
  return {
    weekStartsOn: MONDAY,
    today: TODAY,
    requesterId: ana.id,
    from,
    to,
    users: [ana, ben],
    assignments: [from, to],
    availability: [],
    ...overrides,
  }
}

function codes(ctx: SwapContext): SwapRejectionCode[] {
  return evaluateSwap(ctx).rejections.map((r) => r.code)
}

describe('evaluateSwap — equivalent trades', () => {
  it('allows a same-week trade of identical role and length', () => {
    const result = evaluateSwap(context())
    expect(result.valid).toBe(true)
    expect(result.rejections).toEqual([])
  })

  it('does not check hours for a same-week trade, because nothing moves', () => {
    expect(evaluateSwap(context()).hours).toBeUndefined()
  })

  it('allows two equal-length shifts on the same day with different start times', () => {
    const from = shift('a1', ana.id, '2026-08-17', '08:00', '16:00')
    const to = shift('b1', ben.id, '2026-08-17', '14:00', '22:00')
    const result = evaluateSwap(context({ from, to, assignments: [from, to] }))
    expect(result.valid).toBe(true)
  })
})

describe('evaluateSwap — equivalence rules', () => {
  it('rejects a different role', () => {
    const to = shift('b1', ben.id, '2026-08-19', '09:30', '18:00', { roleId: ROLE_BA.id })
    expect(codes(context({ to, assignments: [context().from, to] }))).toContain('different_role')
  })

  it('rejects a different length', () => {
    const to = shift('b1', ben.id, '2026-08-19', '12:00', '22:00')
    const result = evaluateSwap(context({ to, assignments: [context().from, to] }))
    expect(result.valid).toBe(false)
    expect(result.rejections[0]).toMatchObject({ code: 'different_duration' })
    expect(result.rejections[0]?.message).toContain('10h')
    expect(result.rejections[0]?.message).toContain('8h 30m')
  })

  it('treats an overnight shift by its true length', () => {
    const from = shift('a1', ana.id, '2026-08-17', '18:00', '02:30')
    const to = shift('b1', ben.id, '2026-08-19', '08:30', '17:00')
    expect(evaluateSwap(context({ from, to, assignments: [from, to] })).valid).toBe(true)
  })
})

describe('evaluateSwap — conflicts', () => {
  it('rejects when the requester already works the target day', () => {
    const clash = shift('a2', ana.id, '2026-08-19', '12:00', '20:00')
    const ctx = context()
    expect(codes({ ...ctx, assignments: [...ctx.assignments, clash] })).toContain(
      'requester_double_booked',
    )
  })

  it('rejects when the partner already works the offered day', () => {
    const clash = shift('b2', ben.id, '2026-08-17', '12:00', '20:00')
    const ctx = context()
    expect(codes({ ...ctx, assignments: [...ctx.assignments, clash] })).toContain(
      'partner_double_booked',
    )
  })

  it('does not mistake the two traded shifts for a double booking', () => {
    const from = shift('a1', ana.id, '2026-08-17', '08:00', '16:00')
    const to = shift('b1', ben.id, '2026-08-17', '14:00', '22:00')
    expect(codes(context({ from, to, assignments: [from, to] }))).not.toContain(
      'requester_double_booked',
    )
  })

  it('rejects when the requester blocked the target day', () => {
    const ctx = context()
    expect(codes({ ...ctx, availability: [block('av1', ana.id, '2026-08-19')] })).toContain(
      'requester_unavailable',
    )
  })

  it('rejects when the partner blocked the offered day', () => {
    const ctx = context()
    expect(codes({ ...ctx, availability: [block('av1', ben.id, '2026-08-17')] })).toContain(
      'partner_unavailable',
    )
  })

  it('ignores a part-day block that does not clash with the shift', () => {
    const ctx = context()
    const morning = block('av1', ana.id, '2026-08-19', {
      allDay: false,
      start: '06:00',
      end: '08:00',
    })
    expect(codes({ ...ctx, availability: [morning] })).not.toContain('requester_unavailable')
  })

  it('rejects shifts that are not in the future', () => {
    const from = shift('a1', ana.id, TODAY, '08:30', '17:00')
    expect(codes(context({ from, assignments: [from, context().to] }))).toContain(
      'requester_shift_past',
    )
  })

  it('rejects offering someone else’s shift', () => {
    expect(codes(context({ requesterId: ben.id }))).toContain('not_own_shift')
  })
})

describe('evaluateSwap — the cross-week hours case', () => {
  // Equivalence protects coverage and same-week hours; crossing a week boundary is the one
  // way a legal-looking trade can still push someone past their cap.
  const cappedBen = user('usr_ben', 'Ben Hall', { maxWeeklyHours: 25 })

  const anaShift = shift('a1', ana.id, '2026-08-21', '09:00', '17:00') // Fri, week of 17th
  const benShift = shift('b1', cappedBen.id, '2026-08-25', '09:00', '17:00') // Tue, week of 24th

  const bensOtherShifts = [
    shift('b2', cappedBen.id, '2026-08-17', '09:00', '17:00'),
    shift('b3', cappedBen.id, '2026-08-18', '09:00', '17:00'),
    shift('b4', cappedBen.id, '2026-08-19', '10:00', '13:00'),
  ]

  function crossWeek(extra: typeof bensOtherShifts = []) {
    return context({
      users: [ana, cappedBen],
      from: anaShift,
      to: benShift,
      assignments: [anaShift, benShift, ...extra],
    })
  }

  it('allows the trade when both people stay within their cap', () => {
    const result = evaluateSwap(crossWeek())
    expect(result.valid).toBe(true)
    expect(result.hours?.partner).toMatchObject({ current: 0, projected: 8, exceeds: false })
  })

  it('blocks the trade when the partner would exceed their cap', () => {
    // Ben already has 19h in the week of the 17th; taking Ana's 8h Friday makes 27h of 25h.
    const result = evaluateSwap(crossWeek(bensOtherShifts))
    expect(result.valid).toBe(false)
    expect(result.rejections.map((r) => r.code)).toEqual(['partner_hours_cap'])
    expect(result.rejections[0]?.message).toContain('27h')
    expect(result.rejections[0]?.message).toContain('25h')
    expect(result.hours?.partner).toMatchObject({ current: 19, projected: 27, overBy: 2 })
  })

  it('reports hours for both sides of a cross-week trade', () => {
    const result = evaluateSwap(crossWeek(bensOtherShifts))
    expect(result.hours?.requester?.weekKey).toBe('2026-08-24')
    expect(result.hours?.partner?.weekKey).toBe('2026-08-17')
  })
})

describe('findSwapCandidates', () => {
  const cara = user('usr_cara', 'Cara Diaz')
  const from = shift('a1', ana.id, '2026-08-17', '08:30', '17:00')
  const equivalent = shift('b1', ben.id, '2026-08-19', '09:30', '18:00')
  const wrongLength = shift('b2', ben.id, '2026-08-20', '09:00', '20:00')
  const wrongRole = shift('c1', cara.id, '2026-08-21', '08:30', '17:00', { roleId: ROLE_BA.id })
  const alreadyPast = shift('c2', cara.id, '2026-08-12', '08:30', '17:00')

  const candidates = findSwapCandidates({
    weekStartsOn: MONDAY,
    today: TODAY,
    requesterId: ana.id,
    from,
    users: [ana, ben, cara],
    assignments: [from, equivalent, wrongLength, wrongRole, alreadyPast],
    availability: [],
  })

  it('excludes the requester’s own shifts and anything already past', () => {
    const ids = candidates.map((c) => c.assignment.id)
    expect(ids).not.toContain('a1')
    expect(ids).not.toContain('c2')
    expect(ids).toHaveLength(3)
  })

  it('sorts the eligible ones first', () => {
    expect(candidates[0]?.assignment.id).toBe('b1')
    expect(candidates[0]?.evaluation.valid).toBe(true)
  })

  it('keeps rejected shifts with their reason, so nothing disappears unexplained', () => {
    const rejected = candidates.filter((c) => !c.evaluation.valid)
    expect(rejected).toHaveLength(2)
    expect(rejected.flatMap((c) => c.evaluation.rejections.map((r) => r.code))).toEqual(
      expect.arrayContaining(['different_duration', 'different_role']),
    )
  })
})
