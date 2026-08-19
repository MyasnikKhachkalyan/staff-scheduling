import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMemo, useState, type FormEvent } from 'react'
import { WEEKDAY_LABELS } from '@shared/dates'
import { DEFAULT_ROLES, DEFAULT_SHIFT_TEMPLATES } from '@shared/roles'
import type { Weekday } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { useCreateOrg } from '@/features/auth/api'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Button, Combobox, Field, Input, RoleChip, SimpleSelect, useToast } from '@/ui'

export const Route = createFileRoute('/onboarding')({ component: OnboardingPage })

function timezones(): string[] {
  const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf
  return supported ? supported('timeZone') : ['Europe/London', 'UTC']
}

function OnboardingPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const createOrg = useCreateOrg()

  const [name, setName] = useState('')
  const [managerName, setManagerName] = useState('')
  const [managerEmail, setManagerEmail] = useState('')
  const [password, setPassword] = useState('')
  const [timezone, setTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/London',
  )
  const [weekStartsOn, setWeekStartsOn] = useState<Weekday>(1)
  const [defaultMaxWeeklyHours, setDefaultMaxWeeklyHours] = useState(40)

  const timezoneItems = useMemo(
    () => timezones().map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') })),
    [],
  )

  const error = createOrg.error instanceof GraphQLError ? createOrg.error : undefined

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    createOrg.mutate(
      {
        name,
        managerName,
        managerEmail,
        password,
        timezone,
        weekStartsOn,
        defaultMaxWeeklyHours,
      },
      {
        onSuccess: () => {
          toast({
            title: 'Venue created',
            description: 'Set how many people each day needs, then invite your team.',
            tone: 'success',
          })
          // Staffing minimums come first: without them the schedule can't tell you
          // anything, and every other setting has a sensible default already.
          void navigate({ to: '/app/settings/staffing' })
        },
      },
    )
  }

  return (
    <AuthLayout
      wide
      title="Set up your venue"
      description="You'll be the first manager. Roles, shift templates and minimums are all editable afterwards."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Venue name" required className="sm:col-span-2" error={error?.fields?.name}>
            <Input
              required
              placeholder="Kings Cross Venue"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>

          <Field label="Time zone">
            <Combobox
              items={timezoneItems}
              value={timezone}
              onValueChange={setTimezone}
              searchPlaceholder="Search time zones…"
            />
          </Field>

          <Field label="Weeks start on" hint="Sets how weekly hours are counted.">
            <SimpleSelect
              value={String(weekStartsOn)}
              onValueChange={(value) => setWeekStartsOn(Number(value) as Weekday)}
              options={WEEKDAY_LABELS.map((label, index) => ({
                value: String(index),
                label,
              }))}
            />
          </Field>

          <Field
            label="Default weekly hours cap"
            hint="Per person, and editable for each one."
            className="sm:col-span-2"
            error={error?.fields?.defaultMaxWeeklyHours}
          >
            <Input
              type="number"
              min={1}
              max={168}
              step={0.5}
              value={defaultMaxWeeklyHours}
              onChange={(event) => setDefaultMaxWeeklyHours(Number(event.target.value))}
              className="max-w-32"
            />
          </Field>
        </div>

        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <Field label="Your name" required error={error?.fields?.managerName}>
            <Input
              required
              autoComplete="name"
              value={managerName}
              onChange={(event) => setManagerName(event.target.value)}
            />
          </Field>
          <Field label="Your work email" required error={error?.fields?.managerEmail}>
            <Input
              required
              type="email"
              autoComplete="email"
              value={managerEmail}
              onChange={(event) => setManagerEmail(event.target.value)}
            />
          </Field>
          <Field
            label="Choose a password"
            required
            error={error?.fields?.password}
            hint="At least 8 characters. You'll sign in with this and your email."
          >
            <Input
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        </div>

        <div className="rounded-lg bg-surface-2 p-3">
          <p className="text-xs font-medium text-fg">Your venue starts with</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DEFAULT_ROLES.map((role) => (
              <RoleChip key={role.label} label={role.label} swatch={role.swatch} size="sm" />
            ))}
          </div>
          <p className="mt-2 text-[11px] text-fg-muted">
            and shift templates for{' '}
            {DEFAULT_SHIFT_TEMPLATES.map((template) => `${template.label} ${template.start}–${template.end}`).join(', ')}.
          </p>
        </div>

        {error && !error.fields && <p className="text-sm text-danger">{error.message}</p>}

        <Button type="submit" variant="primary" size="lg" className="w-full" loading={createOrg.isPending}>
          Create venue
        </Button>
      </form>
    </AuthLayout>
  )
}
