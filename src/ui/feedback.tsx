import { cva, type VariantProps } from 'class-variance-authority'
import { AlertTriangle, CheckCircle2, Info, Loader2, OctagonAlert } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { DayCoverage } from '@shared/coverage'
import { formatHours } from '@shared/shifts'
import type { Role } from '@shared/types'
import { cn } from '@/lib/cn'
import { RoleChip } from './display'

const alert = cva('flex gap-3 rounded-lg border p-3 text-sm', {
  variants: {
    tone: {
      info: 'border-info/25 bg-info-soft text-info-soft-fg',
      success: 'border-success/25 bg-success-soft text-success-soft-fg',
      warning: 'border-warning/30 bg-warning-soft text-warning-soft-fg',
      danger: 'border-danger/30 bg-danger-soft text-danger-soft-fg',
    },
  },
  defaultVariants: { tone: 'info' },
})

const ALERT_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonAlert,
} as const

export interface AlertProps
  extends Omit<ComponentProps<'div'>, 'title'>,
    VariantProps<typeof alert> {
  title?: ReactNode
  actions?: ReactNode
}

export function Alert({ className, tone = 'info', title, actions, children, ...props }: AlertProps) {
  const Icon = ALERT_ICONS[tone ?? 'info']
  return (
    <div className={cn(alert({ tone }), className)} role="status" {...props}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="flex-1 space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-[13px] opacity-90">{children}</div>}
        {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
      </div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border px-6 py-10 text-center',
        className,
      )}
    >
      {icon && <div className="text-fg-subtle [&_svg]:size-6">{icon}</div>}
      <p className="text-sm font-medium text-fg">{title}</p>
      {description && <p className="max-w-sm text-xs text-fg-muted">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('animate-pulse rounded-md bg-surface-2', className)} {...props} />
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-4 animate-spin text-fg-subtle', className)} />
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-fg-muted">
      <Spinner />
      {label}
    </div>
  )
}

export function Progress({
  value,
  max = 100,
  tone = 'primary',
  className,
}: {
  value: number
  max?: number
  tone?: 'primary' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const pct = max === 0 ? 0 : Math.min(100, Math.max(0, (value / max) * 100))
  const fill = {
    primary: 'bg-primary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  }[tone]

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemax={max}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-3', className)}
    >
      <div className={cn('h-full rounded-full transition-all', fill)} style={{ width: `${pct}%` }} />
    </div>
  )
}

/**
 * One pip per required person, so a manager reads "two slots unfilled" at a glance rather
 * than decoding a percentage. Extra pips beyond the minimum show as over-staffing.
 */
export function CoverageMeter({
  coverage,
  roles,
  compact,
  className,
}: {
  coverage: DayCoverage
  roles: Role[]
  compact?: boolean
  className?: string
}) {
  const short = coverage.status === 'short'
  const pips = Math.max(coverage.minTotal, coverage.total)
  const roleById = new Map(roles.map((role) => [role.id, role]))

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center gap-1.5">
        <div className="flex flex-1 gap-0.5">
          {Array.from({ length: Math.max(pips, 1) }, (_, index) => (
            <span
              key={index}
              className={cn(
                'h-1.5 flex-1 rounded-full',
                index < coverage.total
                  ? index < coverage.minTotal
                    ? short
                      ? 'bg-warning'
                      : 'bg-success'
                    : 'bg-success/40'
                  : 'bg-danger/35',
              )}
            />
          ))}
        </div>
        <span
          className={cn(
            'shrink-0 text-[11px] font-medium tabular-nums',
            short ? 'text-warning' : 'text-fg-muted',
          )}
        >
          {coverage.total}/{coverage.minTotal}
        </span>
      </div>

      {/* Compact still names the shortfall: "5/5" alone reads as fine when a role is missing. */}
      {compact && short && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {coverage.byRole
            .filter((role) => role.short > 0)
            .map((role) => {
              const definition = roleById.get(role.roleId)
              if (!definition) return null
              return (
                <span
                  key={role.roleId}
                  className="inline-flex items-center gap-1 text-[10px] font-medium tabular-nums text-warning"
                >
                  <RoleChip label={definition.label} swatch={definition.swatch} dotOnly />
                  {role.have}/{role.min}
                </span>
              )
            })}
        </div>
      )}

      {!compact && coverage.byRole.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {coverage.byRole.map((role) => {
            const definition = roleById.get(role.roleId)
            if (!definition) return null
            return (
              <span
                key={role.roleId}
                className={cn(
                  'inline-flex items-center gap-1 text-[11px] tabular-nums',
                  role.short > 0 ? 'font-medium text-warning' : 'text-fg-muted',
                )}
              >
                <RoleChip label={definition.label} swatch={definition.swatch} dotOnly />
                {role.have}/{role.min}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function HoursMeter({
  hours,
  max,
  label,
  showNumbers = true,
  className,
}: {
  hours: number
  max: number
  label?: ReactNode
  showNumbers?: boolean
  className?: string
}) {
  const ratio = max === 0 ? 0 : hours / max
  const tone = ratio >= 1 ? 'danger' : ratio >= 0.9 ? 'warning' : 'primary'
  const textTone =
    ratio >= 1 ? 'text-danger' : ratio >= 0.9 ? 'text-warning' : 'text-fg-muted'

  return (
    <div className={cn('space-y-1', className)}>
      {(label || showNumbers) && (
        <div className="flex items-baseline justify-between gap-2">
          {label && <span className="truncate text-xs text-fg">{label}</span>}
          {showNumbers && (
            <span className={cn('shrink-0 text-[11px] font-medium tabular-nums', textTone)}>
              {formatHours(hours)}
              <span className="text-fg-subtle"> / {formatHours(max)}</span>
            </span>
          )}
        </div>
      )}
      <Progress value={hours} max={max} tone={tone} />
    </div>
  )
}
