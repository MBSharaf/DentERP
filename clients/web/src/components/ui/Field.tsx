import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface FieldProps {
  label: ReactNode
  /** One input, select or textarea. It receives id, aria-describedby and aria-invalid. */
  children: ReactElement<Record<string, unknown>>
  hint?: ReactNode
  error?: ReactNode
  required?: boolean
  className?: string
}

/** Label, control, hint and error wired together so screen readers announce all of them. */
export function Field({ label, children, hint, error, required, className = '' }: FieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        required,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })
    : children

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-xs font-semibold text-ink-secondary">
        {label}
        {required ? <span className="text-coral-ink"> *</span> : null}
      </label>
      {control}
      {hint && !error ? (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
