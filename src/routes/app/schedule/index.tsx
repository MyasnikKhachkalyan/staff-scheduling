import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, CopyPlus, Eraser } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  addDays,
  formatWeekRange,
  parseDateKey,
  startOfWeekKey,
  toDateKey,
  todayKey,
} from '@shared/dates'
import type { Assignment, DateKey } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { cn } from '@/lib/cn'
import { pluralise } from '@/lib/format'
import { useSession } from '@/features/auth/api'
import { scheduleQuery, useBulkAssignments } from '@/features/schedule/api'
import { ShiftSheet } from '@/features/schedule/components/ShiftSheet'
import { WeekGrid } from '@/features/schedule/components/WeekGrid'
import { Page, PageHeader } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Calendar,
  Card,
  ConfirmDialog,
  HoursMeter,
  IconButton,
  LoadingBlock,
  SegmentedControl,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/schedule/')({ component: SchedulePage })

type View = 'week' | 'month'

function SchedulePage() {
  const { org, user, isManager } = useSession()
  const { toast } = useToast()
  const navigate = useNavigate()

  const today = todayKey()
  const [weekStart, setWeekStart] = useState(() => startOfWeekKey(today, org.weekStartsOn))
  const [view, setView] = useState<View>('week')
  const [month, setMonth] = useState(today)
  const [selected, setSelected] = useState<Assignment | null>(null)

  // The month view needs whole weeks either side of the month to colour its edge cells.
  const range = useMemo(() => {
    if (view === 'week') return { from: weekStart, to: addDays(weekStart, 6) }
    const monthDate = parseDateKey(month)
    const first = toDateKey(new Date(monthDate.getFullYear(), monthDate.getMonth(), 1))
    const gridStart = startOfWeekKey(first, org.weekStartsOn)
    return { from: gridStart, to: addDays(gridStart, 41) }
  }, [view, weekStart, month, org.weekStartsOn])

  const schedule = useQuery(scheduleQuery(range.from, range.to))
  const bulk = useBulkAssignments()

  if (schedule.isLoading || !schedule.data) {
    return (
      <Page>
        <LoadingBlock label="Loading the schedule…" />
      </Page>
    )
  }

  const data = schedule.data
  const weekHours = new Map(
    (data.schedule.find((day) => day.date === weekStart)?.weeklyHours ?? []).map((entry) => [
      entry.userId,
      entry.hours,
    ]),
  )
  const shortDays = data.schedule.filter((day) => day.coverage.status === 'short')
  const isCurrentWeek = weekStart === startOfWeekKey(today, org.weekStartsOn)

  return (
    <Page>
      <PageHeader
        title="Schedule"
        description={
          view === 'week'
            ? formatWeekRange(weekStart)
            : parseDateKey(month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
        }
        actions={
          <>
            <SegmentedControl
              aria-label="Schedule view"
              size="sm"
              value={view}
              onValueChange={setView}
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
              ]}
            />

            {view === 'week' && (
              <div className="flex items-center gap-1">
                <IconButton
                  label="Previous week"
                  variant="secondary"
                  size="icon-sm"
                  onClick={() => setWeekStart(addDays(weekStart, -7))}
                >
                  <ChevronLeft />
                </IconButton>
                <Button
                  size="sm"
                  variant={isCurrentWeek ? 'subtle' : 'secondary'}
                  onClick={() => setWeekStart(startOfWeekKey(today, org.weekStartsOn))}
                >
                  Today
                </Button>
                <IconButton
                  label="Next week"
                  variant="secondary"
                  size="icon-sm"
                  onClick={() => setWeekStart(addDays(weekStart, 7))}
                >
                  <ChevronRight />
                </IconButton>
              </div>
            )}

            {isManager && view === 'week' && (
              <>
                <Button
                  size="sm"
                  icon={<CopyPlus />}
                  loading={bulk.isPending && bulk.variables?.action === 'copy-week'}
                  onClick={() =>
                    bulk.mutate(
                      {
                        action: 'copy-week',
                        sourceWeek: addDays(weekStart, -7),
                        targetWeek: weekStart,
                      },
                      {
                        onSuccess: (result) =>
                          toast({
                            title: `${pluralise(result.created, 'shift')} copied`,
                            description:
                              result.skipped.length > 0
                                ? `${pluralise(result.skipped.length, 'shift')} skipped — ${result.skipped[0]?.reason}`
                                : 'From the week before.',
                            tone: result.skipped.length > 0 ? 'warning' : 'success',
                          }),
                        onError: (error) =>
                          toast({
                            title: 'Could not copy the week',
                            description: error instanceof GraphQLError ? error.message : undefined,
                            tone: 'danger',
                          }),
                      },
                    )
                  }
                >
                  Copy last week
                </Button>

                <ConfirmDialog
                  destructive
                  title="Clear this week?"
                  description="Every shift in this week is removed. Nobody is notified — treat it as editing a week you haven't published."
                  confirmLabel="Clear the week"
                  onConfirm={() =>
                    new Promise<void>((resolve) => {
                      bulk.mutate(
                        { action: 'clear-week', targetWeek: weekStart },
                        {
                          onSuccess: (result) => {
                            // `removed`, not `created` — a clear reports what it took away.
                            toast({ title: `${pluralise(result.removed, 'shift')} removed` })
                            resolve()
                          },
                          onError: () => resolve(),
                        },
                      )
                    })
                  }
                  trigger={
                    <Button size="sm" variant="ghost" icon={<Eraser />}>
                      Clear
                    </Button>
                  }
                />
              </>
            )}
          </>
        }
      />

      {view === 'week' && shortDays.length > 0 && (
        <Alert
          tone="warning"
          title={`${pluralise(shortDays.length, 'day')} below the minimum this week`}
        >
          {/* The server phrases the shortfall — "1 short of 2 Tech Support" — so this only
              has to say which day. */}
          {shortDays
            .map((day) => {
              const weekday = parseDateKey(day.date).toLocaleDateString('en-GB', {
                weekday: 'short',
              })
              const reasons =
                day.shortfallReasons.join(', ') || `${day.coverage.shortTotal} short`
              return `${weekday}: ${reasons}`
            })
            .join(' · ')}
        </Alert>
      )}

      {view === 'week' ? (
        <div className="grid gap-4 xl:grid-cols-[13rem_1fr]">
          <Card className="order-2 h-fit p-3 xl:order-1">
            <p className="mb-2 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
              Hours this week
            </p>
            <div className="space-y-2.5">
              {data.members
                .filter((member) => member.status === 'active')
                .map((member) => {
                  const hours = weekHours.get(member.id) ?? 0
                  const atCap = hours >= member.maxWeeklyHours
                  return (
                    <Link
                      key={member.id}
                      to="/app/team/$userId"
                      params={{ userId: member.id }}
                      className="block rounded-md px-1 py-0.5 transition-colors hover:bg-surface-2"
                    >
                      <HoursMeter
                        hours={hours}
                        max={member.maxWeeklyHours}
                        label={
                          <span className="flex items-center gap-1.5">
                            <Avatar name={member.name} id={member.id} size="xs" />
                            <span
                              className={cn(
                                'truncate',
                                member.id === user.id && 'font-semibold',
                              )}
                            >
                              {member.name}
                            </span>
                            {atCap && (
                              <Badge tone="danger" size="sm">
                                Full
                              </Badge>
                            )}
                          </span>
                        }
                      />
                    </Link>
                  )
                })}
            </div>
            <p className="mt-3 border-t border-border pt-2 text-[11px] text-fg-subtle">
              Nobody can be scheduled past their cap.{' '}
              {isManager && (
                <Link to="/app/team" className="font-medium text-primary hover:underline">
                  Change a cap
                </Link>
              )}
            </p>
          </Card>

          <div className="order-1 min-w-0 xl:order-2">
            <WeekGrid weekStart={weekStart} schedule={data} onSelectAssignment={setSelected} />
          </div>
        </div>
      ) : (
        <Card className="p-4">
          <MonthOverview
            month={month}
            onMonthChange={setMonth}
            schedule={data}
            onSelectDate={(date) => void navigate({ to: '/app/schedule/$date', params: { date } })}
          />
        </Card>
      )}

      <ShiftSheet assignment={selected} schedule={data} onClose={() => setSelected(null)} />
    </Page>
  )
}

function MonthOverview({
  month,
  onMonthChange,
  schedule,
  onSelectDate,
}: {
  month: DateKey
  onMonthChange: (month: DateKey) => void
  schedule: Parameters<typeof WeekGrid>[0]['schedule']
  onSelectDate: (date: DateKey) => void
}) {
  const { org } = useSession()
  const dayByDate = new Map(schedule.schedule.map((day) => [day.date, day]))

  return (
    <div className="flex flex-col items-center gap-4">
      <Calendar
        className="w-full max-w-md"
        month={month}
        onMonthChange={onMonthChange}
        weekStartsOn={org.weekStartsOn}
        onSelect={onSelectDate}
        renderMarker={(date) => {
          // The query already spans the whole month grid, so every visible date has a
          // server-computed coverage; a date without one is outside the range and gets no
          // marker rather than a guess.
          const coverage = dayByDate.get(date)?.coverage
          if (!coverage || (coverage.total === 0 && coverage.minTotal === 0)) return null
          return (
            <span
              className={cn(
                'mt-0.5 h-1 w-4 rounded-full',
                coverage.status === 'short' ? 'bg-warning' : 'bg-success/60',
              )}
            />
          )
        }}
      />
      <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-fg-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-1 w-4 rounded-full bg-success/60" /> minimums met
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1 w-4 rounded-full bg-warning" /> short
        </span>
        <span>Pick a day to open it</span>
      </p>
    </div>
  )
}
