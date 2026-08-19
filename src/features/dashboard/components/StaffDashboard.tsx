import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  LogIn,
  LogOut,
  Users,
} from 'lucide-react'
import {
  addDays,
  formatDateKeyLong,
  formatTimeRange,
  formatWeekRange,
  startOfWeekKey,
  todayKey,
} from '@shared/dates'
import { formatShiftLength } from '@shared/shifts'
import { formatDayLabel, pluralise } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { checklistDayQuery } from '@/features/checklists/api'
import { scheduleQuery } from '@/features/schedule/api'
import { swapsQuery } from '@/features/swaps/api'
import { PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  HoursMeter,
  LoadingBlock,
  Progress,
  RoleChip,
} from '@/ui'

export function StaffDashboard() {
  const { org, user } = useSession()
  const today = todayKey()
  const thisWeek = startOfWeekKey(today, org.weekStartsOn)

  const schedule = useQuery(scheduleQuery(thisWeek, addDays(thisWeek, 20)))
  const swaps = useQuery(swapsQuery())
  const checklists = useQuery(checklistDayQuery(today))

  if (schedule.isLoading || !schedule.data) return <LoadingBlock />

  const data = schedule.data
  const memberById = new Map(data.members.map((member) => [member.id, member]))
  const roleById = new Map(data.roles.map((role) => [role.id, role]))

  const everyShift = data.schedule.flatMap((day) => day.assignments)
  const mine = everyShift
    .filter((assignment) => assignment.userId === user.id && assignment.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const next = mine[0]
  const onToday = mine.find((assignment) => assignment.date === today)

  const needsMyReply = (swaps.data ?? []).filter(
    (swap) => swap.status === 'pending' && swap.toUserId === user.id,
  )
  const myPending = (swaps.data ?? []).filter(
    (swap) => swap.status === 'pending' && swap.fromUserId === user.id,
  )

  // Hours come back per day, for the week that day belongs to.
  const hoursOn = (weekStart: string) =>
    data.schedule
      .find((day) => day.date === weekStart)
      ?.weeklyHours.find((entry) => entry.userId === user.id)?.hours ?? 0
  const thisWeekHours = hoursOn(thisWeek)
  const nextWeekHours = hoursOn(addDays(thisWeek, 7))

  // The server decides what counts as a clash — part-day blocks only count when they
  // actually overlap the shift, and that is not a rule worth having twice.
  const conflicts = mine.filter((assignment) => assignment.unavailability)

  const checklistItems =
    checklists.data?.checklists.flatMap((instance) => instance.items) ?? []
  const checklistDone = checklistItems.filter((item) => item.status !== 'todo').length

  const nextDay = next ? data.schedule.find((day) => day.date === next.date) : undefined
  const nextRole = next ? roleById.get(next.roleId) : undefined
  const nextWith = nextDay?.assignments.filter((entry) => entry.id !== next?.id) ?? []

  return (
    <>
      <PageHeader
        title={`Good ${greeting()}, ${user.name.split(' ')[0]}`}
        description={org.name}
        actions={
          <Button asChild variant="secondary">
            <Link to="/app/my/availability">Set availability</Link>
          </Button>
        }
      />

      {needsMyReply.length > 0 && (
        <Alert
          tone="info"
          title={`${pluralise(needsMyReply.length, 'swap request')} waiting on you`}
          actions={
            <Button asChild size="sm" variant="primary">
              <Link to="/app/requests">Answer now</Link>
            </Button>
          }
        >
          Accepting swaps the two shifts straight away — no manager approval needed, because
          both are the same role and length.
        </Alert>
      )}

      {conflicts.length > 0 && (
        <Alert
          tone="warning"
          title={`You're scheduled on ${pluralise(conflicts.length, 'day')} you marked unavailable`}
          actions={
            <Button asChild size="sm" variant="primary">
              <Link to="/app/my/shifts">Sort it out</Link>
            </Button>
          }
        >
          {conflicts
            .map((assignment) => formatDateKeyLong(assignment.date))
            .slice(0, 3)
            .join(', ')}
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="p-5">
          <p className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
            Your next shift
          </p>

          {next ? (
            <>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl font-semibold tracking-tight text-fg">
                  {formatDayLabel(next.date)}
                </span>
                <span className="text-lg tabular-nums text-fg-muted">
                  {formatTimeRange(next.start, next.end)}
                </span>
                <Badge tone="neutral">{formatShiftLength(next)}</Badge>
                {nextRole && <RoleChip label={nextRole.label} swatch={nextRole.swatch} />}
              </div>
              <p className="mt-1 text-sm text-fg-muted">{formatDateKeyLong(next.date)}</p>

              <div className="mt-4 flex flex-wrap items-center gap-4">
                {nextDay?.opener?.id === next.id && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                    <LogIn className="size-3.5" />
                    You open up — the opening checklist is yours
                  </span>
                )}
                {nextDay?.closer?.id === next.id && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-fg-muted">
                    <LogOut className="size-3.5" />
                    You lock up — the closing checklist is yours
                  </span>
                )}
              </div>

              {nextWith.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Users className="size-3.5 text-fg-subtle" />
                  <span className="text-xs text-fg-muted">On with</span>
                  {nextWith.map((entry) => {
                    const member = memberById.get(entry.userId)
                    return member ? (
                      <span key={entry.id} className="flex items-center gap-1.5">
                        <Avatar name={member.name} id={member.id} size="xs" />
                        <span className="text-xs text-fg">{member.name}</span>
                      </span>
                    ) : null
                  })}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Button asChild variant="primary" icon={<ArrowLeftRight />}>
                  <Link to="/app/my/shifts">Swap or get cover</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link to="/app/schedule/$date" params={{ date: next.date }}>
                    See the day
                  </Link>
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              className="border-0"
              icon={<CalendarCheck />}
              title="Nothing scheduled"
              description="You have no upcoming shifts."
            />
          )}
        </Card>

        <Card className="space-y-4 p-5">
          <p className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
            Your hours
          </p>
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
          <p className="border-t border-border pt-3 text-[11px] text-fg-muted">
            You can never be scheduled past {user.maxWeeklyHours}h in a week. A swap across a
            week boundary is refused if it would push you over.
          </p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Coming up"
          actions={
            <Button asChild size="sm" variant="ghost">
              <Link to="/app/my/shifts">All my shifts</Link>
            </Button>
          }
        >
          {mine.length === 0 ? (
            <EmptyState icon={<CalendarOff />} title="Nothing scheduled" />
          ) : (
            <Card className="divide-y divide-border">
              {mine.slice(0, 5).map((assignment) => {
                const role = roleById.get(assignment.roleId)
                return (
                  <Link
                    key={assignment.id}
                    to="/app/schedule/$date"
                    params={{ date: assignment.date }}
                    className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">
                        {formatDayLabel(assignment.date)}
                      </span>
                      <span className="block text-[11px] tabular-nums text-fg-muted">
                        {formatTimeRange(assignment.start, assignment.end)}
                      </span>
                    </span>
                    {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
                  </Link>
                )
              })}
            </Card>
          )}
        </Section>

        <Section
          title={onToday ? "Today's checklists" : 'Checklists today'}
          actions={
            <Button asChild size="sm" variant="ghost">
              <Link to="/app/checklists">Open</Link>
            </Button>
          }
        >
          {checklistItems.length === 0 ? (
            <EmptyState icon={<ClipboardCheck />} title="No checklists today" />
          ) : (
            <Card className="space-y-3 p-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-fg">
                  {checklistDone} of {checklistItems.length} done
                </span>
                {onToday && <Badge tone="primary" size="sm">You're on today</Badge>}
              </div>
              <Progress
                value={checklistDone}
                max={checklistItems.length}
                tone={checklistDone === checklistItems.length ? 'success' : 'primary'}
              />
              <p className="text-[11px] text-fg-muted">
                Anyone on shift can tick an item off and record who actually did it.
              </p>
            </Card>
          )}
        </Section>
      </div>

      {myPending.length > 0 && (
        <Section title="Swaps you've offered">
          <Card className="divide-y divide-border">
            {myPending.map((swap) => (
              <div key={swap.id} className="flex items-center gap-2 px-4 py-2.5">
                <ArrowLeftRight className="size-3.5 shrink-0 text-fg-subtle" />
                <span className="min-w-0 flex-1 truncate text-sm text-fg">
                  Waiting on {memberById.get(swap.toUserId)?.name}
                </span>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/app/requests">View</Link>
                </Button>
              </div>
            ))}
          </Card>
        </Section>
      )}
    </>
  )
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}
