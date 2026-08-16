import { computeCoverage, describeShortfall } from '../../shared/coverage.ts'
import { createId } from '../../shared/ids.ts'
import { coverageShortfall, type NotificationDraft } from '../../shared/notifications.ts'
import type {
  Assignment,
  Database,
  DateKey,
  ID,
  Notification,
  Org,
  Role,
  User,
} from '../../shared/types.ts'
import { notFound } from './errors.ts'

export const nowIso = () => new Date().toISOString()

export function pushNotification(db: Database, draft: NotificationDraft): Notification {
  const notification: Notification = { ...draft, id: createId('ntf'), createdAt: nowIso() }
  db.notifications.push(notification)
  return notification
}

export function managerIds(db: Database, orgId: ID): ID[] {
  const managerial = new Set(
    db.roles.filter((role) => role.orgId === orgId && role.isManagerial).map((role) => role.id),
  )
  return db.users
    .filter(
      (user) =>
        user.orgId === orgId &&
        user.status === 'active' &&
        user.roleIds.some((roleId) => managerial.has(roleId)),
    )
    .map((user) => user.id)
}

export function notifyManagers(
  db: Database,
  orgId: ID,
  make: (userId: ID) => NotificationDraft,
  options: { except?: ID } = {},
): void {
  for (const userId of managerIds(db, orgId)) {
    if (userId === options.except) continue
    pushNotification(db, make(userId))
  }
}

/**
 * Raised after anything that can leave a hole in the roster — a release, a deletion, a
 * departure — so a short day is never discovered only by someone scrolling past it.
 */
export function notifyIfShort(db: Database, orgId: ID, date: DateKey, except?: ID): void {
  const orgAssignments = db.assignments.filter((a) => a.orgId === orgId)
  const rules = db.staffingRules.filter((rule) => rule.orgId === orgId)
  const roles = db.roles.filter((role) => role.orgId === orgId)
  const coverage = computeCoverage(date, orgAssignments, rules, roles)
  if (coverage.status !== 'short') return

  const reasons = describeShortfall(coverage, roles)
  notifyManagers(db, orgId, (userId) => coverageShortfall({ orgId, userId }, { date, reasons }), {
    except,
  })
}

export function requireUser(db: Database, id: ID): User {
  const user = db.users.find((entry) => entry.id === id)
  if (!user) throw notFound('That person is not on this team')
  return user
}

export function requireAssignment(db: Database, id: ID, orgId: ID): Assignment {
  const assignment = db.assignments.find((entry) => entry.id === id && entry.orgId === orgId)
  if (!assignment) throw notFound('That shift no longer exists')
  return assignment
}

export function requireOrg(db: Database, id: ID): Org {
  const org = db.orgs.find((entry) => entry.id === id)
  if (!org) throw notFound('Venue not found')
  return org
}

export function orgRoles(db: Database, orgId: ID): Role[] {
  return db.roles.filter((role) => role.orgId === orgId).sort((a, b) => a.order - b.order)
}

export function orgMembers(db: Database, orgId: ID): User[] {
  return db.users
    .filter((user) => user.orgId === orgId)
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function displayName(db: Database, userId: ID): string {
  return db.users.find((user) => user.id === userId)?.name ?? 'Someone'
}
