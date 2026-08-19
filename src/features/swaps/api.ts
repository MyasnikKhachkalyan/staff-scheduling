import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ID, SwapCandidate, SwapRequest } from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateRoster } from '@/lib/invalidate'

const SWAP_FIELDS = gql`
  id status note fromUserId toUserId fromAssignmentId toAssignmentId
  createdAt respondedAt resolutionNote
`

const SWAPS = gql`
  query Swaps { swaps { ${SWAP_FIELDS} } }
`

export const swapsQuery = () =>
  queryOptions({
    queryKey: ['swaps'],
    queryFn: async () => (await request<{ swaps: SwapRequest[] }>(SWAPS)).swaps,
  })

const CANDIDATES = gql`
  query Candidates($id: UUID!) {
    swapCandidates(assignmentId: $id) {
      userId
      valid
      rejections { code message }
      assignment { id date userId roleId start end note hours }
    }
  }
`

export const swapCandidatesQuery = (assignmentId: ID | undefined) =>
  queryOptions({
    queryKey: ['swap-candidates', assignmentId],
    queryFn: async () =>
      (await request<{ swapCandidates: SwapCandidate[] }>(CANDIDATES, { id: assignmentId! }))
        .swapCandidates,
    enabled: Boolean(assignmentId),
  })

export function useSwaps() {
  return useQuery(swapsQuery())
}

/*
  Every mutation asks for the rejections as well as the request, because a refused swap is
  not an error to swallow — the reasons are what the dialog shows instead of "no".
*/
const SWAP_RESULT = gql`
  __typename
  ... on SwapRequest { ${SWAP_FIELDS} }
  ... on SwapNotEquivalent { code message rejections { code message } }
  ... on MutationError { code message }
`

const REQUEST_SWAP = gql`
  mutation Ask($from: UUID!, $to: UUID!, $message: String) {
    requestSwap(fromAssignmentId: $from, toAssignmentId: $to, message: $message) {
      ${SWAP_RESULT}
    }
  }
`

export function useCreateSwap() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      fromAssignmentId: ID
      toAssignmentId: ID
      message?: string
    }) => {
      const data = await request<{ requestSwap: unknown }>(REQUEST_SWAP, {
        from: input.fromAssignmentId,
        to: input.toAssignmentId,
        message: input.message ?? null,
      })
      return unwrap<SwapRequest>(data.requestSwap, 'SwapRequest')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

const RESPOND = {
  accept: gql`mutation Accept($id: UUID!) { acceptSwap(swapId: $id) { ${SWAP_RESULT} } }`,
  decline: gql`mutation Decline($id: UUID!) { declineSwap(swapId: $id) { ${SWAP_RESULT} } }`,
  cancel: gql`mutation Cancel($id: UUID!) { cancelSwap(swapId: $id) { ${SWAP_RESULT} } }`,
} as const

const FIELD = { accept: 'acceptSwap', decline: 'declineSwap', cancel: 'cancelSwap' } as const

export function useRespondToSwap() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, action }: { id: ID; action: keyof typeof RESPOND }) => {
      const data = await request<Record<string, unknown>>(RESPOND[action], { id })
      return unwrap<SwapRequest>(data[FIELD[action]], 'SwapRequest')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}
