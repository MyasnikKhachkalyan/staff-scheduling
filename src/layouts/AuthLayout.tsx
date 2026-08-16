import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'

export function AuthLayout({
  title,
  description,
  children,
  footer,
  wide,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg p-4">
      <div className={wide ? 'w-full max-w-2xl' : 'w-full max-w-sm'}>
        <div className="mb-6 flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-fg">
            <CalendarDays className="size-4.5" />
          </span>
          <span className="text-base font-semibold tracking-tight text-fg">Rota</span>
        </div>

        <div className="rounded-card border border-border bg-surface p-6 shadow-sm">
          <h1 className="text-lg font-semibold tracking-tight text-fg">{title}</h1>
          {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
          <div className="mt-5">{children}</div>
        </div>

        {footer && <div className="mt-4 text-center text-sm text-fg-muted">{footer}</div>}
      </div>
    </div>
  )
}
