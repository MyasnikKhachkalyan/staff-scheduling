import type { BulkAssignmentResult } from '../../../shared/api.ts'
import { addDays, daysBetween, weekDateKeys } from '../../../shared/dates.ts'
import { checkHoursCap } from '../../../shared/hours.ts'
import { createId } from '../../../shared/ids.ts'
import { shiftAssigned, shiftRemoved, shiftUpdated } from '../../../shared/notifications.ts'
import {
  bulkAssignmentInput,
  createAssignmentInput,
  updateAssignmentInput,
} from '../../../shared/schemas.ts'
import { formatHours } from '../../../shared/shifts.ts'
import type { Assignment, Database, ID, Org } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireManager } from '../context.ts'
import { conflict, notFound } from '../errors.ts'
import { notifyIfShort, nowIso, pushNotification, requireAssignment, requireUser } from '../helpers.ts'
import { del, patch, post } from '../router.ts'

interface Candidate {
  date: string
  start: string
  end: string
}

/**
 * The single gate every write to the roster goes through. The hours cap is a hard block by
 * design — a manager who needs someone past their cap has to raise the cap first, so the
 * number on the profile always means something.
 */
function assertAssignable(
  db: Database,
  org: Org,
  userId: ID,
  shift: Candidate,
  excludeAssignmentIds: ID[] = [],
): void {
  const member = requireUser(db, userId)
  if (member.orgId !== org.id) throw notFound('That person is not on this team')
  if (member.status !== 'active') {
    throw conflict('member_inactive', `${member.name} is no longer on the team`)
  }

  const clash = db.assignments.find(
    (assignment) =>
      assignment.orgId === org.id &&
      assignment.userId === userId &&
      assignment.date === shift.date &&
      !excludeAssignmentIds.includes(assignment.id),
  )
  if (clash) {
    throw conflict(
      'already_assigned',
      `${member.name} already works ${clash.start}–${clash.end} that day`,
    )
  }

  const hours = checkHoursCap({
    user: member,
    assignments: db.assignments.filter((assignment) => assignment.orgId === org.id),
    weekStartsOn: org.weekStartsOn,
    shift,
    excludeAssignmentIds,
  })
  if (hours.exceeds) {
    throw conflict(
      'hours_cap_exceeded',
      `${member.name} would reach ${formatHours(hours.projected)} that week, over their ${formatHours(hours.max)} max`,
      hours,
    )
  }
}

export const assignmentRoutes = [
  post('/api/orgs/:orgId/assignments', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(createAssignmentInput, ctx.body)

    return ctx.db.mutate((db) => {
      assertAssignable(db, actor.org, input.userId, input)
      if (!db.roles.some((role) => role.id === input.roleId && role.orgId === actor.org.id)) {
        throw notFound('That role no longer exists')
      }

      const assignment: Assignment = {
        ...input,
        id: createId('asg'),
        orgId: actor.org.id,
        createdByUserId: actor.user.id,
        createdAt: nowIso(),
      }
      db.assignments.push(assignment)

      if (assignment.userId !== actor.user.id) {
        pushNotification(
          db,
          shiftAssigned({ orgId: actor.org.id, userId: assignment.userId }, { shift: assignment }),
        )
      }
      return assignment
    })
  }),

  patch('/api/assignments/:assignmentId', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(updateAssignmentInput, ctx.body)

    return ctx.db.mutate((db) => {
      const assignment = requireAssignment(db, ctx.params.assignmentId!, actor.org.id)
      const previousUserId = assignment.userId
      const previousDate = assignment.date
      const next = { ...assignment, ...input }

      assertAssignable(db, actor.org, next.userId, next, [assignment.id])
      Object.assign(assignment, next)

      if (previousUserId !== assignment.userId) {
        pushNotification(
          db,
          shiftRemoved(
            { orgId: actor.org.id, userId: previousUserId },
            { date: previousDate, start: assignment.start, end: assignment.end },
          ),
        )
        pushNotification(
          db,
          shiftAssigned({ orgId: actor.org.id, userId: assignment.userId }, { shift: assignment }),
        )
      } else if (assignment.userId !== actor.user.id) {
        pushNotification(
          db,
          shiftUpdated({ orgId: actor.org.id, userId: assignment.userId }, { shift: assignment }),
        )
      }

      if (previousDate !== assignment.date) notifyIfShort(db, actor.org.id, previousDate, actor.user.id)
      return assignment
    })
  }),

  del('/api/assignments/:assignmentId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const assignment = requireAssignment(db, ctx.params.assignmentId!, actor.org.id)
      db.assignments = db.assignments.filter((entry) => entry.id !== assignment.id)

      // Any pending swap that hinged on this shift can no longer complete.
      for (const swap of db.swaps) {
        if (swap.status !== 'pending') continue
        if (swap.fromAssignmentId !== assignment.id && swap.toAssignmentId !== assignment.id) continue
        swap.status = 'expired'
        swap.respondedAt = nowIso()
        swap.resolutionNote = 'One of the shifts was removed from the schedule'
      }

      if (assignment.userId !== actor.user.id) {
        pushNotification(
          db,
          shiftRemoved({ orgId: actor.org.id, userId: assignment.userId }, assignment),
        )
      }
      notifyIfShort(db, actor.org.id, assignment.date, actor.user.id)
      return { ok: true }
    })
  }),

  post('/api/orgs/:orgId/assignments/bulk', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(bulkAssignmentInput, ctx.body)

    return ctx.db.mutate((db): BulkAssignmentResult => {
      const orgId = actor.org.id

      if (input.action === 'clear-week') {
        // Treated as an editing action on a week the manager is still building, so it does
        // not fire a removal notification per shift.
        const dates = new Set(weekDateKeys(input.targetWeek))
        const removed = db.assignments.filter(
          (assignment) => assignment.orgId === orgId && dates.has(assignment.date),
        )
        db.assignments = db.assignments.filter((assignment) => !removed.includes(assignment))
        return { created: removed.length, skipped: [] }
      }

      const offset = daysBetween(input.sourceWeek, input.targetWeek)
      const sourceDates = new Set(weekDateKeys(input.sourceWeek))
      const source = db.assignments
        .filter((assignment) => assignment.orgId === orgId && sourceDates.has(assignment.date))
        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))

      const result: BulkAssignmentResult = { created: 0, skipped: [] }

      for (const original of source) {
        const date = addDays(original.date, offset)
        const shift = { date, start: original.start, end: original.end }
        try {
          // Checked one at a time against the growing week, so the cap accounts for shifts
          // copied moments earlier in the same pass.
          assertAssignable(db, actor.org, original.userId, shift)
        } catch (error) {
          result.skipped.push({
            userId: original.userId,
            date,
            reason: error instanceof Error ? error.message : 'Could not be copied',
          })
          continue
        }

        db.assignments.push({
          id: createId('asg'),
          orgId,
          date,
          userId: original.userId,
          roleId: original.roleId,
          start: original.start,
          end: original.end,
          note: original.note,
          createdByUserId: actor.user.id,
          createdAt: nowIso(),
        })
        result.created += 1
      }

      return result
    })
  }),
]
