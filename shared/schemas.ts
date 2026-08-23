import { z } from 'zod'

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
const timeKey = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
const weekday = z.number().int().min(0).max(6)
const id = z.string().min(1)
const hours = z.number().min(0).max(168)

export const swatchSchema = z.enum([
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
])

export const loginInput = z.object({ email: z.email() })

export const createOrgInput = z.object({
  name: z.string().trim().min(2).max(80),
  timezone: z.string().min(1).default('Europe/London'),
  weekStartsOn: weekday.default(1),
  defaultMaxWeeklyHours: hours.default(40),
  managerName: z.string().trim().min(2).max(80),
  managerEmail: z.email(),
})

export const updateOrgInput = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().min(1).optional(),
  weekStartsOn: weekday.optional(),
  defaultMaxWeeklyHours: hours.optional(),
})

/*
  No `status`: whether someone is on the team is changed by `deactivateMember` /
  `reactivateMember`, which release shifts and revoke sessions. Accepting it here made the
  edit dialog's toggle look like it worked while the field was dropped on the way out.
*/
export const updateMemberInput = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roleIds: z.array(id).min(1).optional(),
  primaryRoleId: id.optional(),
  maxWeeklyHours: hours.optional(),
})

export const createInviteInput = z.object({
  email: z.email(),
  name: z.string().trim().max(80).optional(),
  roleIds: z.array(id).min(1),
  primaryRoleId: id,
  maxWeeklyHours: hours.optional(),
})

export const acceptInviteInput = z.object({
  name: z.string().trim().min(2).max(80),
})

export const createRoleInput = z.object({
  label: z.string().trim().min(2).max(40),
  swatch: swatchSchema,
  isManagerial: z.boolean().default(false),
})

export const updateRoleInput = z.object({
  label: z.string().trim().min(2).max(40).optional(),
  swatch: swatchSchema.optional(),
  isManagerial: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
})

export const shiftTemplateInput = z.object({
  label: z.string().trim().min(1).max(24),
  start: timeKey,
  end: timeKey,
})

export const staffingRuleInput = z.object({
  minTotal: z.number().int().min(0).max(50),
  minByRole: z.record(id, z.number().int().min(0).max(50)).default({}),
})

export const createAssignmentInput = z.object({
  date: dateKey,
  userId: id,
  roleId: id,
  start: timeKey,
  end: timeKey,
  note: z.string().trim().max(200).optional(),
})

export const updateAssignmentInput = z.object({
  date: dateKey.optional(),
  userId: id.optional(),
  roleId: id.optional(),
  start: timeKey.optional(),
  end: timeKey.optional(),
  note: z.string().trim().max(200).optional(),
})

export const bulkAssignmentInput = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('copy-week'),
    sourceWeek: dateKey,
    targetWeek: dateKey,
  }),
  z.object({
    action: z.literal('clear-week'),
    targetWeek: dateKey,
  }),
])

export const availabilityInput = z
  .object({
    userId: id.optional(),
    scope: z.enum(['date', 'weekday']),
    date: dateKey.optional(),
    weekday: weekday.optional(),
    allDay: z.boolean().default(true),
    start: timeKey.optional(),
    end: timeKey.optional(),
    reason: z.string().trim().max(120).optional(),
  })
  .refine((value) => (value.scope === 'date' ? Boolean(value.date) : value.weekday !== undefined), {
    message: 'A date-scoped block needs a date, a weekday-scoped block needs a weekday',
    path: ['scope'],
  })
  .refine((value) => value.allDay || (Boolean(value.start) && Boolean(value.end)), {
    message: 'A part-day block needs a start and end time',
    path: ['start'],
  })

export const createSwapInput = z.object({
  fromAssignmentId: id,
  toAssignmentId: id,
  message: z.string().trim().max(200).optional(),
})

export const createCoverInput = z.object({
  assignmentId: id,
  reason: z.string().trim().min(2).max(200),
})

export const reassignCoverInput = z.object({
  toUserId: id,
  note: z.string().trim().max(200).optional(),
})

export const resolveCoverInput = z.object({
  note: z.string().trim().max(200).optional(),
})

export const checklistTemplateInput = z.object({
  name: z.string().trim().min(2).max(60),
  slot: z.enum(['opening', 'closing', 'anytime']),
  weekdays: z.array(weekday).min(1),
  active: z.boolean().default(true),
  items: z
    .array(
      z.object({
        id: id.optional(),
        label: z.string().trim().min(2).max(120),
        description: z.string().trim().max(240).optional(),
        requiredRoleId: id.optional(),
      }),
    )
    .min(1),
})

export const checklistItemInput = z.object({
  status: z.enum(['todo', 'done', 'na']).optional(),
  completedByUserId: id.nullish(),
  note: z.string().trim().max(300).nullish(),
})

export type LoginInput = z.infer<typeof loginInput>
export type CreateOrgInput = z.infer<typeof createOrgInput>
export type UpdateOrgInput = z.infer<typeof updateOrgInput>
export type UpdateMemberInput = z.infer<typeof updateMemberInput>
export type CreateInviteInput = z.infer<typeof createInviteInput>
export type AcceptInviteInput = z.infer<typeof acceptInviteInput>
export type CreateRoleInput = z.infer<typeof createRoleInput>
export type UpdateRoleInput = z.infer<typeof updateRoleInput>
export type ShiftTemplateInput = z.infer<typeof shiftTemplateInput>
export type StaffingRuleInput = z.infer<typeof staffingRuleInput>
export type CreateAssignmentInput = z.infer<typeof createAssignmentInput>
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentInput>
export type BulkAssignmentInput = z.infer<typeof bulkAssignmentInput>
export type AvailabilityInput = z.infer<typeof availabilityInput>
export type CreateSwapInput = z.infer<typeof createSwapInput>
export type CreateCoverInput = z.infer<typeof createCoverInput>
export type ReassignCoverInput = z.infer<typeof reassignCoverInput>
export type ResolveCoverInput = z.infer<typeof resolveCoverInput>
export type ChecklistTemplateInput = z.infer<typeof checklistTemplateInput>
export type ChecklistItemInput = z.infer<typeof checklistItemInput>
