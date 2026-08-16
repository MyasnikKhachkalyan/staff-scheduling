import { Tabs as RxTabs, ToggleGroup as RxToggleGroup } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export const Tabs = RxTabs.Root

export function TabsList({ className, ...props }: ComponentProps<typeof RxTabs.List>) {
  return (
    <RxTabs.List
      className={cn('flex items-center gap-1 border-b border-border', className)}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RxTabs.Trigger>) {
  return (
    <RxTabs.Trigger
      className={cn(
        '-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-fg-muted transition-colors hover:text-fg data-[state=active]:border-primary data-[state=active]:text-fg',
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({ className, ...props }: ComponentProps<typeof RxTabs.Content>) {
  return <RxTabs.Content className={cn('pt-4 outline-none', className)} {...props} />
}

export interface SegmentedControlProps<T extends string> {
  value: T
  onValueChange: (value: T) => void
  options: { value: T; label: ReactNode }[]
  size?: 'sm' | 'md'
  className?: string
  'aria-label': string
}

/** A small exclusive switch — used for week/month, and for filtering request lists. */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  size = 'md',
  className,
  ...props
}: SegmentedControlProps<T>) {
  return (
    <RxToggleGroup.Root
      type="single"
      value={value}
      // Radix clears the value when the active item is pressed again; an exclusive control
      // should stay on its current option instead of emptying.
      onValueChange={(next) => next && onValueChange(next as T)}
      className={cn('inline-flex gap-0.5 rounded-lg bg-surface-2 p-0.5', className)}
      {...props}
    >
      {options.map((option) => (
        <RxToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'rounded-md font-medium text-fg-muted transition-colors hover:text-fg data-[state=on]:bg-surface data-[state=on]:text-fg data-[state=on]:shadow-sm',
            size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
          )}
        >
          {option.label}
        </RxToggleGroup.Item>
      ))}
    </RxToggleGroup.Root>
  )
}
