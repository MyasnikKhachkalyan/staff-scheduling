import { todayKey } from '../../../shared/dates.ts'
import { swapExpired } from '../../../shared/notifications.ts'
import { updateMemberInput } from '../../../shared/schemas.ts'
import type { Database, ID, User } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor, requireManager } from '../context.ts'
import { conflict, notFound } from '../errors.ts'
import { notifyIfShort, nowIso, orgMembers, pushNotification, requireUser } from '../helpers.ts'
import { del, get, patch } from '../router.ts'

/**
 * A venue must always have at least one active manager, or nobody can change roles back.
 * Checked against the post-change state rather than the current one.
 */
function assertManagerRemains(db: Database, orgId: ID, projected: User): void {
  const managerial = new Set(
    db.roles.filter((role) => role.orgId === orgId && role.isManagerial).map((role) => role.id),
  )
  const stillManaged = db.users.some((user) => {
    const candidate = user.id === projected.id ? projected : user
    return (
      candidate.orgId === orgId &&
      candidate.status === 'active' &&
      candidate.roleIds.some((roleId) => managerial.has(roleId))
    )
  })
  if (!stillManaged) {
    throw conflict('last_manager', 'The venue needs at least one active manager')
  }
}

export const memberRoutes = [
  get('/api/orgs/:orgId/members', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return orgMembers(db, actor.org.id)
  }),

  patch('/api/members/:userId', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(updateMemberInput, ctx.body)

    return ctx.db.mutate((db) => {
      const member = requireUser(db, ctx.params.userId!)
      if (member.orgId !== actor.org.id) throw notFound('That person is not on this team')

      const roleIds = input.roleIds ?? member.roleIds
      const orgRoleIds = new Set(
        db.roles.filter((role) => role.orgId === actor.org.id).map((role) => role.id),
      )
      if (roleIds.some((roleId) => !orgRoleIds.has(roleId))) {
        throw notFound('One of those roles no longer exists')
      }

      const primaryRoleId = input.primaryRoleId ?? member.primaryRoleId
      const projected: User = {
        ...member,
        ...input,
        roleIds,
        primaryRoleId: roleIds.includes(primaryRoleId) ? primaryRoleId : roleIds[0]!,
      }
      assertManagerRemains(db, actor.org.id, projected)

      Object.assign(member, projected)
      return member
    })
  }),

  del('/api/members/:userId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const member = requireUser(db, ctx.params.userId!)
      if (member.orgId !== actor.org.id) throw notFound('That person is not on this team')
      assertManagerRemains(db, actor.org.id, { ...member, status: 'inactive' })

      member.status = 'inactive'

      // Their future shifts are freed rather than left assigned to someone who has gone,
      // and every affected day is re-checked so the manager sees the holes immediately.
      const today = todayKey()
      const released = db.assignments.filter(
        (assignment) => assignment.userId === member.id && assignment.date > today,
      )
      db.assignments = db.assignments.filter((assignment) => !released.includes(assignment))

      for (const swap of db.swaps) {
        if (swap.status !== 'pending') continue
        if (swap.fromUserId !== member.id && swap.toUserId !== member.id) continue
        swap.status = 'expired'
        swap.respondedAt = nowIso()
        swap.resolutionNote = `${member.name} has left the team`
        const other = swap.fromUserId === member.id ? swap.toUserId : swap.fromUserId
        pushNotification(
          db,
          swapExpired(
            { orgId: actor.org.id, userId: other },
            { swapId: swap.id, reason: `${member.name} has left the team` },
          ),
        )
      }

      for (const request of db.coverRequests) {
        if (request.status === 'open' && request.requestedByUserId === member.id) {
          request.status = 'cancelled'
          request.resolvedAt = nowIso()
        }
      }

      for (const date of new Set(released.map((assignment) => assignment.date))) {
        notifyIfShort(db, actor.org.id, date, actor.user.id)
      }

      return { member, releasedShifts: released.length }
    })
  }),

  get('/api/members/:userId', async (ctx) => {
    const actor = await requireActor(ctx)
    const db = await ctx.db.read()
    const member = requireUser(db, ctx.params.userId!)
    if (member.orgId !== actor.org.id) throw notFound('That person is not on this team')

    return {
      member,
      assignments: db.assignments.filter((assignment) => assignment.userId === member.id),
      availability: db.availability.filter((entry) => entry.userId === member.id),
    }
  }),
]
