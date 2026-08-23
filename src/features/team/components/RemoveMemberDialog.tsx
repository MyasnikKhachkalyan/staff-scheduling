import type { ReactNode } from 'react'
import type { User } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { useRemoveMember } from '../api'
import { ConfirmDialog, useToast } from '@/ui'

export function RemoveMemberDialog({
  member,
  trigger,
  upcomingShifts,
}: {
  member: User
  trigger: ReactNode
  /** Shown when the caller already knows it, so the manager sees the cost before confirming. */
  upcomingShifts?: number
}) {
  const { toast } = useToast()
  const remove = useRemoveMember()

  const releasing =
    upcomingShifts === undefined || upcomingShifts === 0
      ? ''
      : ` ${upcomingShifts} upcoming ${upcomingShifts === 1 ? 'shift' : 'shifts'} will come free, and those days go back to being short.`

  return (
    <ConfirmDialog
      destructive
      trigger={trigger}
      title={`Remove ${member.name} from the team?`}
      description={
        `Their future shifts are released, pending swaps expire, open cover requests are` +
        ` withdrawn and they are signed out everywhere.${releasing}` +
        ` Shifts they have already worked stay on the record, and you can bring them back later.`
      }
      confirmLabel="Remove from team"
      /*
        Resolving on failure rather than rethrowing keeps the dialog open with the reason in a
        toast — the refusals here are answerable ("the venue needs at least one active
        manager"), so closing the dialog would throw away the manager's place.
      */
      onConfirm={() =>
        new Promise<void>((resolve) => {
          remove.mutate(member.id, {
            onSuccess: ({ releasedShifts }) => {
              toast({
                title: `${member.name} is no longer on the team`,
                description:
                  releasedShifts > 0
                    ? `${releasedShifts} future ${releasedShifts === 1 ? 'shift' : 'shifts'} released — check the weeks they covered.`
                    : 'They had no future shifts booked.',
              })
              resolve()
            },
            onError: (error) => {
              toast({
                title: 'Could not remove them',
                description: error instanceof GraphQLError ? error.message : undefined,
                tone: 'danger',
              })
              resolve()
            },
          })
        })
      }
    />
  )
}
