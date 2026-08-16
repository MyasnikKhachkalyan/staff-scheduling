import { createId, createToken } from '../../../shared/ids.ts'
import { inviteAccepted } from '../../../shared/notifications.ts'
import { acceptInviteInput, createInviteInput } from '../../../shared/schemas.ts'
import type { Database, Invite, OutboxEmail, User } from '../../../shared/types.ts'
import {
  SESSION_COOKIE,
  actorFrom,
  assertOwnOrg,
  parseBody,
  requireManager,
  sessionPayload,
} from '../context.ts'
import { ApiError, badRequest, conflict, notFound, unauthorized } from '../errors.ts'
import { nowIso, orgRoles, pushNotification, requireOrg } from '../helpers.ts'
import { del, get, post } from '../router.ts'

const INVITE_TTL_DAYS = 14

function expiryFromNow(): string {
  return new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000).toISOString()
}

/**
 * There is no mail service, so an invite lands in the dev Outbox instead. Swapping in a
 * real sender later means replacing this one function.
 */
function sendInviteEmail(db: Database, invite: Invite, inviterName: string): OutboxEmail {
  const org = requireOrg(db, invite.orgId)
  const email: OutboxEmail = {
    id: createId('eml'),
    orgId: invite.orgId,
    to: invite.email,
    subject: `${inviterName} invited you to ${org.name}`,
    body: `You have been invited to join ${org.name}. Open the link to set up your account. The invite expires in ${INVITE_TTL_DAYS} days.`,
    link: `/accept-invite/${invite.token}`,
    createdAt: nowIso(),
  }
  db.outbox.unshift(email)
  return email
}

function findLiveInvite(db: Database, token: string): Invite {
  const invite = db.invites.find((entry) => entry.token === token)
  if (!invite) throw notFound('That invite link is not valid')
  if (invite.status === 'accepted') {
    throw new ApiError(410, 'invite_used', 'That invite has already been used')
  }
  if (invite.status === 'revoked') {
    throw new ApiError(410, 'invite_revoked', 'That invite was withdrawn')
  }
  if (invite.expiresAt < nowIso()) {
    throw new ApiError(410, 'invite_expired', 'That invite has expired — ask for a new one')
  }
  return invite
}

export const inviteRoutes = [
  get('/api/orgs/:orgId/invites', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const db = await ctx.db.read()
    return db.invites
      .filter((invite) => invite.orgId === actor.org.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }),

  post('/api/orgs/:orgId/invites', async (ctx) => {
    const actor = await requireManager(ctx)
    assertOwnOrg(actor, ctx.params.orgId!)
    const input = parseBody(createInviteInput, ctx.body)

    return ctx.db.mutate((db) => {
      const email = input.email.toLowerCase().trim()
      if (db.users.some((user) => user.email.toLowerCase() === email)) {
        throw conflict('email_taken', 'Someone with that email is already on the team')
      }
      if (
        db.invites.some(
          (invite) =>
            invite.orgId === actor.org.id &&
            invite.status === 'pending' &&
            invite.email.toLowerCase() === email,
        )
      ) {
        throw conflict('invite_pending', 'There is already a pending invite for that address')
      }

      const orgRoleIds = new Set(orgRoles(db, actor.org.id).map((role) => role.id))
      if (input.roleIds.some((roleId) => !orgRoleIds.has(roleId))) {
        throw notFound('One of those roles no longer exists')
      }
      if (!input.roleIds.includes(input.primaryRoleId)) {
        throw badRequest('bad_primary_role', 'The main role must be one of the selected roles', {
          primaryRoleId: 'Pick one of the selected roles',
        })
      }

      const invite: Invite = {
        id: createId('inv'),
        orgId: actor.org.id,
        email,
        name: input.name,
        roleIds: input.roleIds,
        primaryRoleId: input.primaryRoleId,
        maxWeeklyHours: input.maxWeeklyHours ?? actor.org.defaultMaxWeeklyHours,
        token: createToken(),
        status: 'pending',
        invitedByUserId: actor.user.id,
        createdAt: nowIso(),
        expiresAt: expiryFromNow(),
      }
      db.invites.push(invite)
      const email_ = sendInviteEmail(db, invite, actor.user.name)

      return { invite, email: email_ }
    })
  }),

  post('/api/invites/:inviteId/resend', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const invite = db.invites.find(
        (entry) => entry.id === ctx.params.inviteId && entry.orgId === actor.org.id,
      )
      if (!invite) throw notFound('That invite no longer exists')
      if (invite.status === 'accepted') {
        throw conflict('invite_used', 'That invite has already been accepted')
      }

      // A resend issues a fresh token, so any link already shared stops working.
      invite.token = createToken()
      invite.status = 'pending'
      invite.expiresAt = expiryFromNow()
      const email = sendInviteEmail(db, invite, actor.user.name)

      return { invite, email }
    })
  }),

  del('/api/invites/:inviteId', async (ctx) => {
    const actor = await requireManager(ctx)

    return ctx.db.mutate((db) => {
      const invite = db.invites.find(
        (entry) => entry.id === ctx.params.inviteId && entry.orgId === actor.org.id,
      )
      if (!invite) throw notFound('That invite no longer exists')
      invite.status = 'revoked'
      return invite
    })
  }),

  // Public: the recipient has no account yet.
  get('/api/invites/token/:token', async (ctx) => {
    const db = await ctx.db.read()
    const invite = findLiveInvite(db, ctx.params.token!)
    const org = requireOrg(db, invite.orgId)
    const roles = orgRoles(db, invite.orgId).filter((role) => invite.roleIds.includes(role.id))
    const invitedBy = db.users.find((user) => user.id === invite.invitedByUserId)

    return {
      invite: { email: invite.email, name: invite.name, expiresAt: invite.expiresAt },
      org: { name: org.name },
      roles,
      invitedByName: invitedBy?.name ?? 'A manager',
    }
  }),

  post('/api/invites/token/:token/accept', async (ctx) => {
    const input = parseBody(acceptInviteInput, ctx.body)

    return ctx.db.mutate((db) => {
      const invite = findLiveInvite(db, ctx.params.token!)
      if (db.users.some((user) => user.email.toLowerCase() === invite.email.toLowerCase())) {
        throw conflict('email_taken', 'That email already has an account — sign in instead')
      }

      const createdAt = nowIso()
      const user: User = {
        id: createId('usr'),
        orgId: invite.orgId,
        name: input.name,
        email: invite.email,
        roleIds: invite.roleIds,
        primaryRoleId: invite.primaryRoleId,
        maxWeeklyHours: invite.maxWeeklyHours,
        status: 'active',
        createdAt,
      }
      db.users.push(user)

      invite.status = 'accepted'
      invite.acceptedAt = createdAt

      pushNotification(
        db,
        inviteAccepted(
          { orgId: invite.orgId, userId: invite.invitedByUserId },
          { memberName: user.name, memberId: user.id },
        ),
      )

      const session = { id: createId('ses'), userId: user.id, createdAt }
      db.sessions.push(session)
      ctx.setCookie(SESSION_COOKIE, session.id, 60 * 60 * 24 * 30)

      const actor = actorFrom(db, session.id)
      if (!actor) throw unauthorized()
      return sessionPayload(actor)
    })
  }),
]
