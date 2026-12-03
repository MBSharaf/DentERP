import {
  Buildings,
  CalendarPlus,
  CheckCircle,
  ClockCountdown,
  MagnifyingGlass,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface LabTenantSummaryDto {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  governorate: string
  phonePrimary: string
  subscriptionPlan: string
  monthlyPriceEgp: number
  subscriptionStatus: number // 0=Trial, 1=Active, 2=PastDue, 3=Suspended
  trialStartedAtUtc: string
  subscriptionEndsAtUtc: string
  isExpired: boolean
  daysRemaining: number
  lastRenewalReference?: string | null
  isActive: boolean
  createdAtUtc: string
}

export function AdminTenantsView({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const tenantsQuery = useQuery({
    queryKey: ['admin-tenants', search],
    queryFn: () =>
      authedJson<{ items: LabTenantSummaryDto[]; totalCount: number }>(
        `/api/v1/admin/tenants?pageSize=100${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  })

  const extendMutation = useMutation({
    mutationFn: ({ id, months }: { id: string; months: number }) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${id}/extend`, {
        method: 'POST',
        body: JSON.stringify({ months }),
      }),
    onSuccess: (updated, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] })
      showToast(
        lang === 'ar'
          ? `تم تجديد اشتراك "${updated.nameAr}" لمدة +${vars.months} شهر بنجاح (ينتهي في ${fmtDate(updated.subscriptionEndsAtUtc)}).`
          : `Extended "${updated.nameEn}" by +${vars.months} month(s).`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const toggleStatusMutation = useMutation({
    mutationFn: (lab: LabTenantSummaryDto) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${lab.id}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({
          subscriptionPlan: lab.subscriptionPlan,
          subscriptionStatus: lab.subscriptionStatus === 3 ? 1 : 3,
          subscriptionEndsAtUtc: lab.subscriptionEndsAtUtc,
          isActive: lab.subscriptionStatus === 3,
          monthlyPriceEgp: lab.monthlyPriceEgp,
        }),
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] })
      showToast(
        lang === 'ar'
          ? updated.isActive
            ? `تم إعادة تفعيل معمل "${updated.nameAr}".`
            : `تم إيقاف معمل "${updated.nameAr}" مؤقتاً.`
          : `Updated status for "${updated.nameEn}".`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const labs = tenantsQuery.data?.items ?? []
  const activeCount = labs.filter((l) => !l.isExpired && l.isActive).length
  const trialCount = labs.filter((l) => l.subscriptionStatus === 0 && !l.isExpired).length
  const mrr = labs.filter((l) => l.subscriptionStatus === 1 && !l.isExpired).reduce((s, l) => s + l.monthlyPriceEgp, 0)

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <CheckCircle weight="fill" size={15} className="inline me-1.5" />
          {toast}
        </div>
      )}

      {/* Platform KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <SpotlightCard variant="hero" className="p-4">
          <p className="text-[11px] text-white/70">{lang === 'ar' ? 'إجمالي المعامل المسجّلة' : 'Total Dental Labs'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold text-white">{labs.length}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'معامل نشطة حالياً' : 'Active Labs'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold" style={{ color: 'var(--semantic-success)' }}>{activeCount}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'في الفترة التجريبية (30 يوم)' : 'In 30-Day Free Trial'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>{trialCount}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'الاشتراكات الشهرية الفعالة (MRR)' : 'Active Paid MRR'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold">{fmtMoney(mrr, lang)}</p>
        </SpotlightCard>
      </div>

      {/* Search Bar */}
      <SpotlightCard interactive={false} className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
          <h2 className="font-display text-base font-bold">
            {lang === 'ar' ? 'إدارة اشتراكات معامل الأسنان (2,000 ج.م / شهر)' : 'Dental Lab SaaS Subscriptions (2,000 EGP/mo)'}
          </h2>
        </div>
        <div
          className="flex min-w-[240px] items-center gap-2 rounded-xl border px-3 py-2"
          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
        >
          <MagnifyingGlass weight="duotone" size={15} style={{ color: 'var(--ink-muted)' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'ar' ? 'بحث باسم المعمل أو الهاتف...' : 'Search lab name or phone...'}
            className="w-full bg-transparent text-xs outline-none"
          />
        </div>
      </SpotlightCard>

      {/* Tenants Subscription Table */}
      <SpotlightCard interactive={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المعمل' : 'Laboratory'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'العد التنازلي وتاريخ الانتهاء' : 'Countdown & Expiry'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'آخر مرجع تجديد' : 'Latest Transfer Ref'}</th>
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'تجديد / تحكم' : 'Renew / Control'}</th>
              </tr>
            </thead>
            <tbody>
              {labs.map((lab) => {
                const isSuspended = lab.subscriptionStatus === 3 || !lab.isActive
                const isTrial = lab.subscriptionStatus === 0 && !lab.isExpired && !isSuspended
                const statusLabel = isSuspended
                  ? lang === 'ar'
                    ? 'موقوف'
                    : 'Suspended'
                  : lab.isExpired
                    ? lang === 'ar'
                      ? 'منتهي'
                      : 'Expired'
                    : isTrial
                      ? lang === 'ar'
                        ? 'تجريبي مجاني'
                        : 'Free Trial'
                      : lang === 'ar'
                        ? 'اشتراك نشط'
                        : 'Active Paid'
                const badgeBg = isSuspended || lab.isExpired
                  ? 'var(--bg-coral-tint)'
                  : isTrial
                    ? 'var(--bg-teal-tint)'
                    : 'var(--semantic-success-bg)'
                const badgeFg = isSuspended || lab.isExpired
                  ? 'var(--accent-coral-ink)'
                  : isTrial
                    ? 'var(--brand-teal-ink)'
                    : 'var(--semantic-success)'

                return (
                  <tr key={lab.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Buildings weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                        <div>
                          <p className="font-bold">{lab.nameAr}</p>
                          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {lab.governorate} · {lab.phonePrimary} · {fmtMoney(lab.monthlyPriceEgp, lang)}/{lang === 'ar' ? 'شهر' : 'mo'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: badgeBg, color: badgeFg }}>
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-num font-bold inline-flex items-center gap-1">
                        <ClockCountdown size={14} style={{ color: lab.isExpired ? 'var(--accent-coral)' : 'var(--brand-teal-ink)' }} />
                        {lab.daysRemaining} {lang === 'ar' ? 'يوم متبقي' : 'days left'}
                      </p>
                      <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? `ينتهي: ${fmtDate(lab.subscriptionEndsAtUtc)}` : `Ends: ${fmtDate(lab.subscriptionEndsAtUtc)}`}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono-code text-[11px]" style={{ color: lab.lastRenewalReference ? 'var(--ink-primary)' : 'var(--ink-muted)' }}>
                        {lab.lastRenewalReference || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={extendMutation.isPending}
                          onClick={() => extendMutation.mutate({ id: lab.id, months: 1 })}
                          className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                        >
                          <CalendarPlus size={13} />
                          {lang === 'ar' ? '+ شهر (2,000 ج.م)' : '+1 Mo'}
                        </button>
                        <button
                          type="button"
                          disabled={extendMutation.isPending}
                          onClick={() => extendMutation.mutate({ id: lab.id, months: 3 })}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                        >
                          {lang === 'ar' ? '+3 شهور' : '+3 Mo'}
                        </button>
                        <button
                          type="button"
                          disabled={toggleStatusMutation.isPending}
                          onClick={() => toggleStatusMutation.mutate(lab)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                          style={{ color: isSuspended ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}
                        >
                          {isSuspended ? <PlayCircle size={13} /> : <PauseCircle size={13} />}
                          {isSuspended ? (lang === 'ar' ? 'تفعيل' : 'Activate') : lang === 'ar' ? 'إيقاف' : 'Suspend'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </SpotlightCard>
    </div>
  )
}
