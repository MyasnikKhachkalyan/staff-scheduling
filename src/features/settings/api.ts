import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ChecklistTemplateInput,
  CreateRoleInput,
  ShiftTemplateInput,
  StaffingRuleInput,
  UpdateOrgInput,
  UpdateRoleInput,
} from '@shared/schemas'
import type {
  ChecklistTemplate,
  DateKey,
  ID,
  Org,
  Role,
  ShiftTemplate,
  StaffingRule,
  Weekday,
} from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateSettings } from '@/lib/invalidate'

const ROLE_FIELDS = gql`id label swatch isManagerial position`
const TEMPLATE_FIELDS = gql`id label start end position hours`
const RULE_FIELDS = gql`id scope weekday date minTotal minByRole { roleId minCount }`
const CHECKLIST_TEMPLATE_FIELDS = gql`
  id name slot weekdays active position
  items { id label description requiredRoleId position }
`

export const rolesQuery = () =>
  queryOptions({
    queryKey: ['roles'],
    queryFn: async () =>
      (await request<{ roles: Role[] }>(gql`query { roles { ${ROLE_FIELDS} } }`)).roles,
  })

export const shiftTemplatesQuery = () =>
  queryOptions({
    queryKey: ['shift-templates'],
    queryFn: async () =>
      (
        await request<{ shiftTemplates: ShiftTemplate[] }>(
          gql`query { shiftTemplates { ${TEMPLATE_FIELDS} } }`,
        )
      ).shiftTemplates,
  })

export const staffingRulesQuery = () =>
  queryOptions({
    queryKey: ['staffing-rules'],
    queryFn: async () =>
      (
        await request<{ staffingRules: StaffingRule[] }>(
          gql`query { staffingRules { ${RULE_FIELDS} } }`,
        )
      ).staffingRules,
  })

export const checklistTemplatesQuery = () =>
  queryOptions({
    queryKey: ['checklist-templates'],
    queryFn: async () =>
      (
        await request<{ checklistTemplates: ChecklistTemplate[] }>(
          gql`query { checklistTemplates { ${CHECKLIST_TEMPLATE_FIELDS} } }`,
        )
      ).checklistTemplates,
  })

export function useRoles() {
  return useQuery(rolesQuery())
}

function useSettingsMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSettings(queryClient) })
}

// ── the venue ──────────────────────────────────────────────────────────────────────────

const UPDATE_ORG = gql`
  mutation Venue($name: String, $timezone: String, $weekStartsOn: Int, $hours: Float) {
    updateOrganisation(
      name: $name, timezone: $timezone, weekStartsOn: $weekStartsOn, defaultMaxWeeklyHours: $hours
    ) {
      __typename
      ... on Organisation { id name timezone weekStartsOn defaultMaxWeeklyHours }
      ... on MutationError { code message }
    }
  }
`

export const useUpdateOrg = () =>
  useSettingsMutation(async (input: UpdateOrgInput) => {
    const data = await request<{ updateOrganisation: unknown }>(UPDATE_ORG, {
      name: input.name ?? null,
      timezone: input.timezone ?? null,
      weekStartsOn: input.weekStartsOn ?? null,
      hours: input.defaultMaxWeeklyHours ?? null,
    })
    return unwrap<Org>(data.updateOrganisation, 'Organisation')
  })

// ── roles ──────────────────────────────────────────────────────────────────────────────

const ROLE_RESULT = gql`
  __typename
  ... on Role { ${ROLE_FIELDS} }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

export const useCreateRole = () =>
  useSettingsMutation(async (input: CreateRoleInput) => {
    const data = await request<{ createRole: unknown }>(
      gql`
        mutation Add($label: String!, $swatch: String, $managerial: Boolean) {
          createRole(label: $label, swatch: $swatch, isManagerial: $managerial) { ${ROLE_RESULT} }
        }
      `,
      { label: input.label, swatch: input.swatch, managerial: input.isManagerial },
    )
    return unwrap<Role>(data.createRole, 'Role')
  })

export const useUpdateRole = (roleId: ID) =>
  useSettingsMutation(async (input: UpdateRoleInput) => {
    const data = await request<{ updateRole: unknown }>(
      gql`
        mutation Edit($id: UUID!, $label: String, $swatch: String, $managerial: Boolean) {
          updateRole(roleId: $id, label: $label, swatch: $swatch, isManagerial: $managerial) {
            ${ROLE_RESULT}
          }
        }
      `,
      {
        id: roleId,
        label: input.label ?? null,
        swatch: input.swatch ?? null,
        managerial: input.isManagerial ?? null,
      },
    )
    return unwrap<Role>(data.updateRole, 'Role')
  })

/*
  Deletion is refused while anyone holds the role or any shift uses it, and the refusal
  names them — so this throws a `GraphQLError` the dialog shows rather than a bare failure.
*/
const DELETED = gql`
  __typename
  ... on Deleted { id }
  ... on Conflict { code message }
  ... on MutationError { code message }
`

export const useDeleteRole = () =>
  useSettingsMutation(async (roleId: ID) => {
    const data = await request<{ deleteRole: unknown }>(
      gql`mutation Remove($id: UUID!) { deleteRole(roleId: $id) { ${DELETED} } }`,
      { id: roleId },
    )
    return unwrap<{ id: ID }>(data.deleteRole, 'Deleted')
  })

// ── shift templates ────────────────────────────────────────────────────────────────────

const TEMPLATE_RESULT = gql`
  __typename
  ... on ShiftTemplate { ${TEMPLATE_FIELDS} }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

export const useCreateShiftTemplate = () =>
  useSettingsMutation(async (input: ShiftTemplateInput) => {
    const data = await request<{ createShiftTemplate: unknown }>(
      gql`
        mutation Add($label: String!, $start: Time!, $end: Time!) {
          createShiftTemplate(label: $label, start: $start, end: $end) { ${TEMPLATE_RESULT} }
        }
      `,
      input,
    )
    return unwrap<ShiftTemplate>(data.createShiftTemplate, 'ShiftTemplate')
  })

export const useUpdateShiftTemplate = (templateId: ID) =>
  useSettingsMutation(async (input: ShiftTemplateInput) => {
    const data = await request<{ updateShiftTemplate: unknown }>(
      gql`
        mutation Edit($id: UUID!, $label: String!, $start: Time!, $end: Time!) {
          updateShiftTemplate(templateId: $id, label: $label, start: $start, end: $end) {
            ${TEMPLATE_RESULT}
          }
        }
      `,
      { id: templateId, ...input },
    )
    return unwrap<ShiftTemplate>(data.updateShiftTemplate, 'ShiftTemplate')
  })

export const useDeleteShiftTemplate = () =>
  useSettingsMutation(async (templateId: ID) => {
    const data = await request<{ deleteShiftTemplate: unknown }>(
      gql`mutation Remove($id: UUID!) { deleteShiftTemplate(templateId: $id) { ${DELETED} } }`,
      { id: templateId },
    )
    return unwrap<{ id: ID }>(data.deleteShiftTemplate, 'Deleted')
  })

// ── staffing ───────────────────────────────────────────────────────────────────────────

const RULE_RESULT = gql`
  __typename
  ... on StaffingRule { ${RULE_FIELDS} }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

/** The service takes a list; the screens keep a map, which is the shape a form wants. */
const toMinimums = (minByRole: Record<ID, number>) =>
  Object.entries(minByRole).map(([roleId, minCount]) => ({ roleId, minCount }))

export const useSaveWeekdayRule = (weekday: Weekday) =>
  useSettingsMutation(async (input: StaffingRuleInput) => {
    const data = await request<{ setWeekdayStaffing: unknown }>(
      gql`
        mutation Weekday($weekday: Int!, $minTotal: Int!, $byRole: [RoleMinimumInput!]) {
          setWeekdayStaffing(weekday: $weekday, minTotal: $minTotal, minByRole: $byRole) {
            ${RULE_RESULT}
          }
        }
      `,
      { weekday, minTotal: input.minTotal, byRole: toMinimums(input.minByRole) },
    )
    return unwrap<StaffingRule>(data.setWeekdayStaffing, 'StaffingRule')
  })

export const useSaveDateRule = (date: DateKey) =>
  useSettingsMutation(async (input: StaffingRuleInput) => {
    const data = await request<{ setDateStaffing: unknown }>(
      gql`
        mutation DateRule($date: Date!, $minTotal: Int!, $byRole: [RoleMinimumInput!]) {
          setDateStaffing(date: $date, minTotal: $minTotal, minByRole: $byRole) { ${RULE_RESULT} }
        }
      `,
      { date, minTotal: input.minTotal, byRole: toMinimums(input.minByRole) },
    )
    return unwrap<StaffingRule>(data.setDateStaffing, 'StaffingRule')
  })

/** Removing the override falls the date back to its weekday default. */
export const useClearDateRule = () =>
  useSettingsMutation(async (date: DateKey) => {
    const data = await request<{ clearDateStaffing: unknown }>(
      gql`mutation Clear($date: Date!) { clearDateStaffing(date: $date) { ${DELETED} } }`,
      { date },
    )
    return unwrap<{ id: ID }>(data.clearDateStaffing, 'Deleted')
  })

// ── checklist templates ────────────────────────────────────────────────────────────────

const CHECKLIST_RESULT = gql`
  __typename
  ... on ChecklistTemplate { ${CHECKLIST_TEMPLATE_FIELDS} }
  ... on ValidationError { code message fields { field message } }
  ... on MutationError { code message }
`

export const useSaveChecklistTemplate = (templateId?: ID) =>
  useSettingsMutation(async (input: ChecklistTemplateInput) => {
    const payload = {
      name: input.name,
      slot: input.slot,
      weekdays: input.weekdays,
      active: input.active,
      items: input.items.map((item) => ({
        label: item.label,
        description: item.description ?? null,
        requiredRoleId: item.requiredRoleId ?? null,
      })),
    }

    if (templateId) {
      const data = await request<{ updateChecklistTemplate: unknown }>(
        gql`
          mutation Edit($id: UUID!, $input: ChecklistTemplateInput!) {
            updateChecklistTemplate(templateId: $id, input: $input) { ${CHECKLIST_RESULT} }
          }
        `,
        { id: templateId, input: payload },
      )
      return unwrap<ChecklistTemplate>(data.updateChecklistTemplate, 'ChecklistTemplate')
    }

    const data = await request<{ createChecklistTemplate: unknown }>(
      gql`
        mutation Add($input: ChecklistTemplateInput!) {
          createChecklistTemplate(input: $input) { ${CHECKLIST_RESULT} }
        }
      `,
      { input: payload },
    )
    return unwrap<ChecklistTemplate>(data.createChecklistTemplate, 'ChecklistTemplate')
  })

export const useDeleteChecklistTemplate = () =>
  useSettingsMutation(async (templateId: ID) => {
    const data = await request<{ deleteChecklistTemplate: unknown }>(
      gql`
        mutation Remove($id: UUID!) {
          deleteChecklistTemplate(templateId: $id) {
            __typename
            ... on DeletedChecklistTemplate { id }
            ... on MutationError { code message }
          }
        }
      `,
      { id: templateId },
    )
    return unwrap<{ id: ID }>(data.deleteChecklistTemplate, 'DeletedChecklistTemplate')
  })
