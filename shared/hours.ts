import { startOfWeekKey } from './dates.ts'
import { shiftHours } from './shifts.ts'
import type { Assignment, DateKey, ID, TimeKey, Weekday } from './types.ts'

/**
 * Hours belong to the week containing the shift's *start* date, so an overnight shift
 * counts wholly against the day it began rather than splitting across two weeks.
 */
export function weekKeyFor(date: DateKey, weekStartsOn: Weekday): DateKey {
  return startOfWeekKey(date, weekStartsOn)
}

export function hoursForWeek(
  assignments: Assignment[],
  userId: ID,
  weekKey: DateKey,
  weekStartsOn: Weekday,
): number {
  return assignments.reduce((total, assignment) => {
    if (assignment.userId !== userId) return total
    if (weekKeyFor(assignment.date, weekStartsOn) !== weekKey) return total
    return total + shiftHours(assignment)
  }, 0)
}

export function weeklyHoursByUser(
  assignments: Assignment[],
  weekKey: DateKey,
  weekStartsOn: Weekday,
): Record<ID, number> {
  const totals: Record<ID, number> = {}
  for (const assignment of assignments) {
    if (weekKeyFor(assignment.date, weekStartsOn) !== weekKey) continue
    totals[assignment.userId] = (totals[assignment.userId] ?? 0) + shiftHours(assignment)
  }
  return totals
}

export interface HoursCapCheck {
  weekKey: DateKey
  current: number
  projected: number
  max: number
  exceeds: boolean
  overBy: number
}

export interface HoursCapInput {
  user: { id: ID; maxWeeklyHours: number }
  assignments: Assignment[]
  weekStartsOn: Weekday
  shift: { date: DateKey; start: TimeKey; end: TimeKey }
  /** Set when moving or editing an existing assignment, so it isn't counted twice. */
  excludeAssignmentIds?: ID[]
}

export function checkHoursCap({
  user,
  assignments,
  weekStartsOn,
  shift,
  excludeAssignmentIds = [],
}: HoursCapInput): HoursCapCheck {
  const weekKey = weekKeyFor(shift.date, weekStartsOn)
  const considered = assignments.filter((a) => !excludeAssignmentIds.includes(a.id))
  const current = hoursForWeek(considered, user.id, weekKey, weekStartsOn)
  const projected = round(current + shiftHours(shift))
  const max = user.maxWeeklyHours

  return {
    weekKey,
    current: round(current),
    projected,
    max,
    exceeds: projected > max,
    overBy: round(Math.max(0, projected - max)),
  }
}

/** Quarter-hour shifts produce values like 8.499999; round before comparing to a cap. */
function round(hours: number): number {
  return Math.round(hours * 100) / 100
}
