import { useState, type ReactNode } from 'react'
import { formatDateKeyLong, formatTimeRange } from '@shared/dates'
import type { Assignment } from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { useSession } from '@/features/auth/api'
import { useCreateCoverRequest } from '../api'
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
  Textarea,
  useToast,
} from '@/ui'

export function CoverRequestDialog({
  assignment,
  trigger,
  open,
  onOpenChange,
}: {
  assignment: Assignment
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { org } = useSession()
  const { toast } = useToast()
  const [internalOpen, setInternalOpen] = useState(false)
  const [reason, setReason] = useState('')
  const create = useCreateCoverRequest(org.id)

  const isOpen = open ?? internalOpen
  const setOpen = onOpenChange ?? setInternalOpen

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Ask a manager for cover</DialogTitle>
          <DialogDescription>
            {formatDateKeyLong(assignment.date)} ·{' '}
            {formatTimeRange(assignment.start, assignment.end)}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Alert tone="info" title="Use this when no swap works">
            A manager will reassign the shift, leave it unfilled, or come back to you. Until
            then it stays yours.
          </Alert>

          <Field label="Why you can't work it" required hint="Every manager sees this.">
            <Textarea
              required
              autoFocus
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Hospital appointment I can't move, and nobody has an equivalent shift."
            />
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={create.isPending}
            disabled={reason.trim().length < 2}
            onClick={() =>
              create.mutate(
                { assignmentId: assignment.id, reason },
                {
                  onSuccess: () => {
                    toast({
                      title: 'Cover requested',
                      description: 'Your managers have been notified.',
                      tone: 'success',
                    })
                    setOpen(false)
                    setReason('')
                  },
                  onError: (error) =>
                    toast({
                      title: 'Could not send that',
                      description: error instanceof ApiError ? error.message : undefined,
                      tone: 'danger',
                    }),
                },
              )
            }
          >
            Send request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
