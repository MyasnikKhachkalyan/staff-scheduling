import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeftRight, CalendarCheck, Handshake, LogIn, LogOut } from 'lucide-react'
import { useState } from 'react'
import {
  addDays,
  formatDateKeyLong,
  formatTimeRange,
  formatWeekRange,
  startOfWeekKey,
  todayKey,
} from '@shared/dates'
import { formatShiftLength } from '@shared/shifts'
import type { Assignment } from '@shared/types'
import { formatDayLabel } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { CoverRequestDialog } from '@/features/cover/components/CoverRequestDialog'
import { scheduleQuery } from '@/features/schedule/api'
import { SwapDialog } from '@/features/swaps/components/SwapDialog'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  HoursMeter,
  LoadingBlock,
  RoleChip,
  Stat,
} from '@/ui'

export const Route = createFileRoute('/app/my/shifts')({ component: MyShiftsPage })

const HORIZON_WEEKS = 8

function MyShiftsPage() {
  const { org, user } = useSession()
  const today = todayKey()
  const thisWeek = startOfWeekKey(today, org.weekStartsOn)
  const [coverFor, setCoverFor] = useState<Assignment | null>(null)

  const schedule = useQuery(
    scheduleQuery(addDays(today, -7), addDays(today, HORIZON_WEEKS * 7)),
  )

  if (schedule.isLoading || !schedule.data) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const data = schedule.data
  const dayByDate = new Map(data.schedule.map((day) => [day.date, day]))
  const mine = data.schedule
    .flatMap((day) => day.assignments)
    .filter((assignment) => assignment.userId === user.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))

  const upcoming = mine.filter((assignment) => assignment.date >= today)
  const next = upcoming[0]
  const roleById = new Map(data.roles.map((role) => [role.id, role]))
  const memberById = new Map(data.members.map((member) => [member.id, member]))

  // Weekly hours ride on each day, for the week that day belongs to.
  const hoursOn = (weekStart: string) =>
    dayByDate.get(weekStart)?.weeklyHours.find((entry) => entry.userId === user.id)?.hours ?? 0
  const thisWeekHours = hoursOn(thisWeek)
  const nextWeekHours = hoursOn(addDays(thisWeek, 7))

  const pendingSwapIds = new Set(
    data.swaps.flatMap((swap) => [swap.fromAssignmentId, swap.toAssignmentId]),
  )
  const openCoverIds = new Set(data.coverRequests.map((request) => request.assignmentId))

  return (
    <Page>
      <PageHeader
        title="My shifts"
        description="Trade with a colleague yourself, or ask a manager for cover when no trade works."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Next shift"
          value={next ? formatDayLabel(next.date) : '—'}
          hint={next ? formatTimeRange(next.start, next.end) : 'Nothing scheduled'}
        />
        <Stat
          label={`This week (${formatWeekRange(thisWeek)})`}
          value={`${thisWeekHours}h`}
          tone={thisWeekHours >= user.maxWeeklyHours ? 'warning' : 'neutral'}
          hint={`of your ${user.maxWeeklyHours}h cap`}
        />
        <Stat label="Shifts ahead" value={upcoming.length} hint={`Next ${HORIZON_WEEKS} weeks`} />
      </div>

      <Card className="space-y-3 p-4">
        <HoursMeter
          hours={thisWeekHours}
          max={user.maxWeeklyHours}
          label={`This week · ${formatWeekRange(thisWeek)}`}
        />
        <HoursMeter
          hours={nextWeekHours}
          max={user.maxWeeklyHours}
          label={`Next week · ${formatWeekRange(addDays(thisWeek, 7))}`}
        />
      </Card>

      <Section title="Coming up">
        {upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck />}
            title="Nothing scheduled"
            description="When a manager puts you on the rota it appears here."
            action={
              <Button asChild variant="secondary">
                <Link to="/app/schedule">See the whole schedule</Link>
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {upcoming.map((assignment) => {
              const role = roleById.get(assignment.roleId)
              const day = dayByDate.get(assignment.date)
              const dayAssignments = day?.assignments ?? []
              const isOpener = day?.opener?.id === assignment.id
              const isCloser = day?.closer?.id === assignment.id
              // The server already decided whether this shift clashes with a block.
              const blocked = assignment.unavailability
              const hasSwap = pendingSwapIds.has(assignment.id)
              const hasCover = openCoverIds.has(assignment.id)
              const others = dayAssignments.filter((entry) => entry.id !== assignment.id)

              return (
                <Card key={assignment.id} className={cn('p-4', blocked && 'border-warning/40')}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to="/app/schedule/$date"
                          params={{ date: assignment.date }}
                          className="text-sm font-semibold text-fg hover:underline"
                        >
                          {formatDateKeyLong(assignment.date)}
                        </Link>
                        <Badge size="sm">{formatDayLabel(assignment.date)}</Badge>
                        {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
                      </div>
                      <p className="mt-0.5 text-sm tabular-nums text-fg-muted">
                        {formatTimeRange(assignment.start, assignment.end)} ·{' '}
                        {formatShiftLength(assignment)}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        {isOpener && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted">
                            <LogIn className="size-3" />
                            You open up
                          </span>
                        )}
                        {isCloser && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted">
                            <LogOut className="size-3" />
                            You lock up
                          </span>
                        )}
                        {others.length > 0 && (
                          <span className="flex items-center gap-1.5">
                            <span className="text-[11px] text-fg-subtle">with</span>
                            {others.slice(0, 4).map((entry) => {
                              const member = memberById.get(entry.userId)
                              return member ? (
                                <Avatar key={entry.id} name={member.name} id={member.id} size="xs" />
                              ) : null
                            })}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      {hasSwap ? (
                        <Button asChild size="sm" variant="secondary">
                          <Link to="/app/requests">Swap pending</Link>
                        </Button>
                      ) : hasCover ? (
                        <Button asChild size="sm" variant="secondary">
                          <Link to="/app/requests">Cover requested</Link>
                        </Button>
                      ) : assignment.date > today ? (
                        <>
                          <SwapDialog
                            assignment={assignment}
                            members={data.members}
                            roles={data.roles}
                            onAskForCover={() => setCoverFor(assignment)}
                            trigger={
                              <Button size="sm" variant="secondary" icon={<ArrowLeftRight />}>
                                Swap
                              </Button>
                            }
                          />
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Handshake />}
                            onClick={() => setCoverFor(assignment)}
                          >
                            Cover
                          </Button>
                        </>
                      ) : (
                        <Badge tone="neutral">Today</Badge>
                      )}
                    </div>
                  </div>

                  {blocked && (
                    <Alert tone="warning" className="mt-3" title="You marked this day unavailable">
                      You're still on the rota for it. Trade it or ask for cover.
                    </Alert>
                  )}

                  {assignment.note && (
                    <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg">
                      {assignment.note}
                    </p>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </Section>

      {coverFor && (
        <CoverRequestDialog
          assignment={coverFor}
          open
          onOpenChange={(open) => !open && setCoverFor(null)}
        />
      )}
    </Page>
  )
}
