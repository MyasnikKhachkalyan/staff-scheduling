import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { useState, type CSSProperties, type FormEvent } from 'react'
import { SWATCHES } from '@shared/roles'
import type { Role, SwatchName } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { membersQuery } from '@/features/team/api'
import { rolesQuery, useCreateRole, useDeleteRole, useUpdateRole } from '@/features/settings/api'
import { Section } from '@/layouts/PageHeader'
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  RoleChip,
  Switch,
  Tooltip,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/settings/roles')({ component: RoleSettingsPage })

function SwatchPicker({
  value,
  onChange,
}: {
  value: SwatchName
  onChange: (swatch: SwatchName) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {SWATCHES.map((swatch) => (
        <button
          key={swatch}
          type="button"
          aria-label={swatch}
          aria-pressed={swatch === value}
          onClick={() => onChange(swatch)}
          style={{ '--swatch': `var(--color-swatch-${swatch})` } as CSSProperties}
          className={cn(
            'size-7 rounded-full border-2 transition-transform',
            swatch === value ? 'scale-110 border-fg' : 'border-transparent hover:scale-105',
          )}
        >
          <span
            data-swatch
            className="block size-full rounded-full"
            style={{ backgroundColor: 'var(--swatch)' }}
          />
        </button>
      ))}
    </div>
  )
}

function RoleDialog({ role, trigger }: { role?: Role; trigger: React.ReactNode }) {
  const { org } = useSession()
  const { toast } = useToast()
  const create = useCreateRole(org.id)
  const update = useUpdateRole()
  const mutation = role ? update : create

  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState(role?.label ?? '')
  const [swatch, setSwatch] = useState<SwatchName>(role?.swatch ?? 'emerald')
  const [isManagerial, setIsManagerial] = useState(role?.isManagerial ?? false)

  const error = mutation.error instanceof ApiError ? mutation.error : undefined

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const done = {
      onSuccess: () => {
        toast({ title: role ? 'Role updated' : 'Role added', tone: 'success' })
        setOpen(false)
      },
    }
    if (role) update.mutate({ roleId: role.id, label, swatch, isManagerial }, done)
    else create.mutate({ label, swatch, isManagerial }, done)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) mutation.reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent size="sm">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle>{role ? `Edit ${role.label}` : 'Add a role'}</DialogTitle>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <Field label="Name" required>
              <Input
                required
                autoFocus
                placeholder="Front of house"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </Field>

            <Field label="Colour" hint="Used on every chip and coverage bar for this role.">
              <SwatchPicker value={swatch} onChange={setSwatch} />
            </Field>

            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-fg">Grants management</p>
                  <p className="text-xs text-fg-muted">
                    Holders can build the schedule, edit caps and resolve cover requests.
                  </p>
                </div>
                <Switch checked={isManagerial} onCheckedChange={setIsManagerial} />
              </div>
            </div>

            <div className="rounded-lg bg-surface-2 p-3">
              <p className="mb-2 text-xs font-medium text-fg-muted">Preview</p>
              <RoleChip label={label || 'Role name'} swatch={swatch} />
            </div>

            {error && <p className="text-sm text-danger">{error.message}</p>}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={mutation.isPending}>
              {role ? 'Save' : 'Add role'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RoleSettingsPage() {
  const { org } = useSession()
  const { toast } = useToast()
  const roles = useQuery(rolesQuery(org.id))
  const members = useQuery(membersQuery(org.id))
  const remove = useDeleteRole()

  if (roles.isLoading) return <LoadingBlock />

  const holdersOf = (roleId: string) =>
    members.data?.filter((member) => member.roleIds.includes(roleId)) ?? []

  return (
    <Section
      title="Roles"
      description="A shift is scheduled against a role, and a swap is only legal between the same one."
      actions={
        <RoleDialog
          trigger={
            <Button variant="primary" icon={<Plus />}>
              Add role
            </Button>
          }
        />
      }
    >
      <Card className="divide-y divide-border">
        {roles.data?.map((role) => {
          const holders = holdersOf(role.id)
          return (
            <div key={role.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <RoleChip label={role.label} swatch={role.swatch} />
              {role.isManagerial && (
                <Tooltip content="Holders of this role can manage the venue">
                  <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
                    <ShieldCheck className="size-3.5" />
                    Manager
                  </span>
                </Tooltip>
              )}
              <span className="flex-1 text-xs text-fg-muted">
                {holders.length === 0
                  ? 'Nobody holds this yet'
                  : `${holders.length} ${holders.length === 1 ? 'person' : 'people'}`}
              </span>

              <RoleDialog
                role={role}
                trigger={
                  <Button variant="ghost" size="sm">
                    Edit
                  </Button>
                }
              />

              <ConfirmDialog
                destructive
                title={`Delete ${role.label}?`}
                description={
                  holders.length > 0
                    ? `${holders.length} ${holders.length === 1 ? 'person holds' : 'people hold'} this role. Remove it from them first.`
                    : 'Any staffing minimums for this role will be cleared too.'
                }
                confirmLabel="Delete role"
                onConfirm={() =>
                  new Promise<void>((resolve) => {
                    remove.mutate(role.id, {
                      onSuccess: () => {
                        toast({ title: `${role.label} deleted` })
                        resolve()
                      },
                      onError: (error) => {
                        toast({
                          title: 'Could not delete',
                          description: error instanceof ApiError ? error.message : undefined,
                          tone: 'danger',
                        })
                        resolve()
                      },
                    })
                  })
                }
                trigger={
                  <IconButton label={`Delete ${role.label}`} variant="ghost" size="icon-sm">
                    <Trash2 />
                  </IconButton>
                }
              />
            </div>
          )
        })}
      </Card>

      <Alert tone="info" title="Deleting a role is deliberately awkward">
        Shifts and staffing minimums point at roles. A role still held by someone, or still on
        the schedule, has to be unpicked before it can go — otherwise past weeks would stop
        making sense.
      </Alert>
    </Section>
  )
}
