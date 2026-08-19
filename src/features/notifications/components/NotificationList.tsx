import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeftRight, CalendarPlus, Handshake, Info, UserPlus } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Notification, NotificationType } from '@shared/types'
import { formatRelativeTime } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Button, EmptyState } from '@/ui'
import { useRespondToSwap } from '@/features/swaps/api'
import { useMarkNotificationRead } from '../api'

const ICONS: Record<NotificationType, ComponentType<{ className?: string }>> = {
  swap_requested: ArrowLeftRight,
  swap_accepted: ArrowLeftRight,
  swap_declined: ArrowLeftRight,
  swap_cancelled: ArrowLeftRight,
  swap_expired: ArrowLeftRight,
  cover_requested: Handshake,
  cover_reassigned: Handshake,
  cover_released: AlertTriangle,
  cover_declined: Handshake,
  shift_assigned: CalendarPlus,
  cover_withdrawn: AlertTriangle,
  coverage_shortfall: AlertTriangle,
  invite_accepted: UserPlus,
}

export function NotificationRow({
  notification,
  onNavigate,
}: {
  notification: Notification
  onNavigate?: () => void
}) {
  // The service will grow notification kinds without asking; an unknown one still shows.
  const Icon = ICONS[notification.type as NotificationType] ?? Info
  const markRead = useMarkNotificationRead()
  const respond = useRespondToSwap()
  const navigate = useNavigate()
  const unread = !notification.readAt

  const swapId = notification.data.swapId

  return (
    <div
      className={cn(
        'flex gap-3 rounded-lg p-3 transition-colors',
        unread ? 'bg-primary-soft/50' : 'hover:bg-surface-2',
      )}
    >
      <span
        className={cn(
          'mt-0.5 grid size-7 shrink-0 place-items-center rounded-full',
          notification.priority === 'high'
            ? 'bg-warning-soft text-warning-soft-fg'
            : 'bg-surface-2 text-fg-muted',
        )}
      >
        <Icon className="size-3.5" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">{notification.title}</p>
        {notification.body && <p className="mt-0.5 text-xs text-fg-muted">{notification.body}</p>}
        <p className="mt-1 text-[11px] text-fg-subtle">
          {formatRelativeTime(notification.createdAt)}
        </p>

        {notification.ctas.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {notification.ctas.map((cta) => {
              // Swap responses are genuinely one click, so they resolve here. Anything that
              // needs a decision (who covers, how to fix a short day) sends you to the page
              // where you can see the consequences first.
              if (cta.action === 'swap:accept' || cta.action === 'swap:decline') {
                if (!swapId) return null
                const action = cta.action === 'swap:accept' ? 'accept' : 'decline'
                return (
                  <Button
                    key={cta.label}
                    size="sm"
                    variant={cta.variant === 'primary' ? 'primary' : 'secondary'}
                    loading={respond.isPending && respond.variables?.id === swapId}
                    onClick={() =>
                      respond.mutate(
                        { id: swapId, action },
                        { onSuccess: () => markRead.mutate(notification.id) },
                      )
                    }
                  >
                    {cta.label}
                  </Button>
                )
              }

              const href = cta.href ?? '/app/requests'
              return (
                <Button
                  key={cta.label}
                  size="sm"
                  variant={cta.variant === 'primary' ? 'primary' : 'secondary'}
                  onClick={() => {
                    markRead.mutate(notification.id)
                    onNavigate?.()
                    void navigate({ to: href })
                  }}
                >
                  {cta.label}
                </Button>
              )
            })}
          </div>
        )}
      </div>

      {unread && (
        <button
          type="button"
          aria-label="Mark as read"
          title="Mark as read"
          onClick={() => markRead.mutate(notification.id)}
          className="mt-1.5 size-2 shrink-0 self-start rounded-full bg-primary"
        />
      )}
    </div>
  )
}

export function NotificationList({
  notifications,
  onNavigate,
  emptyHint,
}: {
  notifications: Notification[]
  onNavigate?: () => void
  emptyHint?: string
}) {
  if (notifications.length === 0) {
    return (
      <EmptyState
        icon={<Info />}
        title="Nothing to catch up on"
        description={emptyHint ?? 'Swap requests, cover requests and schedule changes land here.'}
        className="border-0"
      />
    )
  }

  return (
    <div className="divide-y divide-border">
      {notifications.map((notification) => (
        <NotificationRow
          key={notification.id}
          notification={notification}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  )
}
