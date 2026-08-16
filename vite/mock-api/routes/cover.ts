import { todayKey } from '../../../shared/dates.ts'
import { checkHoursCap } from '../../../shared/hours.ts'
import { createId } from '../../../shared/ids.ts'
import {
  coverDeclined,
  coverReassigned,
  coverReleased,
  coverRequested,
  shiftAssigned,
} from '../../../shared/notifications.ts'
import { createCoverInput, reassignCoverInput, resolveCoverInput } from '../../../shared/schemas.ts'
import { formatHours } from '../../../shared/shifts.ts'
import type { CoverRequest, Database } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor, requireManager } from '../context.ts'
import { conflict, forbidden, notFound } from '../errors.ts'
import {
  notifyIfShort,
  notifyManagers,
  nowIso,
  pushNotification,
  requireAssignment,
  requireUser,
} from '../helpers.ts'
import { get, post } from '../router.ts'

function requireOpen(db: Database, coverId: string, orgId: string): CoverRequest {
  const request = db.coverRequests.find((entry) => entry.id === coverId && entry.orgId === orgId)
  if (!request) throw notFound('That cover request no longer exists')
  if (request.status !== 'open') {
    throw conflict('cover_settled', `That request was already ${request.status}`)
  }
  return request
}

export const coverRoutes = [
  get('/api/orgs/:orgId/cover-requests', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()

    return db.coverRequests
      .filter((request) => request.orgId === actor.org.id)
      .filter((request) => actor.isManager || request.requestedByUserId === actor.user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }),

  /** The fallback when no legal swap exists — this is the only route back to a manager. */
  post('/api/orgs/:orgId/cover-requests', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(createCoverInput, ctx.body)

    return ctx.db.mutate((db) => {
      const assignment = requireAssignment(db, input.assignmentId, actor.org.id)
      if (assignment.userId !== actor.user.id) {
        throw forbidden('You can only ask for cover on your own shift')
      }
      if (assignment.date <= todayKey()) {
        throw conflict('shift_past', 'That shift is not in the future')
      }
      if (
        db.coverRequests.some(
          (request) => request.status === 'open' && request.assignmentId === assignment.id,
        )
      ) {
        throw conflict('cover_pending', 'You have already asked for cover on that shift')
      }

      const request: CoverRequest = {
        id: createId('cvr'),
        orgId: actor.org.id,
        assignmentId: assignment.id,
        requestedByUserId: actor.user.id,
        reason: input.reason,
        status: 'open',
        createdAt: nowIso(),
      }
      db.coverRequests.push(request)

      notifyManagers(db, actor.org.id, (userId) =>
        coverRequested(
          { orgId: actor.org.id, userId },
          {
            coverId: request.id,
            requesterName: actor.user.name,
            shift: assignment,
            reason: request.reason,
          },
        ),
      )
      return request
    })
  }),

  post('/api/cover-requests/:coverId/reassign', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(reassignCoverInput, ctx.body)

    return ctx.db.mutate((db) => {
      const request = requireOpen(db, ctx.params.coverId!, actor.org.id)
      const assignment = requireAssignment(db, request.assignmentId, actor.org.id)
      const target = requireUser(db, input.toUserId)

      if (target.orgId !== actor.org.id || target.status !== 'active') {
        throw notFound('That person is not on this team')
      }
      if (target.id === request.requestedByUserId) {
        throw conflict('same_person', 'That is the person who asked for cover')
      }
      if (
        db.assignments.some(
          (entry) =>
            entry.userId === target.id &&
            entry.date === assignment.date &&
            entry.id !== assignment.id,
        )
      ) {
        throw conflict('already_assigned', `${target.name} already works that day`)
      }

      // Cover goes through the same hours gate as any other assignment — there is no
      // back door around the cap.
      const hours = checkHoursCap({
        user: target,
        assignments: db.assignments.filter((entry) => entry.orgId === actor.org.id),
        weekStartsOn: actor.org.weekStartsOn,
        shift: assignment,
        excludeAssignmentIds: [assignment.id],
      })
      if (hours.exceeds) {
        throw conflict(
          'hours_cap_exceeded',
          `${target.name} would reach ${formatHours(hours.projected)} that week, over their ${formatHours(hours.max)} max`,
          hours,
        )
      }

      assignment.userId = target.id
      request.status = 'reassigned'
      request.resolvedByUserId = actor.user.id
      request.resolvedAt = nowIso()
      request.reassignedToUserId = target.id
      request.managerNote = input.note

      pushNotification(
        db,
        coverReassigned(
          { orgId: actor.org.id, userId: request.requestedByUserId },
          { coverId: request.id, shift: assignment, coveredByName: target.name },
        ),
      )
      pushNotification(
        db,
        shiftAssigned({ orgId: actor.org.id, userId: target.id }, { shift: assignment }),
      )
      return request
    })
  }),

  /** Leaves the slot unfilled — honest about the hole rather than pretending it is solved. */
  post('/api/cover-requests/:coverId/release', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(resolveCoverInput, ctx.body)

    return ctx.db.mutate((db) => {
      const request = requireOpen(db, ctx.params.coverId!, actor.org.id)
      const assignment = requireAssignment(db, request.assignmentId, actor.org.id)
      const snapshot = { date: assignment.date, start: assignment.start, end: assignment.end }

      db.assignments = db.assignments.filter((entry) => entry.id !== assignment.id)
      request.status = 'released'
      request.resolvedByUserId = actor.user.id
      request.resolvedAt = nowIso()
      request.managerNote = input.note

      pushNotification(
        db,
        coverReleased(
          { orgId: actor.org.id, userId: request.requestedByUserId },
          { coverId: request.id, shift: snapshot },
        ),
      )
      notifyIfShort(db, actor.org.id, snapshot.date, actor.user.id)
      return request
    })
  }),

  post('/api/cover-requests/:coverId/decline', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(resolveCoverInput, ctx.body)

    return ctx.db.mutate((db) => {
      const request = requireOpen(db, ctx.params.coverId!, actor.org.id)
      const assignment = requireAssignment(db, request.assignmentId, actor.org.id)

      request.status = 'declined'
      request.resolvedByUserId = actor.user.id
      request.resolvedAt = nowIso()
      request.managerNote = input.note

      pushNotification(
        db,
        coverDeclined(
          { orgId: actor.org.id, userId: request.requestedByUserId },
          { coverId: request.id, shift: assignment, note: input.note },
        ),
      )
      return request
    })
  }),

  post('/api/cover-requests/:coverId/cancel', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const request = requireOpen(db, ctx.params.coverId!, actor.org.id)
      if (request.requestedByUserId !== actor.user.id) {
        throw forbidden('Only the person who asked can withdraw this')
      }

      request.status = 'cancelled'
      request.resolvedAt = nowIso()
      return request
    })
  }),
]
