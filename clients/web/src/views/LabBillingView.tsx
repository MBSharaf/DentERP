import { CreditCard, Crown, Headset, ShieldCheck } from '@phosphor-icons/react'
import { fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { SubscriptionCountdownBanner, subscriptionNeedsAttention } from '../components/SubscriptionCountdownBanner'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface LabBillingViewProps {
  lang: Lang
  onContactBillingSupport: (subject: string) => void
}

export function LabBillingView({ lang, onContactBillingSupport }: LabBillingViewProps) {
  const { user } = useAuth()
  const payments = user?.subscription?.paymentHistory ?? []

  return (
    <div className="space-y-4">
      {/* Plan, countdown and renewal. On other screens this strip only appears when renewal is close (see App). */}
      {user?.subscription && !subscriptionNeedsAttention(user.subscription) && (
        <SubscriptionCountdownBanner lang={lang} subscription={user.subscription} />
      )}

      {/* Header + Contact Billing Support CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crown weight="duotone" size={24} style={{ color: 'var(--brand-teal-ink)' }} />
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
          <Headset weight="bold" size={15} />
          {lang === 'ar' ? 'تواصل مع الدعم الفني بخصوص الدفع' : 'Contact Billing Support'}
        </button>
      </div>

      {/* How paying works: online only, through Paymob */}
      <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-2">
        <h3 className="font-display flex items-center gap-1.5 text-sm font-bold">
          <ShieldCheck weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          {lang === 'ar' ? 'الدفع أونلاين عن طريق Paymob' : 'Online payment through Paymob'}
        </h3>
        <p className="flex items-start gap-1.5 text-xs leading-6" style={{ color: 'var(--ink-secondary)' }}>
          <CreditCard weight="duotone" size={16} className="mt-1 shrink-0" />
          {lang === 'ar'
            ? 'اختار باقتك من زرار "الباقات وتجديد الاشتراك" فوق، وادفع بالكارت (فيزا / ماستركارد / ميزة) أو محفظة الموبايل على صفحة Paymob الآمنة. الباقة بتتفعل تلقائياً أول ما الدفع ينجح، ولو دفعت قبل ما اشتراكك يخلص المدة الجديدة بتتضاف بعد الحالية.'
            : 'Pick a package from "Packages & Renewal" above and pay by card (Visa / Mastercard / Meeza) or mobile wallet on the secure Paymob page. The package activates automatically once the payment succeeds; paying early adds the new period after the current one.'}
        </p>
      </SpotlightCard>

      {/* Confirmed Subscription Payments Ledger */}
      <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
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
      </SpotlightCard>

    </div>
  )
}
