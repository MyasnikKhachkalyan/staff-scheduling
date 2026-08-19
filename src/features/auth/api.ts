import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateOrgInput } from '@shared/schemas'
import type { ID, Role, Viewer } from '@shared/types'
import { gql, rememberCsrfToken, request, unwrap } from '@/lib/graphql'

const VIEWER_FIELDS = gql`
  isManager
  user { id name email primaryRoleId maxWeeklyHours status roles { id label swatch isManagerial position } }
  organisation { id name timezone weekStartsOn defaultMaxWeeklyHours }
  roles { id label swatch isManagerial position }
  sessions { id createdAt lastSeenAt expiresAt client userAgent current }
`

const VIEWER = gql`query Me { viewer { ${VIEWER_FIELDS} } }`

/**
 * Null when signed out rather than an error, which is what lets the app's `beforeLoad`
 * redirect instead of rendering a failure.
 */
export const sessionQuery = () =>
  queryOptions({
    queryKey: ['session'],
    queryFn: async () => (await request<{ viewer: Viewer | null }>(VIEWER)).viewer,
    retry: false,
    staleTime: 5 * 60_000,
  })

/** The viewer, under the names the screens have always used. */
export interface Session extends Viewer {
  /** The service calls it `organisation`; every screen here calls it the org. */
  org: Viewer['organisation']
}

/**
 * Inside `/app` the session is guaranteed by the layout route's `beforeLoad`, so reading it
 * from cache is safe and avoids threading it through props on every screen.
 */
export function useSession(): Session {
  const { data } = useQuery(sessionQuery())
  if (!data) throw new Error('useSession used outside an authenticated route')
  return { ...data, org: data.organisation }
}

export function useRoleMap(): Map<ID, Role> {
  const { roles } = useSession()
  return new Map(roles.map((role) => [role.id, role]))
}

/*
  Sign-in is a mutation like any other. The session itself never reaches JavaScript — it is
  an httpOnly cookie — so all that comes back is the CSRF token to echo on later writes.
*/
const AUTH_SUCCESS = gql`
  __typename
  ... on AuthSuccess { csrfToken viewer { ${VIEWER_FIELDS} } }
  ... on MutationError { code message }
`

function useSessionMutation<TInput>(fn: (input: TInput) => Promise<Viewer>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (viewer) => {
      // Everything cached belongs to the previous identity; drop it rather than merge it.
      queryClient.clear()
      queryClient.setQueryData(sessionQuery().queryKey, viewer)
    },
  })
}

export const useLogin = () =>
  useSessionMutation(async ({ email, password }: { email: string; password: string }) => {
    const data = await request<{ login: unknown }>(
      gql`
        mutation SignIn($email: String!, $password: String!) {
          login(email: $email, password: $password) { ${AUTH_SUCCESS} }
        }
      `,
      { email, password },
    )
    const success = unwrap<{ csrfToken: string; viewer: Viewer }>(data.login, 'AuthSuccess')
    rememberCsrfToken(success.csrfToken)
    return success.viewer
  })

/*
  Creating a venue and accepting an invite both end signed in — making someone log in
  immediately afterwards is a step with no purpose — so both return the same shape.
*/
const CREATED = gql`
  __typename
  ... on OrganisationCreated {
    csrfToken
    organisation { id name timezone weekStartsOn defaultMaxWeeklyHours }
    viewerUser { id name email primaryRoleId maxWeeklyHours status roles { id label swatch isManagerial position } }
  }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

/** Both flows sign in, then read the viewer back rather than assembling it client-side. */
async function signedInViewer(csrfToken: string): Promise<Viewer> {
  rememberCsrfToken(csrfToken)
  const data = await request<{ viewer: Viewer | null }>(VIEWER)
  if (!data.viewer) throw new Error('Signed in, but the session did not stick')
  return data.viewer
}

export const useCreateOrg = () =>
  useSessionMutation(async (input: CreateOrgInput & { password: string }) => {
    const data = await request<{ createOrganisation: unknown }>(
      gql`
        mutation Create(
          $name: String!, $managerName: String!, $email: String!, $password: String!,
          $timezone: String!, $weekStartsOn: Int!, $hours: Float!
        ) {
          createOrganisation(
            name: $name, managerName: $managerName, managerEmail: $email, password: $password,
            timezone: $timezone, weekStartsOn: $weekStartsOn, defaultMaxWeeklyHours: $hours
          ) { ${CREATED} }
        }
      `,
      {
        name: input.name,
        managerName: input.managerName,
        email: input.managerEmail,
        password: input.password,
        timezone: input.timezone,
        weekStartsOn: input.weekStartsOn,
        hours: input.defaultMaxWeeklyHours,
      },
    )
    const created = unwrap<{ csrfToken: string }>(data.createOrganisation, 'OrganisationCreated')
    return signedInViewer(created.csrfToken)
  })

export const useAcceptInvite = () =>
  useSessionMutation(
    async ({ token, name, password }: { token: string; name: string; password: string }) => {
      const data = await request<{ acceptInvite: unknown }>(
        gql`
          mutation Accept($token: String!, $name: String!, $password: String!) {
            acceptInvite(token: $token, name: $name, password: $password) { ${CREATED} }
          }
        `,
        { token, name, password },
      )
      const created = unwrap<{ csrfToken: string }>(data.acceptInvite, 'OrganisationCreated')
      return signedInViewer(created.csrfToken)
    },
  )

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => request(gql`mutation { logout { revoked } }`),
    onSuccess: () => queryClient.clear(),
  })
}

/** "Sign out everywhere else" — one line of UI, straight off `viewer.sessions`. */
export function useRevokeOtherSessions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => request(gql`mutation { revokeOtherSessions { revoked } }`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['session'] }),
  })
}
