import { Toast as RxToast } from 'radix-ui'
import { AlertTriangle, CheckCircle2, Info, OctagonAlert, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

export type ToastTone = 'info' | 'success' | 'warning' | 'danger'

export interface ToastOptions {
  title: ReactNode
  description?: ReactNode
  tone?: ToastTone
  duration?: number
  action?: { label: string; onClick: () => void }
}

interface ToastEntry extends ToastOptions {
  id: number
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside <Toaster>')
  return value
}

const TONE_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: OctagonAlert,
} as const

const TONE_CLASSES = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
} as const

let nextId = 0

export function Toaster({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ToastEntry[]>([])

  const toast = useCallback((options: ToastOptions) => {
    setEntries((current) => [...current, { ...options, id: nextId++ }])
  }, [])

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      <RxToast.Provider swipeDirection="right" duration={5000}>
        {children}
        {entries.map((entry) => {
          const tone = entry.tone ?? 'info'
          const Icon = TONE_ICONS[tone]
          return (
            <RxToast.Root
              key={entry.id}
              duration={entry.duration}
              onOpenChange={(open) => {
                if (!open) setEntries((current) => current.filter((item) => item.id !== entry.id))
              }}
              className="ui-pop flex items-start gap-3 rounded-lg border border-border bg-surface p-3 shadow-lg data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)]"
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', TONE_CLASSES[tone])} />
              <div className="min-w-0 flex-1">
                <RxToast.Title className="text-sm font-medium text-fg">{entry.title}</RxToast.Title>
                {entry.description && (
                  <RxToast.Description className="mt-0.5 text-xs text-fg-muted">
                    {entry.description}
                  </RxToast.Description>
                )}
                {entry.action && (
                  <RxToast.Action asChild altText={entry.action.label}>
                    <button
                      type="button"
                      onClick={entry.action.onClick}
                      className="mt-1.5 text-xs font-medium text-primary hover:underline"
                    >
                      {entry.action.label}
                    </button>
                  </RxToast.Action>
                )}
              </div>
              <RxToast.Close aria-label="Dismiss" className="text-fg-subtle hover:text-fg">
                <X className="size-4" />
              </RxToast.Close>
            </RxToast.Root>
          )
        })}
        <RxToast.Viewport className="fixed right-0 bottom-0 z-100 flex w-full max-w-sm flex-col gap-2 p-4 outline-none" />
      </RxToast.Provider>
    </ToastContext.Provider>
  )
}
