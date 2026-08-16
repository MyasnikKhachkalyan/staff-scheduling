import { Plus } from 'lucide-react'
import { useState } from 'react'
import type { SchedulePayload } from '@shared/api'
import { WEEKDAY_SHORT, parseDateKey, todayKey, weekDateKeys } from '@shared/dates'
import { deriveRoster } from '@shared/shifts'
import type { Assignment, DateKey, ID } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { useUpdateAssignment } from '../api'
import { AssignDialog } from './AssignDialog'
import { ShiftCard } from './ShiftCard'
import { Badge, Button, CoverageMeter, useToast } from '@/ui'
import { Link } from '@tanstack/react-router'

export function WeekGrid({
  weekStart,
  schedule,
  onSelectAssignment,
}: {
  weekStart: DateKey
  schedule: SchedulePayload
  onSelectAssignment: (assignment: Assignment) => void
}) {
  const { user, isManager } = useSession()
  const { toast } = useToast()
  const moveShift = useUpdateAssignment()
  const [dragOver, setDragOver] = useState<DateKey | null>(null)

  const today = todayKey()
  const dates = weekDateKeys(weekStart)

  const memberById = new Map(schedule.members.map((member) => [member.id, member]))
  const roleById = new Map(schedule.roles.map((role) => [role.id, role]))
  const coverageByDate = new Map(schedule.coverage.map((day) => [day.date, day]))
  const swapAssignmentIds = new Set(
    schedule.swaps.flatMap((swap) => [swap.fromAssignmentId, swap.toAssignmentId]),
  )
  const coverAssignmentIds = new Set(schedule.coverRequests.map((request) => request.assignmentId))

  function drop(date: DateKey, assignmentId: ID) {
    setDragOver(null)
    const assignment = schedule.assignments.find((entry) => entry.id === assignmentId)
    if (!assignment || assignment.date === date) return

    moveShift.mutate(
      { assignmentId, date },
      {
        onSuccess: () => toast({ title: 'Shift moved', tone: 'success' }),
        // The API is the authority on caps and clashes, so a refused move surfaces its
        // reason rather than the UI trying to predict it.
        onError: (error) =>
          toast({
            title: 'Could not move that shift',
            description: error instanceof ApiError ? error.message : undefined,
            tone: 'danger',
          }),
      },
    )
  }

  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
      {dates.map((date) => {
        const dayAssignments = schedule.assignments.filter(
          (assignment) => assignment.date === date,
        )
        const roster = deriveRoster(dayAssignments)
        const coverage = coverageByDate.get(date)
        const isToday = date === today
        const isPast = date < today

        return (
          <div
            key={date}
            onDragOver={(event) => {
              if (!isManager) return
              event.preventDefault()
              setDragOver(date)
            }}
            onDragLeave={() => setDragOver((current) => (current === date ? null : current))}
            onDrop={(event) => {
              event.preventDefault()
              if (isManager) drop(date, event.dataTransfer.getData('text/plain'))
            }}
            className={cn(
              'flex min-h-48 flex-col rounded-card border bg-surface transition-colors',
              coverage?.status === 'short' ? 'border-warning/40' : 'border-border',
              isToday && 'ring-1 ring-primary',
              isPast && 'opacity-75',
              dragOver === date && 'border-primary bg-primary-soft/40',
            )}
          >
            <div className="space-y-2 border-b border-border px-2.5 py-2">
              <div className="flex items-baseline justify-between gap-1">
                <Link
                  to="/app/schedule/$date"
                  params={{ date }}
                  className="group flex items-baseline gap-1.5"
                >
                  <span className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                    {WEEKDAY_SHORT[parseDateKey(date).getDay()]}
                  </span>
                  <span
                    className={cn(
                      'text-sm font-semibold tabular-nums group-hover:underline',
                      isToday ? 'text-primary' : 'text-fg',
                    )}
                  >
                    {parseDateKey(date).getDate()}
                  </span>
                </Link>
                {coverage?.status === 'short' && (
                  <Badge tone="warning" size="sm">
                    Short
                  </Badge>
                )}
              </div>

              {coverage && (
                <CoverageMeter coverage={coverage} roles={schedule.roles} compact />
              )}
            </div>

            <div className="flex flex-1 flex-col gap-1.5 p-1.5">
              {roster.sorted.map((assignment) => (
                <ShiftCard
                  key={assignment.id}
                  assignment={assignment}
                  member={memberById.get(assignment.userId)}
                  role={roleById.get(assignment.roleId)}
                  isOpener={roster.opener?.id === assignment.id}
                  isCloser={roster.closer?.id === assignment.id}
                  isMine={assignment.userId === user.id}
                  hasPendingSwap={swapAssignmentIds.has(assignment.id)}
                  hasOpenCover={coverAssignmentIds.has(assignment.id)}
                  draggable={isManager && !isPast}
                  onClick={() => onSelectAssignment(assignment)}
                  compact
                />
              ))}

              {isManager && !isPast && (
                <AssignDialog
                  date={date}
                  roles={schedule.roles}
                  members={schedule.members}
                  shiftTemplates={schedule.shiftTemplates}
                  trigger={
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Plus />}
                      className="w-full justify-start text-fg-subtle"
                    >
                      Add
                    </Button>
                  }
                />
              )}

              {roster.sorted.length === 0 && !isManager && (
                <p className="px-1 py-4 text-center text-[11px] text-fg-subtle">Nobody on</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
