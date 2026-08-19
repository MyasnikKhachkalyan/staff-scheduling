/*
  A cheap guard against the hand-written mirror drifting from the service's SDL: for every
  object type both sides define, compare the field names. It is not codegen — it does not
  check types — but it catches the failure that actually happens, which is a renamed or added
  field nobody carried across.
*/
import { readFileSync, existsSync } from 'node:fs'

const SDL = '../staff-scheduling-service/schema.graphql'
if (!existsSync(SDL)) {
  console.log('skip: service checkout not next to this one')
  process.exit(0)
}

const sdl = readFileSync(SDL, 'utf8')
const mirror = readFileSync('shared/schema.ts', 'utf8')

const sdlTypes = new Map()
for (const [, name, body] of sdl.matchAll(/^type (\w+)[^{]*\{([\s\S]*?)^}/gm)) {
  const fields = [...body.matchAll(/^\s{2}(\w+)(?:\([^)]*\))?:/gm)].map((m) => m[1])
  sdlTypes.set(name, new Set(fields))
}

const mirrorTypes = new Map()
for (const [, name, body] of mirror.matchAll(/^export interface (\w+) \{([\s\S]*?)^}/gm)) {
  const fields = [...body.matchAll(/^\s{2}(\w+)[?]?:/gm)].map((m) => m[1])
  mirrorTypes.set(name, new Set(fields))
}

let problems = 0
for (const [name, ours] of mirrorTypes) {
  const theirs = sdlTypes.get(name)
  if (!theirs) continue
  const missing = [...theirs].filter((f) => !ours.has(f))
  const extra = [...ours].filter((f) => !theirs.has(f))
  if (missing.length || extra.length) {
    problems += 1
    console.error(`${name}:`)
    if (missing.length) console.error(`  missing from shared/schema.ts: ${missing.join(', ')}`)
    if (extra.length) console.error(`  not in the SDL:                 ${extra.join(', ')}`)
  }
}

const compared = [...mirrorTypes.keys()].filter((n) => sdlTypes.has(n)).length
if (problems) {
  console.error(`\n${problems} type(s) drifted. Update shared/schema.ts to match the SDL.`)
  process.exit(1)
}
console.log(`shared/schema.ts matches the SDL on ${compared} types.`)
