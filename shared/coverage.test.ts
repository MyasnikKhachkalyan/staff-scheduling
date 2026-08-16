import { describe, expect, it } from 'vitest'
import { computeCoverage, describeShortfall, resolveStaffingRule } from './coverage.ts'
import { ROLES, ROLE_BA, ROLE_TECH, dateRule, shift, weekdayRule } from './test-fixtures.ts'

const MONDAY_RULE = weekdayRule(1, 3, { [ROLE_TECH.id]: 2, [ROLE_BA.id]: 1 })
const THURSDAY_RULE = weekdayRule(4, 2, { [ROLE_TECH.id]: 1 })

describe('resolveStaffingRule', () => {
  const rules = [MONDAY_RULE, THURSDAY_RULE, dateRule('2026-08-17', 6, { [ROLE_TECH.id]: 3 })]

  it('falls back to the weekday default', () => {
    const rule = resolveStaffingRule(rules, '2026-08-13')
    expect(rule).toMatchObject({ minTotal: 2, source: 'weekday' })
  })

  it('lets a date override replace the weekday default outright', () => {
    const rule = resolveStaffingRule(rules, '2026-08-17')
    expect(rule).toMatchObject({ minTotal: 6, source: 'date' })
    expect(rule.minByRole[ROLE_BA.id]).toBeUndefined()
  })

  it('requires nothing when no rule matches', () => {
    expect(resolveStaffingRule(rules, '2026-08-15')).toMatchObject({ minTotal: 0, source: 'none' })
  })
})

describe('computeCoverage', () => {
  it('reads ok when every minimum is met', () => {
    const coverage = computeCoverage(
      '2026-08-17',
      [
        shift('a', 'usr_ana', '2026-08-17'),
        shift('b', 'usr_ben', '2026-08-17'),
        shift('c', 'usr_cara', '2026-08-17', '10:00', '18:00', { roleId: ROLE_BA.id }),
      ],
      [MONDAY_RULE],
      ROLES,
    )
    expect(coverage.status).toBe('ok')
    expect(coverage.total).toBe(3)
    expect(coverage.shortTotal).toBe(0)
  })

  it('flags a headcount shortfall', () => {
    const coverage = computeCoverage(
      '2026-08-17',
      [shift('a', 'usr_ana', '2026-08-17')],
      [MONDAY_RULE],
      ROLES,
    )
    expect(coverage.status).toBe('short')
    expect(coverage.shortTotal).toBe(2)
  })

  it('flags a role shortfall even when the headcount is met', () => {
    const coverage = computeCoverage(
      '2026-08-17',
      [
        shift('a', 'usr_ana', '2026-08-17'),
        shift('b', 'usr_ben', '2026-08-17', '10:00', '18:00', { roleId: ROLE_BA.id }),
        shift('c', 'usr_cara', '2026-08-17', '12:00', '20:00', { roleId: ROLE_BA.id }),
      ],
      [MONDAY_RULE],
      ROLES,
    )
    expect(coverage.total).toBe(3)
    expect(coverage.shortTotal).toBe(0)
    expect(coverage.status).toBe('short')
    expect(coverage.byRole.find((r) => r.roleId === ROLE_TECH.id)).toMatchObject({
      have: 1,
      min: 2,
      short: 1,
    })
  })

  it('counts the role slot, not the person', () => {
    // Ana holds Tech Support but is scheduled in the BA slot that day; she must count as BA.
    const coverage = computeCoverage(
      '2026-08-13',
      [shift('a', 'usr_ana', '2026-08-13', '08:30', '17:00', { roleId: ROLE_BA.id })],
      [THURSDAY_RULE],
      ROLES,
    )
    expect(coverage.byRole.find((r) => r.roleId === ROLE_TECH.id)).toMatchObject({ have: 0, short: 1 })
    expect(coverage.byRole.find((r) => r.roleId === ROLE_BA.id)).toMatchObject({ have: 1, min: 0 })
  })

  it('ignores assignments on other dates', () => {
    const coverage = computeCoverage(
      '2026-08-17',
      [shift('a', 'usr_ana', '2026-08-18'), shift('b', 'usr_ben', '2026-08-16')],
      [MONDAY_RULE],
      ROLES,
    )
    expect(coverage.total).toBe(0)
  })

  it('is ok on a day with no rule and nobody on', () => {
    expect(computeCoverage('2026-08-15', [], [MONDAY_RULE], ROLES).status).toBe('ok')
  })

  it('describes what is missing', () => {
    const coverage = computeCoverage(
      '2026-08-17',
      [shift('a', 'usr_ana', '2026-08-17')],
      [MONDAY_RULE],
      ROLES,
    )
    expect(describeShortfall(coverage, ROLES)).toEqual([
      '2 short of 3 total',
      '1 short of 2 Tech Support',
      '1 short of 1 BA',
    ])
  })
})
