import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChecklistDayPayload } from '@shared/api'
import type { ChecklistItemInput } from '@shared/schemas'
import type { ChecklistInstance, DateKey, ID } from '@shared/types'
import { get, patch } from '@/lib/api-client'

export const checklistDayQuery = (orgId: ID, date: DateKey) =>
  queryOptions({
    queryKey: ['checklists', orgId, date],
    queryFn: () => get<ChecklistDayPayload>(`/orgs/${orgId}/checklists/${date}`),
  })

export function useChecklistDay(orgId: ID, date: DateKey) {
  return useQuery(checklistDayQuery(orgId, date))
}

export function useUpdateChecklistItem(orgId: ID, date: DateKey) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      instanceId,
      itemId,
      ...input
    }: ChecklistItemInput & { instanceId: ID; itemId: ID }) =>
      patch<ChecklistInstance>(`/checklists/${instanceId}/items/${itemId}`, input),
    // Ticking is the highest-frequency action in the app and happens on a phone in a
    // corridor, so it lands instantly and reconciles afterwards.
    onMutate: async ({ instanceId, itemId, status, completedByUserId, note }) => {
      const key = checklistDayQuery(orgId, date).queryKey
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<ChecklistDayPayload>(key)

      queryClient.setQueryData<ChecklistDayPayload>(key, (current) =>
        current
          ? {
              ...current,
              instances: current.instances.map((instance) =>
                instance.id !== instanceId
                  ? instance
                  : {
                      ...instance,
                      items: instance.items.map((item) =>
                        item.itemId !== itemId
                          ? item
                          : {
                              ...item,
                              status: status ?? item.status,
                              completedByUserId:
                                completedByUserId === null
                                  ? undefined
                                  : (completedByUserId ?? item.completedByUserId),
                              note: note === null ? undefined : (note ?? item.note),
                            },
                      ),
                    },
              ),
            }
          : current,
      )

      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(checklistDayQuery(orgId, date).queryKey, context.previous)
      }
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: checklistDayQuery(orgId, date).queryKey }),
  })
}
