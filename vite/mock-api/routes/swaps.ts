import type { SwapCandidatesPayload } from '../../../shared/api.ts'
import { todayKey } from '../../../shared/dates.ts'
import { createId } from '../../../shared/ids.ts'
import {
  swapAccepted,
  swapCancelled,
  swapDeclined,
  swapExpired,
  swapRequested,
} from '../../../shared/notifications.ts'
import { createSwapInput } from '../../../shared/schemas.ts'
import { evaluateSwap, findSwapCandidates, type SwapContext } from '../../../shared/swaps.ts'
import type { Database, SwapRequest } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor, requireQuery, type Actor } from '../context.ts'
import { conflict, forbidden, notFound, unprocessable } from '../errors.ts'
import { nowIso, orgMembers, pushNotification, requireAssignment } from '../helpers.ts'
import { get, post } from '../router.ts'

function swapContext(db: Database, actor: Actor, requesterId: string): Omit<SwapContext, 'from' | 'to'> {
  return {
    weekStartsOn: actor.org.weekStartsOn,
    today: todayKey(),
    requesterId,
    users: orgMembers(db, actor.org.id),
    assignments: db.assignments.filter((assignment) => assignment.orgId === actor.org.id),
    availability: db.availability.filter((entry) => entry.orgId === actor.org.id),
  }
}

function requirePending(db: Database, swapId: string, orgId: string): SwapRequest {
  const swap = db.swaps.find((entry) => entry.id === swapId && entry.orgId === orgId)
  if (!swap) throw notFound('That swap request no longer exists')
  if (swap.status !== 'pending') {
    throw conflict('swap_settled', `That request was already ${swap.status}`)
  }
  return swap
}

export const swapRoutes = [
  get('/api/orgs/:orgId/swaps', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()

    // Managers see every trade in the venue; everyone else sees the ones they are party to.
    return db.swaps
      .filter((swap) => swap.orgId === actor.org.id)
      .filter(
        (swap) =>
          actor.isManager || swap.fromUserId === actor.user.id || swap.toUserId === actor.user.id,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }),

  get('/api/orgs/:orgId/swaps/candidates', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const assignmentId = requireQuery(ctx, 'assignmentId')

    const db = await ctx.db.read()
    const from = requireAssignment(db, assignmentId, actor.org.id)
    if (from.userId !== actor.user.id && !actor.isManager) {
      throw forbidden('You can only offer your own shift')
    }

    const payload: SwapCandidatesPayload = {
      assignmentId,
      candidates: findSwapCandidates({
        ...swapContext(db, actor, from.userId),
        from,
      }).map((candidate) => ({
        assignment: candidate.assignment,
        userId: candidate.user.id,
        valid: candidate.evaluation.valid,
        rejections: candidate.evaluation.rejections,
      })),
    }
    return payload
  }),

  post('/api/orgs/:orgId/swaps', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(createSwapInput, ctx.body)

    return ctx.db.mutate((db) => {
      const from = requireAssignment(db, input.fromAssignmentId, actor.org.id)
      const to = requireAssignment(db, input.toAssignmentId, actor.org.id)
      if (from.userId !== actor.user.id) throw forbidden('You can only offer your own shift')

      const existing = db.swaps.find(
        (swap) =>
          swap.status === 'pending' &&
          (swap.fromAssignmentId === from.id || swap.toAssignmentId === from.id),
      )
      if (existing) {
        throw conflict('swap_pending', 'There is already a pending swap for that shift')
      }

      const evaluation = evaluateSwap({ ...swapContext(db, actor, actor.user.id), from, to })
      if (!evaluation.valid) {
        throw unprocessable('swap_not_equivalent', evaluation.rejections[0]!.message, evaluation)
      }

      const swap: SwapRequest = {
        id: createId('swp'),
        orgId: actor.org.id,
        fromUserId: from.userId,
        fromAssignmentId: from.id,
        toUserId: to.userId,
        toAssignmentId: to.id,
        message: input.message,
        status: 'pending',
        createdAt: nowIso(),
      }
      db.swaps.push(swap)

      pushNotification(
        db,
        swapRequested(
          { orgId: actor.org.id, userId: to.userId },
          { swapId: swap.id, requesterName: actor.user.name, offered: from, wanted: to },
        ),
      )
      return swap
    })
  }),

  post('/api/swaps/:swapId/accept', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const swap = requirePending(db, ctx.params.swapId!, actor.org.id)
      if (swap.toUserId !== actor.user.id) {
        throw forbidden('Only the person asked can accept this swap')
      }

      const from = requireAssignment(db, swap.fromAssignmentId, actor.org.id)
      const to = requireAssignment(db, swap.toAssignmentId, actor.org.id)

      /*
        Re-checked at accept time, not just when the request was made: the manager may have
        moved, retimed or reassigned either shift while this sat in the inbox.
      */
      const evaluation = evaluateSwap({
        ...swapContext(db, actor, swap.fromUserId),
        from,
        to,
      })
      if (!evaluation.valid) {
        const reason = evaluation.rejections[0]!.message
        swap.status = 'expired'
        swap.respondedAt = nowIso()
        swap.resolutionNote = reason
        for (const userId of [swap.fromUserId, swap.toUserId]) {
          pushNotification(
            db,
            swapExpired({ orgId: actor.org.id, userId }, { swapId: swap.id, reason }),
          )
        }
        throw conflict('swap_no_longer_valid', `This swap is no longer possible — ${reason}`, evaluation)
      }

      // The trade itself: the two shifts change hands. Roles and times stay put, which is
      // exactly why coverage is untouched.
      const fromOwner = from.userId
      from.userId = to.userId
      to.userId = fromOwner

      swap.status = 'accepted'
      swap.respondedAt = nowIso()

      pushNotification(
        db,
        swapAccepted(
          { orgId: actor.org.id, userId: swap.fromUserId },
          {
            swapId: swap.id,
            partnerName: actor.user.name,
            nowWorking: to,
            noLongerWorking: from,
          },
        ),
      )
      return swap
    })
  }),

  post('/api/swaps/:swapId/decline', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const swap = requirePending(db, ctx.params.swapId!, actor.org.id)
      if (swap.toUserId !== actor.user.id) {
        throw forbidden('Only the person asked can decline this swap')
      }

      swap.status = 'declined'
      swap.respondedAt = nowIso()

      const wanted = db.assignments.find((entry) => entry.id === swap.toAssignmentId)
      if (wanted) {
        pushNotification(
          db,
          swapDeclined(
            { orgId: actor.org.id, userId: swap.fromUserId },
            { swapId: swap.id, partnerName: actor.user.name, wanted },
          ),
        )
      }
      return swap
    })
  }),

  post('/api/swaps/:swapId/cancel', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const swap = requirePending(db, ctx.params.swapId!, actor.org.id)
      if (swap.fromUserId !== actor.user.id) {
        throw forbidden('Only the person who asked can withdraw this swap')
      }

      swap.status = 'cancelled'
      swap.respondedAt = nowIso()
      pushNotification(
        db,
        swapCancelled(
          { orgId: actor.org.id, userId: swap.toUserId },
          { swapId: swap.id, requesterName: actor.user.name },
        ),
      )
      return swap
    })
  }),
]
