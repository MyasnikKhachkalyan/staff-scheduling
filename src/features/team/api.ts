import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateInviteInput, UpdateMemberInput } from '@shared/schemas'
import type { Assignment, Availability, ID, Invite, OutboxEmail, Role, User } from '@shared/types'
import { del, get, post, patch } from '@/lib/api-client'
import { invalidateRoster } from '@/lib/invalidate'

export const membersQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['members', orgId],
    queryFn: () => get<User[]>(`/orgs/${orgId}/members`),
  })

export interface MemberDetail {
  member: User
  assignments: Assignment[]
  availability: Availability[]
}

export const memberQuery = (userId: ID) =>
  queryOptions({
    queryKey: ['members', 'detail', userId],
    queryFn: () => get<MemberDetail>(`/members/${userId}`),
  })

export const invitesQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['invites', orgId],
    queryFn: () => get<Invite[]>(`/orgs/${orgId}/invites`),
  })

export interface InvitePreview {
  invite: { email: string; name?: string; expiresAt: string }
  org: { name: string }
  roles: Role[]
  invitedByName: string
}

export const invitePreviewQuery = (token: string) =>
  queryOptions({
    queryKey: ['invite-token', token],
    queryFn: () => get<InvitePreview>(`/invites/token/${token}`),
    retry: false,
  })

export function useMembers(orgId: ID) {
  return useQuery(membersQuery(orgId))
}

export function useUpdateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, ...input }: UpdateMemberInput & { userId: ID }) =>
      patch<User>(`/members/${userId}`, input),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useRemoveMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: ID) =>
      del<{ member: User; releasedShifts: number }>(`/members/${userId}`),
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export function useCreateInvite(orgId: ID) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateInviteInput) =>
      post<{ invite: Invite; email: OutboxEmail }>(`/orgs/${orgId}/invites`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invites'] })
      void queryClient.invalidateQueries({ queryKey: ['outbox'] })
    },
  })
}

export function useResendInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (inviteId: ID) =>
      post<{ invite: Invite; email: OutboxEmail }>(`/invites/${inviteId}/resend`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invites'] })
      void queryClient.invalidateQueries({ queryKey: ['outbox'] })
    },
  })
}

export function useRevokeInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (inviteId: ID) => del<Invite>(`/invites/${inviteId}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['invites'] }),
  })
}
