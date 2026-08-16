import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState, type FormEvent } from 'react'
import { WEEKDAY_LABELS } from '@shared/dates'
import type { Weekday } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { useSession } from '@/features/auth/api'
import { useUpdateOrg } from '@/features/settings/api'
import { Section } from '@/layouts/PageHeader'
import {
  Alert,
  Button,
  Card,
  CardContent,
  Combobox,
  Field,
  Input,
  SimpleSelect,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/settings/venue')({ component: VenueSettingsPage })

function VenueSettingsPage() {
  const { org } = useSession()
  const { toast } = useToast()
  const update = useUpdateOrg(org.id)

  const [name, setName] = useState(org.name)
  const [timezone, setTimezone] = useState(org.timezone)
  const [weekStartsOn, setWeekStartsOn] = useState<Weekday>(org.weekStartsOn)
  const [defaultMaxWeeklyHours, setDefaultMaxWeeklyHours] = useState(org.defaultMaxWeeklyHours)

  const timezoneItems = useMemo(() => {
    const supported = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf
    const zones = supported ? supported('timeZone') : [org.timezone]
    return zones.map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') }))
  }, [org.timezone])

  const error = update.error instanceof ApiError ? update.error : undefined
  const weekChanged = weekStartsOn !== org.weekStartsOn

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate(
      { name, timezone, weekStartsOn, defaultMaxWeeklyHours },
      { onSuccess: () => toast({ title: 'Venue updated', tone: 'success' }) },
    )
  }

  return (
    <Section title="Venue" description="The basics, and how a week is counted.">
      <Card>
        <CardContent className="pt-4">
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Venue name" required className="sm:col-span-2">
                <Input required value={name} onChange={(event) => setName(event.target.value)} />
              </Field>

              <Field label="Time zone">
                <Combobox
                  items={timezoneItems}
                  value={timezone}
                  onValueChange={setTimezone}
                  searchPlaceholder="Search time zones…"
                />
              </Field>

              <Field
                label="Weeks start on"
                hint="Decides which week a shift's hours count against."
              >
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
                hint="Applied to new members only — existing caps stay as they are."
              >
                <Input
                  type="number"
                  min={0}
                  max={168}
                  step={0.5}
                  className="max-w-32"
                  value={defaultMaxWeeklyHours}
                  onChange={(event) => setDefaultMaxWeeklyHours(Number(event.target.value))}
                />
              </Field>
            </div>

            {weekChanged && (
              <Alert tone="warning" title="This moves the week boundary">
                Everyone's weekly totals will be recalculated against the new start day, so
                someone inside their cap today could land above it. Existing shifts are never
                removed — but new ones will be refused until they fit.
              </Alert>
            )}

            {error && <p className="text-sm text-danger">{error.message}</p>}

            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={update.isPending}>
                Save changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </Section>
  )
}
