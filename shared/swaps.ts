import { findUnavailability } from './availability.ts'
import { addDays } from './dates.ts'
import { checkHoursCap, weekKeyFor, type HoursCapCheck } from './hours.ts'
import { formatHours, formatShiftLength, sameDuration } from './shifts.ts'
import type { Assignment, Availability, DateKey, ID, User, Weekday } from './types.ts'

export type SwapRejectionCode =
  | 'unknown_user'
  | 'same_user'
  | 'not_own_shift'
  | 'requester_shift_past'
  | 'partner_shift_past'
  | 'different_role'
  | 'different_duration'
  | 'requester_double_booked'
  | 'partner_double_booked'
  | 'requester_unavailable'
  | 'partner_unavailable'
  | 'requester_hours_cap'
  | 'partner_hours_cap'

export interface SwapRejection {
  code: SwapRejectionCode
  message: string
}

export interface SwapEvaluation {
  valid: boolean
  rejections: SwapRejection[]
  /** Only populated for cross-week trades — the sole case where a swap moves anyone's hours. */
  hours?: {
    requester?: HoursCapCheck
    partner?: HoursCapCheck
  }
}

export interface SwapContext {
  weekStartsOn: Weekday
  today: DateKey
  requesterId: ID
  /** The requester's own shift. */
  from: Assignment
  /** The shift they want in exchange. */
  to: Assignment
  users: User[]
  assignments: Assignment[]
  availability: Availability[]
}

/**
 * A swap is legal only between *equivalent* shifts: same role, same duration. That
 * equivalence is what removes the manager from the loop — per-day headcount and per-role
 * counts are identical before and after, so a swap can never breach staffing minimums and
 * never needs approving.
 *
 * The one thing equivalence does not protect is weekly hours. Trading across a week
 * boundary moves a shift's hours from one week into another, which can push someone past
 * their cap; those are rejected here rather than escalated.
 */
export function evaluateSwap(ctx: SwapContext): SwapEvaluation {
  const { from, to, users, assignments, availability, weekStartsOn, today } = ctx
  const rejections: SwapRejection[] = []

  const requester = users.find((user) => user.id === from.userId)
  const partner = users.find((user) => user.id === to.userId)
  if (!requester || !partner) {
    return {
      valid: false,
      rejections: [{ code: 'unknown_user', message: 'That shift has no owner' }],
    }
  }

  if (from.userId !== ctx.requesterId) {
    rejections.push({ code: 'not_own_shift', message: 'You can only offer your own shift' })
  }
  if (requester.id === partner.id) {
    rejections.push({ code: 'same_user', message: 'That is already your shift' })
  }
  if (from.date <= today) {
    rejections.push({ code: 'requester_shift_past', message: 'Your shift is not in the future' })
  }
  if (to.date <= today) {
    rejections.push({ code: 'partner_shift_past', message: 'That shift is not in the future' })
  }
  if (from.roleId !== to.roleId) {
    rejections.push({ code: 'different_role', message: 'Different role' })
  }
  if (!sameDuration(from, to)) {
    rejections.push({
      code: 'different_duration',
      message: `Different length — ${formatShiftLength(to)} against your ${formatShiftLength(from)}`,
    })
  }

  // Both shifts are excluded from the clash search: they are the ones changing hands, and
  // a same-day trade (two equal-length shifts with different start times) is legitimate.
  const involved = [from.id, to.id]
  if (
    assignments.some(
      (a) => a.userId === requester.id && a.date === to.date && !involved.includes(a.id),
    )
  ) {
    rejections.push({
      code: 'requester_double_booked',
      message: 'You already work that day',
    })
  }
  if (
    assignments.some(
      (a) => a.userId === partner.id && a.date === from.date && !involved.includes(a.id),
    )
  ) {
    rejections.push({
      code: 'partner_double_booked',
      message: `${firstName(partner)} already works that day`,
    })
  }

  if (findUnavailability(availability, requester.id, to.date, to)) {
    rejections.push({
      code: 'requester_unavailable',
      message: "You've marked that day unavailable",
    })
  }
  if (findUnavailability(availability, partner.id, from.date, from)) {
    rejections.push({
      code: 'partner_unavailable',
      message: `${firstName(partner)} is unavailable that day`,
    })
  }

  let hours: SwapEvaluation['hours']
  if (weekKeyFor(from.date, weekStartsOn) !== weekKeyFor(to.date, weekStartsOn)) {
    const requesterHours = checkHoursCap({
      user: requester,
      assignments,
      weekStartsOn,
      shift: to,
    })
    const partnerHours = checkHoursCap({
      user: partner,
      assignments,
      weekStartsOn,
      shift: from,
    })
    hours = { requester: requesterHours, partner: partnerHours }

    if (requesterHours.exceeds) {
      rejections.push({
        code: 'requester_hours_cap',
        message: `You'd reach ${formatHours(requesterHours.projected)} that week, over your ${formatHours(requesterHours.max)} max`,
      })
    }
    if (partnerHours.exceeds) {
      rejections.push({
        code: 'partner_hours_cap',
        message: `${firstName(partner)} would reach ${formatHours(partnerHours.projected)} that week, over their ${formatHours(partnerHours.max)} max`,
      })
    }
  }

  return { valid: rejections.length === 0, rejections, hours }
}

export interface SwapCandidate {
  assignment: Assignment
  user: User
  evaluation: SwapEvaluation
}

export interface SwapCandidateInput extends Omit<SwapContext, 'to'> {
  /** How far ahead to look for partners. */
  horizonDays?: number
}

/**
 * Every other future assignment, each with its verdict. Callers partition on
 * `evaluation.valid` — the eligible ones are offered, the rest populate the
 * "N shifts hidden · show why" disclosure so a rejection is never unexplained.
 */
export function findSwapCandidates({
  horizonDays = 56,
  ...ctx
}: SwapCandidateInput): SwapCandidate[] {
  const limit = addDays(ctx.today, horizonDays)
  const userById = new Map(ctx.users.map((user) => [user.id, user]))

  return ctx.assignments
    .filter(
      (assignment) =>
        assignment.id !== ctx.from.id &&
        assignment.userId !== ctx.from.userId &&
        assignment.date > ctx.today &&
        assignment.date <= limit,
    )
    .map((assignment) => ({
      assignment,
      user: userById.get(assignment.userId),
      evaluation: evaluateSwap({ ...ctx, to: assignment }),
    }))
    .filter((candidate): candidate is SwapCandidate => candidate.user !== undefined)
    .sort((a, b) => {
      if (a.evaluation.valid !== b.evaluation.valid) return a.evaluation.valid ? -1 : 1
      return a.assignment.date.localeCompare(b.assignment.date)
    })
}

function firstName(user: User): string {
  return user.name.split(' ')[0] ?? user.name
}
