import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'

const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:bg-primary-hover',
        secondary: 'border border-border bg-surface text-fg hover:bg-surface-2',
        ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg',
        subtle: 'bg-surface-2 text-fg hover:bg-surface-3',
        danger: 'bg-danger text-danger-fg hover:bg-danger-hover',
        'danger-ghost': 'text-danger hover:bg-danger-soft',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-2.5 text-xs [&_svg]:size-3.5',
        md: 'h-9 px-3 text-sm [&_svg]:size-4',
        lg: 'h-11 px-5 text-sm [&_svg]:size-4',
        icon: 'size-9 [&_svg]:size-4',
        'icon-sm': 'size-8 [&_svg]:size-3.5',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof button> {
  asChild?: boolean
  loading?: boolean
  icon?: ReactNode
}

export function Button({
  className,
  variant,
  size,
  asChild,
  loading,
  icon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      className={cn(button({ variant, size }), className)}
      disabled={disabled ?? loading}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" /> : icon}
      {/* Slottable tells Slot which child to merge onto, so `asChild` still works when the
          button also renders a leading icon or spinner. */}
      <Slot.Slottable>{children}</Slot.Slottable>
    </Comp>
  )
}

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'size'> {
  /** Required — the button has no visible text to name it. */
  label: string
  size?: 'icon' | 'icon-sm'
}

export function IconButton({ label, size = 'icon', children, ...props }: IconButtonProps) {
  return (
    <Button size={size} aria-label={label} title={label} {...props}>
      {children}
    </Button>
  )
}

export { button as buttonVariants }
