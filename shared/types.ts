export type ID = string

/** `Date.getDay()` numbering: 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** `YYYY-MM-DD`. Lexicographic order equals chronological order, so these sort as strings. */
export type DateKey = string

/** `HH:mm`, 24-hour. */
export type TimeKey = string

/** ISO 8601 instant. */
export type Timestamp = string

export type SwatchName =
  | 'indigo'
  | 'cyan'
  | 'violet'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'sky'
  | 'orange'
  | 'teal'
  | 'pink'

export interface Org {
  id: ID
  name: string
  timezone: string
  /** The single definition of "a week" — used by the grid, hour caps and every hours readout. */
  weekStartsOn: Weekday
  defaultMaxWeeklyHours: number
  createdAt: Timestamp
}

export interface Role {
  id: ID
  orgId: ID
  label: string
  swatch: SwatchName
  /** Holding any managerial role is what makes someone a manager — there is no separate flag on User. */
  isManagerial: boolean
  order: number
}

export type UserStatus = 'invited' | 'active' | 'inactive'

export interface User {
  id: ID
  orgId: ID
  name: string
  email: string
  roleIds: ID[]
  primaryRoleId: ID
  maxWeeklyHours: number
  status: UserStatus
  createdAt: Timestamp
}

export type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired'

export interface Invite {
  id: ID
  orgId: ID
  email: string
  name?: string
  roleIds: ID[]
  primaryRoleId: ID
  maxWeeklyHours: number
  token: string
  status: InviteStatus
  invitedByUserId: ID
  createdAt: Timestamp
  expiresAt: Timestamp
  acceptedAt?: Timestamp
}

export interface ShiftTemplate {
  id: ID
  orgId: ID
  label: string
  start: TimeKey
  end: TimeKey
  order: number
}

/** A date-scoped rule overrides the weekday default for that date. */
export interface StaffingRule {
  id: ID
  orgId: ID
  scope: 'weekday' | 'date'
  weekday?: Weekday
  date?: DateKey
  minTotal: number
  minByRole: Record<ID, number>
}

export interface Assignment {
  id: ID
  orgId: ID
  date: DateKey
  userId: ID
  /**
   * The capacity being filled, not the person's job title — someone holding two roles can
   * be scheduled as a BA on Monday and Tech Support on Wednesday. Coverage counts slots,
   * and swap equivalence compares this.
   */
  roleId: ID
  start: TimeKey
  end: TimeKey
  note?: string
  createdByUserId: ID
  createdAt: Timestamp
}

export interface Availability {
  id: ID
  orgId: ID
  userId: ID
  /** `date` blocks one day; `weekday` blocks that day every week. */
  scope: 'date' | 'weekday'
  date?: DateKey
  weekday?: Weekday
  allDay: boolean
  start?: TimeKey
  end?: TimeKey
  reason?: string
  createdAt: Timestamp
}

export type SwapStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'

export interface SwapRequest {
  id: ID
  orgId: ID
  fromUserId: ID
  fromAssignmentId: ID
  toUserId: ID
  toAssignmentId: ID
  message?: string
  status: SwapStatus
  createdAt: Timestamp
  respondedAt?: Timestamp
  /** Populated when the request expires, to explain why it lapsed. */
  resolutionNote?: string
}

export type CoverStatus = 'open' | 'reassigned' | 'released' | 'declined' | 'cancelled'

export interface CoverRequest {
  id: ID
  orgId: ID
  assignmentId: ID
  requestedByUserId: ID
  reason: string
  status: CoverStatus
  createdAt: Timestamp
  resolvedByUserId?: ID
  resolvedAt?: Timestamp
  reassignedToUserId?: ID
  managerNote?: string
}

export type ChecklistSlot = 'opening' | 'closing' | 'anytime'

export interface ChecklistItemTemplate {
  id: ID
  label: string
  description?: string
  /** Only someone holding this role may tick the item. */
  requiredRoleId?: ID
  order: number
}

export interface ChecklistTemplate {
  id: ID
  orgId: ID
  name: string
  slot: ChecklistSlot
  weekdays: Weekday[]
  items: ChecklistItemTemplate[]
  active: boolean
  order: number
}

export type ChecklistItemStatus = 'todo' | 'done' | 'na'

export interface ChecklistItemState {
  itemId: ID
  label: string
  requiredRoleId?: ID
  order: number
  status: ChecklistItemStatus
  completedByUserId?: ID
  completedAt?: Timestamp
  updatedByUserId?: ID
  note?: string
}

/**
 * Item labels and the slot are copied onto the instance rather than referenced, so past
 * days keep reading correctly after a template is renamed, reordered or deleted.
 */
export interface ChecklistInstance {
  id: ID
  orgId: ID
  templateId: ID
  date: DateKey
  slot: ChecklistSlot
  name: string
  items: ChecklistItemState[]
  createdAt: Timestamp
}

export type NotificationType =
  | 'swap_requested'
  | 'swap_accepted'
  | 'swap_declined'
  | 'swap_cancelled'
  | 'swap_expired'
  | 'cover_requested'
  | 'cover_reassigned'
  | 'cover_released'
  | 'cover_declined'
  | 'shift_assigned'
  | 'shift_updated'
  | 'shift_removed'
  | 'coverage_shortfall'
  | 'invite_accepted'

export type NotificationAction = 'swap:accept' | 'swap:decline' | 'cover:resolve'

export interface NotificationCta {
  label: string
  /** Inline mutation. Mutually exclusive with `href`. */
  action?: NotificationAction
  href?: string
  variant?: 'primary' | 'default' | 'danger'
}

export interface Notification {
  id: ID
  orgId: ID
  userId: ID
  type: NotificationType
  title: string
  body?: string
  data: Record<string, string>
  ctas: NotificationCta[]
  priority: 'normal' | 'high'
  readAt?: Timestamp
  createdAt: Timestamp
}

export interface OutboxEmail {
  id: ID
  orgId: ID
  to: string
  subject: string
  body: string
  link?: string
  createdAt: Timestamp
}

export interface Session {
  id: ID
  userId: ID
  createdAt: Timestamp
}

export interface Database {
  orgs: Org[]
  roles: Role[]
  users: User[]
  invites: Invite[]
  shiftTemplates: ShiftTemplate[]
  staffingRules: StaffingRule[]
  assignments: Assignment[]
  availability: Availability[]
  swaps: SwapRequest[]
  coverRequests: CoverRequest[]
  checklistTemplates: ChecklistTemplate[]
  checklists: ChecklistInstance[]
  notifications: Notification[]
  outbox: OutboxEmail[]
  sessions: Session[]
}
