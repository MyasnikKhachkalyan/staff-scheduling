import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, LogIn, LogOut, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { addDays, formatDateKeyLong, formatTime, todayKey } from '@shared/dates'
import type { Assignment } from '@shared/types'
import { formatDayLabel } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { scheduleQuery } from '@/features/schedule/api'
import { AssignDialog } from '@/features/schedule/components/AssignDialog'
import { ShiftCard } from '@/features/schedule/components/ShiftCard'
import { ShiftSheet } from '@/features/schedule/components/ShiftSheet'
import { DayChecklists } from '@/features/checklists/components/DayChecklists'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CoverageMeter,
  EmptyState,
  IconButton,
  LoadingBlock,
} from '@/ui'

export const Route = createFileRoute('/app/schedule/$date')({ component: DayPage })

function DayPage() {
  const { date } = Route.useParams()
  const { user, isManager } = useSession()
  const [selected, setSelected] = useState<Assignment | null>(null)

  const schedule = useQuery(scheduleQuery(date, date))

  if (schedule.isLoading || !schedule.data) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const data = schedule.data
  // One day was asked for, so one day comes back — with its coverage, opener and closer.
  const day = data.schedule[0]
  const coverage = day?.coverage
  const assignments = day?.assignments ?? []
  const memberById = new Map(data.members.map((member) => [member.id, member]))
  const roleById = new Map(data.roles.map((role) => [role.id, role]))
  const swapAssignmentIds = new Set(
    data.swaps.flatMap((swap) => [swap.fromAssignmentId, swap.toAssignmentId]),
  )
  const coverAssignmentIds = new Set(data.coverRequests.map((request) => request.assignmentId))
  const isPast = date < todayKey()

  return (
    <Page>
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/app/schedule"
          className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg"
        >
          <ChevronLeft className="size-4" />
          Schedule
        </Link>
        <div className="flex items-center gap-1">
          <IconButton label="Previous day" variant="secondary" size="icon-sm" asChild>
            <Link to="/app/schedule/$date" params={{ date: addDays(date, -1) }}>
              <ChevronLeft />
            </Link>
          </IconButton>
          <IconButton label="Next day" variant="secondary" size="icon-sm" asChild>
            <Link to="/app/schedule/$date" params={{ date: addDays(date, 1) }}>
              <ChevronRight />
            </Link>
          </IconButton>
        </div>
      </div>

      <PageHeader
        title={formatDateKeyLong(date)}
        description={formatDayLabel(date)}
        meta={
          <>
            <Badge tone={coverage?.status === 'short' ? 'warning' : 'success'}>
              {coverage?.total ?? 0} on · minimum {coverage?.minTotal ?? 0}
            </Badge>
            {day?.opener && (
              <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
                <LogIn className="size-3.5" />
                {memberById.get(day.opener.userId)?.name} opens
              </span>
            )}
            {day?.closer && (
              <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
                <LogOut className="size-3.5" />
                {memberById.get(day.closer.userId)?.name} locks up
              </span>
            )}
          </>
        }
        actions={
          isManager &&
          !isPast && (
            <AssignDialog
              date={date}
              roles={data.roles}
              members={data.members}
              shiftTemplates={data.shiftTemplates}
              trigger={
                <Button variant="primary" icon={<Plus />}>
                  Add someone
                </Button>
              }
            />
          )
        }
      />

      {coverage && coverage.status === 'short' && (
        <Alert tone="warning" title="This day is below its minimum">
          {(day?.shortfallReasons ?? []).join(' · ')}.{' '}
          {isManager
            ? 'Add someone with headroom, or lower the minimum for this date.'
            : 'A manager has been notified.'}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Section title="On shift">
            {assignments.length === 0 ? (
              <EmptyState
                icon={<Users />}
                title="Nobody is on"
                description={
                  isManager
                    ? 'Add the first person to this day.'
                    : 'Nothing is scheduled for this date yet.'
                }
              />
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {assignments.map((assignment) => (
                  <ShiftCard
                    key={assignment.id}
                    assignment={assignment}
                    member={memberById.get(assignment.userId)}
                    role={roleById.get(assignment.roleId)}
                    isOpener={day?.opener?.id === assignment.id}
                    isCloser={day?.closer?.id === assignment.id}
                    isMine={assignment.userId === user.id}
                    hasPendingSwap={swapAssignmentIds.has(assignment.id)}
                    hasOpenCover={coverAssignmentIds.has(assignment.id)}
                    onClick={() => setSelected(assignment)}
                    className="p-2"
                  />
                ))}
              </div>
            )}
          </Section>

          <DayChecklists date={date} />
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-2 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
              Cover
            </p>
            {coverage && <CoverageMeter coverage={coverage} roles={data.roles} />}
            {/* Whether this date overrides its weekday default is a lookup on the rules the
                board already carries, not a re-derivation of the coverage rule. */}
            {data.staffingRules.some(
              (rule) => rule.scope === 'date' && rule.date === date,
            ) && (
              <p className="mt-3 border-t border-border pt-2 text-[11px] text-fg-muted">
                This date has its own minimum, set as a one-off.
              </p>
            )}
          </Card>

          {assignments.length > 0 && (
            <Card className="p-4">
              <p className="mb-2 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                Who's in
              </p>
              <div className="space-y-2">
                {assignments.map((assignment) => {
                  const member = memberById.get(assignment.userId)
                  return (
                    <div key={assignment.id} className="flex items-center gap-2">
                      <Avatar name={member?.name ?? '?'} id={assignment.userId} size="xs" />
                      <span className="min-w-0 flex-1 truncate text-xs text-fg">
                        {member?.name}
                      </span>
                      <span className="shrink-0 text-[11px] tabular-nums text-fg-muted">
                        {formatTime(assignment.start)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>
      </div>

      <ShiftSheet assignment={selected} schedule={data} onClose={() => setSelected(null)} />
    </Page>
  )
}
