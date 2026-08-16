import type { ApiErrorBody } from '@shared/api'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly data?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** True when the failure is something the user can act on rather than a bug. */
  get isConflict(): boolean {
    return this.status === 409 || this.status === 422
  }
}

/**
 * Every request goes through here, so pointing the app at a real backend later is a change
 * to this one base rather than to each caller.
 */
const BASE = '/api'

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  json?: unknown
  query?: Record<string, string | number | undefined>
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { json, query, headers, ...init } = options

  const url = new URL(`${BASE}${path}`, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const response = await fetch(url, {
    ...init,
    headers: json === undefined ? headers : { 'content-type': 'application/json', ...headers },
    body: json === undefined ? undefined : JSON.stringify(json),
  })

  const text = await response.text()
  const payload = text ? (JSON.parse(text) as unknown) : undefined

  if (!response.ok) {
    const body = payload as ApiErrorBody | undefined
    throw new ApiError(
      response.status,
      body?.error?.code ?? 'unknown',
      body?.error?.message ?? 'Something went wrong',
      body?.error?.fields,
      body?.error?.data,
    )
  }

  return payload as T
}

export const get = <T,>(path: string, query?: RequestOptions['query']) =>
  api<T>(path, { method: 'GET', query })

export const post = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'POST', json })

export const patch = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'PATCH', json })

export const put = <T,>(path: string, json?: unknown) => api<T>(path, { method: 'PUT', json })

export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' })
