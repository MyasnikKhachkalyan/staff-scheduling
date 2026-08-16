import type { DayCoverage } from './coverage.ts'
import type { HoursCapCheck } from './hours.ts'
import type { SwapRejection } from './swaps.ts'
import type {
  Assignment,
  Availability,
  ChecklistInstance,
  ChecklistTemplate,
  CoverRequest,
  DateKey,
  ID,
  Notification,
  Org,
  Role,
  ShiftTemplate,
  StaffingRule,
  SwapRequest,
  User,
} from './types.ts'

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    fields?: Record<string, string>
    data?: unknown
  }
}

export interface SessionPayload {
  user: User
  org: Org
  roles: Role[]
  isManager: boolean
}

export interface SchedulePayload {
  from: DateKey
  to: DateKey
  assignments: Assignment[]
  coverage: DayCoverage[]
  /** Keyed by week-start date, then user — a range can straddle a week boundary. */
  weeklyHours: Record<DateKey, Record<ID, number>>
  availability: Availability[]
  swaps: SwapRequest[]
  coverRequests: CoverRequest[]
  members: User[]
  roles: Role[]
  shiftTemplates: ShiftTemplate[]
  staffingRules: StaffingRule[]
}

export type AssignBlockReason = 'inactive' | 'already_assigned' | 'hours_cap'
export type AssignWarningCode = 'unavailable' | 'missing_role'

export interface AssignableMember {
  userId: ID
  hours: HoursCapCheck
  /** Present means the API will refuse this assignment, not merely discourage it. */
  blocked?: { reason: AssignBlockReason; message: string }
  warnings: { code: AssignWarningCode; message: string }[]
}

export interface SwapCandidateDto {
  assignment: Assignment
  userId: ID
  valid: boolean
  rejections: SwapRejection[]
}

export interface SwapCandidatesPayload {
  assignmentId: ID
  candidates: SwapCandidateDto[]
}

export interface RequestsPayload {
  swaps: SwapRequest[]
  coverRequests: CoverRequest[]
  assignments: Assignment[]
  members: User[]
  roles: Role[]
}

export interface ChecklistDayPayload {
  date: DateKey
  instances: ChecklistInstance[]
  templates: ChecklistTemplate[]
  assignments: Assignment[]
  openerUserId?: ID
  closerUserId?: ID
}

export interface NotificationsPayload {
  notifications: Notification[]
  unreadCount: number
}

export interface BulkAssignmentResult {
  created: number
  skipped: { userId: ID; date: DateKey; reason: string }[]
}
