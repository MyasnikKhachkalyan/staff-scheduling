import { weekdayOf } from './dates.ts'
import type { Assignment, DateKey, ID, Role, StaffingRule } from './types.ts'

export interface EffectiveStaffingRule {
  minTotal: number
  minByRole: Record<ID, number>
  source: 'date' | 'weekday' | 'none'
  ruleId?: ID
}

const EMPTY_RULE: EffectiveStaffingRule = { minTotal: 0, minByRole: {}, source: 'none' }

/** A date override wins outright over the weekday default — the two are never merged. */
export function resolveStaffingRule(
  rules: StaffingRule[],
  date: DateKey,
): EffectiveStaffingRule {
  const override = rules.find((rule) => rule.scope === 'date' && rule.date === date)
  if (override) {
    return {
      minTotal: override.minTotal,
      minByRole: override.minByRole,
      source: 'date',
      ruleId: override.id,
    }
  }

  const weekday = weekdayOf(date)
  const fallback = rules.find((rule) => rule.scope === 'weekday' && rule.weekday === weekday)
  if (fallback) {
    return {
      minTotal: fallback.minTotal,
      minByRole: fallback.minByRole,
      source: 'weekday',
      ruleId: fallback.id,
    }
  }

  return EMPTY_RULE
}

export interface RoleCoverage {
  roleId: ID
  have: number
  min: number
  short: number
}

export interface DayCoverage {
  date: DateKey
  total: number
  minTotal: number
  shortTotal: number
  byRole: RoleCoverage[]
  status: 'ok' | 'short'
  rule: EffectiveStaffingRule
}

export function computeCoverage(
  date: DateKey,
  assignments: Assignment[],
  rules: StaffingRule[],
  roles: Role[] = [],
): DayCoverage {
  const rule = resolveStaffingRule(rules, date)
  const onDay = assignments.filter((assignment) => assignment.date === date)

  const have: Record<ID, number> = {}
  for (const assignment of onDay) {
    have[assignment.roleId] = (have[assignment.roleId] ?? 0) + 1
  }

  const roleIds = new Set<ID>([
    ...Object.keys(have),
    ...Object.entries(rule.minByRole)
      .filter(([, min]) => min > 0)
      .map(([roleId]) => roleId),
  ])

  const order = new Map(roles.map((role, index) => [role.id, role.order ?? index]))
  const byRole: RoleCoverage[] = [...roleIds]
    .map((roleId) => {
      const staffed = have[roleId] ?? 0
      const min = rule.minByRole[roleId] ?? 0
      return { roleId, have: staffed, min, short: Math.max(0, min - staffed) }
    })
    .sort((a, b) => (order.get(a.roleId) ?? 99) - (order.get(b.roleId) ?? 99))

  const shortTotal = Math.max(0, rule.minTotal - onDay.length)
  const status = shortTotal > 0 || byRole.some((r) => r.short > 0) ? 'short' : 'ok'

  return {
    date,
    total: onDay.length,
    minTotal: rule.minTotal,
    shortTotal,
    byRole,
    status,
    rule,
  }
}

export function computeCoverageRange(
  dates: DateKey[],
  assignments: Assignment[],
  rules: StaffingRule[],
  roles: Role[] = [],
): DayCoverage[] {
  return dates.map((date) => computeCoverage(date, assignments, rules, roles))
}

export function describeShortfall(coverage: DayCoverage, roles: Role[]): string[] {
  const labels = new Map(roles.map((role) => [role.id, role.label]))
  const reasons: string[] = []

  if (coverage.shortTotal > 0) {
    reasons.push(`${coverage.shortTotal} short of ${coverage.minTotal} total`)
  }
  for (const role of coverage.byRole) {
    if (role.short > 0) {
      reasons.push(`${role.short} short of ${role.min} ${labels.get(role.roleId) ?? 'role'}`)
    }
  }
  return reasons
}
