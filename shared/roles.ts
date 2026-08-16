import type { SwatchName } from './types.ts'

export const SWATCHES: SwatchName[] = [
  'indigo',
  'cyan',
  'violet',
  'amber',
  'rose',
  'emerald',
  'sky',
  'orange',
  'teal',
  'pink',
]

export interface RoleBlueprint {
  label: string
  swatch: SwatchName
  isManagerial: boolean
}

/** What a brand-new venue starts with; every one of these is editable afterwards. */
export const DEFAULT_ROLES: RoleBlueprint[] = [
  { label: 'Manager', swatch: 'rose', isManagerial: true },
  { label: 'Tech Support', swatch: 'cyan', isManagerial: false },
  { label: 'BA', swatch: 'violet', isManagerial: false },
  { label: 'Event Coordinator', swatch: 'amber', isManagerial: false },
]

export const DEFAULT_SHIFT_TEMPLATES = [
  { label: 'Open', start: '08:30', end: '17:00' },
  { label: 'Mid', start: '10:00', end: '18:30' },
  { label: 'Close', start: '13:30', end: '22:00' },
]

export const DEFAULT_MAX_WEEKLY_HOURS = 40
