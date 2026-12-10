import { CheckCircle, CircleNotch, WarningCircle, X } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { authedJson, type CheckoutStatus, type CheckoutStatusName } from '../api/client'
import { fmtDate, fmtPrice } from '../api/enums'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

const CHECKOUT_PARAM = 'checkout'
const POLL_INTERVAL_MS = 2_000
/** Paymob usually calls back within seconds; stop polling after this so a lost callback does not spin forever. */
const MAX_WAIT_MS = 90_000

/** Paymob sends the browser back to `/?checkout=<id>`; read it once and drop it from the address bar. */
function takeCheckoutIdFromUrl(): string | null {
  const url = new URL(window.location.href)
  const id = url.searchParams.get(CHECKOUT_PARAM)
  if (!id) return null
  url.searchParams.delete(CHECKOUT_PARAM)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  return id
}

const COPY: Record<Lang, { waiting: string; waitingHint: string; paid: string; failed: string; failedHint: string; timeout: string; until: string; close: string }> = {
  ar: {
    waiting: 'بنأكد الدفع مع Paymob…',
    waitingHint: 'متقفلش الصفحة، التأكيد بياخد ثواني.',
    paid: 'تم الدفع وتفعيل الباقة',
    failed: 'الدفع ما اكتملش',
    failedHint: 'مفيش أي مبلغ اتسحب على الباقة دي. تقدر تجرب تاني من «الباقات والدفع أونلاين».',
    timeout: 'لسه مستنيين تأكيد Paymob. لو الفلوس اتسحبت هتتفعل الباقة تلقائياً أول ما التأكيد يوصل.',
    until: 'الاشتراك ساري لحد',
    close: 'إغلاق',
  },
  en: {
    waiting: 'Confirming your payment with Paymob…',
    waitingHint: 'Keep this page open; it takes a few seconds.',
    paid: 'Payment received, plan activated',
    failed: 'The payment did not go through',
    failedHint: 'Nothing was charged for this plan. You can try again from Plans and online payment.',
    timeout: 'Still waiting for Paymob to confirm. If you were charged, the plan activates as soon as the confirmation arrives.',
    until: 'Subscription valid until',
    close: 'Close',
  },
  fr: {
    waiting: 'Confirmation du paiement avec Paymob…',
    waitingHint: 'Gardez cette page ouverte quelques secondes.',
    paid: 'Paiement reçu, forfait activé',
    failed: 'Le paiement a échoué',
    failedHint: 'Aucun montant n’a été débité. Vous pouvez réessayer depuis Abonnement.',
    timeout: 'En attente de confirmation Paymob. Le forfait s’activera automatiquement dès réception.',
    until: 'Abonnement valable jusqu’au',
    close: 'Fermer',
  },
}

const TONE: Record<CheckoutStatusName, { bg: string; fg: string }> = {
  Pending: { bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  Paid: { bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  Failed: { bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
}

/** Shows the outcome of a Paymob checkout after the hosted page redirects back to the app. */
export function PaymobReturnNotice({ lang }: { lang: Lang }) {
  const { isAuthenticated, refreshMe } = useAuth()
  const [checkoutId, setCheckoutId] = useState<string | null>(() => takeCheckoutIdFromUrl())
  const refreshedFor = useRef<string | null>(null)
  const [gaveUp, setGaveUp] = useState(false)
  const t = COPY[lang]

  const { data } = useQuery({
    queryKey: ['paymob-checkout', checkoutId],
    queryFn: () => authedJson<CheckoutStatus>(`/api/v1/lab/subscription/checkouts/${checkoutId}`),
    enabled: isAuthenticated && checkoutId !== null,
    refetchInterval: (query) => {
      const settled = query.state.data !== undefined && query.state.data.status !== 'Pending'
      return settled || gaveUp ? false : POLL_INTERVAL_MS
    },
    retry: false,
  })

  useEffect(() => {
    if (!checkoutId) return undefined
    const timer = window.setTimeout(() => setGaveUp(true), MAX_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [checkoutId])

  // Pull the new subscription into the session once, so banners and limits update without a reload.
  useEffect(() => {
    if (data?.status === 'Paid' && refreshedFor.current !== data.checkoutId) {
      refreshedFor.current = data.checkoutId
      void refreshMe()
    }
  }, [data, refreshMe])

  if (!checkoutId || !isAuthenticated) return null

  const status: CheckoutStatusName = data?.status ?? 'Pending'
  const tone = TONE[status]

  let title = t.waiting
  let detail: string | null = t.waitingHint
  if (status === 'Paid') {
    title = t.paid
    detail = data?.subscriptionEndsAtUtc ? `${t.until} ${fmtDate(data.subscriptionEndsAtUtc)}` : null
  } else if (status === 'Failed') {
    title = t.failed
    detail = data?.failureReason ? `${data.failureReason} — ${t.failedHint}` : t.failedHint
  } else if (gaveUp) {
    detail = t.timeout
  }

  let icon = <CircleNotch size={22} weight="bold" className="animate-spin" />
  if (status === 'Paid') icon = <CheckCircle size={22} weight="fill" />
  if (status === 'Failed') icon = <WarningCircle size={22} weight="fill" />

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex items-start gap-3 rounded-2xl border p-4"
      style={{ backgroundColor: tone.bg, borderColor: tone.fg, color: tone.fg }}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-sm font-extrabold">
          {title}
          {data && (
            <span className="ms-2 font-bold" style={{ color: 'var(--ink-secondary)' }}>
              {data.planNameAr} · {fmtPrice(data.amountEgp, lang)}
            </span>
          )}
        </p>
        {detail && <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>{detail}</p>}
      </div>
      {(status !== 'Pending' || gaveUp) && (
        <button
          type="button"
          onClick={() => setCheckoutId(null)}
          className="shrink-0 cursor-pointer rounded-lg p-1"
          aria-label={t.close}
        >
          <X size={16} />
        </button>
      )}
    </div>
  )
}

