import type { Assignment, Availability, ID, Role, StaffingRule, User } from './types.ts'

/*
  Week of Mon 2026-08-10 and Mon 2026-08-17, so cross-week cases have a real boundary to
  cross. Ids are readable on purpose — a failing assertion should name the actor.
*/

export const ROLE_TECH: Role = {
  id: 'role_tech',
  orgId: 'org_1',
  label: 'Tech Support',
  swatch: 'cyan',
  isManagerial: false,
  order: 1,
}

export const ROLE_BA: Role = {
  id: 'role_ba',
  orgId: 'org_1',
  label: 'BA',
  swatch: 'violet',
  isManagerial: false,
  order: 2,
}

export const ROLE_MANAGER: Role = {
  id: 'role_manager',
  orgId: 'org_1',
  label: 'Manager',
  swatch: 'rose',
  isManagerial: true,
  order: 0,
}

export const ROLES = [ROLE_MANAGER, ROLE_TECH, ROLE_BA]

export function user(id: ID, name: string, overrides: Partial<User> = {}): User {
  return {
    id,
    orgId: 'org_1',
    name,
    email: `${id}@venue.test`,
    roleIds: [ROLE_TECH.id],
    primaryRoleId: ROLE_TECH.id,
    maxWeeklyHours: 40,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function shift(
  id: ID,
  userId: ID,
  date: string,
  start = '08:30',
  end = '17:00',
  overrides: Partial<Assignment> = {},
): Assignment {
  return {
    id,
    orgId: 'org_1',
    date,
    userId,
    roleId: ROLE_TECH.id,
    start,
    end,
    createdByUserId: 'usr_manager',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function block(
  id: ID,
  userId: ID,
  date: string,
  overrides: Partial<Availability> = {},
): Availability {
  return {
    id,
    orgId: 'org_1',
    userId,
    scope: 'date',
    date,
    allDay: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

export function weekdayRule(
  weekday: StaffingRule['weekday'],
  minTotal: number,
  minByRole: Record<ID, number> = {},
): StaffingRule {
  return {
    id: `rule_wd_${weekday}`,
    orgId: 'org_1',
    scope: 'weekday',
    weekday,
    minTotal,
    minByRole,
  }
}

export function dateRule(
  date: string,
  minTotal: number,
  minByRole: Record<ID, number> = {},
): StaffingRule {
  return {
    id: `rule_dt_${date}`,
    orgId: 'org_1',
    scope: 'date',
    date,
    minTotal,
    minByRole,
  }
}
