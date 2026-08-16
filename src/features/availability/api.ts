import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AvailabilityInput } from '@shared/schemas'
import type { Assignment, Availability, ID } from '@shared/types'
import { del, get, post } from '@/lib/api-client'
import { invalidateRoster } from '@/lib/invalidate'

export const availabilityQuery = (orgId: ID, userId?: ID) =>
  queryOptions({
    queryKey: ['availability', orgId, userId ?? 'all'],
    queryFn: () => get<Availability[]>(`/orgs/${orgId}/availability`, { userId }),
  })

export function useAvailability(orgId: ID, userId?: ID) {
  return useQuery(availabilityQuery(orgId, userId))
}

export interface AvailabilityResult {
  entry: Availability
  /** Shifts already scheduled on the blocked day — the UI offers a swap or cover from here. */
  conflicts: Assignment[]
}

export function useCreateAvailability(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AvailabilityInput) =>
      post<AvailabilityResult>(`/orgs/${orgId}/availability`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useDeleteAvailability() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: ID) => del<{ ok: true }>(`/availability/${id}`),
    onSuccess: () => invalidateRoster(queryClient),
  })
}
