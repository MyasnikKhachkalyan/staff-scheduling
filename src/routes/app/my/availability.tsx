import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarOff, Repeat, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { describeUnavailability } from '@shared/availability'
import {
  WEEKDAY_LABELS,
  formatDateKeyLong,
  formatDateKeyShort,
  formatTimeRange,
  orderedWeekdays,
  todayKey,
  weekdayOf,
} from '@shared/dates'
import type { Assignment, DateKey, Weekday } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { useSession } from '@/features/auth/api'
import {
  availabilityQuery,
  useCreateAvailability,
  useDeleteAvailability,
} from '@/features/availability/api'
import { memberQuery } from '@/features/team/api'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Alert,
  Button,
  Calendar,
  Card,
  EmptyState,
  IconButton,
  Input,
  LoadingBlock,
  Switch,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/my/availability')({ component: MyAvailabilityPage })

function MyAvailabilityPage() {
  const { org, user } = useSession()
  const { toast } = useToast()
  const today = todayKey()

  const availability = useQuery(availabilityQuery(org.id, user.id))
  const profile = useQuery(memberQuery(user.id))
  const create = useCreateAvailability(org.id)
  const remove = useDeleteAvailability()

  const [month, setMonth] = useState(today)
  const [reason, setReason] = useState('')
  const [conflicts, setConflicts] = useState<Assignment[]>([])

  if (availability.isLoading) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const entries = availability.data ?? []
  const dateBlocks = entries
    .filter((entry) => entry.scope === 'date')
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const weekdayBlocks = entries.filter((entry) => entry.scope === 'weekday')
  const blockedDates = new Set(dateBlocks.map((entry) => entry.date!))
  const blockedWeekdays = new Set(weekdayBlocks.map((entry) => entry.weekday!))

  const shiftDates = new Set((profile.data?.assignments ?? []).map((a) => a.date))

  function toggleDate(date: DateKey) {
    const existing = dateBlocks.find((entry) => entry.date === date)
    if (existing) {
      remove.mutate(existing.id)
      return
    }

    create.mutate(
      { scope: 'date', date, allDay: true, reason: reason || undefined },
      {
        onSuccess: ({ conflicts: found }) => {
          setConflicts(found)
          setReason('')
          toast({
            title: `${formatDateKeyShort(date)} blocked`,
            description:
              found.length > 0
                ? "You're already scheduled that day — sort it out below."
                : "You won't be scheduled that day.",
            tone: found.length > 0 ? 'warning' : 'success',
          })
        },
        onError: (error) =>
          toast({
            title: 'Could not block that day',
            description: error instanceof ApiError ? error.message : undefined,
            tone: 'danger',
          }),
      },
    )
  }

  function toggleWeekday(weekday: Weekday, on: boolean) {
    const existing = weekdayBlocks.find((entry) => entry.weekday === weekday)
    if (!on && existing) {
      remove.mutate(existing.id)
      return
    }
    if (on && !existing) {
      create.mutate(
        { scope: 'weekday', weekday, allDay: true },
        {
          onSuccess: ({ conflicts: found }) => {
            setConflicts(found)
            toast({ title: `${WEEKDAY_LABELS[weekday]}s blocked` })
          },
        },
      )
    }
  }

  return (
    <Page>
      <PageHeader
        title="My availability"
        description="Days you block here are kept off your schedule — a manager gets a warning before scheduling over one."
      />

      {conflicts.length > 0 && (
        <Alert
          tone="warning"
          title="You're already on the rota for a day you just blocked"
          actions={
            <>
              <Button asChild size="sm" variant="primary">
                <Link to="/app/my/shifts">Swap or ask for cover</Link>
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setConflicts([])}>
                Dismiss
              </Button>
            </>
          }
        >
          <ul className="space-y-0.5">
            {conflicts.map((assignment) => (
              <li key={assignment.id}>
                {formatDateKeyLong(assignment.date)} ·{' '}
                {formatTimeRange(assignment.start, assignment.end)}
              </li>
            ))}
          </ul>
          Blocking the day doesn't remove the shift. You still need to trade it or ask a
          manager for cover.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Card className="p-4">
          <Calendar
            month={month}
            onMonthChange={setMonth}
            weekStartsOn={org.weekStartsOn}
            selected={[...blockedDates]}
            isDisabled={(date) => date < today}
            onSelect={toggleDate}
            renderMarker={(date) => {
              const working = shiftDates.has(date)
              const recurring = blockedWeekdays.has(weekdayOf(date))
              if (!working && !recurring) return null
              return (
                <span className="mt-0.5 flex gap-0.5">
                  {working && <span className="size-1 rounded-full bg-primary" />}
                  {recurring && <span className="size-1 rounded-full bg-fg-subtle" />}
                </span>
              )
            }}
          />
          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <Input
              placeholder="Reason (optional) — applied to the next day you tap"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="text-xs"
            />
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-primary" /> scheduled
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-fg-subtle" /> recurring block
              </span>
              <span>Tap a date to block or unblock it</span>
            </p>
          </div>
        </Card>

        <div className="space-y-6">
          <Section
            title="Every week"
            description="For days you can never work — a class, a second job."
          >
            <Card className="divide-y divide-border">
              {orderedWeekdays(org.weekStartsOn).map((weekday) => (
                <div key={weekday} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-sm text-fg">{WEEKDAY_LABELS[weekday]}</span>
                  <div className="flex items-center gap-2">
                    {blockedWeekdays.has(weekday) && (
                      <span className="flex items-center gap-1 text-[11px] text-fg-muted">
                        <Repeat className="size-3" />
                        Never scheduled
                      </span>
                    )}
                    <Switch
                      checked={blockedWeekdays.has(weekday)}
                      onCheckedChange={(on) => toggleWeekday(weekday, on)}
                      aria-label={`Block every ${WEEKDAY_LABELS[weekday]}`}
                    />
                  </div>
                </div>
              ))}
            </Card>
          </Section>

          <Section title="Blocked dates">
            {dateBlocks.filter((entry) => entry.date! >= today).length === 0 ? (
              <EmptyState
                icon={<CalendarOff />}
                title="Nothing blocked ahead"
                description="Tap a date on the calendar to keep it off your schedule."
              />
            ) : (
              <Card className="divide-y divide-border">
                {dateBlocks
                  .filter((entry) => entry.date! >= today)
                  .map((entry) => {
                    const clash = shiftDates.has(entry.date!)
                    return (
                      <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-fg">{formatDateKeyLong(entry.date!)}</p>
                          <p className="text-xs text-fg-muted">{describeUnavailability(entry)}</p>
                        </div>
                        {clash && (
                          <span className="flex items-center gap-1 text-[11px] text-warning">
                            <TriangleAlert className="size-3.5" />
                            Still on the rota
                          </span>
                        )}
                        <IconButton
                          label="Remove block"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => remove.mutate(entry.id)}
                        >
                          <Trash2 />
                        </IconButton>
                      </div>
                    )
                  })}
              </Card>
            )}
          </Section>
        </div>
      </div>
    </Page>
  )
}
