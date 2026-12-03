import { Eye, EyeSlash, LockKey, ShieldCheck, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { authedJson } from '../api/client'
import type { Lang } from '../i18n/translations'

interface FinanceUnlockModalProps {
  lang: Lang
  userEmail: string
  userFullName: string
  roleLabel: string
  onUnlocked: () => void
  onClose: () => void
}

export function FinanceUnlockModal({
  lang,
  userEmail,
  userFullName,
  roleLabel,
  onUnlocked,
  onClose,
}: FinanceUnlockModalProps) {
  const isAr = lang === 'ar'
  const inputRef = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password.trim()) {
      setError(isAr ? 'يرجى إدخال كلمة المرور أولاً.' : 'Please enter your password first.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authedJson<{ valid: boolean }>('/api/v1/auth/verify-password', {
        method: 'POST',
        body: JSON.stringify({ password }),
      })
      if (res?.valid) {
        setPassword('')
        onUnlocked()
      } else {
        setError(isAr ? 'كلمة المرور غير صحيحة — الأرقام المالية ما زالت مخفية.' : 'Incorrect password — financial figures remain hidden.')
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'كلمة المرور غير صحيحة — الأرقام المالية ما زالت مخفية.'
            : 'Incorrect password — financial figures remain hidden.',
      )
      inputRef.current?.focus()
      inputRef.current?.select()
    } finally {
      setBusy(false)
    }
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={() => !busy && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-3xl border p-6 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface-solid)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}
            >
              <LockKey weight="duotone" size={24} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold">
                {isAr ? 'إظهار الأرقام المالية' : 'Reveal Financial Figures'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {isAr
                  ? 'حماية الخصوصية المالية — مطلوب تأكيد كلمة مرور الحساب'
                  : 'Financial privacy protection — account password required'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
          >
            <X weight="bold" size={14} />
          </button>
        </div>

        <div
          className="mb-4 rounded-2xl border px-3.5 py-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
        >
          <p className="font-bold">{userFullName}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            <span style={{ color: 'var(--brand-teal-ink)' }} className="font-semibold">
              {roleLabel}
            </span>
            <span>·</span>
            <span dir="ltr" className="font-mono-code">
              {userEmail}
            </span>
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
              {isAr
                ? 'أدخل كلمة المرور الخاصة بحسابك (نفس كلمة مرور الدخول):'
                : 'Enter your account password (same as your login password):'}
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type={showPwd ? 'text' : 'password'}
                dir="ltr"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="••••••••"
                className="w-full rounded-xl border py-2.5 ps-3.5 pe-10 text-sm outline-none transition focus:border-[var(--brand-teal)] focus:ring-2 focus:ring-[#76ABAE]/20"
                style={{
                  backgroundColor: 'var(--bg-surface-2)',
                  borderColor: error ? 'var(--accent-coral)' : 'var(--border-hairline)',
                  color: 'var(--ink-primary)',
                }}
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 end-2 flex cursor-pointer items-center px-1.5"
                style={{ color: 'var(--ink-muted)' }}
              >
                {showPwd ? <EyeSlash size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div
              className="rounded-xl border px-3 py-2 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-coral-tint)',
                borderColor: 'var(--accent-coral)',
                color: 'var(--accent-coral-ink)',
              }}
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busy || !password.trim()}
              className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-50"
            >
              <ShieldCheck weight="bold" size={16} />
              {busy
                ? isAr
                  ? 'جاري التحقق...'
                  : 'Verifying...'
                : isAr
                  ? 'تأكيد وإظهار الأرقام'
                  : 'Verify & Reveal'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}
