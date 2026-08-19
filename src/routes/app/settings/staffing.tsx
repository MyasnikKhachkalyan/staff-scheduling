import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { CalendarPlus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { WEEKDAY_LABELS, formatDateKeyLong, orderedWeekdays, todayKey } from '@shared/dates'
import type { DateKey, ID, StaffingRule, Weekday } from '@shared/types'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import {
  rolesQuery,
  staffingRulesQuery,
  useClearDateRule,
  useSaveDateRule,
  useSaveWeekdayRule,
} from '@/features/settings/api'
import { Section } from '@/layouts/PageHeader'
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DatePicker,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  RoleChip,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/settings/staffing')({ component: StaffingSettingsPage })

interface Draft {
  minTotal: number
  minByRole: Record<ID, number>
}

/** The service serves minimums as a list; a form wants them keyed by role. */
function draftFrom(rule: StaffingRule | undefined): Draft {
  return {
    minTotal: rule?.minTotal ?? 0,
    minByRole: Object.fromEntries(
      (rule?.minByRole ?? []).map((entry) => [entry.roleId, entry.minCount]),
    ),
  }
}

function minimumFor(rule: StaffingRule, roleId: ID): number {
  return rule.minByRole.find((entry) => entry.roleId === roleId)?.minCount ?? 0
}

function sumOfRoles(draft: Draft): number {
  return Object.values(draft.minByRole).reduce((total, value) => total + value, 0)
}

function MinimumsGrid({
  draft,
  roles,
  onChange,
  compact,
}: {
  draft: Draft
  roles: { id: ID; label: string; swatch: Parameters<typeof RoleChip>[0]['swatch'] }[]
  onChange: (next: Draft) => void
  compact?: boolean
}) {
  return (
    <div className={cn('flex flex-wrap items-end gap-3', compact && 'gap-2')}>
      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-fg-muted">Total</span>
        <Input
          type="number"
          min={0}
          max={50}
          value={draft.minTotal}
          onChange={(event) => onChange({ ...draft, minTotal: Number(event.target.value) })}
          className="w-16 text-center tabular-nums"
        />
      </label>

      <span className="mb-2.5 text-fg-subtle">·</span>

      {roles.map((role) => (
        <label key={role.id} className="flex flex-col gap-1">
          <RoleChip label={role.label} swatch={role.swatch} size="sm" />
          <Input
            type="number"
            min={0}
            max={50}
            value={draft.minByRole[role.id] ?? 0}
            onChange={(event) =>
              onChange({
                ...draft,
                minByRole: { ...draft.minByRole, [role.id]: Number(event.target.value) },
              })
            }
            className="w-16 text-center tabular-nums"
          />
        </label>
      ))}
    </div>
  )
}

function WeekdayRow({
  weekday,
  rule,
  roles,
}: {
  weekday: Weekday
  rule: StaffingRule | undefined
  roles: { id: ID; label: string; swatch: Parameters<typeof RoleChip>[0]['swatch'] }[]
}) {
  const { toast } = useToast()
  const save = useSaveWeekdayRule(weekday)
  const [draft, setDraft] = useState<Draft>(() => draftFrom(rule))

  const saved = draftFrom(rule)
  const dirty =
    draft.minTotal !== saved.minTotal ||
    JSON.stringify(draft.minByRole) !== JSON.stringify(saved.minByRole)
  const rolesExceedTotal = sumOfRoles(draft) > draft.minTotal

  return (
    <div className="flex flex-wrap items-end gap-4 px-4 py-3">
      <span className="w-24 shrink-0 pb-2.5 text-sm font-medium text-fg">
        {WEEKDAY_LABELS[weekday]}
      </span>

      <MinimumsGrid draft={draft} roles={roles} onChange={setDraft} />

      <div className="ml-auto flex items-center gap-2 pb-1">
        {rolesExceedTotal && (
          <span className="text-[11px] text-warning">
            Roles add up to more than the total — the total will be raised to match in practice
          </span>
        )}
        {dirty && (
          <Button
            size="sm"
            variant="primary"
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                draft,
                { onSuccess: () => toast({ title: `${WEEKDAY_LABELS[weekday]} updated` }) },
              )
            }
          >
            Save
          </Button>
        )}
      </div>
    </div>
  )
}

function DateOverrideDialog({
  roles,
}: {
  roles: { id: ID; label: string; swatch: Parameters<typeof RoleChip>[0]['swatch'] }[]
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const save = useSaveDateRule(org.id)
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState<DateKey>(todayKey())
  const [draft, setDraft] = useState<Draft>({ minTotal: 0, minByRole: {} })

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button icon={<CalendarPlus />}>Add a one-off</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>One-off minimum</DialogTitle>
          <DialogDescription>
            For a specific date — a private hire, a bank holiday. It replaces that weekday's
            default outright rather than adding to it.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Field label="Date" required>
            <DatePicker value={date} onChange={setDate} weekStartsOn={org.weekStartsOn} />
          </Field>
          <Field label="Minimums">
            <MinimumsGrid draft={draft} roles={roles} onChange={setDraft} />
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={save.isPending}
            onClick={() =>
              save.mutate(
                draft,
                {
                  onSuccess: () => {
                    toast({ title: `${formatDateKeyLong(date)} overridden`, tone: 'success' })
                    setOpen(false)
                  },
                },
              )
            }
          >
            Save override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StaffingSettingsPage() {
  const { org } = useSession()
  const { toast } = useToast()
  const rules = useQuery(staffingRulesQuery())
  const roles = useQuery(rolesQuery())
  const clearOverride = useClearDateRule()

  const weekdayRules = useMemo(() => {
    const map = new Map<Weekday, StaffingRule>()
    for (const rule of rules.data ?? []) {
      if (rule.scope === 'weekday' && rule.weekday !== null) map.set(rule.weekday, rule)
    }
    return map
  }, [rules.data])

  const overrides = (rules.data ?? [])
    .filter((rule) => rule.scope === 'date')
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))

  if (rules.isLoading || roles.isLoading) return <LoadingBlock />

  const roleList = roles.data ?? []

  return (
    <div className="space-y-6">
      <Section
        title="Every week"
        description="The floor for each day. A day below any of these numbers is flagged short on the schedule."
      >
        <Card className="divide-y divide-border">
          {orderedWeekdays(org.weekStartsOn).map((weekday) => (
            <WeekdayRow
              key={weekday}
              weekday={weekday}
              rule={weekdayRules.get(weekday)}
              roles={roleList}
            />
          ))}
        </Card>

        <Alert tone="info" title="Minimums don't block scheduling">
          Nothing stops a manager building a short day — the tool just refuses to let it pass
          unnoticed. Weekly hours caps are the only hard block.
        </Alert>
      </Section>

      <Section
        title="One-off dates"
        description="Override a single date when it isn't a normal day."
        actions={<DateOverrideDialog roles={roleList} />}
      >
        {overrides.length === 0 ? (
          <p className="rounded-card border border-dashed border-border px-4 py-6 text-center text-xs text-fg-muted">
            No overrides. Every date uses its weekday default.
          </p>
        ) : (
          <Card className="divide-y divide-border">
            {overrides.map((rule) => (
              <div key={rule.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="text-sm font-medium text-fg">
                  {formatDateKeyLong(rule.date!)}
                </span>
                <Badge tone="neutral">{rule.minTotal} total</Badge>
                {roleList.map((role) => {
                  const min = minimumFor(rule, role.id)
                  return min > 0 ? (
                    <span key={role.id} className="inline-flex items-center gap-1 text-xs text-fg-muted">
                      <RoleChip label={role.label} swatch={role.swatch} dotOnly />
                      {min}
                    </span>
                  ) : null
                })}

                <span className="flex-1" />

                <ConfirmDialog
                  destructive
                  title="Remove this override?"
                  description={`${formatDateKeyLong(rule.date!)} will go back to its usual ${WEEKDAY_LABELS[new Date(`${rule.date!}T00:00:00`).getDay() as Weekday]} minimums.`}
                  confirmLabel="Remove"
                  onConfirm={() =>
                    new Promise<void>((resolve) => {
                      clearOverride.mutate(rule.date!, {
                        onSuccess: () => {
                          toast({ title: 'Override removed' })
                          resolve()
                        },
                        onError: () => resolve(),
                      })
                    })
                  }
                  trigger={
                    <IconButton label="Remove override" variant="ghost" size="icon-sm">
                      <Trash2 />
                    </IconButton>
                  }
                />
              </div>
            ))}
          </Card>
        )}
      </Section>
    </div>
  )
}
