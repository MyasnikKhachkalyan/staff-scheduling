import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { Clock, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { durationHours, formatTimeRange, isOvernight } from '@shared/dates'
import { formatHours } from '@shared/shifts'
import type { ShiftTemplate } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { useSession } from '@/features/auth/api'
import {
  shiftTemplatesQuery,
  useCreateShiftTemplate,
  useDeleteShiftTemplate,
  useUpdateShiftTemplate,
} from '@/features/settings/api'
import { Section } from '@/layouts/PageHeader'
import {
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
  ShiftTimeFields,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/settings/shifts')({ component: ShiftSettingsPage })

function TemplateDialog({
  template,
  trigger,
}: {
  template?: ShiftTemplate
  trigger: ReactNode
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const create = useCreateShiftTemplate(org.id)
  const update = useUpdateShiftTemplate()
  const mutation = template ? update : create

  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState(template?.label ?? '')
  const [start, setStart] = useState(template?.start ?? '09:00')
  const [end, setEnd] = useState(template?.end ?? '17:00')

  const error = mutation.error instanceof ApiError ? mutation.error : undefined

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const done = {
      onSuccess: () => {
        toast({ title: template ? 'Template updated' : 'Template added', tone: 'success' as const })
        setOpen(false)
      },
    }
    if (template) update.mutate({ templateId: template.id, label, start, end }, done)
    else create.mutate({ label, start, end }, done)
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
            <DialogTitle>{template ? `Edit ${template.label}` : 'Add a shift template'}</DialogTitle>
            <DialogDescription>
              A shortcut when building the week. Times can still be changed per shift.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <Field label="Name" required>
              <Input
                required
                autoFocus
                placeholder="Open"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </Field>

            <ShiftTimeFields start={start} end={end} onStartChange={setStart} onEndChange={setEnd} />

            {isOvernight(start, end) && (
              <p className="text-xs text-fg-muted">
                Runs past midnight. Its hours count against the day it starts.
              </p>
            )}

            {error && <p className="text-sm text-danger">{error.message}</p>}
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={mutation.isPending}>
              {template ? 'Save' : 'Add template'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ShiftSettingsPage() {
  const { org } = useSession()
  const { toast } = useToast()
  const templates = useQuery(shiftTemplatesQuery(org.id))
  const remove = useDeleteShiftTemplate()

  if (templates.isLoading) return <LoadingBlock />

  return (
    <Section
      title="Shift templates"
      description="Two shifts can only be swapped if they're the same length, so consistent templates make trades possible."
      actions={
        <TemplateDialog
          trigger={
            <Button variant="primary" icon={<Plus />}>
              Add template
            </Button>
          }
        />
      }
    >
      {templates.data?.length === 0 ? (
        <EmptyState
          icon={<Clock />}
          title="No templates yet"
          description="Add the shifts you run most often — Open, Mid, Close."
        />
      ) : (
        <Card className="divide-y divide-border">
          {templates.data?.map((template) => (
            <div key={template.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="text-sm font-medium text-fg">{template.label}</span>
              <span className="text-sm tabular-nums text-fg-muted">
                {formatTimeRange(template.start, template.end)}
              </span>
              <Badge tone="neutral">{formatHours(durationHours(template.start, template.end))}</Badge>
              {isOvernight(template.start, template.end) && <Badge tone="info">Overnight</Badge>}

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
                title={`Delete ${template.label}?`}
                description="Shifts already on the schedule keep their times — only the shortcut goes."
                confirmLabel="Delete"
                onConfirm={() =>
                  new Promise<void>((resolve) => {
                    remove.mutate(template.id, {
                      onSuccess: () => {
                        toast({ title: `${template.label} deleted` })
                        resolve()
                      },
                      onError: () => resolve(),
                    })
                  })
                }
                trigger={
                  <IconButton label={`Delete ${template.label}`} variant="ghost" size="icon-sm">
                    <Trash2 />
                  </IconButton>
                }
              />
            </div>
          ))}
        </Card>
      )}
    </Section>
  )
}
