import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  CalendarX2,
  ClipboardCheck,
  Handshake,
  TriangleAlert,
  UserRoundX,
  Users,
} from 'lucide-react'
import { findUnavailability } from '@shared/availability'
import { describeShortfall } from '@shared/coverage'
import {
  addDays,
  formatDateKeyShort,
  formatTimeRange,
  startOfWeekKey,
  todayKey,
  weekDateKeys,
  WEEKDAY_SHORT,
  parseDateKey,
} from '@shared/dates'
import { deriveRoster, formatHours } from '@shared/shifts'
import type { SchedulePayload } from '@shared/api'
import { cn } from '@/lib/cn'
import { pluralise } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { checklistDayQuery } from '@/features/checklists/api'
import { coverRequestsQuery } from '@/features/cover/api'
import { scheduleQuery } from '@/features/schedule/api'
import { swapsQuery } from '@/features/swaps/api'
import { PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CoverageMeter,
  EmptyState,
  LoadingBlock,
  Progress,
  RoleChip,
  Stat,
} from '@/ui'

export function ManagerDashboard() {
  const { org, user } = useSession()
  const today = todayKey()
  const thisWeek = startOfWeekKey(today, org.weekStartsOn)

  const schedule = useQuery(scheduleQuery(org.id, thisWeek, addDays(thisWeek, 13)))
  const covers = useQuery(coverRequestsQuery(org.id))
  const swaps = useQuery(swapsQuery(org.id))
  const checklists = useQuery(checklistDayQuery(org.id, today))

  if (schedule.isLoading || !schedule.data) return <LoadingBlock />

  const data = schedule.data
  const memberById = new Map(data.members.map((member) => [member.id, member]))
  const roleById = new Map(data.roles.map((role) => [role.id, role]))

  const weekDates = weekDateKeys(thisWeek)
  const weekCoverage = data.coverage.filter((day) => weekDates.includes(day.date))
  const shortDays = weekCoverage.filter((day) => day.status === 'short')
  const todayCoverage = data.coverage.find((day) => day.date === today)
  const todayAssignments = data.assignments.filter((assignment) => assignment.date === today)
  const roster = deriveRoster(todayAssignments)

  const openCovers = (covers.data ?? []).filter((request) => request.status === 'open')
  const pendingSwaps = (swaps.data ?? []).filter((swap) => swap.status === 'pending')

  const weekHours = data.weeklyHours[thisWeek] ?? {}
  const atCap = data.members.filter(
    (member) => member.status === 'active' && (weekHours[member.id] ?? 0) >= member.maxWeeklyHours,
  )

  // Someone rostered on a day they've blocked out — a problem the schedule can surface but
  // only a person can resolve.
  const conflicts = data.assignments
    .filter((assignment) => assignment.date > today)
    .map((assignment) => ({
      assignment,
      block: findUnavailability(
        data.availability,
        assignment.userId,
        assignment.date,
        assignment,
      ),
    }))
    .filter((entry) => entry.block)

  const checklistItems = checklists.data?.instances.flatMap((instance) => instance.items) ?? []
  const checklistDone = checklistItems.filter((item) => item.status !== 'todo').length

  return (
    <>
      <PageHeader
        title={`Good ${greeting()}, ${user.name.split(' ')[0]}`}
        description={`${org.name} · ${formatDateKeyShort(today)}`}
        actions={
          <Button asChild variant="primary">
            <Link to="/app/schedule">Open the schedule</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="On today"
          icon={<Users className="size-3.5" />}
          value={todayCoverage?.total ?? 0}
          tone={todayCoverage?.status === 'short' ? 'warning' : 'neutral'}
          hint={`Minimum ${todayCoverage?.minTotal ?? 0}`}
        />
        <Stat
          label="Short days this week"
          icon={<TriangleAlert className="size-3.5" />}
          value={shortDays.length}
          tone={shortDays.length > 0 ? 'warning' : 'success'}
          hint={shortDays.length === 0 ? 'Every day covered' : 'Needs someone with headroom'}
        />
        <Stat
          label="Needing cover"
          icon={<Handshake className="size-3.5" />}
          value={openCovers.length}
          tone={openCovers.length > 0 ? 'warning' : 'neutral'}
          hint={openCovers.length > 0 ? 'Waiting on you' : 'Nothing outstanding'}
        />
        <Stat
          label="At their cap"
          icon={<UserRoundX className="size-3.5" />}
          value={atCap.length}
          hint={
            atCap.length > 0
              ? atCap.map((member) => member.name.split(' ')[0]).join(', ')
              : 'Everyone has headroom'
          }
        />
      </div>

      {openCovers.length > 0 && (
        <Alert
          tone="warning"
          title={`${pluralise(openCovers.length, 'person needs', 'people need')} cover`}
          actions={
            <Button asChild size="sm" variant="primary">
              <Link to="/app/requests">Resolve them</Link>
            </Button>
          }
        >
          They reached you because no equivalent swap existed. Reassigning still respects
          everyone's weekly cap.
        </Alert>
      )}

      <Section
        title="This week at a glance"
        actions={
          <Button asChild size="sm" variant="ghost">
            <Link to="/app/schedule">See the grid</Link>
          </Button>
        }
      >
        <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {weekCoverage.map((day) => (
            <Link
              key={day.date}
              to="/app/schedule/$date"
              params={{ date: day.date }}
              className={cn(
                'rounded-card border bg-surface p-3 transition-colors hover:border-border-strong',
                day.status === 'short' ? 'border-warning/40' : 'border-border',
                day.date === today && 'ring-1 ring-primary',
              )}
            >
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                  {WEEKDAY_SHORT[parseDateKey(day.date).getDay()]}
                </span>
                <span
                  className={cn(
                    'text-sm font-semibold tabular-nums',
                    day.date === today ? 'text-primary' : 'text-fg',
                  )}
                >
                  {parseDateKey(day.date).getDate()}
                </span>
              </div>
              <CoverageMeter coverage={day} roles={data.roles} compact />
            </Link>
          ))}
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="On today">
          {roster.sorted.length === 0 ? (
            <EmptyState icon={<Users />} title="Nobody is scheduled today" />
          ) : (
            <Card className="divide-y divide-border">
              {roster.sorted.map((assignment) => {
                const member = memberById.get(assignment.userId)
                const role = roleById.get(assignment.roleId)
                return (
                  <div key={assignment.id} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar name={member?.name ?? '?'} id={assignment.userId} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">
                        {member?.name}
                      </span>
                      <span className="block text-[11px] tabular-nums text-fg-muted">
                        {formatTimeRange(assignment.start, assignment.end)}
                      </span>
                    </span>
                    {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
                    {roster.opener?.id === assignment.id && <Badge size="sm" tone="info">Opens</Badge>}
                    {roster.closer?.id === assignment.id && <Badge size="sm" tone="info">Closes</Badge>}
                  </div>
                )
              })}
            </Card>
          )}
        </Section>

        <div className="space-y-6">
          <Section
            title="Today's checklists"
            actions={
              <Button asChild size="sm" variant="ghost">
                <Link to="/app/checklists">Open</Link>
              </Button>
            }
          >
            {checklistItems.length === 0 ? (
              <EmptyState icon={<ClipboardCheck />} title="No checklists today" />
            ) : (
              <Card className="space-y-2 p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-fg">
                    {checklistDone} of {checklistItems.length} done
                  </span>
                  <span className="text-xs text-fg-muted">
                    {checklists.data?.instances.length} list
                    {checklists.data?.instances.length === 1 ? '' : 's'}
                  </span>
                </div>
                <Progress
                  value={checklistDone}
                  max={checklistItems.length}
                  tone={checklistDone === checklistItems.length ? 'success' : 'primary'}
                />
              </Card>
            )}
          </Section>

          {pendingSwaps.length > 0 && (
            <Section title="Swaps in flight">
              <Card className="divide-y divide-border">
                {pendingSwaps.slice(0, 4).map((swap) => (
                  <div key={swap.id} className="flex items-center gap-2 px-4 py-2.5">
                    <ArrowLeftRight className="size-3.5 shrink-0 text-fg-subtle" />
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">
                      {memberById.get(swap.fromUserId)?.name} ⇄{' '}
                      {memberById.get(swap.toUserId)?.name}
                    </span>
                    <Badge size="sm">awaiting reply</Badge>
                  </div>
                ))}
              </Card>
              <p className="text-[11px] text-fg-muted">
                These settle between the two people. Cover is unaffected either way.
              </p>
            </Section>
          )}
        </div>
      </div>

      {shortDays.length > 0 && (
        <Section title="Days below their minimum">
          <Card className="divide-y divide-border">
            {shortDays.map((day) => (
              <div key={day.date} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <TriangleAlert className="size-4 shrink-0 text-warning" />
                <span className="text-sm font-medium text-fg">
                  {formatDateKeyShort(day.date)}
                </span>
                <span className="flex-1 text-xs text-fg-muted">
                  {describeShortfall(day, data.roles).join(' · ')}
                </span>
                <Button asChild size="sm" variant="secondary">
                  <Link to="/app/schedule/$date" params={{ date: day.date }}>
                    Fix the day
                  </Link>
                </Button>
              </div>
            ))}
          </Card>
        </Section>
      )}

      {conflicts.length > 0 && (
        <Section
          title="Scheduled on a day they blocked"
          description="They asked not to work these. They can trade the shift, or you can reassign it."
        >
          <Card className="divide-y divide-border">
            {conflicts.slice(0, 6).map(({ assignment, block }) => {
              const member = memberById.get(assignment.userId)
              return (
                <div key={assignment.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <CalendarX2 className="size-4 shrink-0 text-warning" />
                  <Avatar name={member?.name ?? '?'} id={assignment.userId} size="xs" />
                  <span className="text-sm text-fg">{member?.name}</span>
                  <span className="text-xs text-fg-muted">
                    {formatDateKeyShort(assignment.date)} ·{' '}
                    {formatTimeRange(assignment.start, assignment.end)}
                  </span>
                  {block?.reason && (
                    <span className="text-xs text-fg-subtle">“{block.reason}”</span>
                  )}
                  <span className="flex-1" />
                  <Button asChild size="sm" variant="ghost">
                    <Link to="/app/schedule/$date" params={{ date: assignment.date }}>
                      Open
                    </Link>
                  </Button>
                </div>
              )
            })}
          </Card>
        </Section>
      )}

      <TeamCapacity schedule={data} weekKey={thisWeek} />
    </>
  )
}

function TeamCapacity({ schedule, weekKey }: { schedule: SchedulePayload; weekKey: string }) {
  const hours = schedule.weeklyHours[weekKey] ?? {}
  const withHeadroom = schedule.members
    .filter((member) => member.status === 'active')
    .map((member) => ({
      member,
      hours: hours[member.id] ?? 0,
      headroom: member.maxWeeklyHours - (hours[member.id] ?? 0),
    }))
    .sort((a, b) => b.headroom - a.headroom)

  return (
    <Section
      title="Who has hours left this week"
      description="The order to think about when a day needs filling."
    >
      <Card className="divide-y divide-border">
        {withHeadroom.slice(0, 5).map(({ member, hours: booked, headroom }) => (
          <div key={member.id} className="flex items-center gap-3 px-4 py-2.5">
            <Avatar name={member.name} id={member.id} size="xs" />
            <span className="min-w-0 flex-1 truncate text-sm text-fg">{member.name}</span>
            <span className="text-xs tabular-nums text-fg-muted">
              {formatHours(booked)} of {formatHours(member.maxWeeklyHours)}
            </span>
            <Badge tone={headroom <= 0 ? 'danger' : headroom < 8 ? 'warning' : 'success'} size="sm">
              {headroom <= 0 ? 'Full' : `${formatHours(headroom)} left`}
            </Badge>
          </div>
        ))}
      </Card>
    </Section>
  )
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}
