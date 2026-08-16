import { ArrowLeftRight, Handshake, LogIn, LogOut } from 'lucide-react'
import type { CSSProperties } from 'react'
import { formatTimeRange } from '@shared/dates'
import { formatHours, shiftHours } from '@shared/shifts'
import type { Assignment, ID, Role, User } from '@shared/types'
import { cn } from '@/lib/cn'
import { shortName } from '@/lib/format'
import { Avatar, Tooltip } from '@/ui'

export interface ShiftCardProps {
  assignment: Assignment
  member: User | undefined
  role: Role | undefined
  isOpener?: boolean
  isCloser?: boolean
  isMine?: boolean
  hasPendingSwap?: boolean
  hasOpenCover?: boolean
  onClick?: () => void
  draggable?: boolean
  onDragStart?: (assignmentId: ID) => void
  compact?: boolean
  className?: string
}

function RosterMarkers({ isOpener, isCloser }: { isOpener?: boolean; isCloser?: boolean }) {
  return (
    <>
      {isOpener && (
        <Tooltip content="First in — opening checklist">
          <LogIn className="size-3 shrink-0 text-fg-subtle" />
        </Tooltip>
      )}
      {isCloser && (
        <Tooltip content="Last out — closing checklist">
          <LogOut className="size-3 shrink-0 text-fg-subtle" />
        </Tooltip>
      )}
    </>
  )
}

export function ShiftCard({
  assignment,
  member,
  role,
  isOpener,
  isCloser,
  isMine,
  hasPendingSwap,
  hasOpenCover,
  onClick,
  draggable,
  onDragStart,
  compact,
  className,
}: ShiftCardProps) {
  const swatch = role ? ({ '--swatch': `var(--color-swatch-${role.swatch})` } as CSSProperties) : {}

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', assignment.id)
        event.dataTransfer.effectAllowed = 'move'
        onDragStart?.(assignment.id)
      }}
      onClick={onClick}
      onKeyDown={(event) => {
        if (onClick && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick()
        }
      }}
      style={swatch}
      title={role ? `${member?.name} — ${role.label}` : member?.name}
      className={cn(
        'group relative rounded-lg border border-border bg-surface py-1.5 pr-2 pl-2.5 text-left transition-colors',
        // The role reads as a colour bar rather than another chip, so a dense column stays
        // scannable at a glance.
        'before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-[var(--swatch)]',
        onClick && 'cursor-pointer hover:border-border-strong hover:bg-surface-2',
        draggable && 'cursor-grab active:cursor-grabbing',
        isMine && 'ring-1 ring-primary/40',
        className,
      )}
    >
      {/* Compact tucks the opener/closer icons onto the time line — in a day column that
          width is the difference between "Marcus W." and "Marcus …". */}
      <div className="flex items-center gap-1.5">
        <Avatar name={member?.name ?? '?'} id={assignment.userId} size={compact ? 'xs' : 'sm'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-fg">
            {member ? (compact ? shortName(member.name) : member.name) : 'Unknown'}
          </span>
          <span className="flex items-center gap-1 text-[11px] tabular-nums text-fg-muted">
            {formatTimeRange(assignment.start, assignment.end)}
            {!compact && ` · ${formatHours(shiftHours(assignment))}`}
            {compact && <RosterMarkers isOpener={isOpener} isCloser={isCloser} />}
          </span>
        </span>

        {!compact && (
          <span className="flex shrink-0 items-center gap-1">
            <RosterMarkers isOpener={isOpener} isCloser={isCloser} />
          </span>
        )}
      </div>

      {(hasPendingSwap || hasOpenCover || assignment.note) && (
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {hasPendingSwap && (
            <Tooltip content="A swap is waiting on a reply">
              <span className="inline-flex items-center gap-1 rounded-full bg-info-soft px-1.5 py-0.5 text-[10px] font-medium text-info-soft-fg">
                <ArrowLeftRight className="size-2.5" />
                Swap
              </span>
            </Tooltip>
          )}
          {hasOpenCover && (
            <Tooltip content="Cover has been asked for on this shift">
              <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning-soft-fg">
                <Handshake className="size-2.5" />
                Needs cover
              </span>
            </Tooltip>
          )}
          {assignment.note && !compact && (
            <span className="truncate text-[10px] text-fg-subtle">{assignment.note}</span>
          )}
        </div>
      )}
    </div>
  )
}
