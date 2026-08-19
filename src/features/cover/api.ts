import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CoverRequest, ID } from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateRoster } from '@/lib/invalidate'

const COVER_FIELDS = gql`
  id status reason assignmentId requestedByUserId reassignedToUserId
  resolvedByUserId resolvedAt createdAt managerNote
`

const COVER_RESULT = gql`
  __typename
  ... on CoverRequest { ${COVER_FIELDS} }
  ... on HoursCapExceeded { code message check { weekStart current projected max overBy } }
  ... on MutationError { code message }
`

const LIST = gql`
  query Cover { coverRequests { ${COVER_FIELDS} } }
`

export const coverRequestsQuery = () =>
  queryOptions({
    queryKey: ['cover-requests'],
    queryFn: async () =>
      (await request<{ coverRequests: CoverRequest[] }>(LIST)).coverRequests,
  })

export function useCoverRequests() {
  return useQuery(coverRequestsQuery())
}

const ASK = gql`
  mutation Ask($id: UUID!, $reason: String!) {
    requestCover(assignmentId: $id, reason: $reason) { ${COVER_RESULT} }
  }
`

export function useCreateCoverRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { assignmentId: ID; reason: string }) => {
      const data = await request<{ requestCover: unknown }>(ASK, {
        id: input.assignmentId,
        reason: input.reason,
      })
      return unwrap<CoverRequest>(data.requestCover, 'CoverRequest')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export type CoverResolution =
  | { action: 'reassign'; toUserId: ID; note?: string }
  | { action: 'release' | 'decline' | 'cancel'; note?: string }

const RESOLVE = {
  reassign: gql`
    mutation Reassign($id: UUID!, $to: UUID!, $note: String) {
      reassignCover(coverId: $id, toUserId: $to, note: $note) { ${COVER_RESULT} }
    }
  `,
  release: gql`
    mutation Release($id: UUID!, $note: String) {
      releaseCover(coverId: $id, note: $note) { ${COVER_RESULT} }
    }
  `,
  decline: gql`
    mutation Decline($id: UUID!, $note: String) {
      declineCover(coverId: $id, note: $note) { ${COVER_RESULT} }
    }
  `,
  cancel: gql`
    mutation Cancel($id: UUID!) { cancelCover(coverId: $id) { ${COVER_RESULT} } }
  `,
} as const

const FIELD = {
  reassign: 'reassignCover',
  release: 'releaseCover',
  decline: 'declineCover',
  cancel: 'cancelCover',
} as const

export function useResolveCoverRequest() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...resolution }: CoverResolution & { id: ID }) => {
      const variables: Record<string, unknown> = { id }
      if (resolution.action === 'reassign') variables.to = resolution.toUserId
      if (resolution.action !== 'cancel') variables.note = resolution.note ?? null

      const data = await request<Record<string, unknown>>(RESOLVE[resolution.action], variables)
      return unwrap<CoverRequest>(data[FIELD[resolution.action]], 'CoverRequest')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}
