import {
  Bank,
  BellRinging,
  CalendarCheck,
  CheckCircle,
  ClockCountdown,
  Copy,
  CreditCard,
  Crown,
  Headset,
  HourglassHigh,
  LockSimple,
  PaperPlaneTilt,
  SignOut,
  Sparkle,
  Tag,
  UploadSimple,
  Wallet,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  authedJson,
  type PaymentReceiptItem,
  type PlatformPaymentConfig,
  type PromoValidationResult,
  type SubscriptionPlan,
  type TenantSubscription,
} from '../api/client'
import { fmtDate, fmtPrice } from '../api/enums'
import { FlashSaleCountdown } from './FlashSaleCountdown'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
  totalMs: number
}

// Fallback only; the server's catalog (availablePlans) is the source of truth.
const DEFAULT_PLANS: SubscriptionPlan[] = [
  { code: 'QUARTERLY', nameAr: 'باقة 3 شهور', nameEn: '3-Month Plan', durationDays: 120, months: 4, priceEgp: 4700, savingsEgp: 1550, basePriceEgp: 6250, discountPercent: 25, paidMonths: 3, freeMonths: 1, badgeAr: 'خصم 25% + شهر مجاناً', badgeEn: '25% off + 1 month free' },
  { code: 'SEMIANNUAL', nameAr: 'باقة 6 شهور', nameEn: '6-Month Plan', durationDays: 240, months: 8, priceEgp: 9000, savingsEgp: 3000, basePriceEgp: 12000, discountPercent: 25, paidMonths: 6, freeMonths: 2, badgeAr: 'خصم 25% + شهرين مجاناً', badgeEn: '25% off + 2 months free' },
  { code: 'ANNUAL', nameAr: 'الباقة السنوية', nameEn: 'Annual Plan', durationDays: 455, months: 15, priceEgp: 18750, savingsEgp: 6250, basePriceEgp: 25000, discountPercent: 25, paidMonths: 12, freeMonths: 3, badgeAr: 'الأكثر توفيراً · خصم 25% + 3 شهور مجاناً', badgeEn: 'Best value · 25% off + 3 months free' },
]

function planLengthLabel(p: SubscriptionPlan, lang: 'ar' | 'en') {
  const paid = p.paidMonths ?? p.months
  const free = p.freeMonths ?? 0
  if (free === 0) return lang === 'ar' ? `${p.months} شهر` : `${p.months} mo`
  return lang === 'ar' ? `${paid} شهور + ${free} مجاناً = ${p.months} شهر` : `${paid} mo + ${free} free = ${p.months} mo`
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
  return role === 'LabOwner' || role === 'LabManager'
}

interface SubscriptionCountdownBannerProps {
  lang: Lang
  subscription: TenantSubscription
}

export function SubscriptionCountdownBanner({ lang, subscription }: SubscriptionCountdownBannerProps) {
  const { user, refreshMe, logout, forceAutoExpireLogout } = useAuth()
  const queryClient = useQueryClient()
  const [countdown, setCountdown] = useState<CountdownParts>(() => computeCountdown(subscription.endsAtUtc))
  const [modalOpen, setModalOpen] = useState(false)
  const [modalTab, setModalTab] = useState<'packages' | 'grace'>('packages')
  const [dailyPopupOpen, setDailyPopupOpen] = useState(false)
  const [copiedChannel, setCopiedChannel] = useState<string | null>(null)

  // Package checkout & transfer receipt state
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(
    subscription.planCode && subscription.planCode !== 'TRIAL' && subscription.planCode !== 'MONTHLY' ? subscription.planCode : 'SEMIANNUAL',
  )
  const [paymentMethod, setPaymentMethod] = useState('InstaPay')
  const [transferRef, setTransferRef] = useState('')
  const [promoInput, setPromoInput] = useState('')
  const [appliedPromo, setAppliedPromo] = useState<PromoValidationResult | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptNotes, setReceiptNotes] = useState('')

  // Support grace period request state (1..7 days max, once per cycle)
  const [graceDays, setGraceDays] = useState(3)
  const [graceReason, setGraceReason] = useState('')

  const [toast, setToast] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const channelsQuery = useQuery({
    queryKey: ['lab-payment-channels'],
    queryFn: () => authedJson<PlatformPaymentConfig>('/api/v1/lab/subscription/payment-channels'),
    enabled: modalOpen || subscription.isExpired,
  })

  const copyChannel = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value)
    setCopiedChannel(key)
    setTimeout(() => setCopiedChannel(null), 1800)
  }

  // Remember whether subscription was active when mounted so hitting 00:00:00 triggers instant auto-logout!
  const wasActiveOnMountRef = useRef(!subscription.isExpired && computeCountdown(subscription.endsAtUtc).totalMs > 0)
  const autoLogoutTriggeredRef = useRef(false)

  useEffect(() => {
    const initial = computeCountdown(subscription.endsAtUtc)
    setCountdown(initial)
    if (!subscription.isExpired && initial.totalMs > 0) {
      wasActiveOnMountRef.current = true
      autoLogoutTriggeredRef.current = false
    }

    const timer = window.setInterval(() => {
      const next = computeCountdown(subscription.endsAtUtc)
      setCountdown(next)
      if (wasActiveOnMountRef.current && next.totalMs <= 0 && !autoLogoutTriggeredRef.current) {
        autoLogoutTriggeredRef.current = true
        void forceAutoExpireLogout(
          lang === 'ar'
            ? 'انتهى وقت الفترة التجريبية / الاشتراك وتم تسجيل الخروج تلقائياً! يرجى تسجيل الدخول وسداد الاشتراك للمتابعة.'
            : 'Your trial or subscription expired and you were signed out automatically. Sign in to renew.',
        )
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [subscription.endsAtUtc, subscription.isExpired, forceAutoExpireLogout, lang])

  // Daily 7-day Warning Pop-Up (strictly once per calendar day during the last 7 days or grace period!)
  useEffect(() => {
    if (subscription.isExpired) return
    const daysLeft = subscription.daysRemaining
    if (!subscription.showExpiryWarning && daysLeft > 7 && !subscription.isInGracePeriod) return

    const todayKey = new Date().toISOString().slice(0, 10)
    const storageKey = `denttag_sub_daily_popup_${user?.tenantId ?? 'lab'}_${todayKey}`
    if (!localStorage.getItem(storageKey)) {
      setDailyPopupOpen(true)
    }
  }, [subscription.isExpired, subscription.daysRemaining, subscription.showExpiryWarning, subscription.isInGracePeriod, user?.tenantId])

  const dismissDailyPopupForToday = () => {
    const todayKey = new Date().toISOString().slice(0, 10)
    const storageKey = `denttag_sub_daily_popup_${user?.tenantId ?? 'lab'}_${todayKey}`
    localStorage.setItem(storageKey, '1')
    setDailyPopupOpen(false)
  }

  const showToast = (msg: string) => {
    setErrorMsg(null)
    setToast(msg)
    setTimeout(() => setToast(null), 5000)
  }

  const plans = subscription.availablePlans && subscription.availablePlans.length > 0 ? subscription.availablePlans : DEFAULT_PLANS
  const selectedPlan = plans.find((p) => p.code === selectedPlanCode) ?? plans[0]
  const offerEndsAtUtc = plans.find((p) => p.offerEndsAtUtc)?.offerEndsAtUtc ?? null
  const maxDiscountPercent = Math.max(0, ...plans.map((p) => p.discountPercent ?? 0))
  // Trial labs have no plan price yet: advertise the cheapest package instead of a stale figure.
  const cheapestPlanPrice = Math.min(...plans.map((p) => p.priceEgp))
  const fromLabel = lang === 'ar' ? 'من' : 'from'
  const bannerPriceLabel =
    subscription.currentPlanPriceEgp > 0 ? fmtPrice(subscription.currentPlanPriceEgp, lang) : `${fromLabel} ${fmtPrice(cheapestPlanPrice, lang)}`

  const validatePromoMutation = useMutation({
    mutationFn: () =>
      authedJson<PromoValidationResult>(
        `/api/v1/lab/subscription/validate-promo?code=${encodeURIComponent(promoInput.trim())}&planCode=${selectedPlan.code}`,
      ),
    onSuccess: (res) => {
      if (res.isValid) {
        setAppliedPromo(res)
        setErrorMsg(null)
        showToast(
          lang === 'ar'
            ? `تم تطبيق كود "${res.code}" بنجاح — وفّرت ${fmtPrice(res.discountAmountEgp, lang)}!`
            : `Promo "${res.code}" applied — saved ${fmtPrice(res.discountAmountEgp, lang)}!`,
        )
      } else {
        setAppliedPromo(null)
        setErrorMsg(res.errorAr || (lang === 'ar' ? 'كود الخصم غير صالح.' : 'Invalid promo code.'))
      }
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Promo check failed'),
  })

  const submitReceiptMutation = useMutation({
    mutationFn: () => {
      if (!receiptFile) {
        throw new Error(
          lang === 'ar'
            ? 'يرجى إرفاق صورة إيصال التحويل (PNG / JPG / PDF) قبل الإرسال.'
            : 'Please attach the transfer receipt image/PDF before submitting.',
        )
      }
      const fd = new FormData()
      fd.append('planCode', selectedPlan.code)
      fd.append('paymentMethod', paymentMethod)
      fd.append('transferReference', transferRef.trim())
      if (appliedPromo?.isValid && appliedPromo.code) fd.append('promoCode', appliedPromo.code)
      if (receiptNotes.trim()) fd.append('notes', receiptNotes.trim())
      fd.append('receiptFile', receiptFile)
      return authedJson<PaymentReceiptItem>('/api/v1/lab/subscription/submit-receipt', {
        method: 'POST',
        body: fd,
      })
    },
    onSuccess: async () => {
      setTransferRef('')
      setReceiptFile(null)
      setReceiptNotes('')
      setAppliedPromo(null)
      setPromoInput('')
      await queryClient.invalidateQueries({ queryKey: ['lab-my-receipts'] })
      showToast(
        lang === 'ar'
          ? 'تم رفع إيصال التحويل بنجاح! يتم مراجعة وتأكيد الدفع وتفعيل الباقة خلال 5 إلى 10 دقائق بحد أقصى (يمكنك المتابعة من تبويب الاشتراكات وسجل المدفوعات).'
          : 'Transfer receipt submitted! Payment verification & activation takes 5 to 10 minutes max.',
      )
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Receipt submission failed'),
  })

  const effectiveFinalPrice =
    appliedPromo?.isValid && appliedPromo.originalPriceEgp === selectedPlan.priceEgp
      ? appliedPromo.finalPriceEgp
      : selectedPlan.priceEgp

  const graceRequestMutation = useMutation({
    mutationFn: () =>
      authedJson<TenantSubscription>('/api/v1/lab/subscription/grace-request', {
        method: 'POST',
        body: JSON.stringify({
          requestedDays: graceDays,
          reason: graceReason.trim(),
        }),
      }),
    onSuccess: async () => {
      setGraceReason('')
      await refreshMe()
      showToast(
        lang === 'ar'
          ? `تم إرسال طلب مهلة (${graceDays} أيام) للدعم الفني بنجاح — فور الموافقة سيعود النظام للعمل بكامل كفاءته.`
          : `Support grace request (${graceDays} days) submitted successfully.`,
      )
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Grace request failed'),
  })

  const isExpired = subscription.isExpired || countdown.totalMs <= 0
  const isInLast7Days = !isExpired && (subscription.showExpiryWarning || countdown.days <= 7 || subscription.isInGracePeriod)
  const totalPeriodMs = Math.max(
    1,
    new Date(subscription.endsAtUtc).getTime() - new Date(subscription.startedAtUtc).getTime(),
  )
  const progressLeftPct = isExpired ? 0 : Math.min(100, Math.max(2, Math.round((countdown.totalMs / totalPeriodMs) * 100)))

  const accentBg = isExpired || isInLast7Days ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)'
  const accentBorder = isExpired || isInLast7Days ? 'var(--accent-coral)' : 'var(--brand-teal)'
  const accentText = isExpired || isInLast7Days ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)'

  const activePlanLabel = subscription.isInGracePeriod
    ? lang === 'ar'
      ? `مهلة دعم فني (${subscription.graceDaysGranted} أيام)`
      : `Support Grace (${subscription.graceDaysGranted}d)`
    : lang === 'ar'
      ? subscription.planName
      : subscription.planNameEn

  const renderPackagesAndGracePanel = () => (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <CheckCircle weight="fill" size={15} className="inline me-1.5" />
          {toast}
        </div>
      )}

      {errorMsg && (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}
        >
          <WarningCircle weight="fill" size={15} className="inline me-1.5" />
          {errorMsg}
        </div>
      )}

      {/* Sub Tabs (Receipts & Payment History moved to LabOwner-only Sidebar Tab!) */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['packages', CreditCard, lang === 'ar' ? 'الباقات والدفع ورفع الإيصال' : 'Packages & Transfer'],
            ['grace', Headset, lang === 'ar' ? 'طلب مهلة من الدعم (1–7 أيام)' : 'Support Grace (1–7d)'],
          ] as const
        ).map(([k, Icon, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setModalTab(k)
              setErrorMsg(null)
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition"
            style={{
              background: modalTab === k ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
              color: modalTab === k ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Icon weight="duotone" size={15} />
            {lbl}
          </button>
        ))}
      </div>

      {/* TAB 1: 3 Subscription Packages (3-Mo 4,700 / 6-Mo 9,000 / Annual 18,750) */}
      {modalTab === 'packages' && (
        <div className="space-y-4">
          {offerEndsAtUtc && <FlashSaleCountdown endsAtUtc={offerEndsAtUtc} discountPercent={maxDiscountPercent} lang={lang} />}
          {!isExpired && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-[11px] font-semibold"
              style={{ backgroundColor: 'var(--semantic-success-bg)', borderColor: 'var(--semantic-success)', color: 'var(--semantic-success)' }}
            >
              <Sparkle weight="fill" size={14} className="inline me-1" />
              {lang === 'ar'
                ? `دفع مبكر ذكي: عند الدفع الآن، ستبدأ مدة الباقة الجديدة تلقائياً بعد انتهاء المدة الحالية (${fmtDate(subscription.endsAtUtc)}) دون خسارة أي يوم ودون أن يقفل النظام!`
                : `Smart Early Renewal: paying now stacks the new package starting ${fmtDate(subscription.endsAtUtc)} with zero downtime or lost days!`}
            </div>
          )}

          {/* 3 Package Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {plans.map((p) => {
              const active = p.code === selectedPlan.code
              const isBest = p.code === 'ANNUAL'
              return (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => {
                    setSelectedPlanCode(p.code)
                    setAppliedPromo(null)
                  }}
                  className="relative flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-start transition-all duration-150 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                    borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                    boxShadow: active ? '0 0 0 2px rgba(118,171,174,0.35)' : undefined,
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-sm font-bold">{lang === 'ar' ? p.nameAr : p.nameEn}</span>
                      <span className="flex gap-1">
                        {(p.discountPercent ?? 0) > 0 && (
                          <span dir="ltr" className="font-num rounded-full px-2 py-0.5 text-[10px] font-black text-white" style={{ backgroundColor: 'var(--semantic-success)' }}>
                            -{p.discountPercent}%
                          </span>
                        )}
                        {isBest && (
                          <span className="rounded-full px-2 py-0.5 text-[9px] font-bold text-white" style={{ backgroundColor: 'var(--accent-coral)' }}>
                            {lang === 'ar' ? 'الأوفر' : 'Best'}
                          </span>
                        )}
                      </span>
                    </div>
                    {(p.basePriceEgp ?? 0) > p.priceEgp && (
                      <p className="font-num mt-2 text-xs line-through" style={{ color: 'var(--ink-muted)' }}>
                        {fmtPrice(p.basePriceEgp ?? 0, lang)}
                      </p>
                    )}
                    <p className="font-num text-xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {fmtPrice(p.priceEgp, lang)}
                    </p>
                    {p.savingsEgp > 0 && (
                      <p className="font-num mt-0.5 text-[11px] font-bold" style={{ color: 'var(--semantic-success)' }}>
                        {lang === 'ar' ? `وفّر ${fmtPrice(p.savingsEgp, lang)}` : `Save ${fmtPrice(p.savingsEgp, lang)}`}
                      </p>
                    )}
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {planLengthLabel(p, lang)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t text-[10px] font-bold" style={{ borderColor: 'var(--border-hairline)', color: p.savingsEgp > 0 ? 'var(--semantic-success)' : 'var(--ink-muted)' }}>
                    {lang === 'ar' ? p.badgeAr : p.badgeEn}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Promo Code Strip */}
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <Tag weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
            <input
              dir="ltr"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
              placeholder={lang === 'ar' ? 'لديك كود خصم؟ مثال: WELCOME500' : 'Promo code? e.g. WELCOME500'}
              className="min-w-[140px] flex-1 rounded-xl border px-3 py-1.5 text-xs font-mono-code outline-none focus:border-[var(--brand-teal)]"
              style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
            />
            <button
              type="button"
              disabled={!promoInput.trim() || validatePromoMutation.isPending}
              onClick={() => validatePromoMutation.mutate()}
              className="btn-surface cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              {lang === 'ar' ? 'تطبيق الكود' : 'Apply Code'}
            </button>
            {appliedPromo?.isValid && (
              <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                {lang === 'ar'
                  ? `خصم ${fmtPrice(appliedPromo.discountAmountEgp, lang)} → الصافي ${fmtPrice(appliedPromo.finalPriceEgp, lang)}`
                  : `-${fmtPrice(appliedPromo.discountAmountEgp, lang)} → ${fmtPrice(appliedPromo.finalPriceEgp, lang)}`}
              </span>
            )}
          </div>

          {/* Official Company Payment Channels (InstaPay / Vodafone Cash / Bank) */}
          {channelsQuery.data && (
            <div className="rounded-2xl border p-3.5 space-y-2.5" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}>
              <p className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--brand-teal-ink)' }}>
                <Wallet weight="duotone" size={16} />
                {lang === 'ar'
                  ? `حوّل قيمة الباقة إلى حسابات ${channelsQuery.data.companyNameAr} ثم ارفع صورة الإيصال:`
                  : `Transfer to ${channelsQuery.data.companyNameAr} then upload your receipt:`}
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                {[
                  { key: 'ip', icon: Wallet, title: 'InstaPay (إنستاباي)', value: channelsQuery.data.instaPayHandle, sub: channelsQuery.data.instaPayAccountName },
                  { key: 'vf', icon: CreditCard, title: 'فودافون كاش / محفظة', value: channelsQuery.data.vodafoneCashNumber, sub: `واتساب: ${channelsQuery.data.supportWhatsApp}` },
                  { key: 'bk', icon: Bank, title: channelsQuery.data.bankName, value: channelsQuery.data.bankAccountNumber, sub: channelsQuery.data.bankIban },
                ].map((c) => (
                  <div key={c.key} className="rounded-xl border p-2.5 space-y-1" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[10px]" style={{ color: 'var(--ink-muted)' }}>{c.title}</span>
                      <button
                        type="button"
                        onClick={() => copyChannel(c.key, c.value)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold"
                      >
                        <Copy size={11} />
                        {copiedChannel === c.key ? (lang === 'ar' ? 'نُسخ' : 'Copied') : lang === 'ar' ? 'نسخ' : 'Copy'}
                      </button>
                    </div>
                    <p dir="ltr" className="font-mono-code text-xs font-bold select-all" style={{ color: 'var(--brand-teal-ink)' }}>{c.value}</p>
                    <p className="truncate text-[9px]" style={{ color: 'var(--ink-muted)' }}>{c.sub}</p>
                  </div>
                ))}
              </div>
              <p className="text-[11px] font-bold" style={{ color: 'var(--semantic-success)' }}>
                ⏱ {channelsQuery.data.confirmationSlaAr}
              </p>
            </div>
          )}

          {/* Authentic Transfer Receipt Upload Controls (NO Fake Instant Pay!) */}
          <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'وسيلة التحويل التي استخدمتها' : 'Transfer Method Used'}</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs font-semibold outline-none"
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="InstaPay">InstaPay (إنستاباي)</option>
                  <option value="Vodafone Cash">Vodafone Cash (فودافون كاش / محفظة)</option>
                  <option value="Bank Transfer">تحويل بنكي (Bank Transfer)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">
                  {lang === 'ar' ? 'رقم التحويل / المرجع *' : 'Transfer Reference # *'}
                </label>
                <input
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: IPN-884210 أو آخر 6 أرقام' : 'e.g. IPN-884210'}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]"
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs font-bold transition hover:border-[var(--brand-teal)]"
                style={{
                  backgroundColor: receiptFile ? 'var(--semantic-success-bg)' : 'var(--bg-surface-solid)',
                  borderColor: receiptFile ? 'var(--semantic-success)' : 'var(--accent-coral)',
                  color: receiptFile ? 'var(--semantic-success)' : 'var(--ink-primary)',
                }}
              >
                <UploadSimple weight="duotone" size={16} />
                <span className="truncate">
                  {receiptFile
                    ? `✓ ${receiptFile.name}`
                    : lang === 'ar'
                      ? 'إرفاق صورة إيصال التحويل * (PNG / JPG / PDF)'
                      : 'Attach Transfer Receipt * (PNG/JPG/PDF)'}
                </span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <input
                value={receiptNotes}
                onChange={(e) => setReceiptNotes(e.target.value)}
                placeholder={lang === 'ar' ? 'ملاحظة لقسم التحصيل (اختياري)...' : 'Note for billing (optional)...'}
                className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]"
                style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
              />
            </div>

            <button
              type="button"
              disabled={!transferRef.trim() || !receiptFile || submitReceiptMutation.isPending}
              onClick={() => submitReceiptMutation.mutate()}
              className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-xs font-bold disabled:opacity-50"
            >
              <UploadSimple weight="bold" size={16} />
              {submitReceiptMutation.isPending
                ? lang === 'ar' ? 'جاري رفع الإيصال للمراجعة...' : 'Uploading receipt...'
                : lang === 'ar'
                  ? `رفع الإيصال للمراجعة وتأكيد الدفع (${fmtPrice(effectiveFinalPrice, lang)}) — التفعيل خلال 5 إلى 10 دقائق`
                  : `Upload Receipt & Confirm Payment (${fmtPrice(effectiveFinalPrice, lang)}) — 5–10 min SLA`}
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: One-Time Support Grace Period Request (1–7 Days Max) */}
      {modalTab === 'grace' && (
        <div className="space-y-3">
          {subscription.latestGraceRequest && (
            <div
              className="rounded-2xl border p-3.5 text-xs space-y-1"
              style={{
                backgroundColor:
                  subscription.latestGraceRequest.status === 'Approved'
                    ? 'var(--semantic-success-bg)'
                    : subscription.latestGraceRequest.status === 'Pending'
                      ? 'var(--semantic-warning-bg)'
                      : 'var(--bg-coral-tint)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <p className="font-bold">
                {lang === 'ar'
                  ? `حالة آخر طلب مهلة: ${
                      subscription.latestGraceRequest.status === 'Pending'
                        ? 'قيد المراجعة لدى الدعم الفني'
                        : subscription.latestGraceRequest.status === 'Approved'
                          ? `تمت الموافقة (${subscription.latestGraceRequest.approvedDays} أيام)`
                          : 'مرفوض'
                    }`
                  : `Latest Grace Request: ${subscription.latestGraceRequest.status}`}
              </p>
              <p className="text-[11px] opacity-85">
                {lang === 'ar'
                  ? `الأيام المطلوبة: ${subscription.latestGraceRequest.requestedDays} أيام — السبب: ${subscription.latestGraceRequest.reason}`
                  : `Requested: ${subscription.latestGraceRequest.requestedDays} days — ${subscription.latestGraceRequest.reason}`}
              </p>
              {subscription.latestGraceRequest.adminNotes && (
                <p className="text-[11px] font-semibold">
                  {lang === 'ar' ? `رد الدعم الفني: ${subscription.latestGraceRequest.adminNotes}` : `Support Note: ${subscription.latestGraceRequest.adminNotes}`}
                </p>
              )}
            </div>
          )}

          {subscription.graceUsedInCurrentCycle ? (
            <div
              className="rounded-2xl border p-4 text-center space-y-2"
              style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)' }}
            >
              <LockSimple weight="duotone" size={28} className="mx-auto" style={{ color: 'var(--accent-coral)' }} />
              <p className="text-xs font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                {lang === 'ar'
                  ? 'تم استهلاك المهلة الاستثنائية بالفعل (مرة واحدة فقط)'
                  : 'One-Time Grace Period Already Consumed'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'ar'
                  ? 'لا يمكن تقديم أي طلب مهلة إضافية — يرجى اختيار باقة وسداد الاشتراك لإعادة تشغيل المعمل فوراً.'
                  : 'No additional grace period is allowed for this cycle. Please pay a subscription package to continue.'}
              </p>
            </div>
          ) : !subscription.canRequestGracePeriod ? (
            <div className="rounded-2xl border p-4 text-center text-xs space-y-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <p className="font-bold">
                {lang === 'ar'
                  ? 'طلب المهلة قيد المراجعة لدى الدعم الفني حالياً.'
                  : 'Your grace period request is currently pending support review.'}
              </p>
              <button
                type="button"
                onClick={() => void refreshMe()}
                className="btn-surface cursor-pointer rounded-xl px-4 py-1.5 text-xs font-bold"
              >
                {lang === 'ar' ? 'تحديث حالة الطلب' : 'Refresh Request Status'}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'ar'
                  ? 'يمكنك تقديم طلب واحد فقط للدعم الفني لمنحك مهلة إضافية من 1 إلى 7 أيام بحد أقصى لسداد الاشتراك. بعد قبول الطلب يعود السيستم للعمل بكامل كفاءته، وعند انتهاء المهلة يُغلق تلقائياً ولا تتوفر أي مهلة أخرى.'
                  : 'Submit a one-time support request for 1 to 7 grace days. Once approved, full access resumes until the grace days end, after which payment is strictly mandatory.'}
              </p>

              <div>
                <label className="mb-1.5 block text-xs font-bold">
                  {lang === 'ar' ? `عدد أيام المهلة المطلوبة (بحد أقصى 7 أيام): ${graceDays} أيام` : `Requested Grace Days (Max 7): ${graceDays} days`}
                </label>
                <div className="grid grid-cols-7 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setGraceDays(d)}
                      className="font-num cursor-pointer rounded-xl border py-2 text-xs font-bold transition"
                      style={{
                        backgroundColor: graceDays === d ? 'var(--brand-teal-solid)' : 'var(--bg-surface-solid)',
                        borderColor: graceDays === d ? 'var(--brand-teal-solid)' : 'var(--border-hairline)',
                        color: graceDays === d ? '#FFFFFF' : 'var(--ink-primary)',
                      }}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold">
                  {lang === 'ar' ? 'سبب طلب المهلة للدعم الفني *' : 'Reason for Support Team *'}
                </label>
                <textarea
                  rows={2}
                  value={graceReason}
                  onChange={(e) => setGraceReason(e.target.value)}
                  placeholder={lang === 'ar' ? 'مثال: بانتظار تحصيل شيكات العيادات وسأقوم بالتحويل خلال 3 أيام...' : 'Briefly explain when you plan to settle the payment...'}
                  className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]"
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                />
              </div>

              <button
                type="button"
                disabled={!graceReason.trim() || graceRequestMutation.isPending}
                onClick={() => graceRequestMutation.mutate()}
                className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
              >
                <PaperPlaneTilt weight="bold" size={15} />
                {lang === 'ar' ? `إرسال طلب مهلة (${graceDays} أيام) للدعم الفني` : `Submit ${graceDays}-Day Grace Request`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <>
      {/* Live Countdown Strip — Visible ONLY to LabOwner & LabManager */}
      <div
        className="bento-card flex flex-col gap-2.5 px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5"
        style={{ backgroundColor: accentBg, borderColor: accentBorder }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:justify-start">
          {/* Active Package Badge */}
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-white"
            style={{ backgroundColor: isExpired || isInLast7Days ? 'var(--accent-coral)' : 'var(--brand-teal-solid)' }}
          >
            {isExpired ? (
              <WarningCircle weight="fill" size={14} />
            ) : subscription.isInGracePeriod ? (
              <Headset weight="fill" size={14} />
            ) : subscription.isTrial ? (
              <HourglassHigh weight="fill" size={14} />
            ) : (
              <Crown weight="fill" size={14} />
            )}
            {activePlanLabel}
          </span>

          {/* Last-7-Days Notification Bell Pill */}
          {isInLast7Days && (
            <button
              type="button"
              onClick={() => setDailyPopupOpen(true)}
              className="inline-flex animate-pulse cursor-pointer items-center gap-1 rounded-full bg-[#FF5722]/15 px-2.5 py-1 text-[11px] font-bold"
              style={{ color: 'var(--accent-coral-ink)' }}
            >
              <BellRinging weight="fill" size={14} />
              {lang === 'ar' ? `تنبيه: متبقي ${countdown.days} يوم قبل الإيقاف!` : `Alert: ${countdown.days}d left!`}
            </button>
          )}

          {/* Live Ticking Clock */}
          <div className="flex items-center gap-1.5">
            <ClockCountdown weight="duotone" size={16} style={{ color: accentText }} className="hidden sm:inline" />
            <bdi
              dir="ltr"
              className="font-mono-code inline-flex items-center gap-1 rounded-xl bg-white/90 px-2.5 py-1 text-[11px] sm:text-xs font-bold text-[#303841] shadow-xs"
            >
              <span>{countdown.days}{lang === 'ar' ? ' يوم' : 'd'}</span>
              <span className="opacity-45">:</span>
              <span>{pad2(countdown.hours)}{lang === 'ar' ? ' س' : 'h'}</span>
              <span className="opacity-45">:</span>
              <span>{pad2(countdown.minutes)}{lang === 'ar' ? ' د' : 'm'}</span>
              <span className="opacity-45">:</span>
              <span style={{ color: isInLast7Days || isExpired ? '#FF5722' : '#3A7578' }}>
                {pad2(countdown.seconds)}{lang === 'ar' ? ' ث' : 's'}
              </span>
            </bdi>
          </div>

          {subscription.queuedPlanStartsAtUtc && !isExpired && (
            <span className="hidden rounded-full px-2.5 py-0.5 text-[10px] font-bold xl:inline-flex" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
              {lang === 'ar'
                ? `تم التجديد المسبق · يبدأ في ${fmtDate(subscription.queuedPlanStartsAtUtc)}`
                : `Pre-paid · starts ${fmtDate(subscription.queuedPlanStartsAtUtc)}`}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <div className="flex items-center gap-2">
            <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-black/10 md:block">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${progressLeftPct}%`, backgroundColor: isExpired || isInLast7Days ? '#FF5722' : '#3A7578' }}
              />
            </div>
            <span className="font-num text-[11px] font-bold" style={{ color: accentText }}>
              {bannerPriceLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setModalTab('packages')
              setModalOpen(true)
            }}
            className={`${isExpired || isInLast7Days ? 'btn-coral' : 'btn-surface'} inline-flex flex-1 sm:flex-none justify-center items-center cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold`}
            style={!(isExpired || isInLast7Days) ? { color: accentText } : undefined}
          >
            <CreditCard weight="duotone" size={14} className="inline me-1" />
            {lang === 'ar' ? 'الباقات وتجديد الاشتراك' : 'Plans & Renew'}
          </button>
        </div>
      </div>

      {/* Automatic Daily Warning Pop-Up in Last 7 Days (Requirement #1) */}
      {dailyPopupOpen && !isExpired && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="bento-card w-full max-w-md space-y-4 p-5 sm:p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
              <BellRinging weight="duotone" size={32} className="animate-bounce" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                {lang === 'ar'
                  ? `تنبيه يومي: متبقي ${countdown.days} يوم على إغلاق النظام!`
                  : `Daily Reminder: ${countdown.days} day(s) until auto-lock!`}
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                {lang === 'ar'
                  ? `ستنتهي ${activePlanLabel} بتاريخ ${fmtDate(subscription.endsAtUtc)} وسيقوم النظام بتسجيل الخروج والإغلاق تلقائياً إذا لم يتم التجديد.`
                  : `Your ${activePlanLabel} ends on ${fmtDate(subscription.endsAtUtc)} and the system will auto-logout and lock if not renewed.`}
              </p>
              <p className="rounded-xl px-3 py-2 text-[11px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                {lang === 'ar'
                  ? 'يمكنك الدفع الآن مبكراً — ستُضاف الباقة الجديدة بعد انتهاء مدتك الحالية مباشرة بدون خسارة يوم واحد وبدون توقف السيستم!'
                  : 'Pay early now — your new package automatically stacks right after your current expiry with zero downtime!'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  dismissDailyPopupForToday()
                  setModalTab('packages')
                  setModalOpen(true)
                }}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-bold"
              >
                <CreditCard weight="bold" size={15} />
                {lang === 'ar' ? 'اختيار باقة والدفع الآن' : 'Choose Plan & Pay Now'}
              </button>
              <button
                type="button"
                onClick={dismissDailyPopupForToday}
                className="btn-surface cursor-pointer rounded-xl px-4 py-2.5 text-xs font-semibold"
              >
                {lang === 'ar' ? 'تذكيرني غداً' : 'Remind Me Tomorrow'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANDATORY FULL-SCREEN PAYWALL when Subscription / Trial / Grace Period is Expired (Requirement #2 & #3) */}
      {isExpired && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-md overflow-y-auto">
          <div className="bento-card my-auto w-full max-w-2xl space-y-4 p-5 sm:p-6 max-h-[94vh] overflow-y-auto">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral)' }}>
                  <LockSimple weight="duotone" size={28} />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                    {lang === 'ar' ? 'النظام مقفول — انتهت مدة الاشتراك' : 'Workspace Locked — Subscription Expired'}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar'
                      ? `انتهت المدة في ${fmtDate(subscription.endsAtUtc)}. اختر باقة وأتمم الدفع لفتح السيستم فوراً${subscription.canRequestGracePeriod ? ' أو قدّم طلب مهلة لمرة واحدة (1–7 أيام).' : '.'}`
                      : `Expired on ${fmtDate(subscription.endsAtUtc)}. Pay a package to unlock immediately.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                style={{ color: 'var(--accent-coral-ink)' }}
              >
                <SignOut weight="bold" size={14} />
                {lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              </button>
            </div>

            {renderPackagesAndGracePanel()}
          </div>
        </div>
      )}

      {/* Interactive Subscription Modal (when active/trial and user clicks "الباقات وتجديد الاشتراك") */}
      {modalOpen && !isExpired && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-2xl space-y-4 p-5 sm:p-6 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h3 className="font-display flex items-center gap-2 text-lg font-bold">
                  <Crown weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
                  {lang === 'ar' ? 'باقات تاج والعد التنازلي' : 'Denttag Packages & Countdown'}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'يظهر لصاحب المعمل والمسئول فقط · الباقات: 3 شهور 4,700 ج.م · 6 شهور 9,000 ج.م · سنوي 18,750 ج.م (خصم 25% + شهور مجانية)'
                    : 'Visible strictly to Lab Owner & Supervisor · 3-Mo 4,700 / 6-Mo 9,000 / Annual 18,750 EGP (25% off + free months)'}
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

            {/* Big Live Countdown Hero */}
            <div className="bento-hero p-4 text-center space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/80">
                <span className="inline-flex items-center gap-1 font-bold text-[#9FD0D3]">
                  <Crown size={14} /> {activePlanLabel}
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <CalendarCheck size={14} className="text-[#8FC3C6]" />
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
                  <div key={unit.en} className="rounded-2xl bg-white/10 py-2.5 backdrop-blur-sm">
                    <p className="font-mono-code text-xl sm:text-2xl font-bold text-white">{unit.v}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-[#9FD0D3]">{lang === 'ar' ? unit.ar : unit.en}</p>
                  </div>
                ))}
              </div>
            </div>

            {renderPackagesAndGracePanel()}
          </div>
        </div>
      )}
    </>
  )
}
