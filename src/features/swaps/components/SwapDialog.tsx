import { useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, ChevronDown, Handshake } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { SwapCandidateDto } from '@shared/api'
import { formatDateKeyShort, formatTimeRange } from '@shared/dates'
import { formatShiftLength } from '@shared/shifts'
import type { Assignment, Role, User } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { swapCandidatesQuery, useCreateSwap } from '../api'
import {
  Alert,
  Avatar,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  Field,
  LoadingBlock,
  RoleChip,
  Textarea,
  useToast,
} from '@/ui'

function ShiftSummary({
  assignment,
  member,
  role,
}: {
  assignment: Assignment
  member?: User
  role?: Role
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {member && <Avatar name={member.name} id={member.id} size="sm" />}
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-fg">
          {formatDateKeyShort(assignment.date)} · {formatTimeRange(assignment.start, assignment.end)}
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-fg-muted">
          {member?.name}
          {role && <RoleChip label={role.label} swatch={role.swatch} size="sm" />}
          {formatShiftLength(assignment)}
        </span>
      </span>
    </span>
  )
}

export function SwapDialog({
  assignment,
  members,
  roles,
  trigger,
  onAskForCover,
}: {
  assignment: Assignment
  members: User[]
  roles: Role[]
  trigger: ReactNode
  /** Offered when no legal swap exists — the only route left is a manager. */
  onAskForCover?: () => void
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [showHidden, setShowHidden] = useState(false)

  const candidates = useQuery({
    ...swapCandidatesQuery(org.id, assignment.id),
    enabled: open,
  })
  const createSwap = useCreateSwap(org.id)

  const memberById = new Map(members.map((member) => [member.id, member]))
  const roleById = new Map(roles.map((role) => [role.id, role]))
  const myRole = roleById.get(assignment.roleId)

  const eligible = candidates.data?.candidates.filter((candidate) => candidate.valid) ?? []
  const hidden = candidates.data?.candidates.filter((candidate) => !candidate.valid) ?? []

  function submit() {
    if (!chosen) return
    createSwap.mutate(
      { fromAssignmentId: assignment.id, toAssignmentId: chosen, message: message || undefined },
      {
        onSuccess: () => {
          toast({
            title: 'Swap requested',
            description: 'They get a notification and can accept or decline.',
            tone: 'success',
          })
          setOpen(false)
          setChosen(null)
          setMessage('')
        },
        onError: (error) =>
          toast({
            title: 'Could not request that swap',
            description: error instanceof ApiError ? error.message : undefined,
            tone: 'danger',
          }),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Swap this shift</DialogTitle>
          <DialogDescription>
            Only shifts with the same role and the same length can be traded — that's what lets
            it go through without a manager.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="rounded-lg border border-border bg-surface-2 p-3">
            <p className="mb-1.5 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
              You're offering
            </p>
            <ShiftSummary
              assignment={assignment}
              member={memberById.get(assignment.userId)}
              role={myRole}
            />
          </div>

          {candidates.isLoading ? (
            <LoadingBlock label="Finding equivalent shifts…" />
          ) : eligible.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight />}
              title="No equivalent shift to trade with"
              description={`Nobody else has a ${formatShiftLength(assignment)} ${myRole?.label ?? ''} shift you could take. A manager can reassign it instead.`}
              action={
                onAskForCover && (
                  <Button
                    variant="primary"
                    icon={<Handshake />}
                    onClick={() => {
                      setOpen(false)
                      onAskForCover()
                    }}
                  >
                    Ask for cover
                  </Button>
                )
              }
            />
          ) : (
            <Field label="Take one of these instead" required>
              <div className="space-y-1.5">
                {eligible.map((candidate) => (
                  <button
                    key={candidate.assignment.id}
                    type="button"
                    onClick={() => setChosen(candidate.assignment.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors',
                      chosen === candidate.assignment.id
                        ? 'border-primary bg-primary-soft'
                        : 'border-border hover:bg-surface-2',
                    )}
                  >
                    <ShiftSummary
                      assignment={candidate.assignment}
                      member={memberById.get(candidate.userId)}
                      role={roleById.get(candidate.assignment.roleId)}
                    />
                  </button>
                ))}
              </div>
            </Field>
          )}

          {hidden.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowHidden((current) => !current)}
                className="flex items-center gap-1 text-xs font-medium text-fg-muted hover:text-fg"
              >
                <ChevronDown className={cn('size-3.5 transition-transform', showHidden && 'rotate-180')} />
                {hidden.length} shift{hidden.length === 1 ? '' : 's'} hidden · show why
              </button>

              {showHidden && (
                <ul className="mt-2 space-y-1.5 rounded-lg border border-border p-2">
                  {hidden.map((candidate) => (
                    <HiddenCandidate
                      key={candidate.assignment.id}
                      candidate={candidate}
                      member={memberById.get(candidate.userId)}
                    />
                  ))}
                </ul>
              )}
            </div>
          )}

          {eligible.length > 0 && (
            <Field label="Message" hint="Optional — helps them decide.">
              <Textarea
                rows={2}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Family thing that day — I can take yours no problem."
              />
            </Field>
          )}

          <Alert tone="info">
            Nothing changes until they accept. Because both shifts are identical in role and
            length, the day's cover is exactly the same afterwards.
          </Alert>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!chosen}
            loading={createSwap.isPending}
            onClick={submit}
          >
            Ask to swap
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function HiddenCandidate({
  candidate,
  member,
}: {
  candidate: SwapCandidateDto
  member?: User
}) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px]">
      <span className="font-medium text-fg-muted">
        {member?.name ?? 'Someone'} · {formatDateKeyShort(candidate.assignment.date)}{' '}
        {formatTimeRange(candidate.assignment.start, candidate.assignment.end)}
      </span>
      <span className="text-fg-subtle">{candidate.rejections[0]?.message}</span>
    </li>
  )
}
