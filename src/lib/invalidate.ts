import type { QueryClient } from '@tanstack/react-query'

/**
 * Almost every mutation ripples: accepting a swap changes the grid, the request lists and
 * two people's notifications. Rather than hand-tune each mutation's invalidation, anything
 * that touches the roster refreshes this whole set — the payloads are small and served
 * from disk, so the cost is negligible next to getting it subtly wrong.
 */
const ROSTER_KEYS = [
  'schedule',
  'assignable',
  'swaps',
  'swap-candidates',
  'cover-requests',
  'checklists',
  'members',
  'availability',
  'notifications',
] as const

export function invalidateRoster(queryClient: QueryClient): void {
  for (const key of ROSTER_KEYS) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
}

export function invalidateSettings(queryClient: QueryClient): void {
  for (const key of ['session', 'roles', 'shift-templates', 'staffing-rules', 'checklist-templates']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
  invalidateRoster(queryClient)
}
