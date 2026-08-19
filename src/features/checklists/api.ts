import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChecklistItemInput } from '@shared/schemas'
import type { Checklist, ChecklistTemplate, DateKey, ID } from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'

const CHECKLIST_FIELDS = gql`
  id date templateId name slot
  items {
    id label requiredRoleId position status
    completedByUserId completedAt updatedByUserId note
  }
`

/*
  The day's lists come into existence the first time anyone asks for the day, so this read
  is also what materialises them. The opener and closer come from the schedule, which owns
  who was first in and last out.
*/
const DAY = gql`
  query ChecklistDay($date: Date!) {
    checklists(date: $date) { ${CHECKLIST_FIELDS} }
    checklistTemplates {
      id name slot weekdays active position
      items { id label description requiredRoleId position }
    }
    schedule(dateFrom: $date, dateTo: $date) {
      assignments { id date userId roleId start end note hours }
      opener { userId }
      closer { userId }
    }
  }
`

export interface ChecklistDay {
  checklists: Checklist[]
  checklistTemplates: ChecklistTemplate[]
  schedule: {
    assignments: import('@shared/types').Assignment[]
    opener: { userId: ID } | null
    closer: { userId: ID } | null
  }[]
}

export const checklistDayQuery = (date: DateKey) =>
  queryOptions({
    queryKey: ['checklists', date],
    queryFn: () => request<ChecklistDay>(DAY, { date }),
  })

export function useChecklistDay(date: DateKey) {
  return useQuery(checklistDayQuery(date))
}

const SET_ITEM = gql`
  mutation Tick($itemId: UUID!, $status: String, $completedByUserId: UUID, $note: String) {
    setChecklistItem(
      itemId: $itemId, status: $status, completedByUserId: $completedByUserId, note: $note
    ) {
      __typename
      ... on Checklist { ${CHECKLIST_FIELDS} }
      ... on MutationError { code message }
    }
  }
`

export function useUpdateChecklistItem(date: DateKey) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ itemId, ...input }: ChecklistItemInput & { itemId: ID }) => {
      const data = await request<{ setChecklistItem: unknown }>(SET_ITEM, {
        itemId,
        status: input.status ?? null,
        // Null and absent mean different things here: null un-credits, absent leaves the
        // credit alone. `undefined` is dropped from the JSON body, which is exactly that.
        completedByUserId: input.completedByUserId,
        note: input.note,
      })
      return unwrap<Checklist>(data.setChecklistItem, 'Checklist')
    },
    // Ticking is the highest-frequency action in the app and happens on a phone in a
    // corridor, so it lands instantly and reconciles afterwards.
    onMutate: async ({ itemId, status, completedByUserId, note }) => {
      const key = checklistDayQuery(date).queryKey
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<ChecklistDay>(key)

      queryClient.setQueryData<ChecklistDay>(key, (current) =>
        current
          ? {
              ...current,
              checklists: current.checklists.map((instance) => ({
                ...instance,
                items: instance.items.map((item) =>
                  item.id !== itemId
                    ? item
                    : {
                        ...item,
                        status: status ?? item.status,
                        completedByUserId:
                          completedByUserId === null
                            ? null
                            : (completedByUserId ?? item.completedByUserId),
                        note: note === null ? null : (note ?? item.note),
                      },
                ),
              })),
            }
          : current,
      )

      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(checklistDayQuery(date).queryKey, context.previous)
      }
    },
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: checklistDayQuery(date).queryKey }),
  })
}
