# Rota — venue staff scheduling

Frontend for scheduling a venue team: who works when, how many people each day needs, who
can trade a shift with whom, and what has to be ticked off in the building each day.

The backend is mocked by a folder of JSON files served from inside the Vite dev server, so
`npm run dev` is the only command you need and the app talks to it over real `fetch`.

```bash
npm install
npm run dev          # app + mock API on http://localhost:5173
```

Sign in with any seeded email (`priya@kingscross.venue`, `ben@kingscross.venue`, …) or pick
someone from the "continue as" list. Priya and Marcus are managers; everyone else is staff.

## The three rules the app is built around

**Weekly hours are a hard block.** Everyone has a `maxWeeklyHours`. The API refuses any
assignment that would take someone past it — the assign picker greys them out and shows
`24h → 27h of 25h` with an inline link to raise the cap. There is no override, because a cap
that can be quietly ignored means nothing.

**Staffing minimums are a warning, not a block.** Each weekday has a minimum headcount and a
minimum per role, overridable for a specific date. A manager can build a short day; the app
just refuses to let it pass unnoticed — the day is flagged on the grid, on the dashboard, and
in a high-priority notification.

**A swap is only legal between equivalent shifts** — same role, same duration. That
equivalence is what removes the manager from the loop: per-day headcount and per-role counts
are identical before and after, so a swap can never breach coverage and never needs
approving. Both people agree and it applies.

The one thing equivalence doesn't protect is weekly hours. Trading across a week boundary
moves a shift's hours into a different week and can push someone over their cap, so those are
refused — with the reason shown, not silently hidden. When no legal swap exists, the employee
raises a **cover request** instead, and that is the only path back to a manager: they
reassign it (subject to the same cap), leave it unfilled, or decline.

## Layout

```
shared/            domain logic imported by BOTH the app and the mock API
  coverage.ts        minimums met / short, per day and per role
  hours.ts           week boundaries, weekly totals, cap checks
  swaps.ts           swap equivalence — the heart of the thing
  shifts.ts          durations, opener/closer, overnight handling
  availability.ts    unavailability lookups
  permissions.ts     manager vs staff
vite/mock-api/     the JSON-file backend, mounted as a Vite plugin
src/ui/            the component library (Radix + CVA + Tailwind)
src/layouts/       app shell, auth layout, page and settings scaffolding
src/features/      one folder per domain: api.ts + components/
src/routes/        TanStack Router file-based routes
mock-db/           the database — plain JSON, hand-editable while running
```

`shared/` is deliberately free of browser and Node APIs so the same coverage and swap rules
run on both sides. The API is the authority; the client mirrors the rules only for instant
feedback.

## Mock backend

- Reads and writes `mock-db/*.json`. Writes are atomic (write-then-rename) and serialised
  behind a single lock, so two in-flight requests can't clobber each other.
- Seeds itself on first request if `mock-db/` is missing.
- Adds 90–220ms of latency so loading and pending states are exercised during development.
- Enforces every rule server-side — caps, clashes, swap equivalence, role-gated checklist
  attribution — not just in the UI.
- **Dev/preview only.** A plain `vite build` output has no server attached to it. Pointing the
  app at a real API is a change to `BASE` in `src/lib/api-client.ts`.

The seeded venue is arranged so every interesting state is visible on first load: Ben is
exactly on his 25h cap, Friday is one Tech Support short with its headcount met, one swap is
pending between Ana and Chloe, and one cover request is open from Eve.

Reset it from **Dev tools** in the app while it's running, or `npm run db:reset` with the
server stopped.

## Scripts

| | |
|---|---|
| `npm run dev` | app + mock API |
| `npm run test` | Vitest over the domain logic and the seed's invariants |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | typecheck then production build |
| `npm run smoke` | headless walk of every route, fails on console errors or a blank render |
| `npm run db:reset` | delete `mock-db/` (reseeds on next start) |

`smoke` takes `--user ben` to walk as a staff member, `--dark`, `--mobile`, and `--shots` to
write full-page PNGs to `.smoke/`.

## Tests

The unit tests cover where the real risk sits — the pure domain functions, and the seed:

- `computeCoverage` — headcount short, role short while headcount is met
- `weekKeyFor` / `computeWeeklyHours` — week boundary, overnight shifts counted against the
  day they start, decimal hours exact
- `checkHoursCap` — under, exactly on, and over the cap
- `evaluateSwap` — valid same-week trade, same-day different-times trade, and every rejection:
  different role, different length, double-booking, unavailability, past shift, and the
  cross-week trade that would breach a cap
- `buildSeed` — nobody over their cap, exactly one short day, both seeded requests actionable

## Known limits

- No real auth: sign-in is by email with no password, and there is a dev account switcher.
- No mail: invites land in the Dev tools Outbox with a copyable link.
- Notifications poll every 15s rather than using a socket.
- One organisation per user.
