import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { ArrowLeftRight, Check, Handshake, Inbox, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { addDays, formatDateKeyShort, formatTimeRange, todayKey } from '@shared/dates'
import { formatShiftLength } from '@shared/shifts'
import { useSession } from '@/features/auth/api'
import type { Assignment, CoverRequest, Role, SwapRequest, User } from '@shared/types'
import { GraphQLError } from '@/lib/graphql'
import { formatRelativeTime } from '@/lib/format'
import { coverRequestsQuery, useResolveCoverRequest } from '@/features/cover/api'
import { CoverResolveDialog } from '@/features/cover/components/CoverResolveDialog'
import { scheduleQuery } from '@/features/schedule/api'
import { swapsQuery, useRespondToSwap } from '@/features/swaps/api'
import { Page, PageHeader } from '@/layouts/PageHeader'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '@/ui'

export const Route = createFileRoute('/app/requests')({ component: RequestsPage })

/** Wide enough to hold every open request plus recent history. */
const HISTORY_WEEKS = 8

function RequestsPage() {
  const { user, isManager } = useSession()
  const today = todayKey()

  const swaps = useQuery(swapsQuery())
  const covers = useQuery(coverRequestsQuery())
  const schedule = useQuery(
    scheduleQuery(addDays(today, -HISTORY_WEEKS * 7), addDays(today, HISTORY_WEEKS * 7)),
  )

  if (swaps.isLoading || covers.isLoading || !schedule.data) {
    return (
      <Page>
        <LoadingBlock />
      </Page>
    )
  }

  const assignmentById = new Map(
    schedule.data.schedule.flatMap((day) => day.assignments).map((entry) => [entry.id, entry]),
  )
  const memberById = new Map(schedule.data.members.map((member) => [member.id, member]))
  const roleById = new Map(schedule.data.roles.map((role) => [role.id, role]))

  const allSwaps = swaps.data ?? []
  const allCovers = covers.data ?? []

  const needsMyReply = allSwaps.filter(
    (swap) => swap.status === 'pending' && swap.toUserId === user.id,
  )
  const mySent = allSwaps.filter(
    (swap) => swap.status === 'pending' && swap.fromUserId === user.id,
  )
  const openCovers = allCovers.filter((request) => request.status === 'open')
  const myOpenCovers = openCovers.filter((request) => request.requestedByUserId === user.id)
  const history = [
    ...allSwaps.filter((swap) => swap.status !== 'pending'),
    ...allCovers.filter((request) => request.status !== 'open'),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const coversForMe = isManager ? openCovers : myOpenCovers

  return (
    <Page>
      <PageHeader
        title="Requests"
        description="Swaps settle between the two people involved. Cover requests come to a manager."
        meta={
          <>
            {needsMyReply.length > 0 && (
              <Badge tone="primary">{needsMyReply.length} waiting on you</Badge>
            )}
            {isManager && openCovers.length > 0 && (
              <Badge tone="warning">{openCovers.length} needing cover</Badge>
            )}
          </>
        }
      />

      <Tabs defaultValue={needsMyReply.length > 0 ? 'inbox' : coversForMe.length > 0 ? 'cover' : 'inbox'}>
        <TabsList>
          <TabsTrigger value="inbox">
            Waiting on you
            {needsMyReply.length > 0 && <Badge tone="primary" size="sm">{needsMyReply.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="sent">
            Sent
            {mySent.length > 0 && <Badge size="sm">{mySent.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="cover">
            {isManager ? 'Cover requests' : 'My cover requests'}
            {coversForMe.length > 0 && (
              <Badge tone="warning" size="sm">
                {coversForMe.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="inbox" className="space-y-3">
          {needsMyReply.length === 0 ? (
            <EmptyState
              icon={<Inbox />}
              title="Nothing waiting on you"
              description="When a colleague offers you a swap, it lands here."
            />
          ) : (
            needsMyReply.map((swap) => (
              <SwapRow
                key={swap.id}
                swap={swap}
                perspective="incoming"
                assignmentById={assignmentById}
                memberById={memberById}
                roleById={roleById}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="sent" className="space-y-3">
          {mySent.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight />}
              title="No swaps waiting"
              description="Offer one from any of your upcoming shifts."
            />
          ) : (
            mySent.map((swap) => (
              <SwapRow
                key={swap.id}
                swap={swap}
                perspective="outgoing"
                assignmentById={assignmentById}
                memberById={memberById}
                roleById={roleById}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="cover" className="space-y-3">
          {isManager && openCovers.length > 0 && (
            <Alert tone="info" title="These only reach you because no swap was possible">
              An equivalent trade would have gone through on its own. Reassigning still respects
              everyone's weekly hours cap.
            </Alert>
          )}

          {coversForMe.length === 0 ? (
            <EmptyState
              icon={<Handshake />}
              title="No open cover requests"
              description={
                isManager
                  ? 'Staff come here when they have a shift they cannot work and no equivalent swap exists.'
                  : 'Ask for cover from a shift when no swap works.'
              }
            />
          ) : (
            coversForMe.map((request) => (
              <CoverRow
                key={request.id}
                request={request}
                assignmentById={assignmentById}
                memberById={memberById}
                roleById={roleById}
                members={schedule.data!.members}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          {history.length === 0 ? (
            <EmptyState title="Nothing settled yet" />
          ) : (
            history.map((entry) =>
              'fromUserId' in entry ? (
                <SwapRow
                  key={entry.id}
                  swap={entry}
                  perspective="history"
                  assignmentById={assignmentById}
                  memberById={memberById}
                  roleById={roleById}
                />
              ) : (
                <CoverRow
                  key={entry.id}
                  request={entry}
                  assignmentById={assignmentById}
                  memberById={memberById}
                  roleById={roleById}
                  members={schedule.data!.members}
                />
              ),
            )
          )}
        </TabsContent>
      </Tabs>
    </Page>
  )
}

function ShiftLine({
  assignment,
  member,
  caption,
}: {
  assignment: Assignment | undefined
  member: User | undefined
  caption: string
}) {
  if (!assignment) {
    return <p className="text-xs text-fg-subtle">{caption}: shift no longer exists</p>
  }
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium tracking-wide text-fg-subtle uppercase">{caption}</p>
      <p className="truncate text-sm font-medium text-fg">
        {formatDateKeyShort(assignment.date)} · {formatTimeRange(assignment.start, assignment.end)}
      </p>
      <p className="truncate text-xs text-fg-muted">
        {member?.name} · {formatShiftLength(assignment)}
      </p>
    </div>
  )
}

const SWAP_STATUS_TONE = {
  pending: 'primary',
  accepted: 'success',
  declined: 'neutral',
  cancelled: 'neutral',
  expired: 'warning',
} as const

function SwapRow({
  swap,
  perspective,
  assignmentById,
  memberById,
  roleById,
}: {
  swap: SwapRequest
  perspective: 'incoming' | 'outgoing' | 'history'
  assignmentById: Map<string, Assignment>
  memberById: Map<string, User>
  roleById: Map<string, Role>
}) {
  const { toast } = useToast()
  const respond = useRespondToSwap()

  const from = assignmentById.get(swap.fromAssignmentId)
  const to = assignmentById.get(swap.toAssignmentId)
  const requester = memberById.get(swap.fromUserId)
  const partner = memberById.get(swap.toUserId)
  const role = from ? roleById.get(from.roleId) : undefined

  function act(action: 'accept' | 'decline' | 'cancel') {
    respond.mutate(
      { id: swap.id, action },
      {
        onSuccess: () =>
          toast({
            title:
              action === 'accept'
                ? 'Swap done — the shifts have changed hands'
                : action === 'decline'
                  ? 'Swap declined'
                  : 'Swap withdrawn',
            tone: action === 'accept' ? 'success' : 'info',
          }),
        onError: (error) =>
          toast({
            title: 'Could not do that',
            description: error instanceof GraphQLError ? error.message : undefined,
            tone: 'danger',
          }),
      },
    )
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <ArrowLeftRight className="size-4 text-fg-subtle" />
        <span className="text-sm font-medium text-fg">
          {perspective === 'incoming'
            ? `${requester?.name} wants your shift`
            : perspective === 'outgoing'
              ? `You asked ${partner?.name}`
              : `${requester?.name} ⇄ ${partner?.name}`}
        </span>
        {role && <Badge size="sm">{role.label}</Badge>}
        <Badge tone={SWAP_STATUS_TONE[swap.status]} size="sm">
          {swap.status}
        </Badge>
        <span className="flex-1" />
        <span className="text-[11px] text-fg-subtle">{formatRelativeTime(swap.createdAt)}</span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <ShiftLine
          assignment={from}
          member={requester}
          caption={perspective === 'outgoing' ? 'You give up' : 'You would work'}
        />
        <ArrowLeftRight className="hidden size-4 text-fg-subtle sm:block" />
        <ShiftLine
          assignment={to}
          member={partner}
          caption={perspective === 'outgoing' ? 'You would work' : 'You give up'}
        />
      </div>

      {swap.note && (
        <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg">“{swap.note}”</p>
      )}

      {swap.resolutionNote && (
        <p className="mt-3 text-xs text-warning">{swap.resolutionNote}</p>
      )}

      {swap.status === 'pending' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {perspective === 'incoming' ? (
            <>
              <Button
                variant="primary"
                icon={<Check />}
                loading={respond.isPending}
                onClick={() => act('accept')}
              >
                Accept the swap
              </Button>
              <Button variant="secondary" icon={<X />} onClick={() => act('decline')}>
                Decline
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => act('cancel')}>
              Withdraw request
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

const COVER_STATUS_TONE = {
  open: 'warning',
  reassigned: 'success',
  released: 'danger',
  declined: 'neutral',
  cancelled: 'neutral',
} as const

function CoverRow({
  request,
  assignmentById,
  memberById,
  roleById,
  members,
}: {
  request: CoverRequest
  assignmentById: Map<string, Assignment>
  memberById: Map<string, User>
  roleById: Map<string, Role>
  members: User[]
}) {
  const { user, isManager } = useSession()
  const { toast } = useToast()
  const resolve = useResolveCoverRequest()
  const [, setBusy] = useState(false)

  const assignment = assignmentById.get(request.assignmentId)
  const requester = memberById.get(request.requestedByUserId)
  const coveredBy = request.reassignedToUserId
    ? memberById.get(request.reassignedToUserId)
    : undefined
  const role = assignment ? roleById.get(assignment.roleId) : undefined
  const isMine = request.requestedByUserId === user.id

  let action: ReactNode = null
  if (request.status === 'open' && isManager && assignment) {
    action = (
      <CoverResolveDialog
        request={request}
        assignment={assignment}
        requester={requester}
        role={role}
        members={members}
        trigger={<Button variant="primary">Resolve</Button>}
      />
    )
  } else if (request.status === 'open' && isMine) {
    action = (
      <Button
        variant="secondary"
        onClick={() => {
          setBusy(true)
          resolve.mutate(
            { id: request.id, action: 'cancel' },
            {
              onSuccess: () => toast({ title: 'Request withdrawn' }),
              onSettled: () => setBusy(false),
            },
          )
        }}
      >
        Withdraw
      </Button>
    )
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Handshake className="size-4 text-fg-subtle" />
        <span className="text-sm font-medium text-fg">
          {isMine ? 'You asked for cover' : `${requester?.name} needs cover`}
        </span>
        <Badge tone={COVER_STATUS_TONE[request.status]} size="sm">
          {request.status}
        </Badge>
        <span className="flex-1" />
        <span className="text-[11px] text-fg-subtle">{formatRelativeTime(request.createdAt)}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {requester && <Avatar name={requester.name} id={requester.id} size="sm" />}
        <ShiftLine assignment={assignment} member={requester} caption="The shift" />
      </div>

      <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-sm text-fg">“{request.reason}”</p>

      {coveredBy && (
        <p className="mt-2 text-xs text-success-soft-fg">{coveredBy.name} is covering it.</p>
      )}
      {request.status === 'released' && (
        <p className="mt-2 text-xs text-danger">
          Left unfilled — the day may be below its minimum.
        </p>
      )}
      {request.managerNote && (
        <p className="mt-2 text-xs text-fg-muted">Manager: “{request.managerNote}”</p>
      )}

      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </Card>
  )
}
