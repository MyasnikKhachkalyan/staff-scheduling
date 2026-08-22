import { Check, Copy } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { ID, Role } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { useSession } from '@/features/auth/api'
import { useCreateInvite } from '../api'
import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  Field,
  Input,
  useToast,
} from '@/ui'
import { RolePicker } from './RolePicker'

export function InviteDialog({ roles, trigger }: { roles: Role[]; trigger: ReactNode }) {
  const { org } = useSession()
  const { toast } = useToast()
  const createInvite = useCreateInvite()

  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [roleIds, setRoleIds] = useState<ID[]>(() => (roles[1] ?? roles[0]) ? [(roles[1] ?? roles[0])!.id] : [])
  const [primaryRoleId, setPrimaryRoleId] = useState<ID | undefined>(
    () => (roles[1] ?? roles[0])?.id,
  )
  const [maxWeeklyHours, setMaxWeeklyHours] = useState(org.defaultMaxWeeklyHours)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const error = createInvite.error instanceof GraphQLError ? createInvite.error : undefined

  function reset() {
    setEmail('')
    setName('')
    setLink(null)
    setCopied(false)
    createInvite.reset()
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!primaryRoleId) return
    createInvite.mutate(
      { email, name: name || undefined, roleIds, primaryRoleId, maxWeeklyHours },
      {
        // The link is shown once — only its hash is stored, exactly as for a session token.
        onSuccess: (sent) => {
          setLink(`${window.location.origin}${sent.link}`)
          toast({ title: 'Invite created', description: sent.invite.email, tone: 'success' })
        },
      },
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite someone to {org.name}</DialogTitle>
          <DialogDescription>
            They pick their own name when they accept; everything else is set here.
          </DialogDescription>
        </DialogHeader>

        {link ? (
          <>
            <DialogBody className="space-y-3">
              <Alert tone="success" title="Invite created">
                {/* Shown once and never recoverable: only the token's hash is stored, so
                    nobody — including this screen — can look the link up again. */}
                There's no mail service wired up yet, so send this link to {email} yourself.
                It won't be shown again — resend the invite if it goes astray.
              </Alert>
              <div className="flex gap-2">
                <Input readOnly value={link} onFocus={(event) => event.target.select()} />
                <Button
                  icon={copied ? <Check /> : <Copy />}
                  onClick={async () => {
                    await navigator.clipboard.writeText(link)
                    setCopied(true)
                  }}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button variant="secondary" onClick={reset}>
                Invite someone else
              </Button>
              <Button variant="primary" onClick={() => setOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
            <DialogBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email" required error={error?.fields?.email}>
                  <Input
                    required
                    type="email"
                    autoFocus
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </Field>
                <Field label="Name" hint="Optional — they can set it themselves.">
                  <Input value={name} onChange={(event) => setName(event.target.value)} />
                </Field>
              </div>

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
                hint="They can never be scheduled past this in a single week."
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

              {error && !error.fields && <p className="text-sm text-danger">{error.message}</p>}
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={createInvite.isPending}>
                Create invite
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
