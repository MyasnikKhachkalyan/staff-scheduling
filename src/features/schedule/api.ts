import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AssignableMember, BulkAssignmentResult, SchedulePayload } from '@shared/api'
import type { CreateAssignmentInput, UpdateAssignmentInput } from '@shared/schemas'
import type { Assignment, DateKey, ID, TimeKey } from '@shared/types'
import { del, get, patch, post } from '@/lib/api-client'
import { invalidateRoster } from '@/lib/invalidate'

export const scheduleQuery = (orgId: ID, from: DateKey, to: DateKey) =>
  queryOptions({
    queryKey: ['schedule', orgId, from, to],
    queryFn: () => get<SchedulePayload>(`/orgs/${orgId}/schedule`, { from, to }),
  })

export interface AssignableParams {
  date: DateKey
  start: TimeKey
  end: TimeKey
  roleId?: ID
  excludeAssignmentId?: ID
}

/**
 * Deliberately server-driven: the cap, clash and availability rules live in one place, and
 * the picker shows exactly what the API would enforce rather than a client-side guess.
 */
export const assignableQuery = (orgId: ID, params: AssignableParams | undefined) =>
  queryOptions({
    queryKey: ['assignable', orgId, params],
    queryFn: () => get<AssignableMember[]>(`/orgs/${orgId}/assignable`, { ...params! }),
    enabled: Boolean(params?.date && params.start && params.end),
  })

export function useSchedule(orgId: ID, from: DateKey, to: DateKey) {
  return useQuery(scheduleQuery(orgId, from, to))
}

export function useCreateAssignment(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateAssignmentInput) =>
      post<Assignment>(`/orgs/${orgId}/assignments`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useUpdateAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ assignmentId, ...input }: UpdateAssignmentInput & { assignmentId: ID }) =>
      patch<Assignment>(`/assignments/${assignmentId}`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useDeleteAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (assignmentId: ID) => del<{ ok: true }>(`/assignments/${assignmentId}`),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export type BulkAction =
  | { action: 'copy-week'; sourceWeek: DateKey; targetWeek: DateKey }
  | { action: 'clear-week'; targetWeek: DateKey }

export function useBulkAssignments(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: BulkAction) =>
      post<BulkAssignmentResult>(`/orgs/${orgId}/assignments/bulk`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}
