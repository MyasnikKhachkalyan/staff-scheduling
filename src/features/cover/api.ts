import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CoverRequest, ID } from '@shared/types'
import { get, post } from '@/lib/api-client'
import { invalidateRoster } from '@/lib/invalidate'

export const coverRequestsQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['cover-requests', orgId],
    queryFn: () => get<CoverRequest[]>(`/orgs/${orgId}/cover-requests`),
  })

export function useCoverRequests(orgId: ID) {
  return useQuery(coverRequestsQuery(orgId))
}

export function useCreateCoverRequest(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { assignmentId: ID; reason: string }) =>
      post<CoverRequest>(`/orgs/${orgId}/cover-requests`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export type CoverResolution =
  | { action: 'reassign'; toUserId: ID; note?: string }
  | { action: 'release' | 'decline' | 'cancel'; note?: string }

export function useResolveCoverRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...resolution }: CoverResolution & { id: ID }) =>
      post<CoverRequest>(`/cover-requests/${id}/${resolution.action}`, resolution),
    onSuccess: () => invalidateRoster(queryClient),
  })
}
