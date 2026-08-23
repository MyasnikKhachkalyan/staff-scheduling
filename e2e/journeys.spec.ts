import { expect, test } from '@playwright/test'
import {
  PEOPLE,
  addDays,
  addShift,
  blockDay,
  clearWeek,
  openAssignDialog,
  cardFor,
  coverageOf,
  setWeeklyMax,
  shortDate,
  signIn,
  testWeek,
} from './helpers'

/*
  The seven journeys, through the real UI against the real service.

  These are the acceptance criteria for the whole product, and each one was verified against
  the API in the service's own suite first — `tests/integration/test_journeys.py` there. What
  these add is the half that suite cannot reach: that the screens actually put the answer in
  front of a person.

  Every journey records a video into `.e2e/`.
*/

/*
  One week per journey, so no journey can leave a shift that disables somebody in another's
  picker. Journey 5 needs two adjacent weeks, because a cross-week trade is the whole point
  of it.
*/
const CAP_WEEK = testWeek(0)
const AVAILABILITY_WEEK = testWeek(1)
const SWAP_WEEK = testWeek(2)
const CROSS_FROM = testWeek(3)
const CROSS_TO = testWeek(4)
const COVER_WEEK = testWeek(5)

test.describe('the seven journeys', () => {
  test('1 · a new starter is invited, opens the link and lands on the dashboard', async ({
    page,
    context,
  }) => {
    await signIn(page, 'priya')

    // A fresh address each run, so the journey does not depend on the last one.
    const address = `starter-${Date.now()}@kingscross.venue`

    await page.goto('/app/team')
    await page.getByRole('button', { name: /invite someone/i }).click()

    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/email/i).fill(address)
    await dialog.getByLabel(/name/i).first().fill('Harry Baptiste')
    await dialog.getByRole('button', { name: /send invite|invite/i }).last().click()

    // The link is shown once — only its hash is stored — so the dialog has to surface it
    // there and then, in a field the manager can copy.
    const link = dialog.getByRole('textbox').filter({ hasText: '' }).last()
    await expect(link).toHaveValue(/\/accept-invite\//, { timeout: 20_000 })
    const token = (await link.inputValue()).split('/accept-invite/')[1]!

    // A second browser context: the recipient has no session and no account yet.
    const recipient = await context.browser()!.newContext()
    const theirPage = await recipient.newPage()
    await theirPage.goto(`/accept-invite/${token}`)

    await expect(theirPage.getByRole('heading', { level: 1 })).toContainText('Kings Cross')
    await theirPage.getByLabel(/your name/i).fill('Harry Baptiste')
    await theirPage.getByLabel(/password/i).fill('a-new-password')
    await theirPage.getByRole('button', { name: /join the team/i }).click()

    // Signed in already — making them log in immediately afterwards would be a step with
    // no purpose.
    await expect(theirPage.getByRole('heading', { level: 1 })).toContainText('Harry', {
      timeout: 20_000,
    })

    /*
      By address, not by name: the seed ships its own pending invite for a Harry Baptiste, so
      filtering on the name matches that row in the invites table as well as this one.
    */
    await page.goto('/app/team')
    const row = page.getByRole('row').filter({ hasText: address })
    await expect(row).toHaveCount(1)

    /*
      Taking them off again is the other half of the journey — a starter who joins and then
      leaves — and it is also what stops the suite adding a person to the shared demo venue
      on every run.
    */
    await row.getByRole('button', { name: /remove harry baptiste/i }).click()
    const confirm = page.getByRole('dialog')
    await expect(confirm).toContainText(/signed out everywhere/i)
    await confirm.getByRole('button', { name: /remove from team/i }).click()

    // The active table is rows; people who have left are listed below it, not in it.
    await expect(page.getByRole('heading', { name: /no longer on the team/i })).toBeVisible({
      timeout: 20_000,
    })
    await expect(page.getByRole('row').filter({ hasText: address })).toHaveCount(0)

    // Their session went with them: the same tab, still holding the cookie, is now anonymous.
    await theirPage.goto('/app')
    await expect(theirPage).toHaveURL(/\/login/, { timeout: 20_000 })
    await recipient.close()
  })

  test('2 · the cap refuses the shift with its numbers, and raising it lets it through', async ({
    page,
  }) => {
    await signIn(page, 'priya')
    await clearWeek(page, CAP_WEEK)

    // Set the cap rather than inherit it: 17h is exactly two 8.5h shifts, so the third is
    // over by a knowable amount whatever a previous run did.
    await setWeeklyMax(page, 'ben', 17)
    await addShift(page, CAP_WEEK, 'ben', { start: '08:30', end: '17:00' })
    await addShift(page, addDays(CAP_WEEK, 1), 'ben', { start: '08:30', end: '17:00' })

    const dialog = await openAssignDialog(page, addDays(CAP_WEEK, 2))
    await dialog.getByLabel('Starts').fill('08:30')
    await dialog.getByLabel('Ends').fill('17:00')
    await expect(dialog.getByText(/working out who's free/i)).toBeHidden({ timeout: 20_000 })
    await dialog.getByRole('button', { name: /who's working it/i }).click()

    // Blocked people are shown, not hidden: the reason is more useful than the absence.
    const blocked = page.getByRole('option', { name: new RegExp(PEOPLE.ben.name, 'i') }).first()
    await expect(blocked).toBeVisible()
    await expect(blocked).toBeDisabled()
    // The projected number, not just "no" — 25.5h against a 17h cap.
    await expect(page.getByText(/25\.5h/).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')

    await setWeeklyMax(page, 'ben', 40)
    await addShift(page, addDays(CAP_WEEK, 2), 'ben', { start: '08:30', end: '17:00' })
  })

  test('3 · marking a day unavailable warns the manager assigning it', async ({ page }) => {
    const day = addDays(AVAILABILITY_WEEK, 3)

    await signIn(page, 'priya')
    await clearWeek(page, AVAILABILITY_WEEK)

    await signIn(page, 'chloe')
    await blockDay(page, day, 'Family thing')

    await signIn(page, 'priya')
    const assign = await openAssignDialog(page, day)
    await assign.getByRole('button', { name: /who's working it/i }).click()

    // Allowed, but said out loud: the tool informs, it does not forbid.
    const option = page.getByRole('option', { name: new RegExp(PEOPLE.chloe.name, 'i') }).first()
    await expect(option).toBeVisible()
    await expect(option).toBeEnabled()
    await expect(page.getByText(/unavailable|Family thing/i).first()).toBeVisible()
  })

  test('4 · an equivalent swap applies instantly and leaves coverage untouched', async ({
    page,
  }) => {
    const offered = addDays(SWAP_WEEK, 1)
    const wanted = addDays(SWAP_WEEK, 3)

    await signIn(page, 'priya')
    await clearWeek(page, SWAP_WEEK)
    await addShift(page, offered, 'ana', { start: '09:00', end: '17:00' })
    await addShift(page, wanted, 'chloe', { start: '09:00', end: '17:00' })

    // The claim the whole no-approval design rests on: same role, same length, so per-day
    // headcount cannot move. Recorded before, compared after.
    const coverageBefore = [await coverageOf(page, offered), await coverageOf(page, wanted)]

    await signIn(page, 'ana')
    await page.goto('/app/my/shifts')
    await cardFor(page, offered, /swap/i).getByRole('button', { name: /swap/i }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: new RegExp(shortDate(wanted), 'i') }).click()
    await dialog.getByRole('button', { name: /ask|send|request/i }).last().click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })

    // Scoped to this trade: the seeded venue carries a pending swap of its own, and
    // accepting the wrong one would pass while proving nothing.
    await signIn(page, 'chloe')
    await page.goto('/app/requests')
    const pending = cardFor(page, offered, /accept the swap/i)
    await pending.getByRole('button', { name: 'Accept the swap' }).click()

    /*
      The request has to leave the queue before signing in as somebody else. `signIn` goes
      straight to /login, and that navigation aborts the accept if it is still in flight —
      the swap then silently never happened and the assertions below failed on a schedule
      that was still correct for the trade nobody made.
    */
    await expect(pending.getByRole('button', { name: 'Accept the swap' })).toBeHidden({
      timeout: 20_000,
    })

    await signIn(page, 'priya')
    const coverageAfter = [await coverageOf(page, offered), await coverageOf(page, wanted)]
    expect(coverageAfter).toEqual(coverageBefore)

    // …and yet the shifts genuinely changed hands.
    await page.goto(`/app/schedule/${offered}`)
    await expect(page.getByText(PEOPLE.chloe.name).first()).toBeVisible()
    await page.goto(`/app/schedule/${wanted}`)
    await expect(page.getByText(PEOPLE.ana.name).first()).toBeVisible()
  })

  test('5 · a cross-week swap that would breach a cap is refused, with the reason', async ({
    page,
  }) => {
    const anasShift = addDays(CROSS_TO, 1)

    await signIn(page, 'priya')
    await clearWeek(page, CROSS_FROM)
    await clearWeek(page, CROSS_TO)

    /*
      Both of Ben's weeks are legal exactly as they stand: 8h in each, against a cap of 8.
      Ana's shift sits in the second of them.

      So the pair is perfectly equivalent — same role, same eight hours — and nothing about
      the trade itself is wrong. What breaks is where the hours land: Ben gives up a shift in
      one week and gains one in the other, taking that week to 16h. That is precisely why
      cross-week trades are refused rather than waved through on same-role, same-length.
    */
    await setWeeklyMax(page, 'ben', 8)
    await addShift(page, CROSS_FROM, 'ben', { start: '09:00', end: '17:00' })
    await addShift(page, CROSS_TO, 'ben', { start: '09:00', end: '17:00' })
    await addShift(page, anasShift, 'ana', { start: '09:00', end: '17:00' })

    await signIn(page, 'ana')
    await page.goto('/app/my/shifts')
    await cardFor(page, anasShift, /swap/i).getByRole('button', { name: /swap/i }).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()

    // Ben's shift is the same role and the same length, so nothing about the trade itself is
    // wrong — it is refused only because it would move his hours into a week he is full in.
    // The dialog hides it rather than offering something that cannot happen, and says why.
    await expect(
      dialog.getByRole('button', { name: new RegExp(shortDate(CROSS_FROM), 'i') }),
    ).toHaveCount(0)

    await dialog.getByRole('button', { name: /shifts hidden · show why/i }).click()
    // Every reason is listed rather than just the first — a refusal nobody can act on is an
    // obstacle, not an answer.
    await expect(dialog.getByText(new RegExp(`${PEOPLE.ben.name}.*max`, 'i')).first()).toBeVisible(
      { timeout: 20_000 },
    )

    await page.keyboard.press('Escape')
    await signIn(page, 'priya')
    await setWeeklyMax(page, 'ben', 25)
  })

  test('6 · a cover request reaches a manager, who hands the shift to someone with room', async ({
    page,
  }) => {
    const shift = addDays(COVER_WEEK, 2)

    await signIn(page, 'priya')
    await clearWeek(page, COVER_WEEK)
    await addShift(page, shift, 'eve', { start: '10:00', end: '18:30' })

    await signIn(page, 'eve')
    await page.goto('/app/my/shifts')
    await cardFor(page, shift, /cover/i).getByRole('button', { name: /cover/i }).click()

    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/reason|why/i).fill('Hospital appointment I cannot move')
    await dialog.getByRole('button', { name: /ask|request|send/i }).last().click()
    await expect(dialog).toBeHidden({ timeout: 20_000 })

    await signIn(page, 'priya')
    await page.goto('/app/requests')
    // Scoped to this request: the seeded venue has an open cover request from Eve too, and
    // resolving that one instead would pass while proving nothing.
    await cardFor(page, shift, /resolve/i).getByRole('button', { name: 'Resolve' }).click()

    const resolve = page.getByRole('dialog')
    await expect(resolve).toBeVisible()
    // The manager is told who *can* take it before choosing — the picker is server-driven,
    // so it shows exactly what the service would accept.
    await expect(resolve.getByRole('button', { name: /give it to someone else/i })).toContainText(
      /have the hours for it/i,
    )

    await resolve.getByRole('button', { name: /who's covering it/i }).click()
    await page.getByRole('option', { name: new RegExp(PEOPLE.chloe.name, 'i') }).first().click()
    await resolve.getByRole('button', { name: 'Reassign shift' }).click()
    await expect(resolve).toBeHidden({ timeout: 20_000 })

    await page.goto(`/app/schedule/${shift}`)
    await expect(page.getByText(PEOPLE.chloe.name).first()).toBeVisible()
  })

  test('7 · a checklist item with a required role only credits someone who holds it', async ({
    page,
  }) => {
    // Eve is a BA. The network item on the opening list requires Tech Support, so she may
    // tick it — anyone on shift can — but she cannot be the name against it.
    await signIn(page, 'eve')
    await page.goto('/app/checklists')

    const row = page.locator('li').filter({ hasText: /gadget racks/i }).first()
    await expect(row).toBeVisible({ timeout: 20_000 })
    await expect(row).toContainText(/tech support only/i)

    /*
      The trigger reads "Who did it?" until somebody is credited, and their name afterwards.
      Matching both keeps the journey repeatable: a second run starts from whatever the
      first one left, and it should still be able to open the picker.
    */
    await row.getByRole('button', { name: /who did it\?|\bby /i }).click()
    const picker = page.locator('[data-radix-popper-content-wrapper]').last()
    await expect(picker).toContainText('Credit this to')

    // The refusal is shown next to the person, before anyone tries: a name against a
    // fire-door check has to mean something.
    const eveOption = picker.getByRole('menuitem', { name: new RegExp(PEOPLE.eve.name, 'i') })
    await expect(eveOption).toContainText(/wrong role/i)
    await expect(eveOption).toBeDisabled()

    // Ana holds Tech Support, so crediting her is allowed.
    const anaOption = picker.getByRole('menuitem', { name: new RegExp(PEOPLE.ana.name, 'i') })
    await expect(anaOption).not.toContainText(/wrong role/i)
    await anaOption.click()

    await expect(row).toContainText(PEOPLE.ana.name, { timeout: 20_000 })
  })
})
