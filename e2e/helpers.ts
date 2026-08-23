import { expect, type Page } from '@playwright/test'

/*
  The journeys share one seeded venue, so they have to be repeatable rather than assume a
  fresh database. Two things make that work: they operate in a **week the seed never
  touches**, and anything a journey depends on is set up at the start of it rather than
  assumed, so a second run behaves exactly like the first.
*/

export const PASSWORD = process.env.E2E_PASSWORD ?? 'rota-dev'

export const PEOPLE = {
  priya: { email: 'priya@kingscross.venue', name: 'Priya Raman', first: 'Priya' },
  marcus: { email: 'marcus@kingscross.venue', name: 'Marcus Webb', first: 'Marcus' },
  ana: { email: 'ana@kingscross.venue', name: 'Ana Silva', first: 'Ana' },
  ben: { email: 'ben@kingscross.venue', name: 'Ben Hall', first: 'Ben' },
  chloe: { email: 'chloe@kingscross.venue', name: 'Chloe Okafor', first: 'Chloe' },
  eve: { email: 'eve@kingscross.venue', name: 'Eve Novak', first: 'Eve' },
} as const

export type Person = keyof typeof PEOPLE

function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

/*
  The Monday of a week a journey owns outright.

  **Every journey gets its own week.** Sharing one meant a shift left by journey 4 could
  disable somebody in journey 5's picker, which produced exactly the kind of failure that
  looks like a flake and is not: real interference, surfacing on some runs and not others.

  Three weeks out is past the three the seed fills (last, this, next), so nothing collides
  with the demo data; and weeks 3–8 stay inside the eight-week horizon `my/shifts` asks for,
  so a shift placed in one is actually on the screen that offers to swap it.
*/
export function testWeek(offsetWeeks = 0): string {
  const day = new Date()
  day.setDate(day.getDate() + 21 + offsetWeeks * 7)
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7)) // back up to Monday
  return iso(day)
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00`)
  day.setDate(day.getDate() + days)
  return iso(day)
}

export async function signIn(page: Page, who: Person): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Work email').fill(PEOPLE[who].email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(PEOPLE[who].first, {
    timeout: 20_000,
  })
}

/** Empties a week, so a journey starts from a board it fully controls. */
export async function clearWeek(page: Page, week: string): Promise<void> {
  await page.goto('/app/schedule')

  // The grid opens on the current week; step forward until it is showing the test week.
  // Asserted rather than attempted: a silent no-op here would leave a journey running
  // against whatever the last run left behind, which is how a green test proves nothing.
  const target = page.locator(`a[href*="${week}"]`).first()
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await target.isVisible().catch(() => false)) break
    await page.getByRole('button', { name: 'Next week' }).click()
    await page.waitForTimeout(120)
  }
  await expect(target).toBeVisible({ timeout: 10_000 })

  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Clear the week' }).click()

  /*
    The dialog first, and it matters. `ConfirmDialog` closes only once the mutation has
    resolved, so this is what proves the clear actually happened — and until it closes, Radix
    holds `aria-hidden` over the rest of the page, which makes every role query below match
    nothing. Asserting the grid straight after the click therefore passed instantly against a
    week that still had its shifts, and the next `goto` cancelled the request in flight.
  */
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 20_000 })

  /*
    Then the grid rather than the toast. Toasts linger, so clearing two weeks in a row would
    find the first one's "N shifts removed" still on screen and carry on before the second
    clear had happened.
  */
  await expect(page.getByRole('button', { name: /\d\d:\d\d–\d\d:\d\d/ })).toHaveCount(0, {
    timeout: 20_000,
  })
}

/**
 * Opens the assign dialog on a day and waits for the picker to be usable.
 *
 * The picker is server-driven — it asks the service who can take *this* shift — so it shows
 * a spinner until that answers. Clicking before then is the main source of flake here.
 */
export async function openAssignDialog(page: Page, date: string) {
  await page.goto(`/app/schedule/${date}`)
  await page.getByRole('button', { name: /add someone/i }).first().click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText(/working out who's free/i)).toBeHidden({ timeout: 20_000 })
  return dialog
}

/** Puts someone on a shift on a given day, as a manager. */
export async function addShift(
  page: Page,
  date: string,
  who: Person,
  {
    start = '09:00',
    end = '17:00',
    role = 'Tech Support',
  }: { start?: string; end?: string; role?: string } = {},
): Promise<void> {
  const dialog = await openAssignDialog(page, date)

  // Set explicitly: the dialog defaults to the venue's first role, which is Manager, and
  // rostering everyone as a manager would make the coverage numbers nonsense.
  await dialog.getByRole('combobox').first().click()
  await page.getByRole('option', { name: role, exact: true }).click()

  await dialog.getByLabel('Starts').fill(start)
  await dialog.getByLabel('Ends').fill(end)
  await expect(dialog.getByText(/working out who's free/i)).toBeHidden({ timeout: 20_000 })

  await dialog.getByRole('button', { name: /who's working it/i }).click()
  await page.getByRole('option', { name: new RegExp(PEOPLE[who].name, 'i') }).first().click()
  await dialog.getByRole('button', { name: 'Add shift' }).click()

  await expect(dialog).toBeHidden({ timeout: 20_000 })
  await expect(page.getByText(PEOPLE[who].name).first()).toBeVisible({ timeout: 15_000 })
}

/** Sets somebody's weekly maximum, so a cap journey does not inherit a previous run. */
export async function setWeeklyMax(page: Page, who: Person, hours: number): Promise<void> {
  await page.goto('/app/team')
  await page.getByRole('link', { name: new RegExp(PEOPLE[who].name, 'i') }).first().click()
  await page.getByRole('button', { name: /edit/i }).first().click()
  await page.getByLabel('Weekly hours cap').fill(String(hours))
  await page.getByRole('button', { name: /^save/i }).click()
  await expect(page.getByRole('dialog')).toBeHidden({ timeout: 15_000 })
}

/** `Tue 22 Dec` — how a request card names the day it is about. */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${date}T00:00:00`))
}

/** The badge a day carries: `4 on · minimum 3`. */
export async function coverageOf(page: Page, date: string): Promise<string> {
  await page.goto(`/app/schedule/${date}`)
  const badge = page.getByText(/\d+ on · minimum \d+/).first()
  await expect(badge).toBeVisible({ timeout: 20_000 })
  return (await badge.textContent())!.trim()
}

/** The accessible name a calendar cell carries — the app labels each day in full. */
export function longDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T00:00:00`))
}

/**
 * Marks a day unavailable, the way the screen actually works: type the reason, then tap the
 * day. It is a calendar rather than a form, so this steps the month forward until the day
 * being blocked is on screen.
 */
export async function blockDay(page: Page, date: string, reason: string): Promise<void> {
  await page.goto('/app/my/availability')

  /*
    Tapping a day toggles it, so a second run on the same date would *un*block it — which is
    why this journey passed and failed on alternate runs. The guard has to wait for the list
    to actually render first: asking a still-loading page whether the day is blocked always
    answers no, and then the tap turns it off.
  */
  // The heading is a static section title, so it appears while the list is still loading —
  // waiting for it alone still lets the guard read an empty page and tap the day off again.
  await expect(page.getByRole('heading', { name: 'Blocked dates' })).toBeVisible({
    timeout: 20_000,
  })
  await page.waitForLoadState('networkidle')

  const listed = page.getByText(longDate(date), { exact: true }).first()
  if (await listed.isVisible().catch(() => false)) return

  await page.getByRole('textbox', { name: /reason/i }).fill(reason)

  const cell = page.getByRole('button', { name: longDate(date), exact: true })
  for (let attempt = 0; attempt < 18 && !(await cell.isVisible().catch(() => false)); attempt += 1) {
    await page.getByRole('button', { name: 'Next month' }).click()
    await page.waitForTimeout(120)
  }
  /*
    Waiting for the write to be answered, not just clicked. A reload aborts whatever is in
    flight, so reloading straight after the tap cancelled the very request being waited on —
    and retrying the reload only cancelled it again, which is why a retry loop sat there for
    its whole timeout and still found nothing.
  */
  await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/graphql') && response.request().method() === 'POST',
      { timeout: 20_000 },
    ),
    cell.click(),
  ])

  /*
    Reloaded before asserting, and asserted on the *date* rather than the reason.

    Both matter. A previous run's block carrying the same reason satisfies a looser check,
    and the list renders optimistically — so checking the page as it stands can pass while
    the write never reached the server. Coming back to it is the only way to know.
  */
  await page.reload()
  await expect(page.getByText(longDate(date), { exact: true }).first()).toBeVisible({
    timeout: 20_000,
  })
}

/**
 * The button on a specific card, rather than whichever one happens to be first.
 *
 * The seeded venue has shifts and requests of its own, so `.first()` reliably finds the
 * wrong one — a test that passes while proving nothing. Every card names the day it is
 * about, so that is what identifies it.
 */
export function cardFor(page: Page, date: string, action: RegExp) {
  return page
    .locator('div')
    .filter({ hasText: shortDate(date) })
    .filter({ has: page.getByRole('button', { name: action }) })
    .last()
}
