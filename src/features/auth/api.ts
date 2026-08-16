import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SessionPayload } from '@shared/api'
import type { CreateOrgInput } from '@shared/schemas'
import type { ID, Role } from '@shared/types'
import { get, post } from '@/lib/api-client'

export interface AccountSummary {
  id: ID
  name: string
  email: string
  orgId: ID
  orgName: string
  primaryRoleId: ID
  primaryRoleLabel: string
  isManager: boolean
}

export const sessionQuery = () =>
  queryOptions({
    queryKey: ['session'],
    queryFn: () => get<SessionPayload>('/auth/me'),
    retry: false,
    staleTime: 5 * 60_000,
  })

export const accountsQuery = () =>
  queryOptions({
    queryKey: ['accounts'],
    queryFn: () => get<AccountSummary[]>('/auth/accounts'),
    staleTime: 60_000,
  })

/**
 * Inside `/app` the session is guaranteed by the layout route's `beforeLoad`, so reading it
 * from cache is safe and avoids threading it through props on every screen.
 */
export function useSession(): SessionPayload {
  const { data } = useQuery(sessionQuery())
  if (!data) throw new Error('useSession used outside an authenticated route')
  return data
}

export function useRoleMap(): Map<ID, Role> {
  const { roles } = useSession()
  return new Map(roles.map((role) => [role.id, role]))
}

function useSessionMutation<TInput>(fn: (input: TInput) => Promise<SessionPayload>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (session) => {
      // Everything cached belongs to the previous identity; drop it rather than merge it.
      queryClient.clear()
      queryClient.setQueryData(sessionQuery().queryKey, session)
    },
  })
}

export const useLogin = () =>
  useSessionMutation((email: string) => post<SessionPayload>('/auth/login', { email }))

export const useSwitchAccount = () =>
  useSessionMutation((userId: ID) => post<SessionPayload>('/auth/switch', { userId }))

export const useCreateOrg = () =>
  useSessionMutation((input: CreateOrgInput) => post<SessionPayload>('/orgs', input))

export const useAcceptInvite = () =>
  useSessionMutation(({ token, name }: { token: string; name: string }) =>
    post<SessionPayload>(`/invites/token/${token}/accept`, { name }),
  )

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => post<{ ok: true }>('/auth/logout'),
    onSuccess: () => queryClient.clear(),
  })
}
