import type { ID, Role } from '@shared/types'
import { Checkbox, Field, RoleChip, SimpleSelect } from '@/ui'

/**
 * Roles and "main role" are picked together because they constrain each other: the main
 * role has to be one of the selected ones, and clearing a role can invalidate it.
 */
export function RolePicker({
  roles,
  selected,
  primary,
  onChange,
  error,
}: {
  roles: Role[]
  selected: ID[]
  primary: ID | undefined
  onChange: (next: { roleIds: ID[]; primaryRoleId: ID }) => void
  error?: string
}) {
  const toggle = (roleId: ID) => {
    const next = selected.includes(roleId)
      ? selected.filter((id) => id !== roleId)
      : [...selected, roleId]
    if (next.length === 0) return
    onChange({ roleIds: next, primaryRoleId: next.includes(primary!) ? primary! : next[0]! })
  }

  return (
    <div className="space-y-3">
      <Field label="Roles" required error={error} hint="What this person can be scheduled as.">
        <div className="grid gap-1.5 sm:grid-cols-2">
          {roles.map((role) => {
            const id = `role-${role.id}`
            const checked = selected.includes(role.id)
            return (
              <label
                key={role.id}
                htmlFor={id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-surface-2 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft"
              >
                <Checkbox id={id} checked={checked} onCheckedChange={() => toggle(role.id)} />
                <RoleChip label={role.label} swatch={role.swatch} size="sm" />
              </label>
            )
          })}
        </div>
      </Field>

      {selected.length > 1 && (
        <Field label="Main role" hint="Used when they need a default, such as covering a shift.">
          <SimpleSelect
            value={primary}
            onValueChange={(value) => onChange({ roleIds: selected, primaryRoleId: value })}
            options={roles
              .filter((role) => selected.includes(role.id))
              .map((role) => ({ value: role.id, label: role.label }))}
          />
        </Field>
      )}
    </div>
  )
}
