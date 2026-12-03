import {
  CalendarCheck,
  CheckCircle,
  ClockCountdown,
  CreditCard,
  Crown,
  HourglassHigh,
  PaperPlaneTilt,
  SignOut,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson, type TenantSubscription } from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
  totalMs: number
}

function computeCountdown(endsAtUtc: string): CountdownParts {
  const diff = new Date(endsAtUtc).getTime() - Date.now()
  if (Number.isNaN(diff) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 }
  }
  const totalSeconds = Math.floor(diff / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds, totalMs: diff }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function canRoleViewSubscription(role?: string | null): boolean {
  return role === 'LabOwner' || role === 'LabManager' || role === 'Supervisor'
}

interface SubscriptionCountdownBannerProps {
  lang: Lang
  subscription: TenantSubscription
}

export function SubscriptionCountdownBanner({ lang, subscription }: SubscriptionCountdownBannerProps) {
  const { refreshMe, logout } = useAuth()
  const [countdown, setCountdown] = useState<CountdownParts>(() => computeCountdown(subscription.endsAtUtc))
  const [modalOpen, setModalOpen] = useState(false)
  const [months, setMonths] = useState(1)
  const [paymentMethod, setPaymentMethod] = useState('InstaPay')
  const [transferRef, setTransferRef] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    setCountdown(computeCountdown(subscription.endsAtUtc))
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(subscription.endsAtUtc))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [subscription.endsAtUtc])

  const renewalMutation = useMutation({
    mutationFn: () =>
      authedJson<TenantSubscription>('/api/v1/lab/subscription/renewal-request', {
        method: 'POST',
        body: JSON.stringify({
          months,
          paymentMethod,
          transferReference: transferRef.trim() || null,
        }),
      }),
    onSuccess: async () => {
      setTransferRef('')
      await refreshMe()
      setToast(
        lang === 'ar'
          ? 'تم إرسال بيانات تحويل التجديد بنجاح — سيتم تفعيل الاشتراك فوراً بعد المراجعة.'
          : 'Renewal transfer reference submitted — subscription will activate shortly after verification.',
      )
      setTimeout(() => setToast(null), 4500)
    },
    onError: (err) => {
      setToast(err instanceof Error ? err.message : 'Error')
    },
  })

  const isExpired = subscription.isExpired || countdown.totalMs <= 0
  const isUrgent = !isExpired && countdown.days <= 5
  const monthlyPrice = subscription.monthlyPriceEgp > 0 ? subscription.monthlyPriceEgp : 2000

  const totalPeriodMs = Math.max(
    1,
    new Date(subscription.endsAtUtc).getTime() - new Date(subscription.startedAtUtc).getTime(),
  )
  const progressLeftPct = isExpired ? 0 : Math.min(100, Math.max(2, Math.round((countdown.totalMs / totalPeriodMs) * 100)))

  const accentBg = isExpired || isUrgent ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)'
  const accentBorder = isExpired || isUrgent ? 'var(--accent-coral)' : 'var(--brand-teal)'
  const accentText = isExpired || isUrgent ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)'

  return (
    <>
      {/* Live Countdown Strip — Visible ONLY to LabOwner, LabManager & Supervisor */}
      <div
        className="bento-card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5"
        style={{
          backgroundColor: accentBg,
          borderColor: accentBorder,
        }}
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-white"
            style={{
              backgroundColor: isExpired || isUrgent ? 'var(--accent-coral)' : 'var(--brand-teal-solid)',
            }}
          >
            {isExpired ? (
              <WarningCircle weight="fill" size={14} />
            ) : subscription.isTrial ? (
              <HourglassHigh weight="fill" size={14} />
            ) : (
              <Crown weight="fill" size={14} />
            )}
            {isExpired
              ? lang === 'ar'
                ? 'انتهت مدة الاشتراك'
                : 'Subscription Expired'
              : subscription.isTrial
                ? lang === 'ar'
                  ? 'فترة تجريبية مجانية (شهر)'
                  : '1-Month Free Trial'
                : lang === 'ar'
                  ? 'اشتراك شهري نشط'
                  : 'Active Monthly Plan'}
          </span>

          <div className="flex items-center gap-1.5">
            <ClockCountdown weight="duotone" size={17} style={{ color: accentText }} />
            <span className="font-semibold" style={{ color: accentText }}>
              {isExpired
                ? lang === 'ar'
                  ? 'الوقت المتبقي: 0 يوم'
                  : 'Time left: 0d'
                : lang === 'ar'
                  ? 'المتبقي على التجديد:'
                  : 'Time remaining:'}
            </span>
            <bdi
              dir="ltr"
              className="font-mono-code inline-flex items-center gap-1 rounded-xl bg-white/85 px-2.5 py-1 text-xs font-bold text-[#303841] shadow-xs"
            >
              <span>{countdown.days}{lang === 'ar' ? ' يوم' : 'd'}</span>
              <span className="opacity-45">:</span>
              <span>{pad2(countdown.hours)}{lang === 'ar' ? ' س' : 'h'}</span>
              <span className="opacity-45">:</span>
              <span>{pad2(countdown.minutes)}{lang === 'ar' ? ' د' : 'm'}</span>
              <span className="opacity-45">:</span>
              <span style={{ color: isUrgent || isExpired ? '#FF5722' : '#3A7578' }}>
                {pad2(countdown.seconds)}{lang === 'ar' ? ' ث' : 's'}
              </span>
            </bdi>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden items-center gap-2 md:flex">
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-black/10">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${progressLeftPct}%`,
                  backgroundColor: isExpired || isUrgent ? '#FF5722' : '#3A7578',
                }}
              />
            </div>
            <span className="font-num text-[11px] font-bold" style={{ color: accentText }}>
              {fmtMoney(monthlyPrice, lang)} / {lang === 'ar' ? 'شهر' : 'mo'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={isExpired || isUrgent ? 'btn-coral cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold' : 'btn-surface cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold'}
            style={!(isExpired || isUrgent) ? { color: accentText } : undefined}
          >
            <CreditCard weight="duotone" size={14} className="inline me-1" />
            {isExpired
              ? lang === 'ar'
                ? 'تجديد الاشتراك الآن'
                : 'Renew Now'
              : lang === 'ar'
                ? 'تفاصيل الاشتراك والتجديد'
                : 'Subscription & Renew'}
          </button>
        </div>
      </div>

      {/* Hard Gate Overlay if Subscription / Trial Actually Expired */}
      {isExpired && !modalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
          <div className="bento-card w-full max-w-lg space-y-4 p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
              <WarningCircle weight="duotone" size={34} />
            </div>
            <h2 className="font-display text-xl font-bold">
              {lang === 'ar' ? 'انتهت الفترة التجريبية / الاشتراك الشهري' : 'Trial / Monthly Subscription Expired'}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar'
                ? `انتهت مدة صلاحية حساب المعمل بتاريخ ${fmtDate(subscription.endsAtUtc)}. جدّد الاشتراك الشهري بقيمة ${fmtMoney(monthlyPrice, lang)} شهرياً لاستعادة كامل العمل والبيانات فوراً.`
                : `Your laboratory plan ended on ${fmtDate(subscription.endsAtUtc)}. Renew your monthly plan (${fmtMoney(monthlyPrice, lang)}/mo) to resume full operations immediately.`}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-5 py-2.5 text-xs font-bold"
              >
                <CreditCard weight="duotone" size={16} />
                {lang === 'ar' ? 'إرسال إيصال التجديد (2,000 ج.م / شهر)' : 'Submit Renewal Payment'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold"
              >
                <SignOut size={15} />
                {lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Subscription & Renewal Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl space-y-4 p-5 sm:p-6 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h3 className="font-display flex items-center gap-2 text-lg font-bold">
                  <Crown weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
                  {lang === 'ar' ? 'اشتراك Dent ERP الشهري' : 'Dent ERP Monthly Subscription'}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'يظهر هذا القسم لصاحب المعمل والمسئول فقط (مخفي تماماً عن الفنيين والموظفين).'
                    : 'Visible strictly to the Lab Owner & Manager/Supervisor (hidden from technicians).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X weight="bold" size={15} />
              </button>
            </div>

            {toast && (
              <div
                className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
              >
                <CheckCircle weight="fill" size={15} className="inline me-1.5" />
                {toast}
              </div>
            )}

            {/* Big Live Countdown Tiles */}
            <div className="bento-hero p-4 text-center space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/80">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <CalendarCheck size={14} className="text-[#8FC3C6]" />
                  {lang === 'ar' ? `بداية المدة: ${fmtDate(subscription.startedAtUtc)}` : `Started: ${fmtDate(subscription.startedAtUtc)}`}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <ClockCountdown size={14} className="text-[#FF8A65]" />
                  {lang === 'ar' ? `تنتهي في: ${fmtDate(subscription.endsAtUtc)}` : `Ends: ${fmtDate(subscription.endsAtUtc)}`}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2" dir="ltr">
                {[
                  { v: countdown.days, ar: 'يوم', en: 'Days' },
                  { v: pad2(countdown.hours), ar: 'ساعة', en: 'Hours' },
                  { v: pad2(countdown.minutes), ar: 'دقيقة', en: 'Mins' },
                  { v: pad2(countdown.seconds), ar: 'ثانية', en: 'Secs' },
                ].map((unit) => (
                  <div key={unit.en} className="rounded-2xl bg-white/10 py-3 backdrop-blur-sm">
                    <p className="font-mono-code text-2xl font-bold text-white">{unit.v}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-[#9FD0D3]">
                      {lang === 'ar' ? unit.ar : unit.en}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/25 px-3.5 py-2 text-xs">
                <span className="text-white/80">
                  {subscription.isTrial
                    ? lang === 'ar'
                      ? 'الباقة الحالية: شهر تجريبي مجاني (30 يوم)'
                      : 'Current Plan: 30-Day Free Trial'
                    : lang === 'ar'
                      ? 'الباقة الحالية: Dent ERP Monthly'
                      : 'Current Plan: Dent ERP Monthly'}
                </span>
                <span className="font-num font-bold text-[#9FD0D3]">
                  {fmtMoney(monthlyPrice, lang)} / {lang === 'ar' ? 'شهرياً' : 'month'}
                </span>
              </div>
            </div>

            {subscription.lastRenewalReference && (
              <div
                className="rounded-xl border px-3.5 py-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <span style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'آخر مرجع تجديد مسجّل: ' : 'Latest renewal reference: '}
                </span>
                <strong className="font-mono-code">{subscription.lastRenewalReference}</strong>
              </div>
            )}

            {/* Renewal Request Form */}
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <p className="text-xs font-bold">
                {lang === 'ar'
                  ? `تجديد الاشتراك الشهري (${fmtMoney(monthlyPrice, lang)} لكل شهر)`
                  : `Renew Monthly Subscription (${fmtMoney(monthlyPrice, lang)} / month)`}
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    {lang === 'ar' ? 'مدة التجديد' : 'Renewal Duration'}
                  </label>
                  <select
                    value={months}
                    onChange={(e) => setMonths(Number(e.target.value))}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-bold outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value={1}>{lang === 'ar' ? `شهر واحد — ${fmtMoney(monthlyPrice, lang)}` : `1 Month — ${fmtMoney(monthlyPrice, lang)}`}</option>
                    <option value={3}>{lang === 'ar' ? `3 شهور — ${fmtMoney(monthlyPrice * 3, lang)}` : `3 Months — ${fmtMoney(monthlyPrice * 3, lang)}`}</option>
                    <option value={6}>{lang === 'ar' ? `6 شهور — ${fmtMoney(monthlyPrice * 6, lang)}` : `6 Months — ${fmtMoney(monthlyPrice * 6, lang)}`}</option>
                    <option value={12}>{lang === 'ar' ? `سنة كاملة (12 شهر) — ${fmtMoney(monthlyPrice * 12, lang)}` : `12 Months — ${fmtMoney(monthlyPrice * 12, lang)}`}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold">
                    {lang === 'ar' ? 'طريقة التحويل' : 'Payment Method'}
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="InstaPay">InstaPay (إنستاباي)</option>
                    <option value="Vodafone Cash">Vodafone Cash (فودافون كاش)</option>
                    <option value="Bank Transfer">تحويل بنكي (Bank Transfer)</option>
                  </select>
                </div>
              </div>

              <input
                value={transferRef}
                onChange={(e) => setTransferRef(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'رقم عملية التحويل / اسم المحوّل (مثال: IPN-992014)...'
                    : 'Transfer reference # or sender name...'
                }
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]"
                style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
              />

              <button
                type="button"
                disabled={renewalMutation.isPending}
                onClick={() => renewalMutation.mutate()}
                className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
              >
                <PaperPlaneTilt weight="bold" size={15} />
                {lang === 'ar'
                  ? `إرسال طلب تجديد (${months} شهر · ${fmtMoney(monthlyPrice * months, lang)})`
                  : `Submit Renewal (${months} mo · ${fmtMoney(monthlyPrice * months, lang)})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
