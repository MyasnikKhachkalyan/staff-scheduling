import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { formatDateKeyShort } from '@shared/dates'
import { GraphQLError } from '@/lib/graphql'
import { useAcceptInvite } from '@/features/auth/api'
import { invitePreviewQuery } from '@/features/team/api'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Alert, Button, Field, Input, LoadingBlock, RoleChip } from '@/ui'

export const Route = createFileRoute('/accept-invite/$token')({ component: AcceptInvitePage })

function AcceptInvitePage() {
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const { data, isLoading, error } = useQuery(invitePreviewQuery(token))
  const accept = useAcceptInvite()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')

  useEffect(() => {
    if (data?.name) setName(data.name)
  }, [data])

  if (isLoading) {
    return (
      <AuthLayout title="Checking your invite">
        <LoadingBlock label="One moment…" />
      </AuthLayout>
    )
  }

  if (error || !data) {
    const message =
      error instanceof GraphQLError ? error.message : 'That invite link is not valid'
    return (
      <AuthLayout
        title="This invite won't open"
        footer={
          <Link to="/login" className="font-medium text-primary hover:underline">
            Back to sign in
          </Link>
        }
      >
        <Alert tone="danger" title={message}>
          Ask a manager at the venue to send you a fresh one.
        </Alert>
      </AuthLayout>
    )
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    accept.mutate(
      { token, name, password },
      { onSuccess: () => void navigate({ to: '/app/dashboard' }) },
    )
  }

  return (
    <AuthLayout
      title={`Join ${data.organisationName}`}
      description={`${data.invitedByName} invited ${data.email}.`}
    >
      <div className="mb-5 rounded-lg bg-surface-2 p-3">
        <p className="text-xs font-medium text-fg-muted">You'll join as</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {data.roles.map((role) => (
            <RoleChip key={role.id} label={role.label} swatch={role.swatch} />
          ))}
        </div>
        <p className="mt-2 text-[11px] text-fg-subtle">
          Invite valid until {formatDateKeyShort(data.expiresAt.slice(0, 10))}
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Your name" required hint="How you'll appear on the schedule.">
          <Input
            required
            autoFocus
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <Field
          label="Choose a password"
          required
          hint="You'll use this and your email to sign in from now on."
        >
          <Input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>

        {accept.error instanceof GraphQLError && (
          <p className="text-sm text-danger">{accept.error.message}</p>
        )}

        <Button type="submit" variant="primary" className="w-full" loading={accept.isPending}>
          Join the team
        </Button>
      </form>
    </AuthLayout>
  )
}
