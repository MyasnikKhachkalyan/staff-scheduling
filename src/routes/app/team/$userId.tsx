import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { CalendarOff, ChevronLeft, Pencil, RotateCw, UserMinus } from 'lucide-react'
import {
  addDays,
  WEEKDAY_LABELS,
  formatDateKeyShort,
  formatTimeRange,
  startOfWeekKey,
  todayKey,
} from '@shared/dates'
import { formatHours, shiftHours } from '@shared/shifts'
import { useSession } from '@/features/auth/api'
import { memberQuery } from '@/features/team/api'
import { EditMemberDialog } from '@/features/team/components/EditMemberDialog'
import { ReactivateMemberDialog } from '@/features/team/components/ReactivateMemberDialog'
import { RemoveMemberDialog } from '@/features/team/components/RemoveMemberDialog'
import { Page, PageHeader, Section } from '@/layouts/PageHeader'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  HoursMeter,
  LoadingBlock,
  RoleChip,
  Stat,
  Table,
  Td,
  Th,
} from '@/ui'

export const Route = createFileRoute('/app/team/$userId')({ component: MemberPage })

function MemberPage() {
  const { userId } = Route.useParams()
  const { user, org, roles, isManager } = useSession()
  /*
    Eight weeks either side: the profile shows what they have worked as well as what is
    coming. Deliberately inside the service's 120-day ceiling on a schedule range — ask for
    more and it refuses the whole query.
  */
  const { data, isLoading } = useQuery(
    memberQuery(userId, addDays(todayKey(), -56), addDays(todayKey(), 56)),
  )

  if (isLoading || !data) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const { member, assignments, availability } = data
  const roleById = new Map(roles.map((role) => [role.id, role]))
  const today = todayKey()
  const thisWeek = startOfWeekKey(today, org.weekStartsOn)

  // Booked hours come from the schedule, which counts them the way the caps do.
  const thisWeekHours = data.weeklyHours.get(thisWeek) ?? 0
  const upcoming = assignments
    .filter((assignment) => assignment.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  const past = assignments.filter((assignment) => assignment.date < today)

  return (
    <Page>
      <Link
        to="/app/team"
        className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg"
      >
        <ChevronLeft className="size-4" />
        Team
      </Link>

      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Avatar name={member.name} id={member.id} size="xl" />
            {member.name}
          </span>
        }
        description={member.email}
        meta={
          <>
            {member.roles.map((role) => (
              <RoleChip key={role.id} label={role.label} swatch={role.swatch} />
            ))}
            {member.status !== 'active' && <Badge tone="danger">No longer on the team</Badge>}
          </>
        }
        actions={
          isManager && (
            <div className="flex flex-wrap gap-2">
              <EditMemberDialog
                member={member}
                roles={roles}
                currentWeekHours={thisWeekHours}
                trigger={
                  <Button icon={<Pencil />}>
                    Edit
                  </Button>
                }
              />
              {member.status !== 'active' ? (
                <ReactivateMemberDialog
                  member={member}
                  trigger={
                    <Button variant="primary" icon={<RotateCw />}>
                      Bring back
                    </Button>
                  }
                />
              ) : (
                /* Not offered for yourself: removal revokes their sessions. */
                member.id !== user.id && (
                  <RemoveMemberDialog
                    member={member}
                    upcomingShifts={upcoming.length}
                    trigger={
                      <Button variant="danger" icon={<UserMinus />}>
                        Remove
                      </Button>
                    }
                  />
                )
              )}
            </div>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          label="Weekly hours cap"
          value={formatHours(member.maxWeeklyHours)}
          hint="Hard limit — the schedule refuses to book past it."
        />
        <Stat
          label="Booked this week"
          value={formatHours(thisWeekHours)}
          tone={thisWeekHours >= member.maxWeeklyHours ? 'warning' : 'neutral'}
          hint={
            thisWeekHours >= member.maxWeeklyHours
              ? 'At capacity — no more shifts can be added'
              : `${formatHours(member.maxWeeklyHours - thisWeekHours)} of headroom`
          }
        />
        <Stat label="Upcoming shifts" value={upcoming.length} hint={`${past.length} worked`} />
      </div>

      <Card className="p-4">
        <HoursMeter
          hours={thisWeekHours}
          max={member.maxWeeklyHours}
          label={`Week of ${formatDateKeyShort(thisWeek)}`}
        />
      </Card>

      <Section title="Upcoming shifts">
        {upcoming.length === 0 ? (
          <EmptyState title="Nothing scheduled" description="They have no future shifts." />
        ) : (
          <Card>
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Time</Th>
                  <Th>Working as</Th>
                  <Th>Length</Th>
                </tr>
              </thead>
              <tbody>
                {upcoming.slice(0, 12).map((assignment) => {
                  const role = roleById.get(assignment.roleId)
                  return (
                    <tr key={assignment.id}>
                      <Td>
                        <Link
                          to="/app/schedule/$date"
                          params={{ date: assignment.date }}
                          className="text-sm font-medium text-fg hover:underline"
                        >
                          {formatDateKeyShort(assignment.date)}
                        </Link>
                      </Td>
                      <Td className="text-sm tabular-nums text-fg-muted">
                        {formatTimeRange(assignment.start, assignment.end)}
                      </Td>
                      <Td>
                        {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
                      </Td>
                      <Td className="text-sm tabular-nums text-fg-muted">
                        {formatHours(shiftHours(assignment))}
                      </Td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          </Card>
        )}
      </Section>

      <Section
        title="Unavailable"
        description="Days they've blocked out. The assign picker warns before scheduling over these."
      >
        {availability.length === 0 ? (
          <EmptyState
            icon={<CalendarOff />}
            title="No blocks set"
            description="They're available every day as far as the schedule is concerned."
          />
        ) : (
          <Card className="divide-y divide-border">
            {availability.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="text-sm text-fg">
                  {entry.scope === 'date'
                    ? formatDateKeyShort(entry.date!)
                    : `Every ${WEEKDAY_LABELS[entry.weekday!]}`}
                </span>
                <span className="text-xs text-fg-muted">{entry.label}</span>
              </div>
            ))}
          </Card>
        )}
      </Section>
    </Page>
  )
}
