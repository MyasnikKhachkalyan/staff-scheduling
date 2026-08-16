import type { ChecklistDayPayload } from '../../../shared/api.ts'
import { todayKey, weekdayOf } from '../../../shared/dates.ts'
import { createId } from '../../../shared/ids.ts'
import { checklistItemInput, checklistTemplateInput } from '../../../shared/schemas.ts'
import { deriveRoster } from '../../../shared/shifts.ts'
import type {
  ChecklistInstance,
  ChecklistItemTemplate,
  ChecklistSlot,
  ChecklistTemplate,
  Database,
  DateKey,
  ID,
} from '../../../shared/types.ts'
import { assertOwnOrg, parseBody, requireActor, requireManager } from '../context.ts'
import { conflict, forbidden, notFound } from '../errors.ts'
import { nowIso, requireUser } from '../helpers.ts'
import { del, get, patch, post } from '../router.ts'

/** Lists read in the order the day actually runs, not alphabetically. */
const SLOT_ORDER: Record<ChecklistSlot, number> = { opening: 0, anytime: 1, closing: 2 }

function templatesFor(db: Database, orgId: ID): ChecklistTemplate[] {
  return db.checklistTemplates
    .filter((template) => template.orgId === orgId)
    .sort((a, b) => a.order - b.order)
}

/**
 * A day's lists come into existence the first time anyone looks at it, and only for days
 * that are actually happening — browsing next month should not litter the database with
 * empty checklists.
 */
function materialise(db: Database, orgId: ID, date: DateKey): ChecklistInstance[] {
  const existing = db.checklists.filter(
    (instance) => instance.orgId === orgId && instance.date === date,
  )
  const worthCreating =
    date <= todayKey() ||
    db.assignments.some((assignment) => assignment.orgId === orgId && assignment.date === date)
  if (!worthCreating) return existing

  const weekday = weekdayOf(date)
  const created: ChecklistInstance[] = []

  for (const template of templatesFor(db, orgId)) {
    if (!template.active || !template.weekdays.includes(weekday)) continue
    if (existing.some((instance) => instance.templateId === template.id)) continue

    const instance: ChecklistInstance = {
      id: createId('cli'),
      orgId,
      templateId: template.id,
      date,
      slot: template.slot,
      name: template.name,
      createdAt: nowIso(),
      items: template.items.map((item) => ({
        itemId: item.id,
        label: item.label,
        requiredRoleId: item.requiredRoleId,
        order: item.order,
        status: 'todo' as const,
      })),
    }
    db.checklists.push(instance)
    created.push(instance)
  }

  return [...existing, ...created]
}

function normaliseItems(
  input: { id?: string; label: string; description?: string; requiredRoleId?: string }[],
): ChecklistItemTemplate[] {
  return input.map((item, order) => ({
    id: item.id ?? createId('itm'),
    label: item.label,
    description: item.description,
    requiredRoleId: item.requiredRoleId,
    order,
  }))
}

export const checklistRoutes = [
  get('/api/orgs/:orgId/checklist-templates', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return templatesFor(db, actor.org.id)
  }),

  post('/api/orgs/:orgId/checklist-templates', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(checklistTemplateInput, ctx.body)

    return ctx.db.mutate((db) => {
      const template: ChecklistTemplate = {
        id: createId('clt'),
        orgId: actor.org.id,
        name: input.name,
        slot: input.slot,
        weekdays: input.weekdays as ChecklistTemplate['weekdays'],
        active: input.active,
        order: templatesFor(db, actor.org.id).length,
        items: normaliseItems(input.items),
      }
      db.checklistTemplates.push(template)
      return template
    })
  }),

  patch('/api/checklist-templates/:templateId', async (ctx) => {
    const actor = await requireManager(ctx)
    const input = parseBody(checklistTemplateInput, ctx.body)

    return ctx.db.mutate((db) => {
      const template = db.checklistTemplates.find(
        (entry) => entry.id === ctx.params.templateId && entry.orgId === actor.org.id,
      )
      if (!template) throw notFound('That checklist no longer exists')

      // Existing instances keep their own copy of the items, so edits never rewrite history.
      Object.assign(template, {
        name: input.name,
        slot: input.slot,
        weekdays: input.weekdays,
        active: input.active,
        items: normaliseItems(input.items),
      })
      return template
    })
  }),

  del('/api/checklist-templates/:templateId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const before = db.checklistTemplates.length
      db.checklistTemplates = db.checklistTemplates.filter(
        (entry) => !(entry.id === ctx.params.templateId && entry.orgId === actor.org.id),
      )
      if (db.checklistTemplates.length === before) throw notFound('That checklist no longer exists')
      return { ok: true }
    })
  }),

  get('/api/orgs/:orgId/checklists/:date', async (ctx) => {
    const actor = await requireActor(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const date = ctx.params.date!

    return ctx.db.mutate((db): ChecklistDayPayload => {
      const instances = materialise(db, actor.org.id, date)
      const assignments = db.assignments.filter(
        (assignment) => assignment.orgId === actor.org.id && assignment.date === date,
      )
      const roster = deriveRoster(assignments)

      return {
        date,
        instances: instances.sort((a, b) => SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot]),
        templates: templatesFor(db, actor.org.id),
        assignments,
        openerUserId: roster.opener?.userId,
        closerUserId: roster.closer?.userId,
      }
    })
  }),

  patch('/api/checklists/:instanceId/items/:itemId', async (ctx) => {
    const actor = await requireActor(ctx)
    const input = parseBody(checklistItemInput, ctx.body)

    return ctx.db.mutate((db) => {
      const instance = db.checklists.find(
        (entry) => entry.id === ctx.params.instanceId && entry.orgId === actor.org.id,
      )
      if (!instance) throw notFound('That checklist no longer exists')

      const item = instance.items.find((entry) => entry.itemId === ctx.params.itemId)
      if (!item) throw notFound('That item is no longer on the list')

      const status = input.status ?? item.status
      // Anyone on shift can tick, but attribution has to be truthful: the person credited
      // is the one who needs the role, not whoever tapped the button.
      const completedByUserId =
        input.completedByUserId === null
          ? undefined
          : (input.completedByUserId ?? (status === 'done' ? actor.user.id : item.completedByUserId))

      if (status === 'done' && item.requiredRoleId && completedByUserId) {
        const credited = requireUser(db, completedByUserId)
        if (!credited.roleIds.includes(item.requiredRoleId)) {
          const roleLabel = db.roles.find((role) => role.id === item.requiredRoleId)?.label ?? 'role'
          throw forbidden(`${credited.name} does not hold ${roleLabel}, so cannot be credited here`)
        }
      }
      if (status === 'done' && !completedByUserId) {
        throw conflict('missing_attribution', 'Say who did it before ticking it off')
      }

      item.status = status
      item.completedByUserId = status === 'done' ? completedByUserId : undefined
      item.completedAt = status === 'done' ? nowIso() : undefined
      item.updatedByUserId = actor.user.id
      if (input.note !== undefined) item.note = input.note ?? undefined

      return instance
    })
  }),
]
