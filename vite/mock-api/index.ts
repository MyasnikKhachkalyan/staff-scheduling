import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'
import { MockDb } from './db.ts'
import { ApiError } from './errors.ts'
import { routes } from './routes/index.ts'
import { matchRoute, type RequestContext } from './router.ts'
import { buildSeed } from './seed.ts'

export interface MockApiOptions {
  /** Directory holding the JSON files, relative to the project root. */
  dir?: string
  /** Artificial delay in ms, as `[min, max]`. Set `false` to respond instantly. */
  latency?: [number, number] | false
}

const API_PREFIX = '/api/'

function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {}
  return Object.fromEntries(
    header
      .split(';')
      .map((part) => part.trim().split('='))
      .filter((pair): pair is [string, string] => pair.length === 2)
      .map(([name, value]) => [name, decodeURIComponent(value)]),
  )
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  if (chunks.length === 0) return undefined

  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    throw new ApiError(400, 'invalid_json', 'Request body was not valid JSON')
  }
}

function send(res: ServerResponse, status: number, body: unknown, cookies: string[]): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  if (cookies.length > 0) res.setHeader('Set-Cookie', cookies)
  res.end(body === undefined ? '' : JSON.stringify(body))
}

function createMiddleware(db: MockDb, options: MockApiOptions): Connect.NextHandleFunction {
  const latency = options.latency ?? [90, 220]

  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith(API_PREFIX)) return next()

    const cookies: string[] = []
    let status = 200
    const ctx: RequestContext = {
      method: (req.method ?? 'GET').toUpperCase(),
      pathname: url.pathname,
      params: {},
      query: url.searchParams,
      body: undefined,
      db,
      cookies: parseCookies(req.headers.cookie),
      setCookie: (name, value, maxAgeSeconds) => {
        const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'SameSite=Lax']
        if (maxAgeSeconds) parts.push(`Max-Age=${maxAgeSeconds}`)
        cookies.push(parts.join('; '))
      },
      clearCookie: (name) => cookies.push(`${name}=; Path=/; Max-Age=0; SameSite=Lax`),
      setStatus: (code) => {
        status = code
      },
    }

    try {
      const match = matchRoute(routes, ctx.method, url.pathname)
      if (!match) {
        return send(res, 404, { error: { code: 'no_route', message: `No ${ctx.method} ${url.pathname}` } }, cookies)
      }

      ctx.params = match.params
      if (ctx.method !== 'GET' && ctx.method !== 'HEAD') ctx.body = await readBody(req)

      // Real latency, so loading and pending states are exercised during development
      // rather than only discovered in production.
      if (latency) {
        const [min, max] = latency
        await new Promise((resolve) => setTimeout(resolve, min + Math.random() * (max - min)))
      }

      const result = await match.route.handler(ctx)
      return send(res, status, result ?? { ok: true }, cookies)
    } catch (error) {
      if (error instanceof ApiError) {
        return send(
          res,
          error.status,
          { error: { code: error.code, message: error.message, fields: error.fields, data: error.data } },
          cookies,
        )
      }

      const message = error instanceof Error ? error.message : 'Unexpected error'
      console.error(`[mock-api] ${ctx.method} ${url.pathname} failed:`, error)
      return send(res, 500, { error: { code: 'internal', message } }, cookies)
    }
  }
}

/**
 * A JSON-file backend that lives inside the dev server, so `npm run dev` is the only
 * command needed and the app talks to it over real `fetch`. Swapping in a real API later
 * is a base-URL change, not a rewrite.
 *
 * Dev and preview only — `vite build` output has no server attached to it.
 */
export function mockApi(options: MockApiOptions = {}): Plugin {
  const dir = path.resolve(process.cwd(), options.dir ?? 'mock-db')
  const db = new MockDb(dir, () => buildSeed())
  const middleware = createMiddleware(db, options)

  return {
    name: 'rota-mock-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
