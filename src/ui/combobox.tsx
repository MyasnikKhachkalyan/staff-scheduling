import { Check, ChevronDown, Search } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { controlClass, useFieldProps } from './form'
import { Popover, PopoverContent, PopoverTrigger } from './overlays'

export interface ComboboxItem {
  value: string
  /** Plain text used for filtering and for the closed trigger. */
  label: string
  /** Extra text to match against, e.g. an email or role name. */
  keywords?: string
  disabled?: boolean
  /** Rich row content. Falls back to `label`. */
  render?: ReactNode
  /** Shown greyed under the row — why this option can't be picked. */
  note?: ReactNode
  group?: string
}

export interface ComboboxProps {
  items: ComboboxItem[]
  value?: string
  onValueChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  className?: string
  contentClassName?: string
  /** Rendered instead of the default trigger button. */
  trigger?: ReactNode
  footer?: ReactNode
  disabled?: boolean
}

/**
 * A searchable single-select that can show a disabled option *with its reason* rather than
 * hiding it — the assign and cover pickers depend on explaining why someone can't be
 * chosen, not on quietly omitting them.
 */
export function Combobox({
  items,
  value,
  onValueChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyMessage = 'Nothing matches',
  className,
  contentClassName,
  trigger,
  footer,
  disabled,
}: ComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const field = useFieldProps()

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((item) =>
      `${item.label} ${item.keywords ?? ''}`.toLowerCase().includes(needle),
    )
  }, [items, query])

  const groups = useMemo(() => {
    const map = new Map<string, ComboboxItem[]>()
    for (const item of filtered) {
      const key = item.group ?? ''
      map.set(key, [...(map.get(key) ?? []), item])
    }
    return [...map.entries()]
  }, [filtered])

  const selectable = filtered.filter((item) => !item.disabled)
  const selected = items.find((item) => item.value === value)

  function move(delta: number) {
    if (selectable.length === 0) return
    setActive((current) => (current + delta + selectable.length) % selectable.length)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = selectable[active]
      if (item) commit(item.value)
    }
  }

  function commit(next: string) {
    onValueChange(next)
    setOpen(false)
    setQuery('')
    setActive(0)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setQuery('')
          setActive(0)
        }
      }}
    >
      {/* Always `asChild` — the default trigger is itself a button, and letting Radix
          render its own would nest one button inside another. */}
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            className={cn(
              controlClass,
              'items-center justify-between gap-2 text-left',
              !selected && 'text-fg-subtle',
              className,
            )}
            {...field}
          >
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronDown className="size-4 shrink-0 text-fg-subtle" />
          </button>
        )}
      </PopoverTrigger>

      <PopoverContent
        className={cn('w-[var(--radix-popover-trigger-width)] min-w-64 p-0', contentClassName)}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          listRef.current?.querySelector('input')?.focus()
        }}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-3.5 shrink-0 text-fg-subtle" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-fg-subtle"
          />
        </div>

        <div ref={listRef} className="scrollbar-thin max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-fg-muted">{emptyMessage}</p>
          )}

          {groups.map(([group, groupItems]) => (
            <div key={group}>
              {group && (
                <p className="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                  {group}
                </p>
              )}
              {groupItems.map((item) => {
                const index = selectable.indexOf(item)
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="option"
                    aria-selected={item.value === value}
                    disabled={item.disabled}
                    onMouseEnter={() => index >= 0 && setActive(index)}
                    onClick={() => commit(item.value)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                      item.disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer',
                      !item.disabled && index === active && 'bg-surface-2',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      {item.render ?? item.label}
                      {item.note && (
                        <span className="mt-0.5 block text-[11px] text-fg-muted">{item.note}</span>
                      )}
                    </span>
                    {item.value === value && <Check className="size-4 shrink-0 text-primary" />}
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        {footer && <div className="border-t border-border p-2">{footer}</div>}
      </PopoverContent>
    </Popover>
  )
}
