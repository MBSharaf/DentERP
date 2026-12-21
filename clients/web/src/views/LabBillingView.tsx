import { useQuery } from '@tanstack/react-query'
import { Crown, DeviceMobile, Headset, Receipt } from '../components/icons'
import { authedJson, type CheckoutStatus, type PagedResult } from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { CHECKOUT_STATUS_LABEL, CHECKOUT_STATUS_STYLE, MY_PAYMENTS_KEY } from '../lib/checkoutStatus'
import { PAYMENT_PHONE } from '../content/legalDocs'
import { Card } from '../components/ui/Card'
import { SubscriptionCountdownBanner } from '../components/SubscriptionCountdownBanner'
import { subscriptionNeedsAttention } from '../lib/subscriptionAttention'
import { useAuth } from '../context/useAuth'
import type { Lang } from '../i18n/translations'

interface LabBillingViewProps {
  lang: Lang
  onContactBillingSupport: (subject: string) => void
}

export function LabBillingView({ lang, onContactBillingSupport }: LabBillingViewProps) {
  const { user } = useAuth()
  const payments = user?.subscription?.paymentHistory ?? []
  const reported = useQuery({
    queryKey: [...MY_PAYMENTS_KEY, 'history'],
    queryFn: () => authedJson<PagedResult<CheckoutStatus>>('/api/v1/lab/subscription/payments?pageSize=10'),
  })
  const transfers = reported.data?.items ?? []

  return (
    <div className="space-y-4">
      {/* Plan, countdown and renewal. On other screens this strip only appears when renewal is close (see App). */}
      {user?.subscription && !subscriptionNeedsAttention(user.subscription) && (
        <SubscriptionCountdownBanner lang={lang} subscription={user.subscription} />
      )}

      {/* Header + Contact Billing Support CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crown size={24} style={{ color: 'var(--brand-teal-ink)' }} />
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold">
              {lang === 'ar' ? 'اشتراكي وسجل المدفوعات' : 'My Subscription & Payments'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? 'صفحة خاصة بصاحب المعمل لمتابعة مدفوعات الاشتراك والتواصل مع الدعم عند أي استفسار'
                : 'Lab Owner billing hub: review subscription payments and contact support'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onContactBillingSupport(
              lang === 'ar' ? 'استفسار أو مشكلة بخصوص عملية دفع الاشتراك' : 'Subscription Payment Support Inquiry',
            )
          }
          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
        >
          <Headset size={15} />
          {lang === 'ar' ? 'تواصل مع الدعم الفني بخصوص الدفع' : 'Contact Billing Support'}
        </button>
      </div>

      {/* How paying works: InstaPay or mobile wallet to the platform's number, confirmed by the team */}
      <Card className="p-4 sm:p-5 space-y-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
          <DeviceMobile size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          {lang === 'ar' ? 'الدفع بإنستا باي أو المحفظة' : 'Paying by InstaPay or mobile wallet'}
        </h3>
        <p className="text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
          {lang === 'ar' ? (
            <>
              اختار باقتك من زرار "الباقات وتجديد الاشتراك" فوق، وحوّل المبلغ على الرقم{' '}
              <span dir="ltr" className="font-num font-bold">{PAYMENT_PHONE}</span>{' '}
              بإنستا باي أو أي محفظة موبايل، وبعدين اكتب رقم العملية. بنأكد التحويل ونفعّل الباقة في نفس اليوم في مواعيد العمل، ولو دفعت قبل ما اشتراكك يخلص المدة الجديدة بتتضاف بعد الحالية.
            </>
          ) : (
            <>
              Pick a package from "Packages & Renewal" above, send the amount to{' '}
              <span dir="ltr" className="font-num font-bold">{PAYMENT_PHONE}</span>{' '}
              by InstaPay or any mobile wallet, then enter the transaction number. We confirm the transfer and activate the package the same day during working hours; paying early adds the new period after the current one.
            </>
          )}
        </p>
      </Card>

      {/* Transfers the lab reported, with their review status */}
      {transfers.length > 0 && (
        <Card className="p-4 sm:p-5 space-y-3">
          <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
            <Receipt size={17} style={{ color: 'var(--brand-teal-ink)' }} />
            {lang === 'ar' ? 'التحويلات اللي بعتها' : 'Transfers you reported'}
          </h3>
          <ul className="space-y-2">
            {transfers.map((c) => (
              <li
                key={c.checkoutId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <div className="min-w-0">
                  <p className="font-bold">{c.planNameAr}</p>
                  <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {fmtDate(c.createdAtUtc)} · {c.paymentMethod === 'Wallet' ? (lang === 'ar' ? 'محفظة' : 'Wallet') : 'InstaPay'} ({c.transferReference})
                  </p>
                  {c.status === 'Failed' && c.failureReason && (
                    <p className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
                      {lang === 'ar' ? 'سبب الرفض: ' : 'Reason: '}
                      {c.failureReason}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-end">
                  <p className="font-num font-bold">{fmtMoney(c.amountEgp, lang)}</p>
                  <span className="rounded-full px-2 py-0.5 text-[9px] font-bold" style={CHECKOUT_STATUS_STYLE[c.status]}>
                    {CHECKOUT_STATUS_LABEL[c.status][lang]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Confirmed Subscription Payments Ledger */}
      <Card className="p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-sm font-bold">
          {lang === 'ar' ? `سجل المدفوعات المعتمدة (${payments.length})` : `Confirmed Payments History (${payments.length})`}
        </h3>
        {payments.length === 0 ? (
          <p className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'لا توجد مدفوعات مؤكدة بعد — أنت حالياً في الفترة التجريبية.' : 'No confirmed payments yet.'}
          </p>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <div>
                  <p className="font-bold">
                    {p.planNameAr}{' '}
                    {p.wasEarlyRenewal && (
                      <span className="rounded-full px-2 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                        {lang === 'ar' ? 'دفع مبكر' : 'Early Renewal'}
                      </span>
                    )}
                  </p>
                  <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {fmtDate(p.periodStartsAtUtc)} → {fmtDate(p.periodEndsAtUtc)} · {p.paymentMethod} ({p.referenceNumber})
                  </p>
                </div>
                <p className="font-num text-sm font-bold" style={{ color: 'var(--semantic-success)' }}>
                  {fmtMoney(p.amountEgp, lang)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

    </div>
  )
}
