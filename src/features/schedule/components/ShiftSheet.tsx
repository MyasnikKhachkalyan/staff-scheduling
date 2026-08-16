import { Link } from '@tanstack/react-router'
import { ArrowLeftRight, CalendarDays, Handshake, Pencil } from 'lucide-react'
import { useState } from 'react'
import type { SchedulePayload } from '@shared/api'
import { formatDateKeyLong, formatTimeRange, todayKey } from '@shared/dates'
import { deriveRoster, formatShiftLength } from '@shared/shifts'
import type { Assignment } from '@shared/types'
import { useSession } from '@/features/auth/api'
import { CoverRequestDialog } from '@/features/cover/components/CoverRequestDialog'
import { SwapDialog } from '@/features/swaps/components/SwapDialog'
import { AssignDialog } from './AssignDialog'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  DescriptionItem,
  DescriptionList,
  RoleChip,
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/ui'

export function ShiftSheet({
  assignment,
  schedule,
  onClose,
}: {
  assignment: Assignment | null
  schedule: SchedulePayload
  onClose: () => void
}) {
  const { user, isManager } = useSession()
  const [coverOpen, setCoverOpen] = useState(false)

  if (!assignment) return null

  const member = schedule.members.find((entry) => entry.id === assignment.userId)
  const role = schedule.roles.find((entry) => entry.id === assignment.roleId)
  const dayAssignments = schedule.assignments.filter((entry) => entry.date === assignment.date)
  const roster = deriveRoster(dayAssignments)

  const isMine = assignment.userId === user.id
  const isFuture = assignment.date > todayKey()
  const pendingSwap = schedule.swaps.find(
    (swap) =>
      swap.fromAssignmentId === assignment.id || swap.toAssignmentId === assignment.id,
  )
  const openCover = schedule.coverRequests.find(
    (request) => request.assignmentId === assignment.id,
  )

  return (
    <>
      <Sheet open onOpenChange={(next) => !next && onClose()}>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Shift details</SheetTitle>
          </SheetHeader>

          <SheetBody className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={member?.name ?? '?'} id={assignment.userId} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-fg">{member?.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
                  {roster.opener?.id === assignment.id && <Badge tone="info">Opens up</Badge>}
                  {roster.closer?.id === assignment.id && <Badge tone="info">Locks up</Badge>}
                </div>
              </div>
            </div>

            <DescriptionList>
              <DescriptionItem term="Date">
                <Link
                  to="/app/schedule/$date"
                  params={{ date: assignment.date }}
                  className="hover:underline"
                  onClick={onClose}
                >
                  {formatDateKeyLong(assignment.date)}
                </Link>
              </DescriptionItem>
              <DescriptionItem term="Time">
                {formatTimeRange(assignment.start, assignment.end)}
              </DescriptionItem>
              <DescriptionItem term="Length">{formatShiftLength(assignment)}</DescriptionItem>
              <DescriptionItem term="On with">
                {dayAssignments.length - 1} other{dayAssignments.length === 2 ? '' : 's'}
              </DescriptionItem>
            </DescriptionList>

            {assignment.note && (
              <div className="rounded-lg bg-surface-2 p-3 text-sm text-fg">{assignment.note}</div>
            )}

            {pendingSwap && (
              <Alert tone="info" title="A swap is pending on this shift">
                Nothing changes until it's accepted or declined.
                <Link to="/app/requests" onClick={onClose} className="ml-1 font-medium underline">
                  See the request
                </Link>
              </Alert>
            )}

            {openCover && (
              <Alert tone="warning" title="Cover has been asked for">
                “{openCover.reason}”
                {isManager && (
                  <Link to="/app/requests" onClick={onClose} className="ml-1 font-medium underline">
                    Resolve it
                  </Link>
                )}
              </Alert>
            )}

            {isMine && isFuture && !pendingSwap && !openCover && (
              <Alert tone="info" title="Can't work this one?">
                Trading with someone is instant. A manager only gets involved if no equivalent
                shift exists.
              </Alert>
            )}
          </SheetBody>

          <SheetFooter>
            {isMine && isFuture && !pendingSwap && !openCover && (
              <>
                <SwapDialog
                  assignment={assignment}
                  members={schedule.members}
                  roles={schedule.roles}
                  onAskForCover={() => setCoverOpen(true)}
                  trigger={
                    <Button variant="primary" icon={<ArrowLeftRight />}>
                      Swap this shift
                    </Button>
                  }
                />
                <Button
                  variant="secondary"
                  icon={<Handshake />}
                  onClick={() => setCoverOpen(true)}
                >
                  Ask for cover
                </Button>
              </>
            )}

            {isManager && isFuture && (
              <AssignDialog
                date={assignment.date}
                assignment={assignment}
                roles={schedule.roles}
                members={schedule.members}
                shiftTemplates={schedule.shiftTemplates}
                trigger={
                  <Button variant={isMine ? 'secondary' : 'primary'} icon={<Pencil />}>
                    Edit shift
                  </Button>
                }
              />
            )}

            <Button asChild variant="ghost" icon={<CalendarDays />}>
              <Link to="/app/schedule/$date" params={{ date: assignment.date }} onClick={onClose}>
                Open the day
              </Link>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <CoverRequestDialog assignment={assignment} open={coverOpen} onOpenChange={setCoverOpen} />
    </>
  )
}
