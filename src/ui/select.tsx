import { Select as RxSelect } from 'radix-ui'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { controlClass, useFieldProps } from './form'

export const Select = RxSelect.Root
export const SelectValue = RxSelect.Value
export const SelectGroup = RxSelect.Group

export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof RxSelect.Trigger>) {
  const field = useFieldProps()
  return (
    <RxSelect.Trigger
      className={cn(
        controlClass,
        'items-center justify-between gap-2 text-left data-[placeholder]:text-fg-subtle',
        className,
      )}
      {...field}
      {...props}
    >
      {children}
      <RxSelect.Icon asChild>
        <ChevronDown className="size-4 shrink-0 text-fg-subtle" />
      </RxSelect.Icon>
    </RxSelect.Trigger>
  )
}

export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: ComponentProps<typeof RxSelect.Content>) {
  return (
    <RxSelect.Portal>
      <RxSelect.Content
        position={position}
        sideOffset={4}
        className={cn(
          'ui-pop relative z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-border bg-surface text-fg shadow-lg',
          className,
        )}
        {...props}
      >
        <RxSelect.ScrollUpButton className="flex h-6 items-center justify-center text-fg-subtle">
          <ChevronUp className="size-4" />
        </RxSelect.ScrollUpButton>
        <RxSelect.Viewport className="p-1">{children}</RxSelect.Viewport>
        <RxSelect.ScrollDownButton className="flex h-6 items-center justify-center text-fg-subtle">
          <ChevronDown className="size-4" />
        </RxSelect.ScrollDownButton>
      </RxSelect.Content>
    </RxSelect.Portal>
  )
}

export function SelectItem({
  className,
  children,
  ...props
}: ComponentProps<typeof RxSelect.Item>) {
  return (
    <RxSelect.Item
      className={cn(
        'relative flex cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2',
        className,
      )}
      {...props}
    >
      <RxSelect.ItemText>{children}</RxSelect.ItemText>
      <RxSelect.ItemIndicator className="absolute right-2 text-primary">
        <Check className="size-4" />
      </RxSelect.ItemIndicator>
    </RxSelect.Item>
  )
}

export function SelectLabel({ className, ...props }: ComponentProps<typeof RxSelect.Label>) {
  return (
    <RxSelect.Label
      className={cn('px-2 py-1.5 text-xs font-medium tracking-wide text-fg-subtle uppercase', className)}
      {...props}
    />
  )
}

export function SelectSeparator({ className, ...props }: ComponentProps<typeof RxSelect.Separator>) {
  return <RxSelect.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
}

/** The common case: a flat list of options with a placeholder. */
export function SimpleSelect({
  options,
  placeholder = 'Select…',
  className,
  ...props
}: ComponentProps<typeof RxSelect.Root> & {
  options: { value: string; label: ReactNode; disabled?: boolean }[]
  placeholder?: string
  className?: string
}) {
  return (
    <Select {...props}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
