import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ClipboardList, GripVertical, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { WEEKDAY_SHORT, orderedWeekdays } from '@shared/dates'
import type { ChecklistSlot, ChecklistTemplate, ID, Weekday } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import {
  checklistTemplatesQuery,
  rolesQuery,
  useDeleteChecklistTemplate,
  useSaveChecklistTemplate,
} from '@/features/settings/api'
import { Section } from '@/layouts/PageHeader'
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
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
  IconButton,
  Input,
  LoadingBlock,
  RoleChip,
  SimpleSelect,
  Switch,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/settings/checklists')({
  component: ChecklistSettingsPage,
})

const SLOTS: { value: ChecklistSlot; label: string; hint: string }[] = [
  { value: 'opening', label: 'Opening', hint: 'Surfaced to whoever is first in' },
  { value: 'anytime', label: 'During the day', hint: 'Anyone on shift' },
  { value: 'closing', label: 'Closing', hint: 'Surfaced to whoever is last out' },
]

interface ItemDraft {
  id?: ID
  label: string
  requiredRoleId?: ID
}

const NO_ROLE = '__any__'

function TemplateDialog({
  template,
  trigger,
}: {
  template?: ChecklistTemplate
  trigger: ReactNode
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const roles = useQuery(rolesQuery(org.id))
  const save = useSaveChecklistTemplate(org.id)

  const [open, setOpen] = useState(false)
  const [name, setName] = useState(template?.name ?? '')
  const [slot, setSlot] = useState<ChecklistSlot>(template?.slot ?? 'opening')
  const [weekdays, setWeekdays] = useState<Weekday[]>(
    template?.weekdays ?? [0, 1, 2, 3, 4, 5, 6],
  )
  const [active, setActive] = useState(template?.active ?? true)
  const [items, setItems] = useState<ItemDraft[]>(
    template?.items.map((item) => ({
      id: item.id,
      label: item.label,
      requiredRoleId: item.requiredRoleId,
    })) ?? [{ label: '' }],
  )

  const error = save.error instanceof ApiError ? save.error : undefined
  const validItems = items.filter((item) => item.label.trim().length > 1)

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(
      {
        templateId: template?.id,
        name,
        slot,
        weekdays,
        active,
        items: validItems.map((item) => ({
          id: item.id,
          label: item.label.trim(),
          requiredRoleId: item.requiredRoleId,
        })),
      },
      {
        onSuccess: () => {
          toast({ title: template ? 'Checklist updated' : 'Checklist added', tone: 'success' })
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
        if (!next) save.reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent size="lg">
        <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
          <DialogHeader>
            <DialogTitle>{template ? `Edit ${template.name}` : 'New checklist'}</DialogTitle>
            <DialogDescription>
              Days already recorded keep the wording they had — editing here only changes
              future days.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" required>
                <Input
                  required
                  autoFocus
                  placeholder="Opening"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field
                label="When"
                hint={SLOTS.find((option) => option.value === slot)?.hint}
              >
                <SimpleSelect
                  value={slot}
                  onValueChange={(value) => setSlot(value as ChecklistSlot)}
                  options={SLOTS.map((option) => ({ value: option.value, label: option.label }))}
                />
              </Field>
            </div>

            <Field label="Days it runs" required>
              <div className="flex flex-wrap gap-1.5">
                {orderedWeekdays(org.weekStartsOn).map((weekday) => {
                  const on = weekdays.includes(weekday)
                  return (
                    <button
                      key={weekday}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setWeekdays((current) =>
                          on
                            ? current.filter((day) => day !== weekday)
                            : [...current, weekday].sort(),
                        )
                      }
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                        on
                          ? 'border-primary bg-primary-soft text-primary-soft-fg'
                          : 'border-border text-fg-muted hover:bg-surface-2',
                      )}
                    >
                      {WEEKDAY_SHORT[weekday]}
                    </button>
                  )
                })}
              </div>
            </Field>

            <Field
              label="Items"
              required
              hint="Restricting an item to a role means only someone holding it can be credited."
            >
              <div className="space-y-2">
                {items.map((item, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <GripVertical className="size-4 shrink-0 text-fg-subtle" />
                    <Input
                      value={item.label}
                      placeholder="Lock the server cabinet"
                      onChange={(event) =>
                        setItems((current) =>
                          current.map((entry, i) =>
                            i === index ? { ...entry, label: event.target.value } : entry,
                          ),
                        )
                      }
                    />
                    <SimpleSelect
                      value={item.requiredRoleId ?? NO_ROLE}
                      onValueChange={(value) =>
                        setItems((current) =>
                          current.map((entry, i) =>
                            i === index
                              ? { ...entry, requiredRoleId: value === NO_ROLE ? undefined : value }
                              : entry,
                          ),
                        )
                      }
                      className="w-44 shrink-0"
                      options={[
                        { value: NO_ROLE, label: 'Anyone' },
                        ...(roles.data ?? []).map((role) => ({
                          value: role.id,
                          label: `${role.label} only`,
                        })),
                      ]}
                    />
                    <IconButton
                      label="Remove item"
                      variant="ghost"
                      size="icon-sm"
                      disabled={items.length === 1}
                      onClick={() =>
                        setItems((current) => current.filter((_, i) => i !== index))
                      }
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  icon={<Plus />}
                  onClick={() => setItems((current) => [...current, { label: '' }])}
                >
                  Add item
                </Button>
              </div>
            </Field>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <p className="text-sm font-medium text-fg">In use</p>
                <p className="text-xs text-fg-muted">
                  Turning this off stops it appearing on new days.
                </p>
              </div>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>

            {error && <p className="text-sm text-danger">{error.message}</p>}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={save.isPending}
              disabled={validItems.length === 0 || weekdays.length === 0}
            >
              {template ? 'Save checklist' : 'Create checklist'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ChecklistSettingsPage() {
  const { org } = useSession()
  const { toast } = useToast()
  const templates = useQuery(checklistTemplatesQuery(org.id))
  const roles = useQuery(rolesQuery(org.id))
  const remove = useDeleteChecklistTemplate()

  if (templates.isLoading) return <LoadingBlock />

  const roleById = new Map((roles.data ?? []).map((role) => [role.id, role]))

  return (
    <Section
      title="Checklists"
      description="Each list appears on the days it runs and is ticked off by whoever is in."
      actions={
        <TemplateDialog
          trigger={
            <Button variant="primary" icon={<Plus />}>
              New checklist
            </Button>
          }
        />
      }
    >
      {templates.data?.length === 0 ? (
        <EmptyState
          icon={<ClipboardList />}
          title="No checklists yet"
          description="Add an opening and a closing list to start with."
        />
      ) : (
        <div className="space-y-3">
          {templates.data?.map((template) => (
            <Card key={template.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-fg">{template.name}</h3>
                <Badge tone="neutral" size="sm">
                  {SLOTS.find((slot) => slot.value === template.slot)?.label}
                </Badge>
                {!template.active && <Badge tone="warning" size="sm">Paused</Badge>}
                <span className="text-[11px] text-fg-muted">
                  {template.weekdays.length === 7
                    ? 'Every day'
                    : orderedWeekdays(org.weekStartsOn)
                        .filter((weekday) => template.weekdays.includes(weekday))
                        .map((weekday) => WEEKDAY_SHORT[weekday])
                        .join(', ')}
                </span>

                <span className="flex-1" />

                <TemplateDialog
                  template={template}
                  trigger={
                    <Button variant="ghost" size="sm">
                      Edit
                    </Button>
                  }
                />
                <ConfirmDialog
                  destructive
                  title={`Delete ${template.name}?`}
                  description="Days already recorded keep their copy — only future days lose the list."
                  confirmLabel="Delete"
                  onConfirm={() =>
                    new Promise<void>((resolve) => {
                      remove.mutate(template.id, {
                        onSuccess: () => {
                          toast({ title: `${template.name} deleted` })
                          resolve()
                        },
                        onError: () => resolve(),
                      })
                    })
                  }
                  trigger={
                    <IconButton label={`Delete ${template.name}`} variant="ghost" size="icon-sm">
                      <Trash2 />
                    </IconButton>
                  }
                />
              </div>

              <ol className="mt-3 space-y-1.5">
                {template.items.map((item) => {
                  const role = item.requiredRoleId ? roleById.get(item.requiredRoleId) : undefined
                  return (
                    <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm text-fg">
                      <span className="size-1.5 shrink-0 rounded-full bg-border-strong" />
                      {item.label}
                      {role && (
                        <RoleChip label={`${role.label} only`} swatch={role.swatch} size="sm" />
                      )}
                    </li>
                  )
                })}
              </ol>
            </Card>
          ))}
        </div>
      )}

      <Alert tone="info" title="History is never rewritten">
        A day's checklist keeps its own copy of the wording, so renaming or deleting a list
        leaves past records exactly as they were signed off.
      </Alert>
    </Section>
  )
}
