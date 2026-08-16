import { todayKey, weekdayOf } from '../../../shared/dates.ts'
import { createId } from '../../../shared/ids.ts'
import { can } from '../../../shared/permissions.ts'
import { availabilityInput } from '../../../shared/schemas.ts'
import type { Availability, Weekday } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor } from '../context.ts'
import { forbidden, notFound } from '../errors.ts'
import { nowIso } from '../helpers.ts'
import { del, get, post } from '../router.ts'

export const availabilityRoutes = [
  get('/api/orgs/:orgId/availability', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const userId = ctx.query.get('userId')

    const db = await ctx.db.read()
    return db.availability
      .filter((entry) => entry.orgId === actor.org.id && (!userId || entry.userId === userId))
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  }),

  post('/api/orgs/:orgId/availability', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(availabilityInput, ctx.body)
    const userId = input.userId ?? actor.user.id

    if (!can({ user: actor.user, roles: actor.roles }, 'availability:edit', { userId })) {
      throw forbidden('You can only change your own availability')
    }

    return ctx.db.mutate((db) => {
      const entry: Availability = {
        id: createId('avl'),
        orgId: actor.org.id,
        userId,
        scope: input.scope,
        date: input.date,
        weekday: input.weekday as Weekday | undefined,
        allDay: input.allDay,
        start: input.start,
        end: input.end,
        reason: input.reason,
        createdAt: nowIso(),
      }
      db.availability.push(entry)

      /*
        Blocking a day you are already rostered on is allowed — people find out about
        clashes after the schedule is built. The existing shifts come back with the
        response so the UI can prompt for a swap or cover request instead of silently
        leaving a contradiction on the board.
      */
      const today = todayKey()
      const conflicts = db.assignments.filter(
        (assignment) =>
          assignment.userId === userId &&
          assignment.date > today &&
          (entry.scope === 'date'
            ? assignment.date === entry.date
            : weekdayOf(assignment.date) === entry.weekday),
      )

      return { entry, conflicts }
    })
  }),

  del('/api/availability/:availabilityId', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const entry = db.availability.find(
        (candidate) =>
          candidate.id === ctx.params.availabilityId && candidate.orgId === actor.org.id,
      )
      if (!entry) throw notFound('That block no longer exists')
      if (!can({ user: actor.user, roles: actor.roles }, 'availability:edit', { userId: entry.userId })) {
        throw forbidden('You can only change your own availability')
      }

      db.availability = db.availability.filter((candidate) => candidate.id !== entry.id)
      return { ok: true }
    })
  }),
]
