/*
  Headless walk of every route, signed in as a chosen seeded user.

  It fails on console errors, uncaught exceptions and failed requests, which is what
  actually catches a blank screen — a typecheck and a build both pass happily while a
  component throws on render.

    npm run smoke                      # as a manager
    npm run smoke -- --user ben        # as a staff member
    npm run smoke -- --shots           # also write PNGs to .smoke/
*/
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const BASE = process.env.SMOKE_BASE ?? 'http://localhost:5173'
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index === -1 ? fallback : (args[index + 1] ?? true)
}

const user = flag('user', 'priya')
const shots = args.includes('--shots')
const viewport = args.includes('--mobile')
  ? { width: 390, height: 844 }
  : { width: 1440, height: 900 }

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
const TODAY = iso(new Date())

const ROUTES = [
  '/login',
  '/onboarding',
  '/app/dashboard',
  '/app/schedule',
  `/app/schedule/${TODAY}`,
  '/app/requests',
  '/app/checklists',
  '/app/notifications',
  '/app/my/shifts',
  '/app/my/availability',
  '/app/team',
  // The member profile: it has its own query with its own date range, and a range the
  // service refuses fails as a spinner that never resolves rather than an error.
  '/app/team/@first-member',
  '/app/settings/venue',
  '/app/settings/roles',
  '/app/settings/shifts',
  '/app/settings/staffing',
  '/app/settings/checklists',
]

/** Noise that is expected in dev and says nothing about the app being broken. */
const IGNORED = [/Download the React DevTools/i, /\[vite\] connect/i, /favicon/i]

const browser = await chromium.launch()
const context = await browser.newContext({ viewport })

// The theme is read from localStorage by a script in index.html before first paint, so it
// has to be seeded the same way rather than through Playwright's colour-scheme emulation.
if (args.includes('--dark')) {
  await context.addInitScript(() => localStorage.setItem('rota.theme', 'dark'))
}

const page = await context.newPage()

const problems = []
let current = ''

page.on('console', (message) => {
  if (message.type() !== 'error') return
  const text = message.text()
  if (IGNORED.some((pattern) => pattern.test(text))) return
  problems.push({ route: current, kind: 'console', text })
})
page.on('pageerror', (error) => {
  problems.push({ route: current, kind: 'exception', text: error.message })
})
page.on('requestfailed', (request) => {
  if (IGNORED.some((pattern) => pattern.test(request.url()))) return
  problems.push({ route: current, kind: 'request', text: `${request.url()} — ${request.failure()?.errorText}` })
})
page.on('response', (response) => {
  if (!response.url().includes('/graphql')) return
  if (response.status() >= 500) {
    problems.push({ route: current, kind: 'api', text: `${response.status()} ${response.url()}` })
  }
})

/*
  Playwright's request context shares cookies with the page, so this signs the browser in for
  real — email and password, through the same mutation the login form uses. The password is
  the one `make seed` prints; override it with SMOKE_PASSWORD if the venue was seeded with
  a different DEV_PASSWORD.
*/
const password = process.env.SMOKE_PASSWORD ?? 'rota-dev'
const login = await context.request.post(`${BASE}/graphql`, {
  headers: { 'content-type': 'application/json' },
  data: {
    query: `
      mutation SignIn($email: String!, $password: String!) {
        login(email: $email, password: $password) {
          __typename
          ... on AuthSuccess { viewer { isManager user { name } } }
          ... on MutationError { code message }
        }
      }
    `,
    variables: { email: `${user}@kingscross.venue`, password },
  },
})
const body = await login.json()
const result = body?.data?.login
if (!login.ok() || result?.__typename !== 'AuthSuccess') {
  console.error(
    `Could not sign in as ${user}: ${result?.message ?? login.status()}\n` +
      'Is the service up and seeded? `make up && make migrate && make seed` in staff-scheduling-service.',
  )
  await browser.close()
  process.exit(1)
}
const { viewer } = result
console.log(`Signed in as ${viewer.user.name} (${viewer.isManager ? 'manager' : 'staff'})\n`)

if (shots) await mkdir('.smoke', { recursive: true })

for (const template of ROUTES) {
  // One route needs an id that only exists at runtime.
  let route = template
  if (route === '/app/team/@first-member') {
    await page.goto(`${BASE}/app/team`, { waitUntil: 'networkidle' })
    const href = await page.locator('a[href^="/app/team/"]').first().getAttribute('href')
    if (!href) {
      console.log('skip /app/team/:id — no members listed')
      continue
    }
    route = href
  }
  current = route
  const before = problems.length
  await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' })
  // Let polling and any deferred render settle before judging the route clean.
  await page.waitForTimeout(350)

  const heading = await page.locator('h1').first().textContent().catch(() => null)
  const bodyText = (await page.locator('body').innerText()).trim()
  const blank = bodyText.length < 20

  if (blank) problems.push({ route, kind: 'blank', text: 'Rendered almost nothing' })
  if (shots) {
    await page.screenshot({ path: `.smoke/${route.replaceAll('/', '_') || '_root'}.png`, fullPage: true })
  }

  const failed = problems.length - before
  const status = failed === 0 && !blank ? 'ok  ' : 'FAIL'
  console.log(`${status} ${route.padEnd(28)} ${heading ? `“${heading.trim()}”` : ''}`)
}

await browser.close()

if (problems.length > 0) {
  console.log(`\n${problems.length} problem(s):\n`)
  for (const problem of problems) {
    console.log(`  [${problem.kind}] ${problem.route}\n      ${problem.text}\n`)
  }
  await writeFile('.smoke/problems.json', JSON.stringify(problems, null, 2)).catch(() => {})
  process.exit(1)
}

console.log('\nAll routes rendered cleanly.')
