import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { ID, Notification, NotificationFeed } from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { useToast } from '@/ui'

/*
  The service pushes these over a `notificationAdded` subscription, but the bell still polls:
  a socket that drops takes the badge with it, and a fifteen-second poll is a cheap floor
  under that. Moving to the socket is a later change to this one module.
*/
const POLL_INTERVAL = 15_000

const FEED = gql`
  query Feed {
    notifications {
      unreadCount
      notifications {
        id type title body priority readAt createdAt
        ctas { label action href variant }
        data
      }
    }
  }
`

export const notificationsQuery = () =>
  queryOptions({
    queryKey: ['notifications'],
    queryFn: async () =>
      (await request<{ notifications: NotificationFeed }>(FEED)).notifications,
    refetchInterval: POLL_INTERVAL,
    staleTime: 0,
  })

export function useNotifications() {
  return useQuery(notificationsQuery())
}

const MARK_READ = gql`
  mutation Read($id: UUID!) {
    markNotificationRead(notificationId: $id) {
      __typename
      ... on Notification { id readAt }
      ... on MutationError { code message }
    }
  }
`

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: ID) => {
      const data = await request<{ markNotificationRead: unknown }>(MARK_READ, { id })
      return unwrap<Notification>(data.markNotificationRead, 'Notification')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

const MARK_ALL = gql`
  mutation ReadAll { markAllNotificationsRead { read } }
`

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => request<{ markAllNotificationsRead: { read: number } }>(MARK_ALL),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

/**
 * Raises a toast for anything that arrived since the last poll. The first response only
 * seeds the baseline — otherwise signing in would fire a toast per unread item.
 */
export function useNotificationToasts() {
  const { data } = useNotifications()
  const { toast } = useToast()
  const seen = useRef<Set<ID> | null>(null)

  useEffect(() => {
    if (!data) return

    const unread = data.notifications.filter((notification) => !notification.readAt)
    if (seen.current === null) {
      seen.current = new Set(unread.map((notification) => notification.id))
      return
    }

    for (const notification of unread) {
      if (seen.current.has(notification.id)) continue
      seen.current.add(notification.id)
      toast({
        title: notification.title,
        description: notification.body ?? undefined,
        tone: notification.priority === 'high' ? 'warning' : 'info',
      })
    }
  }, [data, toast])
}
