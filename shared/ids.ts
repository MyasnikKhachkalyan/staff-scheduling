const ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789'

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  globalThis.crypto.getRandomValues(bytes)
  return bytes
}

function randomString(length: number): string {
  return Array.from(randomBytes(length), (b) => ALPHABET[b % ALPHABET.length]).join('')
}

export type IdPrefix =
  | 'org'
  | 'role'
  | 'usr'
  | 'inv'
  | 'tpl'
  | 'rule'
  | 'asg'
  | 'avl'
  | 'swp'
  | 'cvr'
  | 'clt'
  | 'cli'
  | 'itm'
  | 'ntf'
  | 'eml'
  | 'ses'

/** Prefixed ids keep the raw JSON files readable when debugging by hand. */
export function createId(prefix: IdPrefix): string {
  return `${prefix}_${randomString(10)}`
}

export function createToken(): string {
  return randomString(24)
}
