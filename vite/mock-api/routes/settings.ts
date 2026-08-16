import { createId } from '../../../shared/ids.ts'
import {
  createRoleInput,
  shiftTemplateInput,
  staffingRuleInput,
  updateRoleInput,
} from '../../../shared/schemas.ts'
import type { Role, ShiftTemplate, StaffingRule, Weekday } from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor, requireManager } from '../context.ts'
import { badRequest, conflict, notFound } from '../errors.ts'
import { orgRoles } from '../helpers.ts'
import { del, get, patch, post, put } from '../router.ts'

export const roleRoutes = [
  get('/api/orgs/:orgId/roles', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return orgRoles(db, actor.org.id)
  }),

  post('/api/orgs/:orgId/roles', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(createRoleInput, ctx.body)

    return ctx.db.mutate((db) => {
      const existing = orgRoles(db, actor.org.id)
      if (existing.some((role) => role.label.toLowerCase() === input.label.toLowerCase())) {
        throw conflict('role_exists', 'There is already a role with that name')
      }

      const role: Role = {
        ...input,
        id: createId('role'),
        orgId: actor.org.id,
        order: existing.length,
      }
      db.roles.push(role)
      return role
    })
  }),

  patch('/api/roles/:roleId', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(updateRoleInput, ctx.body)

    return ctx.db.mutate((db) => {
      const role = db.roles.find(
        (entry) => entry.id === ctx.params.roleId && entry.orgId === actor.org.id,
      )
      if (!role) throw notFound('That role no longer exists')

      if (input.isManagerial === false && role.isManagerial) {
        const otherManagerial = orgRoles(db, actor.org.id).filter(
          (entry) => entry.isManagerial && entry.id !== role.id,
        )
        if (otherManagerial.length === 0) {
          throw conflict('last_managerial_role', 'At least one role must grant management')
        }
      }

      Object.assign(role, input)
      return role
    })
  }),

  del('/api/roles/:roleId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const role = db.roles.find(
        (entry) => entry.id === ctx.params.roleId && entry.orgId === actor.org.id,
      )
      if (!role) throw notFound('That role no longer exists')

      // Deleting a role that is still referenced would orphan shifts and staffing rules,
      // so the manager is told what to unpick first rather than silently losing data.
      const heldBy = db.users.filter(
        (user) => user.orgId === actor.org.id && user.roleIds.includes(role.id),
      )
      if (heldBy.length > 0) {
        throw conflict(
          'role_in_use',
          `${heldBy.length} ${heldBy.length === 1 ? 'person holds' : 'people hold'} this role`,
          { members: heldBy.map((user) => user.name) },
        )
      }
      if (db.assignments.some((assignment) => assignment.roleId === role.id)) {
        throw conflict('role_in_use', 'Shifts are still scheduled against this role')
      }
      if (role.isManagerial && orgRoles(db, actor.org.id).filter((r) => r.isManagerial).length === 1) {
        throw conflict('last_managerial_role', 'At least one role must grant management')
      }

      db.roles = db.roles.filter((entry) => entry.id !== role.id)
      for (const rule of db.staffingRules) {
        if (rule.orgId !== actor.org.id) continue
        delete rule.minByRole[role.id]
      }
      return { ok: true }
    })
  }),
]

export const shiftTemplateRoutes = [
  get('/api/orgs/:orgId/shift-templates', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return db.shiftTemplates
      .filter((template) => template.orgId === actor.org.id)
      .sort((a, b) => a.order - b.order)
  }),

  post('/api/orgs/:orgId/shift-templates', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(shiftTemplateInput, ctx.body)

    return ctx.db.mutate((db) => {
      const existing = db.shiftTemplates.filter((template) => template.orgId === actor.org.id)
      const template: ShiftTemplate = {
        ...input,
        id: createId('tpl'),
        orgId: actor.org.id,
        order: existing.length,
      }
      db.shiftTemplates.push(template)
      return template
    })
  }),

  patch('/api/shift-templates/:templateId', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(shiftTemplateInput, ctx.body)

    return ctx.db.mutate((db) => {
      const template = db.shiftTemplates.find(
        (entry) => entry.id === ctx.params.templateId && entry.orgId === actor.org.id,
      )
      if (!template) throw notFound('That shift template no longer exists')
      Object.assign(template, input)
      return template
    })
  }),

  del('/api/shift-templates/:templateId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const before = db.shiftTemplates.length
      db.shiftTemplates = db.shiftTemplates.filter(
        (entry) => !(entry.id === ctx.params.templateId && entry.orgId === actor.org.id),
      )
      if (db.shiftTemplates.length === before) throw notFound('That shift template no longer exists')
      return { ok: true }
    })
  }),
]

function assertKnownRoles(roleIds: string[], known: Set<string>): void {
  if (roleIds.some((roleId) => !known.has(roleId))) {
    throw badRequest('unknown_role', 'One of those roles no longer exists')
  }
}

export const staffingRoutes = [
  get('/api/orgs/:orgId/staffing-rules', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return db.staffingRules.filter((rule) => rule.orgId === actor.org.id)
  }),

  put('/api/orgs/:orgId/staffing-rules/weekday/:weekday', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(staffingRuleInput, ctx.body)
    const weekday = Number(ctx.params.weekday)
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      throw badRequest('bad_weekday', 'Weekday must be 0–6')
    }

    return ctx.db.mutate((db) => {
      assertKnownRoles(
        Object.keys(input.minByRole),
        new Set(orgRoles(db, actor.org.id).map((role) => role.id)),
      )

      const existing = db.staffingRules.find(
        (rule) => rule.orgId === actor.org.id && rule.scope === 'weekday' && rule.weekday === weekday,
      )
      if (existing) {
        Object.assign(existing, input)
        return existing
      }

      const rule: StaffingRule = {
        ...input,
        id: createId('rule'),
        orgId: actor.org.id,
        scope: 'weekday',
        weekday: weekday as Weekday,
      }
      db.staffingRules.push(rule)
      return rule
    })
  }),

  put('/api/orgs/:orgId/staffing-rules/date/:date', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(staffingRuleInput, ctx.body)
    const date = ctx.params.date!

    return ctx.db.mutate((db) => {
      assertKnownRoles(
        Object.keys(input.minByRole),
        new Set(orgRoles(db, actor.org.id).map((role) => role.id)),
      )

      const existing = db.staffingRules.find(
        (rule) => rule.orgId === actor.org.id && rule.scope === 'date' && rule.date === date,
      )
      if (existing) {
        Object.assign(existing, input)
        return existing
      }

      const rule: StaffingRule = {
        ...input,
        id: createId('rule'),
        orgId: actor.org.id,
        scope: 'date',
        date,
      }
      db.staffingRules.push(rule)
      return rule
    })
  }),

  /** Removing the override falls the date back to its weekday default. */
  del('/api/orgs/:orgId/staffing-rules/date/:date', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)

    return ctx.db.mutate((db) => {
      db.staffingRules = db.staffingRules.filter(
        (rule) =>
          !(rule.orgId === actor.org.id && rule.scope === 'date' && rule.date === ctx.params.date),
      )
      return { ok: true }
    })
  }),
]
