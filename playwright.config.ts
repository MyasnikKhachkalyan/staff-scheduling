import { defineConfig, devices } from '@playwright/test'

/*
  These drive the real app against the real service — no mocking, no stubbed network. They
  exist to prove the seven journeys work end to end, and to produce a recording of each one.

  Everything they write goes into `.e2e/`, which is gitignored: videos are large, and a
  recording of a run is evidence, not source.
*/
const BASE = process.env.E2E_BASE ?? 'http://localhost:5173'

export default defineConfig({
  testDir: './e2e',
  outputDir: '.e2e/artifacts',
  // Serial by design: the journeys share one seeded venue, and two runs assigning the same
  // person the same day would race the database's own one-shift-per-day constraint.
  workers: 1,
  fullyParallel: false,
  // A failing journey is a real failure; retrying would hide a flake rather than fix it.
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: '.e2e/report', open: 'never' }],
  ],
  use: {
    baseURL: BASE,
    // One video per journey, kept whether it passes or fails — the passing ones are the
    // point here, not just the failures.
    video: { mode: 'on', size: { width: 1280, height: 800 } },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1280, height: 800 },
    actionTimeout: 15_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
