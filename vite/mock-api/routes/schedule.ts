import type { AssignableMember, SchedulePayload } from '../../../shared/api.ts'
import { findUnavailability } from '../../../shared/availability.ts'
import { computeCoverageRange } from '../../../shared/coverage.ts'
import { dateKeysBetween, formatDateKeyShort } from '../../../shared/dates.ts'
import { checkHoursCap, weekKeyFor, weeklyHoursByUser } from '../../../shared/hours.ts'
import { formatHours } from '../../../shared/shifts.ts'
import type { DateKey, ID } from '../../../shared/types.ts'
import { assertOwnOrg, requireActor, requireQuery } from '../context.ts'
import { badRequest } from '../errors.ts'
import { orgMembers, orgRoles } from '../helpers.ts'
import { get } from '../router.ts'

const MAX_RANGE_DAYS = 120

function assertRange(from: DateKey, to: DateKey): void {
  if (from > to) throw badRequest('bad_range', 'The start date must come before the end date')
  const days = dateKeysBetween(from, to).length
  if (days > MAX_RANGE_DAYS) {
    throw badRequest('range_too_long', `Ask for at most ${MAX_RANGE_DAYS} days at a time`)
  }
}

export const scheduleRoutes = [
  /** One payload for the whole grid: the week view needs all of this to render a single cell. */
  get('/api/orgs/:orgId/schedule', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const from = requireQuery(ctx, 'from')
    const to = requireQuery(ctx, 'to')
    assertRange(from, to)

    const db = await ctx.db.read()
    const orgId = actor.org.id
    const dates = dateKeysBetween(from, to)
    const dateSet = new Set(dates)

    const allAssignments = db.assignments.filter((assignment) => assignment.orgId === orgId)
    const assignments = allAssignments.filter((assignment) => dateSet.has(assignment.date))
    const roles = orgRoles(db, orgId)
    const rules = db.staffingRules.filter((rule) => rule.orgId === orgId)

    // Hours are counted against every assignment in the week, not only the days on screen,
    // or a partial range would understate someone's total.
    const weeklyHours: Record<DateKey, Record<ID, number>> = {}
    for (const weekKey of new Set(dates.map((date) => weekKeyFor(date, actor.org.weekStartsOn)))) {
      weeklyHours[weekKey] = weeklyHoursByUser(allAssignments, weekKey, actor.org.weekStartsOn)
    }

    const payload: SchedulePayload = {
      from,
      to,
      assignments,
      coverage: computeCoverageRange(dates, assignments, rules, roles),
      weeklyHours,
      availability: db.availability.filter((entry) => entry.orgId === orgId),
      swaps: db.swaps.filter((swap) => swap.orgId === orgId && swap.status === 'pending'),
      coverRequests: db.coverRequests.filter(
        (request) => request.orgId === orgId && request.status === 'open',
      ),
      members: orgMembers(db, orgId),
      roles,
      shiftTemplates: db.shiftTemplates
        .filter((template) => template.orgId === orgId)
        .sort((a, b) => a.order - b.order),
      staffingRules: rules,
    }
    return payload
  }),

  /**
   * Powers the assign picker. Everyone is returned, with the reason they can't be picked,
   * so the manager sees "Ben — 25h of 25h" rather than an unexplained absence.
   */
  get('/api/orgs/:orgId/assignable', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const date = requireQuery(ctx, 'date')
    const start = requireQuery(ctx, 'start')
    const end = requireQuery(ctx, 'end')
    const roleId = ctx.query.get('roleId') ?? undefined
    const excludeAssignmentId = ctx.query.get('excludeAssignmentId') ?? undefined

    const db = await ctx.db.read()
    const orgId = actor.org.id
    const assignments = db.assignments.filter((assignment) => assignment.orgId === orgId)
    const shift = { date, start, end }
    const excludeAssignmentIds = excludeAssignmentId ? [excludeAssignmentId] : []

    return orgMembers(db, orgId).map((member): AssignableMember => {
      const hours = checkHoursCap({
        user: member,
        assignments,
        weekStartsOn: actor.org.weekStartsOn,
        shift,
        excludeAssignmentIds,
      })

      const clash = assignments.find(
        (assignment) =>
          assignment.userId === member.id &&
          assignment.date === date &&
          !excludeAssignmentIds.includes(assignment.id),
      )

      const warnings: AssignableMember['warnings'] = []
      const block = findUnavailability(db.availability, member.id, date, shift)
      if (block) {
        warnings.push({
          code: 'unavailable',
          message: block.reason
            ? `Marked unavailable — ${block.reason}`
            : `Marked unavailable on ${formatDateKeyShort(date)}`,
        })
      }
      if (roleId && !member.roleIds.includes(roleId)) {
        warnings.push({ code: 'missing_role', message: 'Does not hold this role' })
      }

      let blocked: AssignableMember['blocked']
      if (member.status !== 'active') {
        blocked = { reason: 'inactive', message: 'No longer on the team' }
      } else if (clash) {
        blocked = {
          reason: 'already_assigned',
          message: `Already on ${clash.start}–${clash.end} that day`,
        }
      } else if (hours.exceeds) {
        blocked = {
          reason: 'hours_cap',
          message: `Would reach ${formatHours(hours.projected)} of their ${formatHours(hours.max)} max`,
        }
      }

      return { userId: member.id, hours, blocked, warnings }
    })
  }),
]
