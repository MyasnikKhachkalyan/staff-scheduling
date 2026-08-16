import {
  Dialog as RxDialog,
  DropdownMenu as RxDropdownMenu,
  Popover as RxPopover,
  Tooltip as RxTooltip,
} from 'radix-ui'
import { X } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Button } from './button'

const overlayClass =
  'ui-overlay fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[1px]'

export const Dialog = RxDialog.Root
export const DialogTrigger = RxDialog.Trigger
export const DialogClose = RxDialog.Close

export function DialogContent({
  className,
  children,
  size = 'md',
  ...props
}: ComponentProps<typeof RxDialog.Content> & { size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size]

  return (
    <RxDialog.Portal>
      <RxDialog.Overlay className={overlayClass} />
      <RxDialog.Content
        className={cn(
          'ui-dialog fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-xl',
          width,
          className,
        )}
        {...props}
      >
        {children}
        <RxDialog.Close asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            className="absolute top-3 right-3"
          >
            <X />
          </Button>
        </RxDialog.Close>
      </RxDialog.Content>
    </RxDialog.Portal>
  )
}

export function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col gap-1 border-b border-border px-5 py-4 pr-12', className)}
      {...props}
    />
  )
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof RxDialog.Title>) {
  return <RxDialog.Title className={cn('text-base font-semibold text-fg', className)} {...props} />
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof RxDialog.Description>) {
  return <RxDialog.Description className={cn('text-sm text-fg-muted', className)} {...props} />
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex-1 overflow-y-auto px-5 py-4', className)} {...props} />
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-2 border-t border-border px-5 py-3 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  )
}

export const Sheet = RxDialog.Root
export const SheetTrigger = RxDialog.Trigger
export const SheetClose = RxDialog.Close

export function SheetContent({
  className,
  children,
  side = 'right',
  ...props
}: ComponentProps<typeof RxDialog.Content> & { side?: 'right' | 'bottom' }) {
  const placement =
    side === 'right'
      ? 'ui-sheet-right inset-y-0 right-0 h-full w-full max-w-md border-l'
      : 'ui-sheet-bottom inset-x-0 bottom-0 max-h-[85dvh] rounded-t-card border-t'

  return (
    <RxDialog.Portal>
      <RxDialog.Overlay className={overlayClass} />
      <RxDialog.Content
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border-border bg-surface shadow-xl',
          placement,
          className,
        )}
        {...props}
      >
        {children}
        <RxDialog.Close asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Close" className="absolute top-3 right-3">
            <X />
          </Button>
        </RxDialog.Close>
      </RxDialog.Content>
    </RxDialog.Portal>
  )
}

export const SheetHeader = DialogHeader
export const SheetTitle = DialogTitle
export const SheetDescription = DialogDescription
export const SheetBody = DialogBody
export const SheetFooter = DialogFooter

export const Popover = RxPopover.Root
export const PopoverTrigger = RxPopover.Trigger
export const PopoverAnchor = RxPopover.Anchor

export function PopoverContent({
  className,
  align = 'start',
  sideOffset = 6,
  ...props
}: ComponentProps<typeof RxPopover.Content>) {
  return (
    <RxPopover.Portal>
      <RxPopover.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'ui-pop z-50 rounded-lg border border-border bg-surface p-3 text-sm text-fg shadow-lg outline-none',
          className,
        )}
        {...props}
      />
    </RxPopover.Portal>
  )
}

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RxTooltip.Provider delayDuration={250} skipDelayDuration={300}>
      {children}
    </RxTooltip.Provider>
  )
}

export function Tooltip({
  content,
  children,
  side = 'top',
  className,
}: {
  content: ReactNode
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  className?: string
}) {
  if (!content) return <>{children}</>

  return (
    <RxTooltip.Root>
      <RxTooltip.Trigger asChild>{children}</RxTooltip.Trigger>
      <RxTooltip.Portal>
        <RxTooltip.Content
          side={side}
          sideOffset={6}
          className={cn(
            'ui-pop z-50 max-w-64 rounded-md bg-fg px-2 py-1 text-xs text-bg shadow-md',
            className,
          )}
        >
          {content}
          <RxTooltip.Arrow className="fill-fg" />
        </RxTooltip.Content>
      </RxTooltip.Portal>
    </RxTooltip.Root>
  )
}

export const DropdownMenu = RxDropdownMenu.Root
export const DropdownMenuTrigger = RxDropdownMenu.Trigger
export const DropdownMenuGroup = RxDropdownMenu.Group

export function DropdownMenuContent({
  className,
  align = 'end',
  sideOffset = 6,
  ...props
}: ComponentProps<typeof RxDropdownMenu.Content>) {
  return (
    <RxDropdownMenu.Portal>
      <RxDropdownMenu.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'ui-pop z-50 min-w-48 overflow-hidden rounded-lg border border-border bg-surface p-1 text-sm shadow-lg',
          className,
        )}
        {...props}
      />
    </RxDropdownMenu.Portal>
  )
}

export function DropdownMenuItem({
  className,
  destructive,
  ...props
}: ComponentProps<typeof RxDropdownMenu.Item> & { destructive?: boolean }) {
  return (
    <RxDropdownMenu.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2 [&_svg]:size-4 [&_svg]:text-fg-subtle',
        destructive && 'text-danger data-[highlighted]:bg-danger-soft [&_svg]:text-danger',
        className,
      )}
      {...props}
    />
  )
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentProps<typeof RxDropdownMenu.Label>) {
  return (
    <RxDropdownMenu.Label
      className={cn('px-2 py-1.5 text-xs font-medium text-fg-subtle', className)}
      {...props}
    />
  )
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof RxDropdownMenu.Separator>) {
  return (
    <RxDropdownMenu.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
  )
}

export interface ConfirmDialogProps {
  trigger: ReactNode
  title: ReactNode
  description?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void | Promise<unknown>
}

/** Wraps the "are you sure" pattern so destructive actions all behave identically. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive,
  onConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{cancelLabel}</Button>
          </DialogClose>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            loading={pending}
            onClick={async () => {
              setPending(true)
              try {
                await onConfirm()
                setOpen(false)
              } finally {
                setPending(false)
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
