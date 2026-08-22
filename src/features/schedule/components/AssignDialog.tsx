import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { durationHours, formatDateKeyLong, formatTimeRange } from '@shared/dates'
import { formatHours } from '@shared/shifts'
import type { Assignment, DateKey, ID, Role, ShiftTemplate, TimeKey, User } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { cn } from '@/lib/cn'
import {
  assignableQuery,
  useCreateAssignment,
  useDeleteAssignment,
  useUpdateAssignment,
} from '../api'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Combobox,
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  RoleChip,
  ShiftTimeFields,
  SimpleSelect,
  Spinner,
  useToast,
} from '@/ui'

export interface AssignDialogProps {
  date: DateKey
  roles: Role[]
  members: User[]
  shiftTemplates: ShiftTemplate[]
  /** Present when editing rather than creating. */
  assignment?: Assignment
  trigger: ReactNode
}

export function AssignDialog({
  date,
  roles,
  members,
  shiftTemplates,
  assignment,
  trigger,
}: AssignDialogProps) {
  const { toast } = useToast()
  const create = useCreateAssignment()
  const update = useUpdateAssignment()
  const remove = useDeleteAssignment()
  const editing = Boolean(assignment)

  const [open, setOpen] = useState(false)
  const [roleId, setRoleId] = useState<ID>(assignment?.roleId ?? roles[0]?.id ?? '')
  const [start, setStart] = useState<TimeKey>(assignment?.start ?? shiftTemplates[0]?.start ?? '09:00')
  const [end, setEnd] = useState<TimeKey>(assignment?.end ?? shiftTemplates[0]?.end ?? '17:00')
  const [userId, setUserId] = useState<ID | undefined>(assignment?.userId)
  const [note, setNote] = useState(assignment?.note ?? '')

  // Reopening on a different day or shift must start from that shift, not the last one.
  useEffect(() => {
    if (!open) return
    setRoleId(assignment?.roleId ?? roles[0]?.id ?? '')
    setStart(assignment?.start ?? shiftTemplates[0]?.start ?? '09:00')
    setEnd(assignment?.end ?? shiftTemplates[0]?.end ?? '17:00')
    setUserId(assignment?.userId)
    setNote(assignment?.note ?? '')
  }, [open, assignment, roles, shiftTemplates])

  const assignable = useQuery(
    assignableQuery(
      open ? { date, start, end, roleId, excludeAssignmentId: assignment?.id } : undefined,
    ),
  )

  const memberById = new Map(members.map((member) => [member.id, member]))
  const selected = assignable.data?.find((entry) => entry.user.id === userId)
  const mutation = editing ? update : create
  const error = mutation.error instanceof GraphQLError ? mutation.error : undefined

  const items = (assignable.data ?? [])
    .map((entry) => {
      const member = memberById.get(entry.user.id)
      if (!member) return null
      const near = entry.eligible && entry.hours.projected / entry.hours.max >= 0.9

      return {
        value: entry.user.id,
        label: member.name,
        keywords: member.email,
        disabled: !entry.eligible,
        group: entry.eligible ? 'Available' : "Can't take this shift",
        note:
          entry.blockedMessage ??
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
                  !entry.eligible ? 'text-danger' : near ? 'text-warning' : 'text-fg-muted',
                )}
              >
                {formatHours(entry.hours.current)} → {formatHours(entry.hours.projected)} of{' '}
                {formatHours(entry.hours.max)}
              </span>
            </span>
            {entry.warnings.some((warning) => warning.code === 'unavailable') && (
              <TriangleAlert className="size-3.5 shrink-0 text-warning" />
            )}
          </span>
        ),
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    // Blocked people stay in the list but sink to the bottom — the reason they can't be
    // picked is more useful than their absence.
    .sort((a, b) => Number(a.disabled) - Number(b.disabled))

  function submit() {
    if (!userId) return
    const done = {
      onSuccess: () => {
        toast({
          title: editing ? 'Shift updated' : 'Shift added',
          description: `${memberById.get(userId)?.name} · ${formatDateKeyLong(date)}`,
          tone: 'success' as const,
        })
        setOpen(false)
      },
      onError: (mutationError: unknown) =>
        toast({
          title: editing ? 'Could not update the shift' : 'Could not add the shift',
          description:
            mutationError instanceof GraphQLError ? mutationError.message : undefined,
          tone: 'danger' as const,
        }),
    }

    if (editing) update.mutate({ assignmentId: assignment!.id, userId, roleId, start, end, note }, done)
    else create.mutate({ date, userId, roleId, start, end, note: note || undefined }, done)
  }

  const blockedCount = assignable.data?.filter((entry) => !entry.eligible).length ?? 0

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) mutation.reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit shift' : 'Add a shift'}</DialogTitle>
          <DialogDescription>{formatDateKeyLong(date)}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Field label="Working as" required hint="Coverage counts this role, not the person's job title.">
            <SimpleSelect
              value={roleId}
              onValueChange={setRoleId}
              options={roles.map((role) => ({
                value: role.id,
                label: <RoleChip label={role.label} swatch={role.swatch} size="sm" />,
              }))}
            />
          </Field>

          {shiftTemplates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {shiftTemplates.map((template) => {
                const active = template.start === start && template.end === end
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => {
                      setStart(template.start)
                      setEnd(template.end)
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-primary bg-primary-soft text-primary-soft-fg'
                        : 'border-border text-fg-muted hover:bg-surface-2',
                    )}
                  >
                    {template.label} · {formatTimeRange(template.start, template.end)}
                  </button>
                )
              })}
            </div>
          )}

          <ShiftTimeFields start={start} end={end} onStartChange={setStart} onEndChange={setEnd} />

          <Field
            label="Who's working it"
            required
            hint={
              blockedCount > 0
                ? `${blockedCount} ${blockedCount === 1 ? 'person is' : 'people are'} listed but can't be picked, with the reason.`
                : undefined
            }
          >
            {assignable.isLoading ? (
              <div className="flex h-9 items-center gap-2 text-sm text-fg-muted">
                <Spinner />
                Working out who's free…
              </div>
            ) : (
              <Combobox
                items={items}
                value={userId}
                onValueChange={setUserId}
                placeholder="Pick someone"
                searchPlaceholder="Search the team…"
                emptyMessage="Nobody matches"
              />
            )}
          </Field>

          {selected?.warnings.map((warning) => (
            <Alert key={warning.code} tone="warning" title={warning.message}>
              {warning.code === 'unavailable'
                ? 'They asked not to be scheduled this day. You can still do it, but tell them.'
                : "They don't hold this role. Coverage will still count the slot, but check they can actually do the work."}
            </Alert>
          ))}

          {selected?.blockedReason === 'hours_cap' && (
            <Alert
              tone="danger"
              title={selected.blockedMessage ?? 'Over their weekly maximum'}
              actions={
                <Button asChild size="sm" variant="secondary">
                  <Link to="/app/team/$userId" params={{ userId: selected.user.id }}>
                    Raise their cap
                  </Link>
                </Button>
              }
            >
              Weekly hours are a hard limit. Raise the cap on their profile, shorten the shift,
              or pick someone else.
            </Alert>
          )}

          <Field label="Note" hint="Optional — anything the team should know about this shift.">
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Covering the school group"
            />
          </Field>

          {error && <p className="text-sm text-danger">{error.message}</p>}
        </DialogBody>

        <DialogFooter>
          {editing && (
            <ConfirmDialog
              destructive
              title="Remove this shift?"
              description="They'll be told, and the day may drop below its minimum."
              confirmLabel="Remove shift"
              onConfirm={() =>
                new Promise<void>((resolve) => {
                  remove.mutate(assignment!.id, {
                    onSuccess: () => {
                      toast({ title: 'Shift removed' })
                      setOpen(false)
                      resolve()
                    },
                    onError: () => resolve(),
                  })
                })
              }
              trigger={
                <Button variant="danger-ghost" className="sm:mr-auto">
                  Remove
                </Button>
              }
            />
          )}
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={mutation.isPending}
            disabled={!userId || selected?.eligible === false || durationHours(start, end) === 0}
            onClick={submit}
          >
            {editing ? 'Save shift' : 'Add shift'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ShiftLengthBadge({ start, end }: { start: TimeKey; end: TimeKey }) {
  return <Badge tone="neutral">{formatHours(durationHours(start, end))}</Badge>
}
