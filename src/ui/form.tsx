import { Checkbox as RxCheckbox, Label as RxLabel, RadioGroup as RxRadioGroup, Switch as RxSwitch } from 'radix-ui'
import { Check, Minus } from 'lucide-react'
import { createContext, useContext, useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** Shared by every text-like control so inputs, selects and time fields line up exactly. */
export const controlClass =
  'flex h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg transition-colors placeholder:text-fg-subtle hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger'

interface FieldContextValue {
  id: string
  descriptionId: string
  errorId: string
  invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

export function useFieldProps() {
  const field = useContext(FieldContext)
  if (!field) return {}
  return {
    id: field.id,
    'aria-invalid': field.invalid || undefined,
    'aria-describedby':
      [field.invalid ? field.errorId : null, field.descriptionId].filter(Boolean).join(' ') ||
      undefined,
  }
}

export interface FieldProps {
  label?: ReactNode
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
  children: ReactNode
}

export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId()
  const value: FieldContextValue = {
    id,
    descriptionId: `${id}-hint`,
    errorId: `${id}-error`,
    invalid: Boolean(error),
  }

  return (
    <FieldContext.Provider value={value}>
      <div className={cn('flex flex-col gap-1.5', className)}>
        {label && (
          <Label htmlFor={id}>
            {label}
            {required && <span className="text-danger"> *</span>}
          </Label>
        )}
        {children}
        {error ? (
          <p id={value.errorId} className="text-xs text-danger">
            {error}
          </p>
        ) : (
          hint && (
            <p id={value.descriptionId} className="text-xs text-fg-muted">
              {hint}
            </p>
          )
        )}
      </div>
    </FieldContext.Provider>
  )
}

export function Label({ className, ...props }: ComponentProps<typeof RxLabel.Root>) {
  return (
    <RxLabel.Root
      className={cn('text-sm font-medium text-fg select-none', className)}
      {...props}
    />
  )
}

export function Input({ className, ...props }: ComponentProps<'input'>) {
  const field = useFieldProps()
  return <input className={cn(controlClass, 'py-1', className)} {...field} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  const field = useFieldProps()
  return (
    <textarea
      className={cn(controlClass, 'h-auto min-h-20 resize-y py-2 leading-relaxed', className)}
      {...field}
      {...props}
    />
  )
}

export interface CheckboxProps extends ComponentProps<typeof RxCheckbox.Root> {
  indeterminate?: boolean
}

export function Checkbox({ className, indeterminate, ...props }: CheckboxProps) {
  return (
    <RxCheckbox.Root
      className={cn(
        'peer grid size-4.5 shrink-0 place-items-center rounded-[5px] border border-border-strong bg-surface transition-colors',
        'data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-fg',
        'disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <RxCheckbox.Indicator>
        {indeterminate ? <Minus className="size-3" /> : <Check className="size-3" strokeWidth={3} />}
      </RxCheckbox.Indicator>
    </RxCheckbox.Root>
  )
}

export function Switch({ className, ...props }: ComponentProps<typeof RxSwitch.Root>) {
  return (
    <RxSwitch.Root
      className={cn(
        'inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent bg-surface-3 transition-colors data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <RxSwitch.Thumb className="pointer-events-none block size-4 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-4.5" />
    </RxSwitch.Root>
  )
}

export function RadioGroup({ className, ...props }: ComponentProps<typeof RxRadioGroup.Root>) {
  return <RxRadioGroup.Root className={cn('grid gap-2', className)} {...props} />
}

export function RadioGroupItem({ className, ...props }: ComponentProps<typeof RxRadioGroup.Item>) {
  return (
    <RxRadioGroup.Item
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-full border border-border-strong bg-surface transition-colors data-[state=checked]:border-primary disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <RxRadioGroup.Indicator className="size-2 rounded-full bg-primary" />
    </RxRadioGroup.Item>
  )
}

/** Checkbox or radio with its label, as one clickable row. */
export function ChoiceRow({
  control,
  title,
  description,
  className,
  htmlFor,
}: {
  control: ReactNode
  title: ReactNode
  description?: ReactNode
  className?: string
  htmlFor: string
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border border-border bg-surface p-3 transition-colors hover:bg-surface-2 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary-soft',
        className,
      )}
    >
      {control}
      <label htmlFor={htmlFor} className="flex-1 cursor-pointer select-none">
        <span className="block text-sm font-medium text-fg">{title}</span>
        {description && <span className="mt-0.5 block text-xs text-fg-muted">{description}</span>}
      </label>
    </div>
  )
}
