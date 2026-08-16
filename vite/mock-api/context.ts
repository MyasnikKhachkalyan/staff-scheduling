import type { z } from 'zod'
import type { SessionPayload } from '../../shared/api.ts'
import { isManager as computeIsManager } from '../../shared/permissions.ts'
import type { Database, ID, Org, Role, Session, User } from '../../shared/types.ts'
import { badRequest, forbidden, notFound, unauthorized } from './errors.ts'
import type { RequestContext } from './router.ts'

export const SESSION_COOKIE = 'rota_session'

export interface Actor {
  session: Session
  user: User
  org: Org
  roles: Role[]
  isManager: boolean
}

export function actorFrom(db: Database, sessionId: string | undefined): Actor | undefined {
  if (!sessionId) return undefined
  const session = db.sessions.find((entry) => entry.id === sessionId)
  if (!session) return undefined

  const user = db.users.find((entry) => entry.id === session.userId)
  if (!user || user.status !== 'active') return undefined

  const org = db.orgs.find((entry) => entry.id === user.orgId)
  if (!org) return undefined

  const roles = db.roles.filter((role) => role.orgId === org.id).sort((a, b) => a.order - b.order)
  return { session, user, org, roles, isManager: computeIsManager({ user, roles }) }
}

export async function getActor(ctx: RequestContext): Promise<Actor | undefined> {
  const db = await ctx.db.read()
  return actorFrom(db, ctx.cookies[SESSION_COOKIE])
}

export async function requireActor(ctx: RequestContext): Promise<Actor> {
  const actor = await getActor(ctx)
  if (!actor) throw unauthorized()
  return actor
}

export async function requireManager(ctx: RequestContext): Promise<Actor> {
  const actor = await requireActor(ctx)
  if (!actor.isManager) throw forbidden('Only a manager can do that')
  return actor
}

/** Users belong to exactly one org, so an :orgId that isn't theirs is always a mistake. */
export function assertOwnOrg(actor: Actor, orgId: ID): void {
  if (actor.org.id !== orgId) throw notFound('Venue not found')
}

export function sessionPayload(actor: Actor): SessionPayload {
  return { user: actor.user, org: actor.org, roles: actor.roles, isManager: actor.isManager }
}

export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {})
  if (result.success) return result.data

  const fields: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_'
    fields[key] ??= issue.message
  }
  throw badRequest('invalid_input', 'Please check the highlighted fields', fields)
}

export function requireQuery(ctx: RequestContext, name: string): string {
  const value = ctx.query.get(name)
  if (!value) throw badRequest('missing_query', `Missing "${name}"`)
  return value
}
