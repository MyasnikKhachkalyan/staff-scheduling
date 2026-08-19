import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { addDays, formatDateKeyLong, todayKey } from '@shared/dates'
import type { ID } from '@shared/types'
import { formatDayLabel } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { checklistDayQuery } from '@/features/checklists/api'
import { membersQuery } from '@/features/team/api'
import { DayChecklists } from '@/features/checklists/components/DayChecklists'
import { Page, PageHeader } from '@/layouts/PageHeader'
import { Alert, Avatar, Badge, Button, Card, DatePicker, IconButton } from '@/ui'

export const Route = createFileRoute('/app/checklists')({ component: ChecklistsPage })

function ChecklistsPage() {
  const { org, user, isManager } = useSession()
  const today = todayKey()
  const [date, setDate] = useState(today)

  const day = useQuery(checklistDayQuery(date))
  // Who was on, and who opened and closed, come from the schedule — the roster is the
  // authority on that, and the day carries it as a field.
  const roster = day.data?.schedule[0]
  const onShift = roster?.assignments.some((assignment) => assignment.userId === user.id)
  const opener = roster?.assignments.find(
    (assignment) => assignment.userId === roster.opener?.userId,
  )
  const closer = roster?.assignments.find(
    (assignment) => assignment.userId === roster.closer?.userId,
  )

  return (
    <Page>
      <PageHeader
        title="Checklists"
        description="What has to happen in the venue each day, and who actually did it."
        actions={
          <>
            <div className="flex items-center gap-1">
              <IconButton
                label="Previous day"
                variant="secondary"
                size="icon-sm"
                onClick={() => setDate(addDays(date, -1))}
              >
                <ChevronLeft />
              </IconButton>
              <Button
                size="sm"
                variant={date === today ? 'subtle' : 'secondary'}
                onClick={() => setDate(today)}
              >
                Today
              </Button>
              <IconButton
                label="Next day"
                variant="secondary"
                size="icon-sm"
                onClick={() => setDate(addDays(date, 1))}
              >
                <ChevronRight />
              </IconButton>
            </div>
            <DatePicker
              value={date}
              onChange={setDate}
              weekStartsOn={org.weekStartsOn}
              className="w-48"
            />
            {isManager && (
              <Button asChild variant="secondary" icon={<Settings2 />}>
                <Link to="/app/settings/checklists">Edit lists</Link>
              </Button>
            )}
          </>
        }
        meta={
          <>
            <Badge tone={date === today ? 'primary' : 'neutral'}>{formatDayLabel(date)}</Badge>
            <span className="text-sm text-fg-muted">{formatDateKeyLong(date)}</span>
          </>
        }
      />

      {roster && roster.assignments.length > 0 && (
        <Card className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
          <RosterEnd label="First in" userId={opener?.userId} time={opener?.start} />
          <RosterEnd label="Last out" userId={closer?.userId} time={closer?.end} />
          <span className="flex-1" />
          <Button asChild size="sm" variant="ghost">
            <Link to="/app/schedule/$date" params={{ date }}>
              See the day
            </Link>
          </Button>
        </Card>
      )}

      {roster && roster.assignments.length > 0 && !onShift && date === today && (
        <Alert tone="info" title="You're not on shift today">
          You can still tick things off and record who did them — the list belongs to the venue,
          not to one person.
        </Alert>
      )}

      <DayChecklists date={date} />
    </Page>
  )
}

/** Names the person the opening or closing list is suggested for. */
function RosterEnd({
  label,
  userId,
  time,
}: {
  label: string
  userId?: ID
  time?: string
}) {
  const { data: members } = useQuery(membersQuery())
  const member = members?.find((entry) => entry.id === userId)

  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
        {label}
      </span>
      {member ? (
        <span className="flex items-center gap-1.5 text-sm text-fg">
          <Avatar name={member.name} id={member.id} size="xs" />
          {member.name}
          <span className="tabular-nums text-fg-muted">{time}</span>
        </span>
      ) : (
        <span className="text-sm text-fg-muted">—</span>
      )}
    </div>
  )
}
