/*
  The service's GraphQL types, by hand.

  Mirrors `staff-scheduling-service/schema.graphql`, which is committed and reviewed as a
  diff. It is written out rather than generated because codegen would have to reach into a
  sibling checkout — fine on one machine, broken in CI and on a fresh clone. The real fix is a
  monorepo; until then **this file is the contract, and it has to be updated by hand when the
  service's SDL changes**. `npm run smoke` is what catches it if that is forgotten.

  Only the shapes the client actually reads are here. Mutation *inputs* live in
  `shared/schemas.ts` as Zod schemas, because those are validated in the browser too.
*/

/** `YYYY-MM-DD`. Lexicographic order equals chronological order, so these sort as strings. */
export type DateKey = string
/** `HH:mm:ss` — the service serves a full `Time`, not the `HH:mm` the mock used. */
export type TimeKey = string
/** ISO 8601 instant. */
export type Timestamp = string
export type ID = string

/** `Date.getDay()` numbering: 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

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

export type UserStatus = 'invited' | 'active' | 'inactive'
export type SwapStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
export type CoverStatus = 'open' | 'reassigned' | 'released' | 'declined' | 'cancelled'
export type InviteStatus = 'pending' | 'accepted' | 'revoked' | 'expired'
export type ChecklistSlot = 'opening' | 'anytime' | 'closing'
export type ChecklistItemStatus = 'todo' | 'done' | 'na'
export type RuleScope = 'weekday' | 'date'
export type CoverageStatus = 'ok' | 'short'

// ── the venue ──────────────────────────────────────────────────────────────────────────

export interface Organisation {
  id: ID
  name: string
  timezone: string
  /** The single definition of "a week" — the grid, hour caps and every hours readout. */
  weekStartsOn: Weekday
  defaultMaxWeeklyHours: number
}

export interface Role {
  id: ID
  label: string
  swatch: SwatchName
  /** Holding any managerial role is what makes someone a manager — there is no flag on Member. */
  isManagerial: boolean
  position: number
}

export interface Member {
  id: ID
  name: string
  email: string
  primaryRoleId: ID
  /** Nothing can schedule them past this in a single week. */
  maxWeeklyHours: number
  status: UserStatus
  roles: Role[]
}

export interface Session {
  id: ID
  createdAt: Timestamp
  lastSeenAt: Timestamp
  expiresAt: Timestamp
  client: string
  userAgent: string | null
  current: boolean
}

export interface Viewer {
  user: Member
  organisation: Organisation
  roles: Role[]
  isManager: boolean
  sessions: Session[]
}

// ── the roster ─────────────────────────────────────────────────────────────────────────

export interface Unavailability {
  blockId: ID
  allDay: boolean
  reason: string | null
  /** Ready to show: `All day · Away`, or `06:00–12:00 · School run`. */
  label: string
}

export interface Assignment {
  id: ID
  date: DateKey
  userId: ID
  /** The capacity being filled, not the person's job title. */
  roleId: ID
  start: TimeKey
  end: TimeKey
  note: string | null
  hours: number
  /**
   * Only `schedule` and `scheduleChanged` compute this. Elsewhere `null` means *not
   * computed* rather than *available* — do not read it as a clean bill of health.
   */
  unavailability: Unavailability | null
}

export interface RoleCoverage {
  roleId: ID
  have: number
  min: number
  short: number
}

export interface Coverage {
  total: number
  minTotal: number
  shortTotal: number
  status: CoverageStatus
  byRole: RoleCoverage[]
}

export interface MemberHours {
  userId: ID
  hours: number
  max: number
}

export interface ScheduleDay {
  date: DateKey
  assignments: Assignment[]
  coverage: Coverage
  /** Human-readable, e.g. `1 short of 2 Tech Support`. Empty when covered. */
  shortfallReasons: string[]
  /** First in. Owns the opening checklist. */
  opener: Assignment | null
  /** Last out. Owns the closing checklist. */
  closer: Assignment | null
  /** For the whole week containing this day, not just this day. */
  weeklyHours: MemberHours[]
}

export interface HoursCheck {
  weekStart: DateKey
  current: number
  projected: number
  max: number
  overBy: number
}

export type AssignBlockReason =
  | 'unknown_member'
  | 'member_inactive'
  | 'already_assigned'
  | 'hours_cap'
  | 'unknown_role'
export type AssignWarningCode = 'unavailable' | 'missing_role'

export interface AssignWarning {
  code: AssignWarningCode
  message: string
}

export interface AssignableMember {
  user: Member
  hours: HoursCheck
  eligible: boolean
  /** Blocked people are returned deliberately — the reason is more useful than absence. */
  blockedReason: AssignBlockReason | null
  blockedMessage: string | null
  warnings: AssignWarning[]
}

export interface SkippedShift {
  userId: ID
  date: DateKey
  reason: string
}

export interface BulkResult {
  created: number
  removed: number
  skipped: SkippedShift[]
}

// ── requests ───────────────────────────────────────────────────────────────────────────

export interface SwapRejection {
  code: string
  message: string
}

export interface SwapCandidate {
  assignment: Assignment
  userId: ID
  valid: boolean
  /** Empty when valid. Every reason is listed, so nothing is hidden silently. */
  rejections: SwapRejection[]
}

export interface SwapRequest {
  id: ID
  status: SwapStatus
  /** Named `note`, not `message`: a union member cannot share a field name with an error. */
  note: string | null
  fromUserId: ID
  toUserId: ID
  fromAssignmentId: ID
  toAssignmentId: ID
  createdAt: Timestamp
  respondedAt: Timestamp | null
  resolutionNote: string | null
}

export interface CoverRequest {
  id: ID
  status: CoverStatus
  reason: string
  assignmentId: ID
  requestedByUserId: ID
  reassignedToUserId: ID | null
  resolvedByUserId: ID | null
  resolvedAt: Timestamp | null
  createdAt: Timestamp
  managerNote: string | null
}

// ── availability, checklists, settings ─────────────────────────────────────────────────

export interface AvailabilityBlock {
  id: ID
  userId: ID
  /** Ready to show, same wording the roster uses. */
  label: string
  scope: RuleScope
  date: DateKey | null
  weekday: Weekday | null
  allDay: boolean
  start: TimeKey | null
  end: TimeKey | null
  reason: string | null
}

export interface ChecklistItem {
  id: ID
  label: string
  requiredRoleId: ID | null
  position: number
  status: ChecklistItemStatus
  /** Who did the work — not necessarily who pressed the button. */
  completedByUserId: ID | null
  completedAt: Timestamp | null
  updatedByUserId: ID | null
  note: string | null
}

export interface Checklist {
  id: ID
  date: DateKey
  /** Null once the template it came from is deleted. The record itself stays. */
  templateId: ID | null
  name: string
  slot: ChecklistSlot
  items: ChecklistItem[]
}

export interface ChecklistTemplateItem {
  id: ID
  label: string
  description: string | null
  /** Only someone holding this role may be *credited* with the item. */
  requiredRoleId: ID | null
  position: number
}

export interface ChecklistTemplate {
  id: ID
  name: string
  slot: ChecklistSlot
  weekdays: Weekday[]
  active: boolean
  position: number
  items: ChecklistTemplateItem[]
}

export interface ShiftTemplate {
  id: ID
  label: string
  start: TimeKey
  end: TimeKey
  position: number
  hours: number
}

export interface RoleMinimum {
  roleId: ID
  minCount: number
}

export interface StaffingRule {
  id: ID
  scope: RuleScope
  weekday: Weekday | null
  date: DateKey | null
  minTotal: number
  minByRole: RoleMinimum[]
}

// ── people joining ─────────────────────────────────────────────────────────────────────

export interface Invite {
  id: ID
  email: string
  name: string | null
  primaryRoleId: ID
  maxWeeklyHours: number
  status: InviteStatus
  invitedByUserId: ID | null
  expiresAt: Timestamp
  acceptedAt: Timestamp | null
  createdAt: Timestamp
}

export interface InvitePreview {
  email: string
  name: string | null
  organisationName: string
  invitedByName: string
  expiresAt: Timestamp
  roles: Role[]
}

export interface InviteSent {
  invite: Invite
  /** Shown once — only the hash is stored, exactly as for a session token. */
  link: string
}

// ── notifications ──────────────────────────────────────────────────────────────────────

export interface NotificationCta {
  label: string
  action: string | null
  href: string | null
  variant: string | null
}

export interface Notification {
  id: ID
  type: string
  title: string
  body: string | null
  priority: 'normal' | 'high'
  readAt: Timestamp | null
  createdAt: Timestamp
  ctas: NotificationCta[]
  /** Ids the call-to-action needs — `swapId`, `coverId`, `date`. */
  data: Record<string, string | undefined>
}

export interface NotificationFeed {
  notifications: Notification[]
  /** Across everything unread, not just the page returned. */
  unreadCount: number
}
