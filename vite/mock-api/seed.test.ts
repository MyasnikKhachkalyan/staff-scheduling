import { describe, expect, it } from 'vitest'
import { computeCoverage } from '../../shared/coverage.ts'
import { addDays, startOfWeekKey, weekDateKeys } from '../../shared/dates.ts'
import { hoursForWeek } from '../../shared/hours.ts'
import { evaluateSwap } from '../../shared/swaps.ts'
import type { Database } from '../../shared/types.ts'
import { buildSeed } from './seed.ts'

/*
  The seed is the demo. These guard the invariants it is supposed to demonstrate — every
  cap respected, one person exactly at theirs, exactly one understaffed day, and both
  seeded requests genuinely actionable — so a later edit to the roster can't quietly
  break the first-run experience.
*/

const TODAY = '2026-08-13'
const MONDAY = 1
const db: Database = buildSeed(TODAY)

const thisWeek = startOfWeekKey(TODAY, MONDAY)
const lastWeek = addDays(thisWeek, -7)
const nextWeek = addDays(thisWeek, 7)

describe('seeded hour caps', () => {
  it('never schedules anyone past their own cap', () => {
    const breaches = db.users.flatMap((user) =>
      [lastWeek, thisWeek, nextWeek]
        .map((weekKey) => ({
          who: user.name,
          weekKey,
          hours: hoursForWeek(db.assignments, user.id, weekKey, MONDAY),
          max: user.maxWeeklyHours,
        }))
        .filter((row) => row.hours > row.max),
    )
    expect(breaches).toEqual([])
  })

  it('puts Ben exactly on his cap, so the assign picker has someone to refuse', () => {
    const ben = db.users.find((user) => user.email.startsWith('ben'))!
    expect(ben.maxWeeklyHours).toBe(25)
    expect(hoursForWeek(db.assignments, ben.id, thisWeek, MONDAY)).toBe(25)
    expect(hoursForWeek(db.assignments, ben.id, nextWeek, MONDAY)).toBe(25)
  })

  it('never double-books anyone on a single day', () => {
    const seen = new Set<string>()
    const duplicates = db.assignments.filter((assignment) => {
      const key = `${assignment.userId}@${assignment.date}`
      if (seen.has(key)) return true
      seen.add(key)
      return false
    })
    expect(duplicates).toEqual([])
  })

  it('only ever schedules people in a role they hold', () => {
    const byId = new Map(db.users.map((user) => [user.id, user]))
    const mismatched = db.assignments.filter(
      (assignment) => !byId.get(assignment.userId)?.roleIds.includes(assignment.roleId),
    )
    expect(mismatched).toEqual([])
  })
})

describe('seeded coverage', () => {
  const coverage = weekDateKeys(thisWeek).map((date) =>
    computeCoverage(date, db.assignments, db.staffingRules, db.roles),
  )

  it('leaves exactly one day short, and it is the Friday', () => {
    const short = coverage.filter((day) => day.status === 'short')
    expect(short).toHaveLength(1)
    expect(short[0]?.date).toBe(addDays(thisWeek, 4))
  })

  it('is short on the role while the headcount is met, which is the interesting case', () => {
    const friday = coverage.find((day) => day.date === addDays(thisWeek, 4))!
    expect(friday.shortTotal).toBe(0)
    expect(friday.total).toBe(friday.minTotal)
    expect(friday.byRole.filter((role) => role.short > 0)).toMatchObject([
      { roleId: 'role_tech', have: 1, min: 2, short: 1 },
    ])
  })

  it('covers next week fully, so the swap and cover flows start from a clean board', () => {
    const short = weekDateKeys(nextWeek)
      .map((date) => computeCoverage(date, db.assignments, db.staffingRules, db.roles))
      .filter((day) => day.status === 'short')
    expect(short).toEqual([])
  })
})

describe('seeded requests', () => {
  it('offers a swap that actually evaluates as legal', () => {
    const swap = db.swaps[0]!
    const from = db.assignments.find((a) => a.id === swap.fromAssignmentId)!
    const to = db.assignments.find((a) => a.id === swap.toAssignmentId)!

    const result = evaluateSwap({
      weekStartsOn: MONDAY,
      today: TODAY,
      requesterId: swap.fromUserId,
      from,
      to,
      users: db.users,
      assignments: db.assignments,
      availability: db.availability,
    })

    expect(result.rejections).toEqual([])
    expect(result.valid).toBe(true)
  })

  it('points the cover request at a real future shift owned by the requester', () => {
    const cover = db.coverRequests[0]!
    const assignment = db.assignments.find((a) => a.id === cover.assignmentId)!
    expect(assignment.userId).toBe(cover.requestedByUserId)
    expect(assignment.date > TODAY).toBe(true)
  })

  it('never blocks out a day someone is already scheduled to work', () => {
    const conflicts = db.availability.flatMap((entry) =>
      db.assignments.filter(
        (assignment) =>
          assignment.userId === entry.userId &&
          entry.allDay &&
          (entry.scope === 'date'
            ? assignment.date === entry.date
            : new Date(`${assignment.date}T00:00:00`).getDay() === entry.weekday),
      ),
    )
    expect(conflicts).toEqual([])
  })

  it('leaves the most recent closing list part-done', () => {
    const yesterday = addDays(TODAY, -1)
    const closing = db.checklists.find((c) => c.date === yesterday && c.slot === 'closing')!
    expect(closing.items.filter((item) => item.status === 'todo')).toHaveLength(1)
    expect(closing.items.some((item) => item.note)).toBe(true)
  })
})
