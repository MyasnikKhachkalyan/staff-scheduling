import { useState, type FormEvent, type ReactNode } from 'react'
import { formatHours } from '@shared/shifts'
import type { ID, Role, User } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { useSession } from '@/features/auth/api'
import { useUpdateMember } from '../api'
import {
  Alert,
  Button,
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
  Switch,
  useToast,
} from '@/ui'
import { RolePicker } from './RolePicker'

export function EditMemberDialog({
  member,
  roles,
  trigger,
  currentWeekHours,
}: {
  member: User
  roles: Role[]
  trigger: ReactNode
  /** Shown so a manager lowering the cap can see what it would break. */
  currentWeekHours?: number
}) {
  const { user } = useSession()
  const { toast } = useToast()
  const update = useUpdateMember()

  const [open, setOpen] = useState(false)
  const [name, setName] = useState(member.name)
  const [roleIds, setRoleIds] = useState<ID[]>(member.roles.map((role) => role.id))
  const [primaryRoleId, setPrimaryRoleId] = useState<ID>(member.primaryRoleId)
  const [maxWeeklyHours, setMaxWeeklyHours] = useState(member.maxWeeklyHours)
  const [active, setActive] = useState(member.status === 'active')

  const error = update.error instanceof GraphQLError ? update.error : undefined
  const capBelowScheduled =
    currentWeekHours !== undefined && maxWeeklyHours < currentWeekHours

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate(
      {
        userId: member.id,
        name,
        roleIds,
        primaryRoleId,
        maxWeeklyHours,
        status: active ? 'active' : 'inactive',
      },
      {
        onSuccess: () => {
          toast({ title: `${name} updated`, tone: 'success' })
          setOpen(false)
        },
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) update.reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>Edit {member.name}</DialogTitle>
            <DialogDescription>{member.email}</DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <Field label="Name" required>
              <Input required value={name} onChange={(event) => setName(event.target.value)} />
            </Field>

            <RolePicker
              roles={roles}
              selected={roleIds}
              primary={primaryRoleId}
              onChange={(next) => {
                setRoleIds(next.roleIds)
                setPrimaryRoleId(next.primaryRoleId)
              }}
            />

            <Field
              label="Weekly hours cap"
              hint="The schedule refuses to book them past this in any one week."
            >
              <Input
                type="number"
                min={0}
                max={168}
                step={0.5}
                className="max-w-32"
                value={maxWeeklyHours}
                onChange={(event) => setMaxWeeklyHours(Number(event.target.value))}
              />
            </Field>

            {capBelowScheduled && (
              <Alert tone="warning" title="Already scheduled above this">
                {member.name} has {formatHours(currentWeekHours!)} booked this week. Existing
                shifts stay put, but nothing new can be added until they drop below{' '}
                {formatHours(maxWeeklyHours)}.
              </Alert>
            )}

            {member.id !== user.id && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium text-fg">On the team</p>
                  <p className="text-xs text-fg-muted">
                    Turning this off frees their future shifts and hides them from pickers.
                  </p>
                </div>
                <Switch checked={active} onCheckedChange={setActive} />
              </div>
            )}

            {error && <p className="text-sm text-danger">{error.message}</p>}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={update.isPending}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
