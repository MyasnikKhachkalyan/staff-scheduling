import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { NotificationsPayload } from '@shared/api'
import type { ID } from '@shared/types'
import { get, post } from '@/lib/api-client'
import { useToast } from '@/ui'

const POLL_INTERVAL = 15_000

export const notificationsQuery = () =>
  queryOptions({
    queryKey: ['notifications'],
    queryFn: () => get<NotificationsPayload>('/notifications'),
    // No websockets behind a JSON-file backend, so the bell polls.
    refetchInterval: POLL_INTERVAL,
    staleTime: 0,
  })

export function useNotifications() {
  return useQuery(notificationsQuery())
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: ID) => post(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => post('/notifications/read-all'),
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
        description: notification.body,
        tone: notification.priority === 'high' ? 'warning' : 'info',
      })
    }
  }, [data, toast])
}
