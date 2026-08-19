/*
  The app's vocabulary, over the service's shapes.

  Everything here is the service's own type from `schema.ts`, sometimes under the name this
  app has always used for it — `User` for a `Member`, `Org` for an `Organisation`. Renaming
  40 files to match the server's nouns would have been churn with no reader benefit; the
  aliases below are the whole of the translation.

  The two exceptions are the literal unions at the bottom: the service types those fields as
  plain strings, and the client narrows them because it switches on them.
*/

export type {
  AssignableMember,
  AssignBlockReason,
  Assignment,
  AssignWarning,
  AvailabilityBlock,
  BulkResult,
  Checklist,
  ChecklistItem,
  ChecklistItemStatus,
  ChecklistSlot,
  ChecklistTemplate,
  ChecklistTemplateItem,
  Coverage,
  CoverRequest,
  CoverStatus,
  DateKey,
  HoursCheck,
  ID,
  Invite,
  InvitePreview,
  InviteSent,
  Member,
  MemberHours,
  Notification,
  NotificationCta,
  NotificationFeed,
  Organisation,
  Role,
  RoleCoverage,
  RoleMinimum,
  RuleScope,
  ScheduleDay,
  Session,
  ShiftTemplate,
  SkippedShift,
  StaffingRule,
  SwapCandidate,
  SwapRejection,
  SwapRequest,
  SwapStatus,
  SwatchName,
  Timestamp,
  TimeKey,
  Unavailability,
  UserStatus,
  Viewer,
  Weekday,
  InviteStatus,
  CoverageStatus,
} from './schema.ts'

import type {
  AvailabilityBlock,
  Checklist,
  ChecklistItem,
  ChecklistTemplateItem,
  Member,
  Organisation,
} from './schema.ts'

/** The service calls this a `Member`; every screen here calls it a user. */
export type User = Member
export type Org = Organisation
export type Availability = AvailabilityBlock
export type ChecklistInstance = Checklist
export type ChecklistItemState = ChecklistItem
export type ChecklistItemTemplate = ChecklistTemplateItem

/**
 * The service types `Notification.type` as a string, because notification kinds are a
 * product concern that will keep growing and it will not fail a request over one it has not
 * seen. The client narrows it anyway: the bell picks an icon per kind, and an unhandled kind
 * should be a type error here rather than a missing icon in production.
 */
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
  | 'cover_withdrawn'
  | 'coverage_shortfall'
  | 'shift_assigned'
  | 'invite_accepted'

/** The `action` on a notification's call-to-action, when it is not a plain `href`. */
export type NotificationAction = 'swap:accept' | 'swap:decline' | 'cover:resolve'
