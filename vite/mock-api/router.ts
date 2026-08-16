import type { MockDb } from './db.ts'

export interface RequestContext {
  method: string
  pathname: string
  params: Record<string, string>
  query: URLSearchParams
  body: unknown
  db: MockDb
  cookies: Record<string, string>
  setCookie: (name: string, value: string, maxAgeSeconds?: number) => void
  clearCookie: (name: string) => void
  setStatus: (code: number) => void
}

export type Handler = (ctx: RequestContext) => unknown | Promise<unknown>

type Segment = { kind: 'literal'; value: string } | { kind: 'param'; name: string }

export interface RouteDef {
  method: string
  pattern: string
  segments: Segment[]
  handler: Handler
}

function parsePattern(pattern: string): Segment[] {
  return pattern
    .split('/')
    .filter(Boolean)
    .map((part) =>
      part.startsWith(':')
        ? { kind: 'param' as const, name: part.slice(1) }
        : { kind: 'literal' as const, value: part },
    )
}

export function route(method: string, pattern: string, handler: Handler): RouteDef {
  return { method, pattern, segments: parsePattern(pattern), handler }
}

export const get = (pattern: string, handler: Handler) => route('GET', pattern, handler)
export const post = (pattern: string, handler: Handler) => route('POST', pattern, handler)
export const patch = (pattern: string, handler: Handler) => route('PATCH', pattern, handler)
export const put = (pattern: string, handler: Handler) => route('PUT', pattern, handler)
export const del = (pattern: string, handler: Handler) => route('DELETE', pattern, handler)

export interface RouteMatch {
  route: RouteDef
  params: Record<string, string>
}

export function matchRoute(
  routes: RouteDef[],
  method: string,
  pathname: string,
): RouteMatch | undefined {
  const parts = pathname.split('/').filter(Boolean)

  for (const candidate of routes) {
    if (candidate.method !== method) continue
    if (candidate.segments.length !== parts.length) continue

    const params: Record<string, string> = {}
    let matched = true

    for (const [index, segment] of candidate.segments.entries()) {
      const part = parts[index] as string
      if (segment.kind === 'literal') {
        if (segment.value !== part) {
          matched = false
          break
        }
      } else {
        params[segment.name] = decodeURIComponent(part)
      }
    }

    if (matched) return { route: candidate, params }
  }

  return undefined
}
