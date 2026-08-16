import { createId } from '../../../shared/ids.ts'
import { isManager } from '../../../shared/permissions.ts'
import { loginInput } from '../../../shared/schemas.ts'
import { SESSION_COOKIE, actorFrom, parseBody, requireActor, sessionPayload } from '../context.ts'
import { badRequest, notFound, unauthorized } from '../errors.ts'
import { nowIso, orgRoles } from '../helpers.ts'
import { get, post } from '../router.ts'

const SESSION_MAX_AGE = 60 * 60 * 24 * 30

export const authRoutes = [
  post('/api/auth/login', async (ctx) => {
    const { email } = parseBody(loginInput, ctx.body)
    return ctx.db.mutate((db) => {
      const user = db.users.find(
        (entry) => entry.email.toLowerCase() === email.toLowerCase().trim(),
      )
      if (!user) throw notFound('No account for that email address')
      if (user.status !== 'active') {
        throw badRequest('account_inactive', 'That account is no longer active')
      }

      const session = { id: createId('ses'), userId: user.id, createdAt: nowIso() }
      db.sessions.push(session)
      ctx.setCookie(SESSION_COOKIE, session.id, SESSION_MAX_AGE)

      const actor = actorFrom(db, session.id)
      if (!actor) throw unauthorized()
      return sessionPayload(actor)
    })
  }),

  post('/api/auth/logout', async (ctx) =>
    ctx.db.mutate((db) => {
      const sessionId = ctx.cookies[SESSION_COOKIE]
      const index = db.sessions.findIndex((session) => session.id === sessionId)
      if (index >= 0) db.sessions.splice(index, 1)
      ctx.clearCookie(SESSION_COOKIE)
      return { ok: true }
    }),
  ),

  get('/api/auth/me', async (ctx) => sessionPayload(await requireActor(ctx))),

  /*
    Mock-only conveniences. A real backend would have neither: `accounts` powers the
    "continue as…" list on the sign-in screen and `switch` is the dev impersonation
    control in the app shell.
  */
  get('/api/auth/accounts', async (ctx) => {
    const db = await ctx.db.read()
    return db.users
      .filter((user) => user.status === 'active')
      .map((user) => {
        const roles = orgRoles(db, user.orgId)
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          orgId: user.orgId,
          orgName: db.orgs.find((org) => org.id === user.orgId)?.name ?? '',
          primaryRoleId: user.primaryRoleId,
          primaryRoleLabel: roles.find((role) => role.id === user.primaryRoleId)?.label ?? '',
          isManager: isManager({ user, roles }),
        }
      })
      .sort((a, b) => Number(b.isManager) - Number(a.isManager) || a.name.localeCompare(b.name))
  }),

  post('/api/auth/switch', async (ctx) => {
    const userId = (ctx.body as { userId?: string })?.userId
    if (!userId) throw badRequest('missing_user', 'Pick an account to switch to')

    return ctx.db.mutate((db) => {
      const user = db.users.find((entry) => entry.id === userId)
      if (!user || user.status !== 'active') throw notFound('That account is not available')

      const previous = ctx.cookies[SESSION_COOKIE]
      const index = db.sessions.findIndex((session) => session.id === previous)
      if (index >= 0) db.sessions.splice(index, 1)

      const session = { id: createId('ses'), userId: user.id, createdAt: nowIso() }
      db.sessions.push(session)
      ctx.setCookie(SESSION_COOKIE, session.id, SESSION_MAX_AGE)

      const actor = actorFrom(db, session.id)
      if (!actor) throw unauthorized()
      return sessionPayload(actor)
    })
  }),
]
