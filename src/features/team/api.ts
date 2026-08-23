import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateInviteInput, UpdateMemberInput } from '@shared/schemas'
import type {
  Assignment,
  Availability,
  ID,
  Invite,
  InvitePreview,
  InviteSent,
  User,
} from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateRoster } from '@/lib/invalidate'

const MEMBER_FIELDS = gql`
  id name email primaryRoleId maxWeeklyHours status
  roles { id label swatch isManagerial position }
`
const INVITE_FIELDS = gql`
  id email name primaryRoleId maxWeeklyHours status invitedByUserId
  expiresAt acceptedAt createdAt
`

export const membersQuery = () =>
  queryOptions({
    queryKey: ['members'],
    queryFn: async () =>
      (await request<{ members: User[] }>(gql`query { members { ${MEMBER_FIELDS} } }`)).members,
  })

export interface MemberDetail {
  member: User
  assignments: Assignment[]
  availability: Availability[]
  /** Booked hours per week start, counted the way the caps count them. */
  weeklyHours: Map<string, number>
}

/*
  There is no single "member detail" field on the graph, and there does not need to be: one
  document asks for the three things the profile shows and the server answers in one trip.
  The range is wide because the profile shows history as well as what is coming.
*/
const MEMBER_DETAIL = gql`
  query Member($userId: UUID!, $from: Date!, $to: Date!) {
    members { ${MEMBER_FIELDS} }
    availability(userId: $userId) { id userId label scope date weekday allDay start end reason }
    schedule(dateFrom: $from, dateTo: $to) {
      date
      assignments { id date userId roleId start end note hours unavailability { label } }
      weeklyHours { userId hours max }
    }
  }
`

export const memberQuery = (userId: ID, from: string, to: string) =>
  queryOptions({
    queryKey: ['members', 'detail', userId, from, to],
    queryFn: async (): Promise<MemberDetail> => {
      const data = await request<{
        members: User[]
        availability: Availability[]
        schedule: {
          date: string
          assignments: Assignment[]
          weeklyHours: { userId: string; hours: number }[]
        }[]
      }>(MEMBER_DETAIL, { userId, from, to })

      const member = data.members.find((candidate) => candidate.id === userId)
      if (!member) throw new Error('That person is not on this team')

      return {
        member,
        availability: data.availability,
        assignments: data.schedule
          .flatMap((day) => day.assignments)
          .filter((assignment) => assignment.userId === userId),
        weeklyHours: new Map(
          data.schedule.map((day) => [
            day.date,
            day.weeklyHours.find((entry) => entry.userId === userId)?.hours ?? 0,
          ]),
        ),
      }
    },
  })

export const invitesQuery = () =>
  queryOptions({
    queryKey: ['invites'],
    queryFn: async () =>
      (await request<{ invites: Invite[] }>(gql`query { invites { ${INVITE_FIELDS} } }`)).invites,
  })

const PREVIEW = gql`
  query Preview($token: String!) {
    invitePreview(token: $token) {
      __typename
      ... on InvitePreview {
        email name organisationName invitedByName expiresAt
        roles { id label swatch isManagerial position }
      }
      ... on MutationError { code message }
    }
  }
`

export const invitePreviewQuery = (token: string) =>
  queryOptions({
    queryKey: ['invite-token', token],
    queryFn: async () => {
      const data = await request<{ invitePreview: unknown }>(PREVIEW, { token })
      return unwrap<InvitePreview>(data.invitePreview, 'InvitePreview')
    },
    retry: false,
  })

export function useMembers() {
  return useQuery(membersQuery())
}

const MEMBER_RESULT = gql`
  __typename
  ... on Member { ${MEMBER_FIELDS} }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

export function useUpdateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, ...input }: UpdateMemberInput & { userId: ID }) => {
      const data = await request<{ updateMember: unknown }>(
        gql`
          mutation Edit($id: UUID!, $name: String, $roleIds: [UUID!], $primary: UUID, $hours: Float) {
            updateMember(
              userId: $id, name: $name, roleIds: $roleIds,
              primaryRoleId: $primary, maxWeeklyHours: $hours
            ) { ${MEMBER_RESULT} }
          }
        `,
        {
          id: userId,
          name: input.name ?? null,
          roleIds: input.roleIds ?? null,
          primary: input.primaryRoleId ?? null,
          hours: input.maxWeeklyHours ?? null,
        },
      )
      return unwrap<User>(data.updateMember, 'Member')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

/*
  Taking someone off the team is not a status column: the service releases their future
  shifts, expires pending swaps, withdraws open cover requests and revokes their sessions,
  which is why it is its own mutation rather than a field on `updateMember`. It reports how
  many shifts came free so the manager knows what is now uncovered.
*/
export function useRemoveMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: ID) => {
      const data = await request<{ deactivateMember: unknown }>(
        gql`
          mutation Remove($id: UUID!) {
            deactivateMember(userId: $id) {
              __typename
              ... on DeactivatedMember { releasedShifts member { ${MEMBER_FIELDS} } }
              ... on MutationError { code message }
            }
          }
        `,
        { id: userId },
      )
      return unwrap<{ member: User; releasedShifts: number }>(
        data.deactivateMember,
        'DeactivatedMember',
      )
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

/** The shifts released on the way out are not restored — those days were re-covered. */
export function useReactivateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: ID) => {
      const data = await request<{ reactivateMember: unknown }>(
        gql`mutation Restore($id: UUID!) { reactivateMember(userId: $id) { ${MEMBER_RESULT} } }`,
        { id: userId },
      )
      return unwrap<User>(data.reactivateMember, 'Member')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

/*
  The link comes back once and is never recoverable — only its hash is stored, exactly as
  for a session token — so the dialog has to show it there and then.
*/
const INVITE_RESULT = gql`
  __typename
  ... on InviteSent { link invite { ${INVITE_FIELDS} } }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

function useInviteMutation<TInput>(fn: (input: TInput) => Promise<InviteSent>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['invites'] }),
  })
}

export const useCreateInvite = () =>
  useInviteMutation(async (input: CreateInviteInput) => {
    const data = await request<{ createInvite: unknown }>(
      gql`
        mutation Ask($email: String!, $roleIds: [UUID!]!, $primary: UUID!, $name: String, $hours: Float) {
          createInvite(
            email: $email, roleIds: $roleIds, primaryRoleId: $primary,
            name: $name, maxWeeklyHours: $hours
          ) { ${INVITE_RESULT} }
        }
      `,
      {
        email: input.email,
        roleIds: input.roleIds,
        primary: input.primaryRoleId,
        name: input.name ?? null,
        hours: input.maxWeeklyHours ?? null,
      },
    )
    return unwrap<InviteSent>(data.createInvite, 'InviteSent')
  })

export const useResendInvite = () =>
  useInviteMutation(async (inviteId: ID) => {
    const data = await request<{ resendInvite: unknown }>(
      gql`mutation Again($id: UUID!) { resendInvite(inviteId: $id) { ${INVITE_RESULT} } }`,
      { id: inviteId },
    )
    return unwrap<InviteSent>(data.resendInvite, 'InviteSent')
  })

export function useRevokeInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (inviteId: ID) => {
      const data = await request<{ revokeInvite: unknown }>(
        gql`
          mutation Withdraw($id: UUID!) {
            revokeInvite(inviteId: $id) {
              __typename
              ... on Invite { ${INVITE_FIELDS} }
              ... on MutationError { code message }
            }
          }
        `,
        { id: inviteId },
      )
      return unwrap<Invite>(data.revokeInvite, 'Invite')
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['invites'] }),
  })
}
