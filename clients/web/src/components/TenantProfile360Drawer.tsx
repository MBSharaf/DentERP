import {
  Buildings,
  CalendarPlus,
  CheckCircle,
  ClockCountdown,
  Database,
  FileText,
  Headset,
  MapPin,
  PauseCircle,
  Phone,
  PlayCircle,
  Receipt,
  Stethoscope,
  UsersThree,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { useState } from 'react'
import { authedJson, type TenantProfile360 } from '../api/client'
import { fmtBytes, fmtDate, fmtMoney } from '../api/enums'
import type { Lang } from '../i18n/translations'

interface TenantProfile360DrawerProps {
  tenantId: string | null
  lang: Lang
  canManageTenants: boolean
  onClose: () => void
  onChanged?: () => void
}

export function TenantProfile360Drawer({
  tenantId,
  lang,
  canManageTenants,
  onClose,
  onChanged,
}: TenantProfile360DrawerProps) {
  const queryClient = useQueryClient()
  const [notice, setNotice] = useState<string | null>(null)

  const profileQuery = useQuery({
    queryKey: ['tenant-profile-360', tenantId],
    queryFn: () => authedJson<TenantProfile360>(`/api/v1/platform/tenants/${tenantId}/profile-360`),
    enabled: Boolean(tenantId),
  })

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['tenant-profile-360', tenantId] })
    void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] })
    void queryClient.invalidateQueries({ queryKey: ['ceo-dashboard'] })
    onChanged?.()
  }

  const extendMutation = useMutation({
    mutationFn: ({ planCode, months }: { planCode: string; months: number }) =>
      authedJson(`/api/v1/admin/tenants/${tenantId}/extend`, {
        method: 'POST',
        body: JSON.stringify({ planCode, months }),
      }),
    onSuccess: () => {
      refreshAll()
      setNotice(lang === 'ar' ? 'تم تفعيل وتمديد الباقة بنجاح.' : 'Package activated successfully.')
      setTimeout(() => setNotice(null), 4000)
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : 'Error'),
  })

  const toggleLockMutation = useMutation({
    mutationFn: (p: TenantProfile360) => {
      const currentlyLocked = p.isExpired || !p.isActive || p.status === 'Suspended'
      return authedJson(`/api/v1/admin/tenants/${p.id}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({
          subscriptionPlanCode: p.subscriptionPlanCode,
          subscriptionPlan: p.subscriptionPlan,
          subscriptionStatus: currentlyLocked ? 1 : 3,
          subscriptionEndsAtUtc: currentlyLocked
            ? new Date(Date.now() + 30 * 86_400_000).toISOString()
            : new Date(Date.now() - 60_000).toISOString(),
          isActive: currentlyLocked,
          monthlyPriceEgp: p.monthlyPriceEgp,
        }),
      })
    },
    onSuccess: () => {
      refreshAll()
      setNotice(lang === 'ar' ? 'تم تحديث حالة المعمل بنجاح.' : 'Laboratory status updated.')
      setTimeout(() => setNotice(null), 4000)
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : 'Error'),
  })

  const p = profileQuery.data
  const totalCollected = p ? p.payments.reduce((acc, x) => acc + x.amountEgp, 0) : 0

  return (
    <AnimatePresence>
      {tenantId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: lang === 'ar' ? -420 : 420 }}
            animate={{ x: 0 }}
            exit={{ x: lang === 'ar' ? -420 : 420 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="bento-card flex h-full w-full max-w-[540px] flex-col rounded-none sm:rounded-s-3xl p-4 sm:p-5 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b pb-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                >
                  <Buildings weight="duotone" size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-base font-bold">
                    {p ? (lang === 'ar' ? p.nameAr : p.nameEn) : lang === 'ar' ? 'ملف المعمل 360°' : 'Tenant 360° Profile'}
                  </h2>
                  <p className="truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {p ? `${p.governorate} · ${p.city} · ${p.slug}` : lang === 'ar' ? 'جاري تحميل البيانات...' : 'Loading...'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
              >
                <X weight="bold" size={15} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="mt-3 flex-1 space-y-4 overflow-y-auto pe-1">
              {notice && (
                <div
                  className="rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
                >
                  <CheckCircle weight="fill" size={14} className="inline me-1" />
                  {notice}
                </div>
              )}

              {profileQuery.isLoading ? (
                <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'جاري تحميل ملف 360°...' : 'Loading Tenant 360° telemetry...'}
                </div>
              ) : !p ? (
                <div className="py-12 text-center text-xs" style={{ color: 'var(--accent-coral-ink)' }}>
                  {lang === 'ar' ? 'تعذّر تحميل بيانات المعمل.' : 'Unable to load tenant profile.'}
                </div>
              ) : (
                <>
                  {/* Subscription Hero Summary */}
                  <div className="bento-hero p-4 space-y-2.5 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-[#9FD0D3]">
                        {p.subscriptionPlan}
                      </span>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: p.isExpired || !p.isActive ? 'rgba(255,87,34,0.3)' : 'rgba(118,171,174,0.3)',
                          color: '#FFFFFF',
                        }}
                      >
                        {p.isExpired || !p.isActive
                          ? lang === 'ar'
                            ? 'مقفول / منتهي'
                            : 'Locked / Expired'
                          : p.isInGracePeriod
                            ? lang === 'ar'
                              ? 'مهلة دعم فني'
                              : 'Grace Period'
                            : p.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <p className="text-[10px] text-white/70">{lang === 'ar' ? 'المتبقي على الانتهاء' : 'Remaining'}</p>
                        <p className="font-num text-2xl font-bold inline-flex items-center gap-1.5">
                          <ClockCountdown weight="duotone" size={20} className="text-[#9FD0D3]" />
                          {p.daysRemaining} {lang === 'ar' ? 'يوم' : 'days'}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-[10px] text-white/70">{lang === 'ar' ? 'إجمالي مدفوعات المنصة' : 'Total Paid (LTV)'}</p>
                        <p className="font-num text-base font-bold text-[#9FD0D3]">{fmtMoney(totalCollected, lang)}</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-white/75">
                      {lang === 'ar' ? 'ينتهي في:' : 'Ends:'} <span className="font-num font-bold text-white">{fmtDate(p.subscriptionEndsAtUtc)}</span>
                      {p.lastActivityUtc && (
                        <>
                          {' · '}
                          {lang === 'ar' ? 'آخر نشاط:' : 'Last Activity:'}{' '}
                          <span className="font-num font-bold text-white">{fmtDate(p.lastActivityUtc)}</span>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Contact Info + Lab Owner Name */}
                  <div className="grid grid-cols-1 gap-2 rounded-2xl border p-3 text-xs sm:grid-cols-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                    <div className="sm:col-span-2 flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <UsersThree weight="duotone" size={16} style={{ color: 'var(--accent-coral)' }} className="shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {lang === 'ar' ? 'صاحب المعمل' : 'Laboratory Owner'}
                          </p>
                          <p className="font-display text-sm font-bold truncate">{p.ownerFullName || '—'}</p>
                        </div>
                      </div>
                      {p.ownerPhone && (
                        <span dir="ltr" className="font-mono-code shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                          {p.ownerPhone}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                      <span dir="ltr" className="font-mono-code font-semibold">{p.phonePrimary}</span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0" />
                      <span className="truncate">{p.governorate} — {p.city}</span>
                    </div>
                    {(p.ownerEmail || p.email) && (
                      <div className="sm:col-span-2 truncate text-[11px]" style={{ color: 'var(--ink-muted)' }} dir="ltr">
                        {p.ownerEmail || p.email}
                      </div>
                    )}
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[10px]" style={{ borderColor: 'var(--border-hairline)' }}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 font-bold ${
                            p.isPhoneVerified ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {p.isPhoneVerified
                            ? lang === 'ar' ? 'الموبايل موثّق ✓' : 'Phone Verified ✓'
                            : lang === 'ar' ? 'موبايل غير موثّق' : 'Phone Unverified'}
                        </span>
                        {p.termsAcceptedAtUtc && (
                          <span className="rounded-md bg-slate-500/12 px-2 py-0.5 font-semibold" style={{ color: 'var(--ink-muted)' }}>
                            {lang === 'ar' ? `الشروط (${p.termsVersion ?? 'v1'}) ✓` : `Terms (${p.termsVersion ?? 'v1'}) ✓`}
                          </span>
                        )}
                      </div>
                      {canManageTenants && (
                        <button
                          type="button"
                          onClick={async () => {
                            await authedJson(`/api/v1/platform/tenants/${p.id}/verify-contact`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                isPhoneVerified: !p.isPhoneVerified,
                                isEmailVerified: !p.isPhoneVerified,
                              }),
                            })
                            refreshAll()
                            setNotice(lang === 'ar' ? 'تم تحديث حالة التوثيق.' : 'Verification updated.')
                          }}
                          className="btn-surface cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold"
                        >
                          {p.isPhoneVerified
                            ? lang === 'ar' ? 'إلغاء التوثيق' : 'Unverify'
                            : lang === 'ar' ? 'توثيق الحساب ✓' : 'Verify Contact ✓'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Operational Telemetry + Storage Grid */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {[
                      { icon: FileText, lbl: lang === 'ar' ? 'إجمالي الحالات' : 'Total Cases', val: String(p.totalCasesCount), sub: `${p.activeCasesCount} ${lang === 'ar' ? 'نشطة' : 'active'}` },
                      { icon: Stethoscope, lbl: lang === 'ar' ? 'الدكاترة' : 'Doctors', val: String(p.doctorsCount), sub: lang === 'ar' ? 'عيادة مسجلة' : 'registered' },
                      { icon: UsersThree, lbl: lang === 'ar' ? 'فريق المعمل' : 'Lab Staff', val: String(p.staffCount), sub: lang === 'ar' ? 'مستخدم' : 'users' },
                      { icon: Receipt, lbl: lang === 'ar' ? 'الفواتير' : 'Invoices', val: String(p.totalInvoicesCount), sub: lang === 'ar' ? 'فاتورة صادرة' : 'issued' },
                      { icon: Database, lbl: lang === 'ar' ? 'التخزين المستخدم' : 'Storage Used', val: fmtBytes(p.storageBytesUsed), sub: lang === 'ar' ? 'حد 50MB/ملف' : '50MB/file cap' },
                      { icon: Headset, lbl: lang === 'ar' ? 'المهلة (الدورة)' : 'Grace Used', val: p.graceUsedInCurrentCycle ? '1 / 1' : '0 / 1', sub: p.graceUsedInCurrentCycle ? (lang === 'ar' ? 'مستهلكة' : 'Used') : (lang === 'ar' ? 'متاحة' : 'Available') },
                    ].map((stat) => (
                      <div
                        key={stat.lbl}
                        className="rounded-2xl border p-3"
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                          <stat.icon weight="duotone" size={14} style={{ color: 'var(--brand-teal-ink)' }} />
                          <span className="truncate">{stat.lbl}</span>
                        </div>
                        <p className="font-num mt-1 text-base font-bold">
                          <bdi dir="ltr">{stat.val}</bdi>
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{stat.sub}</p>
                      </div>
                    ))}
                  </div>

                  {/* Quick Admin Controls (Only when user has CanManageTenants) */}
                  {canManageTenants && (
                    <div className="rounded-2xl border p-3.5 space-y-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                      <p className="text-[11px] font-bold" style={{ color: 'var(--ink-secondary)' }}>
                        {lang === 'ar' ? 'تحكم سريع في اشتراك المعمل (مسجّل في سجل الرقابة):' : 'Quick Subscription Actions (Audited):'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={extendMutation.isPending}
                          onClick={() => extendMutation.mutate({ planCode: 'MONTHLY', months: 1 })}
                          className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                        >
                          <CalendarPlus size={13} /> {lang === 'ar' ? 'تفعيل شهر (2,000)' : '+1 Month'}
                        </button>
                        <button
                          type="button"
                          disabled={extendMutation.isPending}
                          onClick={() => extendMutation.mutate({ planCode: 'SEMIANNUAL', months: 6 })}
                          className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold"
                          style={{ color: 'var(--brand-teal-ink)' }}
                        >
                          {lang === 'ar' ? '6 شهور (9,000)' : '+6 Months'}
                        </button>
                        <button
                          type="button"
                          disabled={extendMutation.isPending}
                          onClick={() => extendMutation.mutate({ planCode: 'ANNUAL', months: 12 })}
                          className="btn-surface cursor-pointer rounded-xl px-3 py-1.5 text-[11px] font-bold"
                          style={{ color: 'var(--semantic-success)' }}
                        >
                          {lang === 'ar' ? 'سنة + 3 شهور (18,750)' : '+15 Months'}
                        </button>
                        <button
                          type="button"
                          disabled={toggleLockMutation.isPending}
                          onClick={() => toggleLockMutation.mutate(p)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                          style={{ color: p.isExpired || !p.isActive ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}
                        >
                          {p.isExpired || !p.isActive ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                          {p.isExpired || !p.isActive ? (lang === 'ar' ? 'فك القفل' : 'Reactivate') : lang === 'ar' ? 'إيقاف المعمل' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Recent Receipts */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold">{lang === 'ar' ? `إيصالات التحويل المرفوعة (${p.receipts.length})` : `Transfer Receipts (${p.receipts.length})`}</h4>
                    {p.receipts.length === 0 ? (
                      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? 'لا توجد إيصالات تحويل مرفوعة لهذا المعمل.' : 'No manual transfer receipts submitted.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {p.receipts.map((r) => (
                          <div key={r.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                            <div className="min-w-0">
                              <p className="font-bold truncate">{r.planNameAr} · {r.paymentMethod}</p>
                              <p className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                                {r.transferReference} {r.promoCode ? `· ${r.promoCode}` : ''} · {fmtDate(r.createdAtUtc)}
                              </p>
                            </div>
                            <div className="text-end shrink-0">
                              <p className="font-num font-bold">{fmtMoney(r.finalAmountEgp, lang)}</p>
                              <span
                                className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                                style={{
                                  backgroundColor: r.status === 'Approved' ? 'var(--semantic-success-bg)' : r.status === 'Rejected' ? 'var(--bg-coral-tint)' : 'var(--semantic-warning-bg)',
                                  color: r.status === 'Approved' ? 'var(--semantic-success)' : r.status === 'Rejected' ? 'var(--accent-coral-ink)' : 'var(--semantic-warning)',
                                }}
                              >
                                {r.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Subscription Payments History */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold">{lang === 'ar' ? `سجل المدفوعات المعتمدة (${p.payments.length})` : `Confirmed Payments (${p.payments.length})`}</h4>
                    {p.payments.length === 0 ? (
                      <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? 'لا توجد مدفوعات معتمدة حتى الآن (مازال في التجربة).' : 'No confirmed payments yet.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {p.payments.map((pay) => (
                          <div key={pay.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                            <div className="min-w-0">
                              <p className="font-bold truncate">{pay.planNameAr}</p>
                              <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                                {fmtDate(pay.periodStartsAtUtc)} → {fmtDate(pay.periodEndsAtUtc)} · {pay.paymentMethod}
                              </p>
                            </div>
                            <p className="font-num shrink-0 font-bold" style={{ color: 'var(--semantic-success)' }}>
                              {fmtMoney(pay.amountEgp, lang)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
