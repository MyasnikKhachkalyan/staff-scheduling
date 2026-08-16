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
import { del, get, patch, post, put } from '@/lib/api-client'
import { invalidateSettings } from '@/lib/invalidate'

export const rolesQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['roles', orgId],
    queryFn: () => get<Role[]>(`/orgs/${orgId}/roles`),
  })

export const shiftTemplatesQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['shift-templates', orgId],
    queryFn: () => get<ShiftTemplate[]>(`/orgs/${orgId}/shift-templates`),
  })

export const staffingRulesQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['staffing-rules', orgId],
    queryFn: () => get<StaffingRule[]>(`/orgs/${orgId}/staffing-rules`),
  })

export const checklistTemplatesQuery = (orgId: ID) =>
  queryOptions({
    queryKey: ['checklist-templates', orgId],
    queryFn: () => get<ChecklistTemplate[]>(`/orgs/${orgId}/checklist-templates`),
  })

export const useRoles = (orgId: ID) => useQuery(rolesQuery(orgId))
export const useShiftTemplates = (orgId: ID) => useQuery(shiftTemplatesQuery(orgId))
export const useStaffingRules = (orgId: ID) => useQuery(staffingRulesQuery(orgId))
export const useChecklistTemplates = (orgId: ID) => useQuery(checklistTemplatesQuery(orgId))

function useSettingsMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSettings(queryClient) })
}

export const useUpdateOrg = (orgId: ID) =>
  useSettingsMutation((input: UpdateOrgInput) => patch<Org>(`/orgs/${orgId}`, input))

export const useCreateRole = (orgId: ID) =>
  useSettingsMutation((input: CreateRoleInput) => post<Role>(`/orgs/${orgId}/roles`, input))

export const useUpdateRole = () =>
  useSettingsMutation(({ roleId, ...input }: UpdateRoleInput & { roleId: ID }) =>
    patch<Role>(`/roles/${roleId}`, input),
  )

export const useDeleteRole = () =>
  useSettingsMutation((roleId: ID) => del<{ ok: true }>(`/roles/${roleId}`))

export const useCreateShiftTemplate = (orgId: ID) =>
  useSettingsMutation((input: ShiftTemplateInput) =>
    post<ShiftTemplate>(`/orgs/${orgId}/shift-templates`, input),
  )

export const useUpdateShiftTemplate = () =>
  useSettingsMutation(({ templateId, ...input }: ShiftTemplateInput & { templateId: ID }) =>
    patch<ShiftTemplate>(`/shift-templates/${templateId}`, input),
  )

export const useDeleteShiftTemplate = () =>
  useSettingsMutation((templateId: ID) => del<{ ok: true }>(`/shift-templates/${templateId}`))

export const useSaveWeekdayRule = (orgId: ID) =>
  useSettingsMutation(({ weekday, ...input }: StaffingRuleInput & { weekday: Weekday }) =>
    put<StaffingRule>(`/orgs/${orgId}/staffing-rules/weekday/${weekday}`, input),
  )

export const useSaveDateRule = (orgId: ID) =>
  useSettingsMutation(({ date, ...input }: StaffingRuleInput & { date: DateKey }) =>
    put<StaffingRule>(`/orgs/${orgId}/staffing-rules/date/${date}`, input),
  )

export const useClearDateRule = (orgId: ID) =>
  useSettingsMutation((date: DateKey) =>
    del<{ ok: true }>(`/orgs/${orgId}/staffing-rules/date/${date}`),
  )

export const useSaveChecklistTemplate = (orgId: ID) =>
  useSettingsMutation(({ templateId, ...input }: ChecklistTemplateInput & { templateId?: ID }) =>
    templateId
      ? patch<ChecklistTemplate>(`/checklist-templates/${templateId}`, input)
      : post<ChecklistTemplate>(`/orgs/${orgId}/checklist-templates`, input),
  )

export const useDeleteChecklistTemplate = () =>
  useSettingsMutation((templateId: ID) => del<{ ok: true }>(`/checklist-templates/${templateId}`))
