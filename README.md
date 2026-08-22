# Rota — venue staff scheduling

Frontend for scheduling a venue team: who works when, how many people each day needs, who
can trade a shift with whom, and what has to be ticked off in the building each day.

The backend is [`staff-scheduling-service`](https://github.com/MyasnikKhachkalyan/staff-scheduling-service)
— GraphQL on FastAPI and Postgres. **It owns the scheduling rules**; this app asks rather than
deciding for itself, which is why there is no coverage or hour-cap logic in here to drift.

```bash
# in staff-scheduling-service
make up && make migrate && make seed   # prints the dev password

# here
npm install
npm run dev          # http://localhost:5173, /graphql proxied to the service
```

Sign in with a seeded email (`priya@kingscross.venue`, `ben@kingscross.venue`, …) and the
password `make seed` printed. Priya and Marcus are managers; everyone else is staff.

Vite proxies `/graphql` to the service so the browser sees one origin: the session cookie
needs no CORS exemption or SameSite special-casing. Point it elsewhere with `ROTA_SERVICE`.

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
shared/schema.ts   the service's GraphQL types, by hand — see below
shared/types.ts    the app's vocabulary over those types
shared/dates.ts    week keys, formatting, overnight-aware durations
shared/shifts.ts   pure formatters: formatHours, formatShiftLength
src/lib/graphql.ts the client: one request function, two kinds of failure
src/ui/            the component library (Radix + CVA + Tailwind)
src/layouts/       app shell, auth layout, page and settings scaffolding
src/features/      one folder per domain: api.ts + components/
src/routes/        TanStack Router file-based routes
```

**There are no scheduling rules in `shared/` any more.** Coverage, weekly hours, swap
equivalence, availability matching and permissions all moved to the service; what is left is
date arithmetic and number-to-string formatting. A `ScheduleDay` arrives with its coverage,
its shortfall reasons in words, its opener and closer, its weekly hours, and a flag on any
shift the person said they could not work.

## Types, and why there is no codegen

`shared/schema.ts` mirrors the service's committed `schema.graphql` by hand. Codegen was
tried and removed: it can only reach the SDL through a relative path into a sibling checkout,
which works on one machine and breaks in CI and on a fresh clone. A monorepo is the real fix.

Until then `npm run typecheck` also runs `scripts/check-schema.mjs`, which compares the two
field-for-field when both repos are checked out and skips when they are not. It is not
codegen — it does not compare types — but it catches the drift that actually happens, which
is a field renamed on one side only.

## Auth

Sign-in is a GraphQL mutation. The session is an opaque token in an httpOnly cookie, so **no
token is ever handled in JavaScript**; the only thing the client keeps is the CSRF token it
echoes in `X-CSRF-Token` on every request. There is no impersonation or account-switching
anywhere — demoing goes through the real sign-in, which is why the seed prints a password.

The seeded venue is arranged so every interesting state is visible on first load: Ben is
exactly on his 25h cap, Friday is one Tech Support short with its headcount met, one swap is
pending between Ana and Chloe, and one cover request is open from Eve. Reset it with
`make seed` in the service.

## Scripts

| | |
|---|---|
| `npm run dev` | the app, with `/graphql` proxied to the service |
| `npm run test` | Vitest over the date helpers that are left here |
| `npm run typecheck` | `tsc --noEmit`, then the schema drift check |
| `npm run build` | typecheck then production build |
| `npm run smoke` | headless walk of every route against the live service |
| `npm run check:schema` | compare `shared/schema.ts` against the service's SDL |

`smoke` takes `--user ben` to walk as a staff member, `--dark`, `--mobile`, and `--shots` to
write full-page PNGs to `.smoke/`.

## Tests

The rules are tested in the service, where they now live — 666 tests including the seven
acceptance journeys end to end. What is left here is the small amount of logic that is
genuinely the client's:

- `shared/dates.ts` — week boundaries, overnight-aware durations, formatting
- `npm run smoke` — a headless walk of every route against the running service, signed in for
  real. It fails on console errors, uncaught exceptions and failed requests, which is what
  actually catches a blank screen: a typecheck and a build both pass happily while a component
  throws on render. Run it as staff too — `npm run smoke -- --user ben` — since the manager
  and staff paths diverge.
- `npm run e2e` — the seven journeys, driven through the UI against the running service, and
  **recorded**. See below.

## The seven journeys

```bash
npm run e2e            # run them and collect the recordings
npm run e2e:ui         # step through them interactively
npm run e2e:report     # open the HTML report from the last run
```

`e2e/journeys.spec.ts` drives the acceptance criteria through the real interface: invite and
accept, the hours cap refusing and then allowing, an availability warning, an equivalent swap
leaving coverage untouched, a cross-week swap refused with its reason, a cover request
reassigned, and a role-gated checklist credit.

The service's own suite already proves these through the API. What these add is the half it
cannot reach — that the screens put the answer in front of a person.

Each journey records a video into `.e2e/journeys/`, named after the journey.
`.e2e/` is gitignored: a recording is evidence of a run, not source.

Two things make them repeatable against a shared demo venue rather than a fresh database:

- **Every journey owns its own week**, three to eight weeks out — past the three the seed
  fills, and inside the eight-week horizon `my/shifts` asks for. Sharing a week meant one
  journey's leftover shift could disable somebody in another's picker, which looks like a
  flake and is not.
- **Anything a journey depends on is set up at the start of it**, never assumed — caps are
  set rather than inherited, and weeks are cleared before use.

They need the service up and seeded. Journey 1 invites a real person each run and there is no
way to remove somebody in the UI, so members accumulate; `make seed` in the service resets
the venue.

## Known limits

- Notifications poll every 15s. The service pushes them over a `notificationAdded`
  subscription; moving to it is a change to `src/features/notifications/api.ts` alone.
- An invite link cannot be recovered after it is issued — only its hash is stored — so the
  team screen offers "resend and copy a new link" rather than a copy button.
- One organisation per user.

---

`HANDOVER.md` carries the decision record: what was chosen, what was rejected, what is left
to do, and the traps that have already cost someone an afternoon.
