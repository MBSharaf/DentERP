import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, type PagedResult, type PaymentReview } from '../api/client'
import { fmtDate, fmtMoney, pickLang } from '../api/enums'
import { PAYMENT_PHONE } from '../content/legalDocs'
import type { Lang } from '../i18n/translations'
import { CheckCircle, HourglassHigh, WarningCircle, XCircle } from './icons'
import { Card } from './ui/Card'

const QUEUE_KEY = ['platform-payment-review'] as const
const QUEUE_PAGE_SIZE = 50

/**
 * Transfers labs reported by InstaPay / wallet. Staff check the phone that receives them, then confirm
 * (the package activates immediately) or reject with a reason the lab sees.
 */
export function PaymentReviewQueue({ lang }: { lang: Lang }) {
  const t = (ar: string, en: string, fr?: string) => pickLang(lang, ar, en, fr ?? en)
  const queryClient = useQueryClient()
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const queue = useQuery({
    queryKey: QUEUE_KEY,
    queryFn: () => authedJson<PagedResult<PaymentReview>>(`/api/v1/admin/subscription-payments?pageSize=${QUEUE_PAGE_SIZE}`),
  })

  const refresh = async () => {
    setError(null)
    await queryClient.invalidateQueries({ queryKey: QUEUE_KEY })
    await queryClient.invalidateQueries({ queryKey: ['platform-finance'] })
  }

  const approve = useMutation({
    mutationFn: (id: string) => authedJson<PaymentReview>(`/api/v1/admin/subscription-payments/${id}/approve`, { method: 'POST' }),
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  })

  const reject = useMutation({
    mutationFn: ({ id, why }: { id: string; why: string }) =>
      authedJson<PaymentReview>(`/api/v1/admin/subscription-payments/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: why }),
      }),
    onSuccess: async () => {
      setRejecting(null)
      setReason('')
      await refresh()
    },
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
  })

  const items = queue.data?.items ?? []
  const busy = approve.isPending || reject.isPending
  const statusMessage = queue.isError
    ? { text: t('مقدرناش نحمّل التحويلات. حدّث الصفحة.', 'Could not load transfers. Refresh the page.'), color: 'var(--accent-coral-ink)' }
    : { text: queue.isLoading ? t('بنحمّل...', 'Loading...') : t('مفيش تحويلات مستنية دلوقتي.', 'No transfers waiting right now.'), color: 'var(--ink-muted)' }

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
          <HourglassHigh size={18} style={{ color: 'var(--semantic-warning)' }} />
          {t(`تحويلات مستنية تأكيدك (${queue.data?.totalCount ?? 0})`, `Transfers waiting for you (${queue.data?.totalCount ?? 0})`)}
        </h3>
        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {t('راجع وصول المبلغ على الرقم', 'Check the money arrived on', 'Vérifiez la réception sur')}{' '}
          <span dir="ltr" className="font-num font-bold">{PAYMENT_PHONE}</span>
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl px-3 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
          <WarningCircle size={14} className="inline me-1" />
          {error}
        </p>
      )}

      {queue.isError || items.length === 0 ? (
        <p className="py-4 text-center text-xs" style={{ color: statusMessage.color }}>
          {statusMessage.text}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((p) => (
            <li key={p.checkoutId} className="space-y-2 rounded-2xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold">{p.labNameAr} · {p.planNameAr}</p>
                  <p style={{ color: 'var(--ink-secondary)' }}>
                    {p.paymentMethod === 'Wallet' ? t('محفظة', 'Wallet') : 'InstaPay'}
                    {' · '}
                    {t('رقم العملية', 'Ref')}: <span dir="ltr" className="font-num font-bold">{p.transferReference}</span>
                    {p.senderPhone && (
                      <>
                        {' · '}
                        {t('من', 'from')} <span dir="ltr" className="font-num">{p.senderPhone}</span>
                      </>
                    )}
                  </p>
                  <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {fmtDate(p.createdAtUtc)} · {p.createdByName}
                    {p.promoCode ? ` · ${p.promoCode} (-${fmtMoney(p.discountEgp, lang)})` : ''}
                  </p>
                </div>
                <p className="font-num text-base font-extrabold" style={{ color: 'var(--brand-teal-ink)' }}>
                  {fmtMoney(p.amountEgp, lang)}
                </p>
              </div>

              {rejecting === p.checkoutId ? (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (reason.trim()) reject.mutate({ id: p.checkoutId, why: reason.trim() })
                  }}
                >
                  <input
                    autoFocus
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('سبب الرفض، مثال: مفيش تحويل بالرقم ده', 'Reason, e.g. no transfer with this number')}
                    aria-label={t('سبب الرفض', 'Rejection reason')}
                    className="min-w-[200px] flex-1 rounded-xl border px-3 py-1.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                  />
                  <button type="submit" disabled={busy || !reason.trim()} className="btn-coral cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50">
                    {t('ارفض', 'Reject', 'Refuser')}
                  </button>
                  <button type="button" onClick={() => setRejecting(null)} className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold">
                    {t('إلغاء', 'Cancel', 'Annuler')}
                  </button>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => approve.mutate(p.checkoutId)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    style={{ backgroundColor: 'var(--semantic-success)' }}
                  >
                    <CheckCircle size={14} />
                    {t('الفلوس وصلت، فعّل الباقة', 'Money arrived, activate', 'Reçu, activer')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRejecting(p.checkoutId)
                      setReason('')
                    }}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    {t('مش لاقيها، ارفض', 'Not found, reject', 'Introuvable')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
