import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, LogIn, LogOut, MessageSquarePlus, Sun } from 'lucide-react'
import { useState } from 'react'
import { formatTimeRange } from '@shared/dates'
import type {
  ChecklistInstance,
  ChecklistItemState,
  ChecklistSlot,
  DateKey,
  ID,
  User,
} from '@shared/types'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { useSession } from '@/features/auth/api'
import { membersQuery } from '@/features/team/api'
import { useChecklistDay, useUpdateChecklistItem } from '../api'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  EmptyState,
  LoadingBlock,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Progress,
  RoleChip,
  Textarea,
  Tooltip,
  useToast,
} from '@/ui'

const SLOT_META: Record<ChecklistSlot, { label: string; icon: typeof Sun; hint: string }> = {
  opening: { label: 'Opening', icon: LogIn, hint: 'Suggested: whoever is first in' },
  anytime: { label: 'During the day', icon: Sun, hint: 'Anyone on shift' },
  closing: { label: 'Closing', icon: LogOut, hint: 'Suggested: whoever is last out' },
}

export function DayChecklists({ date }: { date: DateKey }) {
  const { org } = useSession()
  const { data, isLoading } = useChecklistDay(org.id, date)

  if (isLoading) return <LoadingBlock />

  if (!data || data.instances.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardCheck />}
        title="No checklists for this day"
        description="Checklists appear once a template covers this weekday and someone is scheduled."
      />
    )
  }

  return (
    <div className="space-y-4">
      {data.instances.map((instance) => (
        <ChecklistCard
          key={instance.id}
          date={date}
          instance={instance}
          members={data.assignments
            .map((assignment) => assignment.userId)
            .filter((id, index, all) => all.indexOf(id) === index)}
          openerUserId={data.openerUserId}
          closerUserId={data.closerUserId}
          rosterLabel={data.assignments
            .map((assignment) => formatTimeRange(assignment.start, assignment.end))
            .join(', ')}
        />
      ))}
    </div>
  )
}

function ChecklistCard({
  date,
  instance,
  members,
  openerUserId,
  closerUserId,
}: {
  date: DateKey
  instance: ChecklistInstance
  members: ID[]
  openerUserId?: ID
  closerUserId?: ID
  rosterLabel: string
}) {
  const meta = SLOT_META[instance.slot]
  const done = instance.items.filter((item) => item.status !== 'todo').length
  const complete = done === instance.items.length

  const suggested =
    instance.slot === 'closing' ? closerUserId : instance.slot === 'opening' ? openerUserId : undefined

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <meta.icon className="size-4 text-fg-subtle" />
        <h3 className="text-sm font-semibold text-fg">{instance.name}</h3>
        <Badge tone={complete ? 'success' : done > 0 ? 'warning' : 'neutral'} size="sm">
          {done}/{instance.items.length}
        </Badge>
        <span className="flex-1" />
        <span className="text-[11px] text-fg-muted">{meta.hint}</span>
      </div>

      <div className="px-4 pt-2">
        <Progress
          value={done}
          max={instance.items.length}
          tone={complete ? 'success' : 'primary'}
        />
      </div>

      <ul className="divide-y divide-border px-4">
        {instance.items
          .slice()
          .sort((a, b) => a.order - b.order)
          .map((item) => (
            <ChecklistRow
              key={item.itemId}
              date={date}
              instanceId={instance.id}
              item={item}
              onShift={members}
              suggestedUserId={suggested}
            />
          ))}
      </ul>
    </Card>
  )
}

function ChecklistRow({
  date,
  instanceId,
  item,
  onShift,
  suggestedUserId,
}: {
  date: DateKey
  instanceId: ID
  item: ChecklistItemState
  onShift: ID[]
  suggestedUserId?: ID
}) {
  const { org, user, roles } = useSession()
  const { toast } = useToast()
  const update = useUpdateChecklistItem(org.id, date)
  const [noteOpen, setNoteOpen] = useState(false)
  const [draftNote, setDraftNote] = useState(item.note ?? '')

  const isDone = item.status === 'done'
  const requiredRole = item.requiredRoleId
    ? roles.find((role) => role.id === item.requiredRoleId)
    : undefined

  const canBeCredited = (candidate: User | undefined) =>
    !item.requiredRoleId || Boolean(candidate?.roleIds.includes(item.requiredRoleId))

  const iQualify = canBeCredited(user)

  function setStatus(next: 'todo' | 'done', completedByUserId?: ID) {
    update.mutate(
      { instanceId, itemId: item.itemId, status: next, completedByUserId },
      {
        onError: (error) =>
          toast({
            title: 'Could not update that',
            description: error instanceof ApiError ? error.message : undefined,
            tone: 'danger',
          }),
      },
    )
  }

  return (
    <li className="flex items-start gap-3 py-2.5">
      <Checkbox
        className="mt-0.5"
        checked={isDone}
        aria-label={item.label}
        // Ticking credits you by default. If the item needs a role you don't hold, the
        // attribution menu opens instead so the record stays truthful.
        onCheckedChange={(checked) => {
          if (!checked) return setStatus('todo')
          if (iQualify) return setStatus('done', user.id)
          toast({
            title: `Only ${requiredRole?.label} can be credited here`,
            description: 'Pick who actually did it from the menu.',
            tone: 'warning',
          })
        }}
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={cn(
              'text-sm',
              isDone ? 'text-fg-muted line-through' : 'text-fg',
            )}
          >
            {item.label}
          </span>
          {requiredRole && (
            <Tooltip content={`Only someone with ${requiredRole.label} can be credited`}>
              <span>
                <RoleChip label={`${requiredRole.label} only`} swatch={requiredRole.swatch} size="sm" />
              </span>
            </Tooltip>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-2">
          <AttributionMenu
            item={item}
            onShift={onShift}
            suggestedUserId={suggestedUserId}
            canBeCredited={canBeCredited}
            onPick={(userId) => setStatus('done', userId)}
          />

          {item.completedAt && (
            <span className="text-[11px] tabular-nums text-fg-subtle">
              {new Date(item.completedAt).toLocaleTimeString('en-GB', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}

          <Popover
            open={noteOpen}
            onOpenChange={(open) => {
              setNoteOpen(open)
              if (open) setDraftNote(item.note ?? '')
            }}
          >
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[11px]">
                <MessageSquarePlus className="size-3" />
                {item.note ? 'Edit note' : 'Note'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 space-y-2">
              <Textarea
                rows={3}
                autoFocus
                value={draftNote}
                onChange={(event) => setDraftNote(event.target.value)}
                placeholder="£40 float short — flagged to Priya"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setNoteOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    update.mutate({
                      instanceId,
                      itemId: item.itemId,
                      note: draftNote.trim() || null,
                    })
                    setNoteOpen(false)
                  }}
                >
                  Save note
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {item.note && (
          <p className="mt-1 rounded-md bg-warning-soft px-2 py-1 text-[11px] text-warning-soft-fg">
            {item.note}
          </p>
        )}
      </div>
    </li>
  )
}

function AttributionMenu({
  item,
  onShift,
  suggestedUserId,
  canBeCredited,
  onPick,
}: {
  item: ChecklistItemState
  onShift: ID[]
  suggestedUserId?: ID
  canBeCredited: (user: User | undefined) => boolean
  onPick: (userId: ID) => void
}) {
  const { org, user } = useSession()
  const { data = [] } = useQuery(membersQuery(org.id))

  const credited = item.completedByUserId
    ? data.find((member) => member.id === item.completedByUserId)
    : undefined

  // Everyone on shift, then the rest of the team — someone can legitimately have done a
  // task while not rostered that day.
  const ordered = [
    ...data.filter((member) => onShift.includes(member.id)),
    ...data.filter((member) => !onShift.includes(member.id)),
  ]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-6 gap-1.5 px-1.5 text-[11px]">
          {credited ? (
            <>
              <Avatar name={credited.name} id={credited.id} size="xs" />
              <span className="text-fg-muted">by {credited.name}</span>
            </>
          ) : (
            <span className="text-fg-subtle">Who did it?</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
        <DropdownMenuLabel>Credit this to</DropdownMenuLabel>
        {ordered.map((member) => {
          const eligible = canBeCredited(member)
          return (
            <DropdownMenuItem
              key={member.id}
              disabled={!eligible}
              onSelect={() => onPick(member.id)}
            >
              <Avatar name={member.name} id={member.id} size="xs" />
              <span className="flex-1 truncate">
                {member.name}
                {member.id === user.id && ' (you)'}
              </span>
              {member.id === suggestedUserId && (
                <Badge size="sm" tone="info">
                  Suggested
                </Badge>
              )}
              {!eligible && (
                <Badge size="sm" tone="neutral">
                  Wrong role
                </Badge>
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
