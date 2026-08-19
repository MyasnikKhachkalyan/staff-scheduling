import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateAssignmentInput, UpdateAssignmentInput } from '@shared/schemas'
import type {
  AssignableMember,
  Assignment,
  AvailabilityBlock,
  BulkResult,
  CoverRequest,
  DateKey,
  ID,
  Role,
  ScheduleDay,
  ShiftTemplate,
  StaffingRule,
  SwapRequest,
  TimeKey,
  User,
} from '@shared/types'
import { gql, request, unwrap } from '@/lib/graphql'
import { invalidateRoster } from '@/lib/invalidate'

/*
  One document for a whole screen rather than one per resource. Coverage, the opener and
  closer and the week's hours arrive already computed — they are fields on the day, not
  something to derive here, which is the point of the service owning the rules.
*/
const SCHEDULE_DAY = gql`
  fragment ScheduleDayFields on ScheduleDay {
    date
    shortfallReasons
    coverage {
      total
      minTotal
      shortTotal
      status
      byRole { roleId have min short }
    }
    assignments {
      id date userId roleId start end note hours
      unavailability { blockId allDay reason label }
    }
    opener { id userId }
    closer { id userId }
    weeklyHours { userId hours max }
  }
`

const BOARD = gql`
  ${SCHEDULE_DAY}
  query Board($from: Date!, $to: Date!) {
    schedule(dateFrom: $from, dateTo: $to) { ...ScheduleDayFields }
    members { id name email primaryRoleId maxWeeklyHours status roles { id label swatch isManagerial position } }
    roles { id label swatch isManagerial position }
    shiftTemplates { id label start end position hours }
    staffingRules { id scope weekday date minTotal minByRole { roleId minCount } }
    availability { id userId label scope date weekday allDay start end reason }
    swaps { id status note fromUserId toUserId fromAssignmentId toAssignmentId createdAt respondedAt resolutionNote }
    coverRequests {
      id status reason assignmentId requestedByUserId reassignedToUserId
      resolvedByUserId resolvedAt createdAt managerNote
    }
  }
`

/** Everything a schedule screen needs, in one round trip. */
export interface Board {
  schedule: ScheduleDay[]
  members: User[]
  roles: Role[]
  shiftTemplates: ShiftTemplate[]
  staffingRules: StaffingRule[]
  availability: AvailabilityBlock[]
  swaps: SwapRequest[]
  coverRequests: CoverRequest[]
}

export const scheduleQuery = (from: DateKey, to: DateKey) =>
  queryOptions({
    queryKey: ['schedule', from, to],
    queryFn: () => request<Board>(BOARD, { from, to }),
  })

export function useSchedule(from: DateKey, to: DateKey) {
  return useQuery(scheduleQuery(from, to))
}

/** The day a screen asked for, or an empty shape while it loads. */
export function dayOf(board: Board | undefined, date: DateKey): ScheduleDay | undefined {
  return board?.schedule.find((day) => day.date === date)
}

export interface AssignableParams {
  date: DateKey
  start: TimeKey
  end: TimeKey
  roleId?: ID
  excludeAssignmentId?: ID
}

const ASSIGNABLE = gql`
  query Assignable($date: Date!, $start: Time!, $end: Time!, $roleId: UUID, $exclude: UUID) {
    assignableMembers(
      date: $date, start: $start, end: $end, roleId: $roleId, excludeAssignmentId: $exclude
    ) {
      user { id name email primaryRoleId maxWeeklyHours status roles { id label swatch isManagerial position } }
      eligible
      blockedReason
      blockedMessage
      warnings { code message }
      hours { weekStart current projected max overBy }
    }
  }
`

/**
 * Deliberately server-driven: the cap, clash and availability rules live in one place, and
 * the picker shows exactly what the API would enforce rather than a client-side guess.
 */
export const assignableQuery = (params: AssignableParams | undefined) =>
  queryOptions({
    queryKey: ['assignable', params],
    queryFn: async () => {
      const data = await request<{ assignableMembers: AssignableMember[] }>(ASSIGNABLE, {
        date: params!.date,
        start: params!.start,
        end: params!.end,
        roleId: params!.roleId ?? null,
        exclude: params!.excludeAssignmentId ?? null,
      })
      return data.assignableMembers
    },
    enabled: Boolean(params?.date && params.start && params.end),
  })

const ASSIGNMENT_RESULT = gql`
  __typename
  ... on Assignment { id date userId roleId start end note hours }
  ... on HoursCapExceeded { code message check { weekStart current projected max overBy } }
  ... on MutationError { code message }
`

const CREATE = gql`
  mutation Create($userId: UUID!, $roleId: UUID!, $date: Date!, $start: Time!, $end: Time!, $note: String) {
    createAssignment(userId: $userId, roleId: $roleId, date: $date, start: $start, end: $end, note: $note) {
      ${ASSIGNMENT_RESULT}
    }
  }
`

export function useCreateAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateAssignmentInput) => {
      const data = await request<{ createAssignment: unknown }>(CREATE, {
        userId: input.userId,
        roleId: input.roleId,
        date: input.date,
        start: input.start,
        end: input.end,
        note: input.note ?? null,
      })
      return unwrap<Assignment>(data.createAssignment, 'Assignment')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

const UPDATE = gql`
  mutation Update($id: UUID!, $userId: UUID, $roleId: UUID, $date: Date, $start: Time, $end: Time, $note: String) {
    updateAssignment(
      assignmentId: $id, userId: $userId, roleId: $roleId, date: $date, start: $start, end: $end, note: $note
    ) {
      ${ASSIGNMENT_RESULT}
    }
  }
`

export function useUpdateAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      assignmentId,
      ...input
    }: UpdateAssignmentInput & { assignmentId: ID }) => {
      const data = await request<{ updateAssignment: unknown }>(UPDATE, {
        id: assignmentId,
        userId: input.userId ?? null,
        roleId: input.roleId ?? null,
        date: input.date ?? null,
        start: input.start ?? null,
        end: input.end ?? null,
        note: input.note ?? null,
      })
      return unwrap<Assignment>(data.updateAssignment, 'Assignment')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

const DELETE = gql`
  mutation Remove($id: UUID!) {
    deleteAssignment(assignmentId: $id) {
      __typename
      ... on DeleteResult { deleted }
      ... on MutationError { code message }
    }
  }
`

export function useDeleteAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (assignmentId: ID) => {
      const data = await request<{ deleteAssignment: unknown }>(DELETE, { id: assignmentId })
      return unwrap<{ deleted: boolean }>(data.deleteAssignment, 'DeleteResult')
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}

export type BulkAction =
  | { action: 'copy-week'; sourceWeek: DateKey; targetWeek: DateKey }
  | { action: 'clear-week'; targetWeek: DateKey }

const COPY_WEEK = gql`
  mutation Copy($source: Date!, $target: Date!) {
    copyWeek(sourceWeek: $source, targetWeek: $target) {
      created removed skipped { userId date reason }
    }
  }
`

const CLEAR_WEEK = gql`
  mutation Clear($target: Date!) {
    clearWeek(targetWeek: $target) { created removed skipped { userId date reason } }
  }
`

export function useBulkAssignments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: BulkAction) => {
      if (input.action === 'copy-week') {
        const data = await request<{ copyWeek: BulkResult }>(COPY_WEEK, {
          source: input.sourceWeek,
          target: input.targetWeek,
        })
        return data.copyWeek
      }
      const data = await request<{ clearWeek: BulkResult }>(CLEAR_WEEK, {
        target: input.targetWeek,
      })
      return data.clearWeek
    },
    onSuccess: () => invalidateRoster(queryClient),
  })
}
