import { CheckCircle, CircleNotch, EnvelopeSimple, WarningCircle, X } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { authedJson } from '../api/client'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

const VERIFY_PARAMS = ['verifyEmail', 'uid', 'token'] as const

interface VerifyLink {
  userId: string
  token: string
}

/** The emailed link opens `/?verifyEmail=1&uid=..&token=..`; read it once and drop it from the address bar. */
function takeVerifyLinkFromUrl(): VerifyLink | null {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('verifyEmail')) return null
  const userId = url.searchParams.get('uid')
  const token = url.searchParams.get('token')
  VERIFY_PARAMS.forEach((p) => url.searchParams.delete(p))
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  if (!userId || !token) return null
  return { userId, token }
}

const COPY: Record<Lang, Record<'checking' | 'done' | 'failed' | 'close' | 'pending' | 'pendingHint' | 'resend' | 'resent', string>> = {
  ar: {
    checking: 'بنأكد بريدك الإلكتروني…',
    done: 'تم تأكيد بريدك الإلكتروني بنجاح ✓',
    failed: 'الرابط ده مش صالح أو انتهت صلاحيته. سجل دخول واطلب رابط جديد.',
    close: 'إغلاق',
    pending: 'أكّد بريدك الإلكتروني',
    pendingHint: 'بعتنالك رابط تأكيد على بريدك. افتحه عشان نقدر نبعتلك أكواد استعادة كلمة المرور والتنبيهات المهمة.',
    resend: 'ابعت الرابط تاني',
    resent: 'بعتنا رابط جديد، افتح بريدك (وراجع الـ Spam).',
  },
  en: {
    checking: 'Confirming your email…',
    done: 'Your email is confirmed ✓',
    failed: 'This link is invalid or has expired. Sign in and ask for a new one.',
    close: 'Close',
    pending: 'Confirm your email',
    pendingHint: 'We emailed you a confirmation link. Open it so we can send you password-reset codes and important alerts.',
    resend: 'Resend link',
    resent: 'A new link is on its way. Check your inbox (and spam).',
  },
  fr: {
    checking: 'Vérification de votre e-mail…',
    done: 'Votre adresse e-mail est confirmée ✓',
    failed: 'Ce lien est invalide ou expiré. Connectez-vous pour en demander un nouveau.',
    close: 'Fermer',
    pending: 'Confirmez votre e-mail',
    pendingHint: 'Nous vous avons envoyé un lien de confirmation. Ouvrez-le pour recevoir les alertes et réinitialisations.',
    resend: 'Renvoyer le lien',
    resent: 'Un nouveau lien vient d’être envoyé. Vérifiez votre boîte de réception (et les spams).',
  },
}

/** Confirms the email when the user arrives from the verification link (signed in or not). */
export function EmailVerifyLinkNotice({ lang }: { lang: Lang }) {
  const { isAuthenticated, refreshMe } = useAuth()
  const [link] = useState<VerifyLink | null>(() => takeVerifyLinkFromUrl())
  const [dismissed, setDismissed] = useState(false)
  const started = useRef(false)
  const t = COPY[lang]

  const verify = useMutation({
    mutationFn: (l: VerifyLink) =>
      authedJson('/api/v1/auth/verify-email', { method: 'POST', body: JSON.stringify({ userId: l.userId, token: l.token }) }),
    onSuccess: () => {
      if (isAuthenticated) void refreshMe()
    },
  })

  useEffect(() => {
    if (!link || started.current) return
    started.current = true
    verify.mutate(link)
  }, [link, verify])

  if (!link || dismissed) return null

  const tone = verify.isError
    ? { bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)', border: 'var(--accent-coral)' }
    : { bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)', border: 'var(--semantic-success)' }
  const message = verify.isError ? t.failed : t.done

  return (
    <div role="status" className="flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold" style={{ backgroundColor: tone.bg, color: tone.fg, borderColor: tone.border }}>
      <span className="flex items-center gap-2">
        {verify.isPending && <CircleNotch size={16} className="animate-spin" />}
        {verify.isSuccess && <CheckCircle weight="fill" size={16} />}
        {verify.isError && <WarningCircle weight="fill" size={16} />}
        {verify.isPending ? t.checking : message}
      </span>
      {!verify.isPending && (
        <button type="button" onClick={() => setDismissed(true)} aria-label={t.close} className="cursor-pointer">
          <X weight="bold" size={14} />
        </button>
      )}
    </div>
  )
}

/** Reminds a signed-in owner who has not opened the verification link yet, with a resend button. */
export function EmailUnverifiedBanner({ lang }: { lang: Lang }) {
  const { user } = useAuth()
  const t = COPY[lang]
  const resend = useMutation({
    mutationFn: () => authedJson('/api/v1/auth/resend-verification', { method: 'POST' }),
  })

  if (user?.emailConfirmed !== false) return null

  return (
    <div className="flex flex-col gap-2 rounded-2xl border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between" style={{ backgroundColor: 'var(--semantic-warning-bg)', borderColor: 'var(--semantic-warning)' }}>
      <div className="flex items-start gap-2.5">
        <EnvelopeSimple weight="duotone" size={20} className="mt-0.5 shrink-0" style={{ color: 'var(--semantic-warning)' }} />
        <div>
          <p className="font-bold" style={{ color: 'var(--ink-primary)' }}>
            {t.pending} <span dir="ltr" className="font-mono-code font-semibold">({user.email})</span>
          </p>
          <p style={{ color: 'var(--ink-secondary)' }}>{resend.isSuccess ? t.resent : t.pendingHint}</p>
          {resend.isError && (
            <p role="alert" className="mt-1 font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
              {resend.error instanceof Error ? resend.error.message : 'Error'}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        disabled={resend.isPending || resend.isSuccess}
        onClick={() => resend.mutate()}
        className="btn-surface shrink-0 cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-60"
      >
        {resend.isPending ? <CircleNotch size={14} className="inline animate-spin" /> : t.resend}
      </button>
    </div>
  )
}
