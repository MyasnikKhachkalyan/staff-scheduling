import { createFileRoute } from '@tanstack/react-router'
import { BellOff, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { SegmentedControl } from '@/ui'
import {
  useMarkAllNotificationsRead,
  useNotifications,
} from '@/features/notifications/api'
import { NotificationList } from '@/features/notifications/components/NotificationList'
import { Page, PageHeader } from '@/layouts/PageHeader'
import { Badge, Button, Card, EmptyState, LoadingBlock } from '@/ui'

export const Route = createFileRoute('/app/notifications')({ component: NotificationsPage })

type Filter = 'all' | 'unread'

function NotificationsPage() {
  const { data, isLoading } = useNotifications()
  const markAll = useMarkAllNotificationsRead()
  const [filter, setFilter] = useState<Filter>('all')

  if (isLoading || !data) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const shown =
    filter === 'unread'
      ? data.notifications.filter((notification) => !notification.readAt)
      : data.notifications

  return (
    <Page>
      <PageHeader
        title="Notifications"
        description="Swap requests you can answer here, plus anything that changed on your schedule."
        meta={data.unreadCount > 0 && <Badge tone="primary">{data.unreadCount} unread</Badge>}
        actions={
          data.unreadCount > 0 && (
            <Button icon={<CheckCheck />} loading={markAll.isPending} onClick={() => markAll.mutate()}>
              Mark all read
            </Button>
          )
        }
      />

      <SegmentedControl
        aria-label="Filter notifications"
        size="sm"
        value={filter}
        onValueChange={setFilter}
        options={[
          { value: 'all', label: `All (${data.notifications.length})` },
          { value: 'unread', label: `Unread (${data.unreadCount})` },
        ]}
      />

      {shown.length === 0 ? (
        <EmptyState
          icon={<BellOff />}
          title={filter === 'unread' ? 'Nothing unread' : 'No notifications yet'}
          description="Swaps, cover requests and schedule changes show up here."
        />
      ) : (
        <Card className="p-1">
          <NotificationList notifications={shown} />
        </Card>
      )}
    </Page>
  )
}
