/*
  Playwright names each run's folder from a truncated, hashed test title, so the videos come
  out as `journeys-the-seven-journey-693cb--raising-it-lets-it-through-chromium/video.webm`.
  A recording nobody can identify is not evidence of anything, so this copies them out under
  the journey's own number and name.

    node scripts/collect-recordings.mjs        # after `npm run e2e`
*/
import { copyFile, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const ARTIFACTS = '.e2e/artifacts'
const OUT = '.e2e/journeys'

/*
  Matched against the folder name Playwright generated. It truncates the title mid-word —
  `credits` arrives as `redits` — so these patterns deliberately match a short distinctive
  tail rather than anything that looks like a whole phrase.
*/
const JOURNEYS = [
  ['1-invite-and-accept', /lands-on-the-dashboard/],
  ['2-hours-cap-blocks-then-raised', /raising-it-lets-it-through/],
  ['3-availability-warns', /manager-assigning-it/],
  ['4-equivalent-swap', /leaves-coverage-untouched/],
  ['5-cross-week-swap-refused', /refused-with-the-reason/],
  ['6-cover-reassigned', /shift-to-someone-with-room/],
  ['7-checklist-role-gate', /someone-who-holds-it/],
]

let folders
try {
  folders = await readdir(ARTIFACTS)
} catch {
  console.error(`No ${ARTIFACTS}/ — run \`npm run e2e\` first.`)
  process.exit(1)
}

await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })

const collected = []
for (const [name, pattern] of JOURNEYS) {
  const folder = folders.find((entry) => pattern.test(entry))
  if (!folder) {
    console.log(`—  ${name}: no run found`)
    continue
  }
  const source = join(ARTIFACTS, folder, 'video.webm')
  try {
    const { size } = await stat(source)
    await copyFile(source, join(OUT, `${name}.webm`))
    collected.push({ name, size })
    console.log(`ok ${name}.webm  ${(size / 1024 / 1024).toFixed(1)} MB`)
  } catch {
    console.log(`—  ${name}: no video (did the run get that far?)`)
  }
}

await writeFile(
  join(OUT, 'README.md'),
  [
    '# The seven journeys, recorded',
    '',
    'Produced by `npm run e2e`. Each file is one journey driven through the real UI against',
    'the real service — no mocking, no stubbed network.',
    '',
    ...collected.map(({ name }) => `- \`${name}.webm\``),
    '',
    'Gitignored on purpose: a recording is evidence of a run, not source.',
    '',
  ].join('\n'),
)
console.log(`\n${collected.length} of ${JOURNEYS.length} journeys collected into ${OUT}/`)
