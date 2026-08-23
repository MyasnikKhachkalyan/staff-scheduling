# Handover — Rota frontend

**Last updated:** 2026-08-21 · **Status:** migrated onto the service; the mock backend is gone

Written so someone who has never seen this can pick it up without re-deriving the decisions.
The counterpart document is `HANDOVER.md` in
[`staff-scheduling-service`](https://github.com/MyasnikKhachkalyan/staff-scheduling-service),
which carries the decisions behind the API this app consumes. Read §1 and §2 before changing
anything; they are the choices that everything else assumes.

---

## 1. What this is, and what it talks to

| | |
|---|---|
| `staff-scheduling-tool/` | **This.** React 19, Vite 8, TanStack Router + Query, Tailwind v4, Radix + CVA. |
| `staff-scheduling-service/` | **The backend, and the owner of the scheduling rules.** GraphQL on FastAPI and Postgres. |

The two are separate repositories, side by side on disk. That has one real consequence, which
§2 covers: nothing automatically checks this app's types against the service's schema.

### The one rule that shapes this codebase

**The service owns the rules; this app asks.** Coverage, weekly hour caps, swap equivalence,
availability matching and permissions were all once implemented here *as well*, in TypeScript,
so the browser could give instant feedback. They were deleted in `d13a171`. Two
implementations of the same rule in two languages will disagree eventually, and the one the
user sees will not be the one that decides.

What that means in practice: a `ScheduleDay` arrives already carrying its coverage, its
shortfall phrased in words, its opener and closer, its weekly hours, and a flag on any shift
the person said they could not work. If a screen needs a scheduling answer that is not on the
response, **the fix is a field on the service, not a function here.**

What is left in `shared/` is date arithmetic (`dates.ts`), number-to-string formatters
(`shifts.ts`), the venue defaults shown on the onboarding screen (`roles.ts`), and input
validation (`schemas.ts`) — nothing that could contradict the service.

---

## 2. Decisions made — do not silently revisit

| Decision | Why, and what it rules out |
|---|---|
| **Hand-written types in `shared/schema.ts`, not codegen** | Codegen was set up and removed. It can only find the SDL through a relative path into a sibling checkout — fine on one machine, broken in CI and on a fresh clone. **A monorepo is the real fix and is still open.** Until then this file is the contract and is updated by hand. |
| **`scripts/check-schema.mjs` as the substitute** | Runs inside `npm run typecheck`. Compares the service's SDL to `shared/schema.ts` **field-for-field** when both repos are checked out, and skips silently when they are not. It is not codegen — it does not compare types — but it catches the drift that actually happens, which is a field renamed on one side only. Verified to fail by renaming a field. |
| **Vite proxies `/graphql` and `/health`** | The browser sees one origin, so the session cookie needs no CORS exemption and no SameSite special-casing, and `X-CSRF-Token` is an ordinary same-origin header. `ws: true`, because subscriptions share the path. `ROTA_SERVICE` overrides the target. |
| **No token ever touches JavaScript** | The session is an opaque token in an httpOnly cookie. The only thing the client holds is the CSRF token it echoes back. There is no refresh interceptor because there is nothing to refresh. |
| **Email + password sign-in, no account switcher** | The mock had a one-click "continue as" list because there were no passwords behind a JSON file. That is gone along with the mock, and there is **no impersonation anywhere in either codebase** — demoing goes through the real sign-in, which is why the seed prints a password. Rejected: keeping the list in dev builds. |
| **`org`, not `organisation`, in screens** | The service says `organisation`; this app has always said `org`, in 111 places. `useSession()` aliases it once and returns both. Renaming every site would have been churn with no reader benefit. |
| **Notifications still poll every 15s** | The service pushes them over a `notificationAdded` subscription. Polling stays as the floor under a dropped socket. Moving to the socket is a change to `src/features/notifications/api.ts` alone — see §5. |
| **One document per screen, not per resource** | `scheduleQuery` asks for the roster, members, roles, templates, rules, availability, swaps and cover requests in a single round trip. GraphQL makes that natural, and it keeps callers close to the shape they had under the old REST payloads. |

---

## 3. How to run it

The service must be up and seeded first — this app has no backend of its own any more.

```bash
# in ../staff-scheduling-service
make up && make migrate && make seed     # prints the dev password

# here
npm install
npm run dev            # http://localhost:5173
npm run typecheck      # tsc, then the schema drift check
npm run test           # Vitest over what is left in shared/
npm run smoke          # headless walk of every route against the live service
npm run e2e            # the seven journeys, driven through the UI, recorded
npm run build
```

`npm run smoke -- --user ben` walks as staff rather than a manager. **Do both**: the manager
and staff paths diverge, and settings redirect staff away. `--dark`, `--mobile` and `--shots`
also work; `SMOKE_PASSWORD` overrides the seeded password.

`npm run e2e` runs `e2e/journeys.spec.ts` — the seven acceptance journeys through the real
interface — then copies each video to `.e2e/journeys/<n>-<name>.webm`. `.e2e/` is gitignored:
a recording is evidence of a run, not source. `npm run e2e:ui` steps through them,
`npm run e2e:report` opens the last HTML report.

Two structural decisions keep them repeatable against a shared demo venue rather than a fresh
database, and both are load-bearing — see the last two rows of §6:

- **Each journey owns its own week** (`testWeek(n)` in `e2e/helpers.ts`, three to eight weeks
  out — past the three the seed fills, inside the eight-week horizon `my/shifts` asks for).
  Sharing a week let one journey's leftover shift disable a person in another's picker.
- **Each journey sets up everything it asserts on.** Caps are set, not inherited; weeks are
  cleared before use. Nothing is read that a previous journey might have left behind.

---

## 4. Shape

```
shared/schema.ts    the service's GraphQL types, by hand. The contract.
shared/types.ts     the app's vocabulary over those types (User = Member, Org = Organisation)
shared/dates.ts     week keys, overnight-aware durations, formatting
shared/shifts.ts    pure formatters: formatHours, formatShiftLength, shiftHours
shared/schemas.ts   Zod schemas for mutation inputs — validated in the browser too
shared/roles.ts     the defaults a new venue starts with, shown on onboarding
src/lib/graphql.ts  the client: one request function, two kinds of failure
src/features/*/     one folder per domain: api.ts (documents + hooks) + components/
src/routes/         TanStack Router file-based routes
src/ui/             the component library (Radix + CVA + Tailwind)
```

### Two kinds of failure, deliberately separated

`src/lib/graphql.ts` distinguishes them because the UI treats them differently:

- **`GraphQLError`** — a typed union member the service returned as *data*: `HoursCapExceeded`
  with its projected hours, `SwapNotEquivalent` with every rejection, `Conflict`, `NotFound`,
  `Forbidden`. These are outcomes a person can act on, and they carry their numbers.
- **`TransportError`** — no session, a malformed document, a 500. Not an outcome.

`unwrap(result, 'Assignment')` picks the success member out of a union or throws the refusal,
which is what lets every caller handle refusals the same way without reading `__typename`.

---

## 5. What is left

Nothing here is blocking; the app is complete and works end to end.

### ⬜ A monorepo
The one real loose end. Both repos are separate, so `check-schema.mjs` can only run when they
happen to be checked out side by side, and CI in either repo cannot see the other. Merging
them would let codegen work properly and delete that script.

### ⬜ Subscriptions instead of polling
`notificationAdded` and `scheduleChanged` already exist on the service and are tested there,
including one real-WebSocket test. Wiring them up is contained:

- `src/features/notifications/api.ts` — swap the 15s `refetchInterval` for a socket, keeping
  the poll as a fallback when the socket is down.
- `scheduleChanged` returns the **same `ScheduleDay`** the query returns, so a pushed day can
  be dropped straight into the cache without a refetch.
- The socket carries the session cookie on its handshake, so no token handling is needed. The
  `connection_init` payload is for mobile.

### ⬜ A signed-in devices screen
`viewer.sessions` is already fetched by `sessionQuery` — id, client, user agent, last seen,
and which one is current. `useRevokeOtherSessions` exists and is unused. This is close to free.

---

## 6. Traps that already bit

| Trap | What happens | What to do |
|---|---|---|
| A `Secure` cookie over `http://` from a client library | Sign-in appears to work and every later request is anonymous. Browsers exempt `localhost`; httpx and friends do not | Copy the cookie onto an explicit header, as `test_live_socket.py` does in the service repo. In the browser this is a non-issue. |
| Assuming `Assignment.unavailability === null` means "available" | It means **not computed**. Only `schedule` and `scheduleChanged` populate it, because only they hold the availability snapshot | Read it only off a `ScheduleDay`. The field description in the SDL says so. |
| `SwapRequest.message` | Does not exist — the field is `note`. A union member cannot share a field name with `MutationError.message`, or the whole query is rejected | Use `note`. |
| Treating "on the team" as a field you can PATCH | The edit dialog had an On-the-team switch wired into `updateMember`, which has no `status` argument — the field was dropped on the way out and the toggle silently did nothing | Removal is `deactivateMember`: it releases future shifts, expires swaps, withdraws cover requests and revokes sessions. `updateMemberInput` no longer accepts `status`, so this cannot be rebuilt by accident. |
| Reaching for `computeCoverage` when a screen needs "what if" | It is deleted, and re-adding it re-creates the drift this migration removed | Do arithmetic on the coverage the server already computed — see the release preview in `CoverResolveDialog.tsx`, which subtracts one person rather than re-resolving which staffing rule applies. |
| Expecting to copy an existing invite link | Impossible by design: only the token's hash is stored, so nobody — including the team screen — can recover one | Resend. It mints a fresh token, invalidates the old link, and returns the new one once. |
| Fixed dates in tests or fixtures | Every "must be in the future" rule refuses a shift in the past, so a hard-coded week passes until the clock reaches it | The service's `tests/conftest.py` has `week_of()` for this. Do not write a date a rule will read. |
| A typecheck passing while a route is blank | `tsc` and `vite build` are both happy while a component throws on render | `npm run smoke`. It fails on console errors, uncaught exceptions and failed requests, which is what actually catches it. |
| An assertion that a *previous run* already satisfies | Green, proving nothing. Bit three times here: a toast from the last action satisfying the next wait, a stale availability block carrying the same reason, and `.first()` resolving the seed's own pending swap instead of the one the test made | Assert the thing that changed, not something that merely resembles it — the date rather than the reason, the grid rather than the toast — and scope every `.first()` to the row the test created. |
| Reading page state before the query settles | An idempotency guard sees an empty list, "helpfully" acts, and toggles off what was already there — passing and failing on alternate runs | `waitForLoadState('networkidle')` before deciding. A section heading is not evidence the section has loaded. |
| Navigating away from a write still in flight | `goto`, `reload` and `signIn` all abort pending requests, so the mutation silently never happens and the next step tests a state nobody created. This is what made the journeys look flaky: a clear that did not clear, a block that never saved, a swap nobody accepted | Wait for the write to be acknowledged first — the dialog closing (`ConfirmDialog` closes only after the mutation resolves), the action leaving the queue, or `page.waitForResponse` on the POST. Retrying the reload makes it *worse*: each retry cancels the request it is waiting for. |
| Asserting `toHaveCount(0)` while a modal is open | Radix marks the rest of the page `aria-hidden`, so every `getByRole` query matches nothing and the assertion passes instantly against a page that never changed | Wait for the dialog to be hidden before asserting anything about what is behind it. `toBeVisible` is safe here — it can only pass by finding the thing — but any "is not there" assertion can pass for the wrong reason. |

---

## 7. House style

- Comments explain **why**, never what. If a comment restates the code, delete it.
- Feature modules own their documents: the GraphQL string, the hook and the cache
  invalidation live together in `src/features/*/api.ts`.
- Mutations return typed unions; `unwrap` throws the refusal. Do not read `__typename` in a
  component.
- `shared/` stays free of browser and framework imports.
- When the service changes, update `shared/schema.ts` in the same change and run
  `npm run check:schema`.
