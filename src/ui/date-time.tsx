import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import {
  WEEKDAY_SHORT,
  addDays,
  durationHours,
  formatDateKeyLong,
  orderedWeekdays,
  parseDateKey,
  startOfWeekKey,
  toDateKey,
  todayKey,
} from '@shared/dates'
import { formatHours } from '@shared/shifts'
import type { DateKey, TimeKey, Weekday } from '@shared/types'
import { cn } from '@/lib/cn'
import { IconButton } from './button'
import { controlClass, useFieldProps } from './form'
import { Popover, PopoverContent, PopoverTrigger } from './overlays'

const MONTH_LABEL = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })

export interface CalendarProps {
  /** Any date inside the month to display. */
  month: DateKey
  onMonthChange: (month: DateKey) => void
  selected?: DateKey | DateKey[]
  onSelect?: (date: DateKey) => void
  weekStartsOn?: Weekday
  isDisabled?: (date: DateKey) => boolean
  /** Small marker under the date number — used for availability blocks and shift counts. */
  renderMarker?: (date: DateKey) => ReactNode
  className?: string
}

export function Calendar({
  month,
  onMonthChange,
  selected,
  onSelect,
  weekStartsOn = 1,
  isDisabled,
  renderMarker,
  className,
}: CalendarProps) {
  const today = todayKey()
  const selectedSet = useMemo(
    () => new Set(selected === undefined ? [] : Array.isArray(selected) ? selected : [selected]),
    [selected],
  )

  const monthDate = parseDateKey(month)
  const monthIndex = monthDate.getMonth()
  const firstOfMonth = toDateKey(new Date(monthDate.getFullYear(), monthIndex, 1))
  const gridStart = startOfWeekKey(firstOfMonth, weekStartsOn)
  // Always six rows, so the popover doesn't resize as you page through months.
  const days = Array.from({ length: 42 }, (_, index) => addDays(gridStart, index))

  const shiftMonth = (delta: number) =>
    onMonthChange(toDateKey(new Date(monthDate.getFullYear(), monthIndex + delta, 1)))

  return (
    <div className={cn('w-72 select-none', className)}>
      <div className="mb-2 flex items-center justify-between">
        <IconButton label="Previous month" variant="ghost" size="icon-sm" onClick={() => shiftMonth(-1)}>
          <ChevronLeft />
        </IconButton>
        <span className="text-sm font-medium text-fg">{MONTH_LABEL.format(monthDate)}</span>
        <IconButton label="Next month" variant="ghost" size="icon-sm" onClick={() => shiftMonth(1)}>
          <ChevronRight />
        </IconButton>
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {orderedWeekdays(weekStartsOn).map((weekday) => (
          <div key={weekday} className="pb-1 text-center text-[11px] font-medium text-fg-subtle">
            {WEEKDAY_SHORT[weekday]}
          </div>
        ))}

        {days.map((date) => {
          const outside = parseDateKey(date).getMonth() !== monthIndex
          const isSelected = selectedSet.has(date)
          const disabled = isDisabled?.(date) ?? false

          return (
            <button
              key={date}
              type="button"
              disabled={disabled || !onSelect}
              aria-pressed={isSelected}
              aria-label={formatDateKeyLong(date)}
              onClick={() => onSelect?.(date)}
              className={cn(
                'flex h-9 flex-col items-center justify-center rounded-md text-xs tabular-nums transition-colors',
                onSelect && !disabled && 'hover:bg-surface-2',
                outside ? 'text-fg-subtle' : 'text-fg',
                date === today && !isSelected && 'font-semibold text-primary',
                isSelected && 'bg-primary text-primary-fg hover:bg-primary-hover',
                disabled && 'cursor-not-allowed opacity-30',
              )}
            >
              {parseDateKey(date).getDate()}
              {renderMarker?.(date)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface DatePickerProps {
  value?: DateKey
  onChange: (date: DateKey) => void
  weekStartsOn?: Weekday
  isDisabled?: (date: DateKey) => boolean
  placeholder?: string
  className?: string
  id?: string
}

export function DatePicker({
  value,
  onChange,
  weekStartsOn = 1,
  isDisabled,
  placeholder = 'Pick a date',
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(value ?? todayKey())
  const field = useFieldProps()

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(controlClass, 'items-center text-left', !value && 'text-fg-subtle', className)}
        {...field}
      >
        {value ? formatDateKeyLong(value) : placeholder}
      </PopoverTrigger>
      <PopoverContent className="w-auto">
        <Calendar
          month={month}
          onMonthChange={setMonth}
          selected={value}
          weekStartsOn={weekStartsOn}
          isDisabled={isDisabled}
          onSelect={(date) => {
            onChange(date)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

export function TimeField({ className, ...props }: ComponentProps<'input'>) {
  const field = useFieldProps()
  return (
    <input
      type="time"
      step={300}
      className={cn(controlClass, 'items-center tabular-nums', className)}
      {...field}
      {...props}
    />
  )
}

/**
 * Start and end together with the resulting length, because the length is what decides
 * whether a shift can be swapped and whether it fits inside someone's weekly cap.
 */
export function ShiftTimeFields({
  start,
  end,
  onStartChange,
  onEndChange,
  className,
}: {
  start: TimeKey
  end: TimeKey
  onStartChange: (value: TimeKey) => void
  onEndChange: (value: TimeKey) => void
  className?: string
}) {
  const hours = start && end ? durationHours(start, end) : 0
  const startId = useId()
  const endId = useId()

  return (
    <div className={cn('flex items-end gap-2', className)}>
      {/* `htmlFor`, not a bare label: without it the two inputs are just "time" to a screen
          reader, and there is no way to tell which end of the shift you are editing. */}
      <div className="flex-1">
        <label htmlFor={startId} className="mb-1.5 block text-xs font-medium text-fg-muted">
          Starts
        </label>
        <TimeField
          id={startId}
          value={start}
          onChange={(event) => onStartChange(event.target.value)}
        />
      </div>
      <div className="flex-1">
        <label htmlFor={endId} className="mb-1.5 block text-xs font-medium text-fg-muted">
          Ends
        </label>
        <TimeField id={endId} value={end} onChange={(event) => onEndChange(event.target.value)} />
      </div>
      <div className="pb-2 text-sm font-medium tabular-nums text-fg-muted">
        {hours > 0 ? formatHours(hours) : '—'}
      </div>
    </div>
  )
}
