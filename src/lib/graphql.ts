import type { ID } from '@shared/schema'

/**
 * A refusal the server has an opinion about, rather than a bug.
 *
 * The service answers these as *typed union members* — `HoursCapExceeded`, `Conflict`,
 * `NotFound` — so they arrive as data with their numbers intact. `unwrap` turns whichever
 * member came back into either a value or one of these, which is what lets every caller
 * handle refusals the same way without reading `__typename` itself.
 */
export class GraphQLError extends Error {
  constructor(
    readonly typename: string,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly data?: unknown,
  ) {
    super(message)
    this.name = 'GraphQLError'
  }

  /** True when the user can act on it — raise a cap, pick someone else, try another day. */
  get isConflict(): boolean {
    return this.typename !== 'Forbidden' && this.typename !== 'NotFound'
  }
}

/** Thrown for the things that are *not* an outcome: no session, a bad document, a 500. */
export class TransportError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'TransportError'
  }

  get isUnauthenticated(): boolean {
    return this.code === 'unauthenticated'
  }
}

interface GraphQLResponse<T> {
  data?: T
  errors?: { message: string; extensions?: { code?: string } }[]
}

/*
  The CSRF token is issued as a readable cookie and echoed in a header; a cross-origin page
  can do neither, which is what makes the pair work. Kept in memory as well so the very first
  request after signing in does not depend on the cookie having been parsed back yet.
*/
const CSRF_COOKIE = 'rota_csrf'
const CSRF_HEADER = 'x-csrf-token'

let csrfToken: string | undefined

export function rememberCsrfToken(token: string): void {
  csrfToken = token
}

function readCsrfToken(): string | undefined {
  if (csrfToken) return csrfToken
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`))
  return match ? decodeURIComponent(match[1]!) : undefined
}

export async function request<T>(
  document: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const token = readCsrfToken()

  const response = await fetch('/graphql', {
    method: 'POST',
    // The session is an httpOnly cookie, so nothing here ever touches the token itself.
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(token ? { [CSRF_HEADER]: token } : {}),
    },
    body: JSON.stringify({ query: document, variables: variables ?? {} }),
  })

  const body = (await response.json().catch(() => undefined)) as GraphQLResponse<T> | undefined

  if (body?.errors?.length) {
    const first = body.errors[0]!
    throw new TransportError(
      first.extensions?.code ?? 'unknown',
      first.message,
      response.status,
    )
  }
  if (!response.ok || !body?.data) {
    throw new TransportError('unknown', 'Something went wrong', response.status)
  }
  return body.data
}

interface ErrorMember {
  __typename: string
  code?: string
  message?: string
  fields?: { field: string; message: string }[]
  check?: unknown
  rejections?: unknown
}

/**
 * Picks the success member out of a result union, or throws the refusal.
 *
 * `expected` is the type name the caller wants; anything else is an error member, and its
 * payload — the projected hours, the swap rejections — is carried through on `data` so the
 * UI can show the numbers rather than just the sentence.
 */
export function unwrap<T>(result: unknown, expected: string): T {
  const member = result as ErrorMember | null
  if (member && member.__typename === expected) return member as unknown as T

  if (!member) throw new TransportError('empty', 'The server returned nothing')

  const fields = Object.fromEntries(
    (member.fields ?? []).map((entry) => [entry.field, entry.message]),
  )
  throw new GraphQLError(
    member.__typename,
    member.code ?? 'unknown',
    member.message ?? 'Something went wrong',
    Object.keys(fields).length ? fields : undefined,
    member.check ?? member.rejections,
  )
}

/** Tagged template, purely so editors syntax-highlight the documents. */
export const gql = (strings: TemplateStringsArray, ...values: string[]): string =>
  strings.reduce((out, part, index) => out + part + (values[index] ?? ''), '')

export type { ID }
