import { useQuery } from '@tanstack/react-query'
import { Handshake, TriangleAlert, UserX } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { computeCoverage, describeShortfall } from '@shared/coverage'
import { formatDateKeyLong, formatTimeRange } from '@shared/dates'
import { formatHours } from '@shared/shifts'
import type { Assignment, CoverRequest, Role, User } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { assignableQuery, scheduleQuery } from '@/features/schedule/api'
import { useResolveCoverRequest } from '../api'
import {
  Alert,
  Avatar,
  Button,
  Combobox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  RoleChip,
  Spinner,
  Textarea,
  useToast,
} from '@/ui'

type Path = 'reassign' | 'release' | 'decline'

export function CoverResolveDialog({
  request,
  assignment,
  requester,
  role,
  members,
  trigger,
}: {
  request: CoverRequest
  assignment: Assignment
  requester: User | undefined
  role: Role | undefined
  members: User[]
  trigger: ReactNode
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const resolve = useResolveCoverRequest()

  const [open, setOpen] = useState(false)
  const [path, setPath] = useState<Path>('reassign')
  const [toUserId, setToUserId] = useState<string>()
  const [note, setNote] = useState('')

  const assignable = useQuery(
    assignableQuery(
      org.id,
      open
        ? {
            date: assignment.date,
            start: assignment.start,
            end: assignment.end,
            roleId: assignment.roleId,
            excludeAssignmentId: assignment.id,
          }
        : undefined,
    ),
  )
  const day = useQuery({
    ...scheduleQuery(org.id, assignment.date, assignment.date),
    enabled: open,
  })

  const memberById = new Map(members.map((member) => [member.id, member]))

  // The person asking for cover is obviously not a candidate to cover it.
  const candidates = (assignable.data ?? []).filter(
    (entry) => entry.userId !== request.requestedByUserId,
  )
  const eligibleCount = candidates.filter((entry) => !entry.blocked).length

  const items = candidates
    .map((entry) => {
      const member = memberById.get(entry.userId)
      if (!member) return null
      return {
        value: entry.userId,
        label: member.name,
        keywords: member.email,
        disabled: Boolean(entry.blocked),
        group: entry.blocked ? "Can't cover it" : 'Can cover it',
        note:
          entry.blocked?.message ??
          (entry.warnings.length > 0
            ? entry.warnings.map((warning) => warning.message).join(' · ')
            : undefined),
        render: (
          <span className="flex items-center gap-2">
            <Avatar name={member.name} id={member.id} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-fg">{member.name}</span>
              <span
                className={cn(
                  'block text-[11px] tabular-nums',
                  entry.blocked ? 'text-danger' : 'text-fg-muted',
                )}
              >
                {formatHours(entry.hours.current)} → {formatHours(entry.hours.projected)} of{' '}
                {formatHours(entry.hours.max)}
              </span>
            </span>
          </span>
        ),
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => Number(a.disabled) - Number(b.disabled))

  // What the day looks like if the shift is simply dropped.
  const afterRelease = day.data
    ? computeCoverage(
        assignment.date,
        day.data.assignments.filter((entry) => entry.id !== assignment.id),
        day.data.staffingRules,
        day.data.roles,
      )
    : undefined

  function submit() {
    const done = {
      onSuccess: () => {
        toast({
          title:
            path === 'reassign'
              ? `${memberById.get(toUserId!)?.name} is covering it`
              : path === 'release'
                ? 'Shift released'
                : 'Request declined',
          tone: (path === 'release' ? 'warning' : 'success') as 'warning' | 'success',
        })
        setOpen(false)
      },
      onError: (error: unknown) =>
        toast({
          title: 'Could not do that',
          description: error instanceof ApiError ? error.message : undefined,
          tone: 'danger' as const,
        }),
    }

    if (path === 'reassign') {
      if (!toUserId) return
      resolve.mutate({ id: request.id, action: 'reassign', toUserId, note: note || undefined }, done)
    } else {
      resolve.mutate({ id: request.id, action: path, note: note || undefined }, done)
    }
  }

  const paths: { value: Path; label: string; description: string; icon: typeof Handshake }[] = [
    {
      value: 'reassign',
      label: 'Give it to someone else',
      description: `${eligibleCount} ${eligibleCount === 1 ? 'person has' : 'people have'} the hours for it`,
      icon: Handshake,
    },
    {
      value: 'release',
      label: 'Leave it unfilled',
      description: 'The day may drop below its minimum',
      icon: TriangleAlert,
    },
    {
      value: 'decline',
      label: 'They still have to work it',
      description: 'Nothing changes on the schedule',
      icon: UserX,
    },
  ]

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cover for {requester?.name}</DialogTitle>
          <DialogDescription>
            {formatDateKeyLong(assignment.date)} ·{' '}
            {formatTimeRange(assignment.start, assignment.end)}
            {role && (
              <span className="ml-1.5 inline-flex align-middle">
                <RoleChip label={role.label} swatch={role.swatch} size="sm" />
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <blockquote className="rounded-lg border-l-2 border-border-strong bg-surface-2 px-3 py-2 text-sm text-fg">
            “{request.reason}”
          </blockquote>

          <div className="space-y-1.5">
            {paths.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setPath(option.value)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                  path === option.value
                    ? 'border-primary bg-primary-soft'
                    : 'border-border hover:bg-surface-2',
                )}
              >
                <option.icon className="mt-0.5 size-4 shrink-0 text-fg-muted" />
                <span>
                  <span className="block text-sm font-medium text-fg">{option.label}</span>
                  <span className="block text-xs text-fg-muted">{option.description}</span>
                </span>
              </button>
            ))}
          </div>

          {path === 'reassign' && (
            <Field label="Who's covering it" required>
              {assignable.isLoading ? (
                <div className="flex h-9 items-center gap-2 text-sm text-fg-muted">
                  <Spinner />
                  Checking everyone's hours…
                </div>
              ) : (
                <Combobox
                  items={items}
                  value={toUserId}
                  onValueChange={setToUserId}
                  placeholder="Pick someone"
                  searchPlaceholder="Search the team…"
                  emptyMessage="Nobody available"
                />
              )}
            </Field>
          )}

          {path === 'release' && afterRelease && (
            <Alert
              tone={afterRelease.status === 'short' ? 'warning' : 'info'}
              title={
                afterRelease.status === 'short'
                  ? 'This leaves the day short'
                  : 'The day still meets its minimum'
              }
            >
              {afterRelease.status === 'short'
                ? describeShortfall(afterRelease, day.data?.roles ?? []).join(' · ')
                : `${afterRelease.total} of ${afterRelease.minTotal} still on.`}
            </Alert>
          )}

          <Field
            label="Note"
            hint={
              path === 'decline'
                ? `${requester?.name} sees this — say why.`
                : `Optional. ${requester?.name} sees it.`
            }
          >
            <Textarea
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                path === 'decline'
                  ? "Can't lose the cover that night — try swapping with Dan."
                  : ''
              }
            />
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant={path === 'reassign' ? 'primary' : path === 'release' ? 'danger' : 'secondary'}
            loading={resolve.isPending}
            disabled={path === 'reassign' && !toUserId}
            onClick={submit}
          >
            {path === 'reassign' ? 'Reassign shift' : path === 'release' ? 'Leave unfilled' : 'Decline'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
