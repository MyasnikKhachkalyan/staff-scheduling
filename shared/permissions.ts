import type { ID, Role, User } from './types.ts'

export type Action =
  | 'org:manage'
  | 'members:manage'
  | 'invites:manage'
  | 'roles:manage'
  | 'shift-templates:manage'
  | 'staffing:manage'
  | 'schedule:manage'
  | 'checklist-templates:manage'
  | 'cover:resolve'
  | 'availability:edit'
  | 'swap:create'
  | 'cover:create'
  | 'checklist:complete'

export interface Actor {
  user: Pick<User, 'id' | 'roleIds' | 'status'>
  roles: Role[]
}

export function isManager({ user, roles }: Actor): boolean {
  const managerial = new Set(roles.filter((role) => role.isManagerial).map((role) => role.id))
  return user.roleIds.some((roleId) => managerial.has(roleId))
}

const MANAGER_ONLY: ReadonlySet<Action> = new Set<Action>([
  'org:manage',
  'members:manage',
  'invites:manage',
  'roles:manage',
  'shift-templates:manage',
  'staffing:manage',
  'schedule:manage',
  'checklist-templates:manage',
  'cover:resolve',
])

export interface ResourceRef {
  userId?: ID
}

export function can(actor: Actor, action: Action, resource?: ResourceRef): boolean {
  if (actor.user.status !== 'active') return false

  const manager = isManager(actor)
  if (MANAGER_ONLY.has(action)) return manager

  // Everything else is self-service; a manager may additionally act on anyone's behalf.
  if (resource?.userId && resource.userId !== actor.user.id) return manager
  return true
}
