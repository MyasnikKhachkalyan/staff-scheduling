import { createId } from '../../../shared/ids.ts'
import { DEFAULT_ROLES, DEFAULT_SHIFT_TEMPLATES } from '../../../shared/roles.ts'
import { createOrgInput, updateOrgInput } from '../../../shared/schemas.ts'
import type { Org, Role, ShiftTemplate, StaffingRule, User, Weekday } from '../../../shared/types.ts'
import {
  SESSION_COOKIE,
  actorFrom,
  assertOwnOrg,
  parseBody,
  requireActor,
  requireManager,
  sessionPayload,
} from '../context.ts'
import { badRequest, unauthorized } from '../errors.ts'
import { nowIso, requireOrg } from '../helpers.ts'
import { get, patch, post } from '../router.ts'

export const orgRoutes = [
  post('/api/orgs', async (ctx) => {
    const input = parseBody(createOrgInput, ctx.body)

    return ctx.db.mutate((db) => {
      const email = input.managerEmail.toLowerCase().trim()
      if (db.users.some((user) => user.email.toLowerCase() === email)) {
        throw badRequest('email_taken', 'That email already has an account', {
          managerEmail: 'Already in use',
        })
      }

      const createdAt = nowIso()
      const org: Org = {
        id: createId('org'),
        name: input.name,
        timezone: input.timezone,
        weekStartsOn: input.weekStartsOn as Weekday,
        defaultMaxWeeklyHours: input.defaultMaxWeeklyHours,
        createdAt,
      }
      db.orgs.push(org)

      const roles: Role[] = DEFAULT_ROLES.map((blueprint, order) => ({
        ...blueprint,
        id: createId('role'),
        orgId: org.id,
        order,
      }))
      db.roles.push(...roles)

      db.shiftTemplates.push(
        ...DEFAULT_SHIFT_TEMPLATES.map(
          (template, order): ShiftTemplate => ({
            ...template,
            id: createId('tpl'),
            orgId: org.id,
            order,
          }),
        ),
      )

      // Seven zeroed weekday rules rather than none, so the staffing settings page opens
      // with a row per day to edit instead of an empty state.
      db.staffingRules.push(
        ...Array.from(
          { length: 7 },
          (_, weekday): StaffingRule => ({
            id: createId('rule'),
            orgId: org.id,
            scope: 'weekday',
            weekday: weekday as Weekday,
            minTotal: 0,
            minByRole: {},
          }),
        ),
      )

      const managerRole = roles.find((role) => role.isManagerial) ?? roles[0]!
      const manager: User = {
        id: createId('usr'),
        orgId: org.id,
        name: input.managerName,
        email,
        roleIds: [managerRole.id],
        primaryRoleId: managerRole.id,
        maxWeeklyHours: org.defaultMaxWeeklyHours,
        status: 'active',
        createdAt,
      }
      db.users.push(manager)

      const session = { id: createId('ses'), userId: manager.id, createdAt }
      db.sessions.push(session)
      ctx.setCookie(SESSION_COOKIE, session.id, 60 * 60 * 24 * 30)

      const actor = actorFrom(db, session.id)
      if (!actor) throw unauthorized()
      return sessionPayload(actor)
    })
  }),

  get('/api/orgs/:orgId', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    return actor.org
  }),

  patch('/api/orgs/:orgId', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(updateOrgInput, ctx.body)

    return ctx.db.mutate((db) => {
      const org = requireOrg(db, actor.org.id)
      Object.assign(org, input)
      return org
    })
  }),
]
