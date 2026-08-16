import type { NotificationsPayload } from '../../../shared/api.ts'
import { requireActor } from '../context.ts'
import { notFound } from '../errors.ts'
import { nowIso } from '../helpers.ts'
import { get, post } from '../router.ts'

const DEFAULT_LIMIT = 50

export const notificationRoutes = [
  get('/api/notifications', async (ctx) => {
    const actor = await requireActor(ctx)
    const db = await ctx.db.read()
    const unreadOnly = ctx.query.get('unread') === '1'
    const limit = Number(ctx.query.get('limit') ?? DEFAULT_LIMIT)

    const mine = db.notifications
      .filter((entry) => entry.userId === actor.user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    const payload: NotificationsPayload = {
      notifications: (unreadOnly ? mine.filter((entry) => !entry.readAt) : mine).slice(0, limit),
      unreadCount: mine.filter((entry) => !entry.readAt).length,
    }
    return payload
  }),

  post('/api/notifications/:notificationId/read', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const notification = db.notifications.find(
        (entry) => entry.id === ctx.params.notificationId && entry.userId === actor.user.id,
      )
      if (!notification) throw notFound('That notification no longer exists')
      notification.readAt ??= nowIso()
      return notification
    })
  }),

  post('/api/notifications/read-all', async (ctx) => {
    const actor = await requireActor(ctx)

    return ctx.db.mutate((db) => {
      const readAt = nowIso()
      let count = 0
      for (const notification of db.notifications) {
        if (notification.userId !== actor.user.id || notification.readAt) continue
        notification.readAt = readAt
        count += 1
      }
      return { read: count }
    })
  }),
]

export const devRoutes = [
  /** Stands in for a mail service — every invite the app "sends" lands here. */
  get('/api/dev/outbox', async (ctx) => {
    const db = await ctx.db.read()
    return db.outbox.slice(0, 50)
  }),

  post('/api/dev/reset', async (ctx) => {
    await ctx.db.reset()
    ctx.clearCookie('rota_session')
    return { ok: true }
  }),
]
