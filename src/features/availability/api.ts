import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AvailabilityInput } from '@shared/schemas'
import type { Assignment, AvailabilityBlock, ID } from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateRoster } from '@/lib/invalidate'

const BLOCK_FIELDS = gql`id userId label scope date weekday allDay start end reason`

const LIST = gql`
  query Availability($userId: UUID) {
    availability(userId: $userId) { ${BLOCK_FIELDS} }
  }
`

export const availabilityQuery = (userId?: ID) =>
  queryOptions({
    queryKey: ['availability', userId ?? 'all'],
    queryFn: async () =>
      (await request<{ availability: AvailabilityBlock[] }>(LIST, { userId: userId ?? null }))
        .availability,
  })

export function useAvailability(userId?: ID) {
  return useQuery(availabilityQuery(userId))
}

export interface AvailabilityResult {
  block: AvailabilityBlock
  /** Shifts already scheduled on the blocked day — the UI offers a swap or cover from here. */
  clashes: Assignment[]
}

const CREATE = gql`
  mutation Block(
    $scope: String!, $userId: UUID, $date: Date, $weekday: Int,
    $allDay: Boolean!, $start: Time, $end: Time, $reason: String
  ) {
    createAvailabilityBlock(
      scope: $scope, userId: $userId, date: $date, weekday: $weekday,
      allDay: $allDay, start: $start, end: $end, reason: $reason
    ) {
      __typename
      ... on AvailabilityCreated {
        block { ${BLOCK_FIELDS} }
        clashes { id date userId roleId start end note hours }
      }
      ... on MutationError { code message }
    }
  }
`

export function useCreateAvailability() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: AvailabilityInput) => {
      const data = await request<{ createAvailabilityBlock: unknown }>(CREATE, {
        scope: input.scope,
        userId: input.userId ?? null,
        date: input.date ?? null,
        weekday: input.weekday ?? null,
        allDay: input.allDay,
        start: input.start ?? null,
        end: input.end ?? null,
        reason: input.reason ?? null,
      })
      return unwrap<AvailabilityResult>(
        data.createAvailabilityBlock,
        'AvailabilityCreated',
      )
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

const DELETE = gql`
  mutation Unblock($id: UUID!) {
    deleteAvailabilityBlock(blockId: $id) {
      __typename
      ... on Deleted { id }
      ... on MutationError { code message }
    }
  }
`

export function useDeleteAvailability() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: ID) => {
      const data = await request<{ deleteAvailabilityBlock: unknown }>(DELETE, { id })
      return unwrap<{ id: ID }>(data.deleteAvailabilityBlock, 'Deleted')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}
