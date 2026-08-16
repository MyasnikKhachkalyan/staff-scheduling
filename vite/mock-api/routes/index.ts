import type { RouteDef } from '../router.ts'
import { assignmentRoutes } from './assignments.ts'
import { authRoutes } from './auth.ts'
import { availabilityRoutes } from './availability.ts'
import { checklistRoutes } from './checklists.ts'
import { coverRoutes } from './cover.ts'
import { inviteRoutes } from './invites.ts'
import { memberRoutes } from './members.ts'
import { devRoutes, notificationRoutes } from './misc.ts'
import { orgRoutes } from './org.ts'
import { scheduleRoutes } from './schedule.ts'
import { roleRoutes, shiftTemplateRoutes, staffingRoutes } from './settings.ts'
import { swapRoutes } from './swaps.ts'

/*
  Order matters only where a literal segment could be shadowed by a parameter — the swap
  and checklist collection routes are registered before the generic :id lookups.
*/
export const routes: RouteDef[] = [
  ...authRoutes,
  ...orgRoutes,
  ...memberRoutes,
  ...inviteRoutes,
  ...roleRoutes,
  ...shiftTemplateRoutes,
  ...staffingRoutes,
  ...scheduleRoutes,
  ...assignmentRoutes,
  ...availabilityRoutes,
  ...swapRoutes,
  ...coverRoutes,
  ...checklistRoutes,
  ...notificationRoutes,
  ...devRoutes,
]
