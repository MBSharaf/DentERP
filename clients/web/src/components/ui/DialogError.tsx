interface DialogErrorProps {
  error: unknown
  fallback: string
}

/** The server's reason a quick-add failed, or a plain fallback; the typed values stay in the form. */
export function DialogError({ error, fallback }: DialogErrorProps) {
  if (!error) return null
  const message = error instanceof Error && error.message ? error.message : fallback
  return (
    <p role="alert" className="text-xs font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
      {message}
    </p>
  )
}
