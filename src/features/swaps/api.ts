import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SwapCandidatesPayload } from '@shared/api'
import type { ID, SwapRequest } from '@shared/types'
import { get, post } from '@/lib/api-client'
import { invalidateRoster } from '@/lib/invalidate'

export const swapsQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['swaps', orgId],
    queryFn: () => get<SwapRequest[]>(`/orgs/${orgId}/swaps`),
  })

export const swapCandidatesQuery = (orgId: ID, assignmentId: ID | undefined) =>
  queryOptions({
    queryKey: ['swap-candidates', orgId, assignmentId],
    queryFn: () =>
      get<SwapCandidatesPayload>(`/orgs/${orgId}/swaps/candidates`, {
        assignmentId: assignmentId!,
      }),
    enabled: Boolean(assignmentId),
  })

export function useSwaps(orgId: ID) {
  return useQuery(swapsQuery(orgId))
}

export function useCreateSwap(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { fromAssignmentId: ID; toAssignmentId: ID; message?: string }) =>
      post<SwapRequest>(`/orgs/${orgId}/swaps`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useRespondToSwap() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, action }: { id: ID; action: 'accept' | 'decline' | 'cancel' }) =>
      post<SwapRequest>(`/swaps/${id}/${action}`),
    onSuccess: () => invalidateRoster(queryClient),
  })
}
