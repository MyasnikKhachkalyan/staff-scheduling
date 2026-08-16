import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Database } from '../../shared/types.ts'

const FILES: Record<keyof Database, string> = {
  orgs: 'orgs.json',
  roles: 'roles.json',
  users: 'users.json',
  invites: 'invites.json',
  shiftTemplates: 'shift-templates.json',
  staffingRules: 'staffing-rules.json',
  assignments: 'assignments.json',
  availability: 'availability.json',
  swaps: 'swaps.json',
  coverRequests: 'cover-requests.json',
  checklistTemplates: 'checklist-templates.json',
  checklists: 'checklists.json',
  notifications: 'notifications.json',
  outbox: 'outbox.json',
  sessions: 'sessions.json',
}

const COLLECTIONS = Object.keys(FILES) as (keyof Database)[]

export function emptyDatabase(): Database {
  return Object.fromEntries(COLLECTIONS.map((name) => [name, []])) as unknown as Database
}

export class MockDb {
  #cache: Database | null = null
  /** Serialised as written, so the on-disk copy can be compared without re-reading. */
  #written = new Map<keyof Database, string>()
  /** Every mutation runs through this chain, so two in-flight requests can never interleave. */
  #lock: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly dir: string,
    private readonly seed: () => Database,
  ) {}

  async read(): Promise<Database> {
    if (!this.#cache) this.#cache = await this.#load()
    return this.#cache
  }

  /**
   * The only way to change data. The callback gets the live database, mutates it freely,
   * and whatever it returns is passed back to the caller once the changed collections have
   * been flushed to disk.
   */
  async mutate<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
    const run = this.#lock.then(async () => {
      const db = await this.read()
      const result = await fn(db)
      await this.#flush(db)
      return result
    })
    // Keep the chain alive even when a handler rejects, or one failed request would wedge
    // every later mutation behind it.
    this.#lock = run.catch(() => undefined)
    return run
  }

  async reset(): Promise<Database> {
    return this.#lock.then(async () => {
      const fresh = this.seed()
      this.#cache = fresh
      this.#written.clear()
      await this.#flush(fresh)
      return fresh
    })
  }

  async #load(): Promise<Database> {
    await mkdir(this.dir, { recursive: true })
    const db = emptyDatabase()
    let missing = false

    for (const name of COLLECTIONS) {
      try {
        const raw = await readFile(path.join(this.dir, FILES[name]), 'utf8')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(db as any)[name] = JSON.parse(raw)
        this.#written.set(name, raw)
      } catch {
        missing = true
      }
    }

    if (missing && db.orgs.length === 0) {
      const seeded = this.seed()
      await this.#flush(seeded)
      return seeded
    }

    return db
  }

  async #flush(db: Database): Promise<void> {
    await mkdir(this.dir, { recursive: true })
    await Promise.all(
      COLLECTIONS.map(async (name) => {
        const serialised = `${JSON.stringify(db[name], null, 2)}\n`
        if (this.#written.get(name) === serialised) return

        // Write-then-rename: a crash mid-write leaves the previous file intact rather than
        // a truncated one.
        const target = path.join(this.dir, FILES[name])
        const temp = `${target}.tmp`
        await writeFile(temp, serialised, 'utf8')
        await rename(temp, target)
        this.#written.set(name, serialised)
      }),
    )
  }
}
