import type { ReactNode } from 'react'
import type { User } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { useReactivateMember } from '../api'
import { ConfirmDialog, useToast } from '@/ui'

export function ReactivateMemberDialog({ member, trigger }: { member: User; trigger: ReactNode }) {
  const { toast } = useToast()
  const reactivate = useReactivateMember()

  return (
    <ConfirmDialog
      trigger={trigger}
      title={`Bring ${member.name} back?`}
      description={
        'They keep their roles and their hours cap, and can be scheduled again straight away.' +
        ' The shifts released when they left are not restored — those days were re-covered' +
        ' without them.'
      }
      confirmLabel="Bring them back"
      onConfirm={() =>
        new Promise<void>((resolve) => {
          reactivate.mutate(member.id, {
            onSuccess: () => {
              toast({ title: `${member.name} is back on the team`, tone: 'success' })
              resolve()
            },
            onError: (error) => {
              toast({
                title: 'Could not bring them back',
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
