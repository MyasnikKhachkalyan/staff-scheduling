import { Avatar as RxAvatar } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import type { SwatchName } from '@shared/types'
import { cn } from '@/lib/cn'

const badge = cva(
  'inline-flex items-center gap-1 rounded-full font-medium whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-2 text-fg-muted',
        outline: 'border border-border text-fg-muted',
        primary: 'bg-primary-soft text-primary-soft-fg',
        success: 'bg-success-soft text-success-soft-fg',
        warning: 'bg-warning-soft text-warning-soft-fg',
        danger: 'bg-danger-soft text-danger-soft-fg',
        info: 'bg-info-soft text-info-soft-fg',
      },
      size: {
        sm: 'px-1.5 py-0.5 text-[11px]',
        md: 'px-2 py-0.5 text-xs',
      },
    },
    defaultVariants: { tone: 'neutral', size: 'md' },
  },
)

export interface BadgeProps extends ComponentProps<'span'>, VariantProps<typeof badge> {}

export function Badge({ className, tone, size, ...props }: BadgeProps) {
  return <span className={cn(badge({ tone, size }), className)} {...props} />
}

/**
 * Roles are org-editable, so the chip derives its background and text from one hue via
 * `color-mix` (see global.css) rather than needing a new pair of tokens per role.
 */
export function RoleChip({
  label,
  swatch,
  size = 'md',
  className,
  dotOnly,
}: {
  label: string
  swatch: SwatchName
  size?: 'sm' | 'md'
  className?: string
  dotOnly?: boolean
}) {
  const style = { '--swatch': `var(--color-swatch-${swatch})` } as CSSProperties

  if (dotOnly) {
    // Full-strength hue rather than the tinted chip background — a 2px dot needs the
    // contrast to register at all.
    return (
      <span
        style={{ ...style, backgroundColor: 'var(--swatch)' }}
        title={label}
        className={cn('inline-block size-2 shrink-0 rounded-full', className)}
      >
        <span className="sr-only">{label}</span>
      </span>
    )
  }

  return (
    <span
      data-swatch
      style={style}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
        size === 'sm' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-0.5 text-xs',
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-70" />
      {label}
    </span>
  )
}

const AVATAR_SWATCHES: SwatchName[] = [
  'indigo',
  'cyan',
  'violet',
  'amber',
  'rose',
  'emerald',
  'sky',
  'orange',
  'teal',
  'pink',
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const first = parts[0]?.[0] ?? '?'
  const last = parts.length > 1 ? parts.at(-1)?.[0] : undefined
  return (first + (last ?? '')).toUpperCase()
}

/** Colour is derived from the id, so a person keeps the same avatar everywhere. */
function swatchFor(id: string): SwatchName {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return AVATAR_SWATCHES[hash % AVATAR_SWATCHES.length]!
}

const avatarSizes = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-10 text-sm',
  xl: 'size-14 text-lg',
} as const

export interface AvatarProps {
  name: string
  id: string
  size?: keyof typeof avatarSizes
  className?: string
  ring?: boolean
}

export function Avatar({ name, id, size = 'md', className, ring }: AvatarProps) {
  return (
    <RxAvatar.Root
      data-swatch
      style={{ '--swatch': `var(--color-swatch-${swatchFor(id)})` } as CSSProperties}
      title={name}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        avatarSizes[size],
        ring && 'ring-2 ring-surface',
        className,
      )}
    >
      <RxAvatar.Fallback delayMs={0}>{initials(name)}</RxAvatar.Fallback>
    </RxAvatar.Root>
  )
}

export function AvatarGroup({
  people,
  max = 4,
  size = 'sm',
  className,
}: {
  people: { id: string; name: string }[]
  max?: number
  size?: keyof typeof avatarSizes
  className?: string
}) {
  const shown = people.slice(0, max)
  const overflow = people.length - shown.length

  return (
    <div className={cn('flex items-center -space-x-1.5', className)}>
      {shown.map((person) => (
        <Avatar key={person.id} {...person} size={size} ring />
      ))}
      {overflow > 0 && (
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-surface-2 font-semibold text-fg-muted ring-2 ring-surface',
            avatarSizes[size],
          )}
        >
          +{overflow}
        </span>
      )}
    </div>
  )
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('rounded-card border border-border bg-surface shadow-sm', className)}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1 px-4 pt-4 pb-3', className)} {...props} />
}

export function CardTitle({ className, ...props }: ComponentProps<'h3'>) {
  return <h3 className={cn('text-sm font-semibold text-fg', className)} {...props} />
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-xs text-fg-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('px-4 pb-4', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center gap-2 border-t border-border px-4 py-3', className)}
      {...props}
    />
  )
}

export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  icon,
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
  icon?: ReactNode
  className?: string
}) {
  const toneClass = {
    neutral: 'text-fg',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-danger',
  }[tone]

  return (
    <div className={cn('rounded-card border border-border bg-surface p-4', className)}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
        {icon}
        {label}
      </div>
      <p className={cn('mt-1.5 text-2xl font-semibold tracking-tight tabular-nums', toneClass)}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-fg-muted">{hint}</p>}
    </div>
  )
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full caption-bottom text-sm', className)} {...props} />
    </div>
  )
}

export function Th({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      className={cn(
        'border-b border-border px-3 py-2 text-left text-xs font-medium tracking-wide text-fg-muted uppercase',
        className,
      )}
      {...props}
    />
  )
}

export function Td({ className, ...props }: ComponentProps<'td'>) {
  return <td className={cn('border-b border-border px-3 py-2.5 align-middle', className)} {...props} />
}

export function DescriptionList({ className, ...props }: ComponentProps<'dl'>) {
  return <dl className={cn('grid gap-3 sm:grid-cols-2', className)} {...props} />
}

export function DescriptionItem({ term, children }: { term: ReactNode; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-fg-muted">{term}</dt>
      <dd className="mt-0.5 text-sm text-fg">{children}</dd>
    </div>
  )
}
