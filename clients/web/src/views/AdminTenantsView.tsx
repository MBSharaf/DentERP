import {
  Buildings,
  CalendarPlus,
  CheckCircle,
  ClockCountdown,
  Headset,
  MagnifyingGlass,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson, type GraceRequestSummary } from '../api/client'
import { fmtDate } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface LabTenantSummaryDto {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  governorate: string
  phonePrimary: string
  subscriptionPlanCode: string
  subscriptionPlan: string
  monthlyPriceEgp: number
  subscriptionStatus: number // 0=Trial, 1=Active, 2=PastDue, 3=Suspended
  trialStartedAtUtc: string
  subscriptionEndsAtUtc: string
  isExpired: boolean
  isInGracePeriod: boolean
  graceUsedInCurrentCycle: boolean
  daysRemaining: number
  lastRenewalReference?: string | null
  isActive: boolean
  createdAtUtc: string
}

export function AdminTenantsView({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'tenants' | 'grace'>('tenants')
  const [search, setSearch] = useState('')
  const [approvedDaysDraft, setApprovedDaysDraft] = useState<Record<string, number>>({})
  const [adminNoteDraft, setAdminNoteDraft] = useState<Record<string, string>>({})
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 4000)
  }

  const tenantsQuery = useQuery({
    queryKey: ['admin-tenants', search],
    queryFn: () =>
      authedJson<{ items: LabTenantSummaryDto[]; totalCount: number }>(
        `/api/v1/admin/tenants?pageSize=100${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  })

  const graceQuery = useQuery({
    queryKey: ['admin-grace-requests'],
    queryFn: () => authedJson<GraceRequestSummary[]>('/api/v1/admin/grace-requests'),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] })
    void queryClient.invalidateQueries({ queryKey: ['admin-grace-requests'] })
  }

  const extendMutation = useMutation({
    mutationFn: ({ id, planCode, months }: { id: string; planCode: string; months: number }) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${id}/extend`, {
        method: 'POST',
        body: JSON.stringify({ months, planCode }),
      }),
    onSuccess: (updated) => {
      invalidate()
      showToast(
        lang === 'ar'
          ? `تم تفعيل "${updated.subscriptionPlan}" لمعمل "${updated.nameAr}" حتى ${fmtDate(updated.subscriptionEndsAtUtc)}.`
          : `Activated "${updated.subscriptionPlan}" for "${updated.nameEn}" until ${fmtDate(updated.subscriptionEndsAtUtc)}.`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const setExpiryMutation = useMutation({
    mutationFn: ({ lab, endsAtUtc, status, isActive }: { lab: LabTenantSummaryDto; endsAtUtc: string; status: number; isActive: boolean }) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${lab.id}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({
          subscriptionPlanCode: lab.subscriptionPlanCode,
          subscriptionPlan: lab.subscriptionPlan,
          subscriptionStatus: status,
          subscriptionEndsAtUtc: endsAtUtc,
          isActive,
          monthlyPriceEgp: lab.monthlyPriceEgp,
        }),
      }),
    onSuccess: (updated) => {
      invalidate()
      showToast(
        lang === 'ar'
          ? `تم تحديث حالة وتاريخ انتهاء معمل "${updated.nameAr}" (${fmtDate(updated.subscriptionEndsAtUtc)}).`
          : `Updated expiry for "${updated.nameEn}".`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const reviewGraceMutation = useMutation({
    mutationFn: ({ id, approve, approvedDays, adminNotes }: { id: string; approve: boolean; approvedDays?: number; adminNotes?: string }) =>
      authedJson<GraceRequestSummary>(`/api/v1/admin/grace-requests/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve, approvedDays, adminNotes }),
      }),
    onSuccess: (reviewed) => {
      invalidate()
      showToast(
        lang === 'ar'
          ? reviewed.status === 'Approved'
            ? `تمت الموافقة على مهلة ${reviewed.approvedDays} أيام لمعمل "${reviewed.labNameAr}" وعاد للعمل بكامل كفاءته!`
            : `تم رفض طلب المهلة لمعمل "${reviewed.labNameAr}".`
          : `Grace request ${reviewed.status} for "${reviewed.labNameAr}".`,
      )
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const labs = tenantsQuery.data?.items ?? []
  const graceRequests = graceQuery.data ?? []
  const pendingGraceCount = graceRequests.filter((g) => g.status === 'Pending').length
  const activeCount = labs.filter((l) => !l.isExpired && l.isActive).length
  const trialCount = labs.filter((l) => l.subscriptionStatus === 0 && !l.isExpired).length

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
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SpotlightCard variant="hero" className="p-4">
          <p className="text-[11px] text-white/70">{lang === 'ar' ? 'إجمالي المعامل' : 'Total Labs'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold text-white">{labs.length}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'معامل نشطة' : 'Active Labs'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold" style={{ color: 'var(--semantic-success)' }}>{activeCount}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'فترة تجريبية' : 'Free Trial'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold" style={{ color: 'var(--brand-teal-ink)' }}>{trialCount}</p>
        </SpotlightCard>
        <SpotlightCard className="p-4">
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'طلبات مهلة معلّقة' : 'Pending Grace'}</p>
          <p className="font-num mt-1.5 text-2xl font-bold" style={{ color: pendingGraceCount > 0 ? 'var(--accent-coral)' : 'var(--ink-primary)' }}>
            {pendingGraceCount}
          </p>
        </SpotlightCard>
      </div>

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('tenants')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: tab === 'tenants' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: tab === 'tenants' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <ShieldCheck weight="duotone" size={16} />
            {lang === 'ar' ? `المعامل والباقات (${labs.length})` : `Labs & Plans (${labs.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab('grace')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: tab === 'grace' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: tab === 'grace' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Headset weight="duotone" size={16} />
            {lang === 'ar' ? 'طلبات المهلة من الدعم الفني (1–7 أيام)' : 'Support Grace Requests (1–7d)'}
            {pendingGraceCount > 0 && (
              <span className="rounded-full bg-[#FF5722] px-2 py-0.5 text-[10px] font-bold text-white">
                {pendingGraceCount}
              </span>
            )}
          </button>
        </div>

        {tab === 'tenants' && (
          <div
            className="flex min-w-[220px] items-center gap-2 rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }}
          >
            <MagnifyingGlass weight="duotone" size={15} style={{ color: 'var(--ink-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'ar' ? 'بحث باسم المعمل أو الهاتف...' : 'Search lab name or phone...'}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Laboratories & Packages Control */}
      {tab === 'tenants' && (
        <SpotlightCard interactive={false} className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المعمل والباقة' : 'Lab & Plan'}</th>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المتبقي والانتهاء' : 'Remaining'}</th>
                  <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'تفعيل باقة / تحكم' : 'Activate Package / Control'}</th>
                </tr>
              </thead>
              <tbody>
                {labs.map((lab) => {
                  const isSuspended = lab.subscriptionStatus === 3 || !lab.isActive
                  const isTrial = lab.subscriptionStatus === 0 && !lab.isExpired && !isSuspended && !lab.isInGracePeriod
                  const statusLabel = isSuspended
                    ? lang === 'ar'
                      ? 'موقوف'
                      : 'Suspended'
                    : lab.isExpired
                      ? lang === 'ar'
                        ? 'منتهي (مقفول)'
                        : 'Expired (Locked)'
                      : lab.isInGracePeriod
                        ? lang === 'ar'
                          ? 'مهلة دعم فني'
                          : 'Grace Period'
                        : isTrial
                          ? lang === 'ar'
                            ? 'تجريبي مجاني'
                            : 'Free Trial'
                          : lang === 'ar'
                            ? 'اشتراك نشط'
                            : 'Active Paid'
                  const badgeBg = isSuspended || lab.isExpired
                    ? 'var(--bg-coral-tint)'
                    : lab.isInGracePeriod
                      ? 'var(--semantic-warning-bg)'
                      : isTrial
                        ? 'var(--bg-teal-tint)'
                        : 'var(--semantic-success-bg)'
                  const badgeFg = isSuspended || lab.isExpired
                    ? 'var(--accent-coral-ink)'
                    : lab.isInGracePeriod
                      ? 'var(--semantic-warning)'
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
                              {lab.subscriptionPlan} · {lab.governorate} · {lab.phonePrimary}
                            </p>
                            {lab.lastRenewalReference && (
                              <p className="font-mono-code text-[10px]" style={{ color: 'var(--brand-teal-ink)' }}>
                                {lab.lastRenewalReference}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: badgeBg, color: badgeFg }}>
                          {statusLabel}
                        </span>
                        {lab.graceUsedInCurrentCycle && (
                          <p className="mt-1 text-[9px] font-semibold" style={{ color: 'var(--accent-coral-ink)' }}>
                            {lang === 'ar' ? 'استهلك المهلة (1/1)' : 'Grace Used (1/1)'}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-num font-bold inline-flex items-center gap-1">
                          <ClockCountdown size={14} style={{ color: lab.isExpired ? 'var(--accent-coral)' : 'var(--brand-teal-ink)' }} />
                          {lab.daysRemaining} {lang === 'ar' ? 'يوم' : 'd'}
                        </p>
                        <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {fmtDate(lab.subscriptionEndsAtUtc)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={extendMutation.isPending}
                            onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'MONTHLY', months: 1 })}
                            className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                          >
                            <CalendarPlus size={12} /> {lang === 'ar' ? 'شهر (2,000)' : '1M'}
                          </button>
                          <button
                            type="button"
                            disabled={extendMutation.isPending}
                            onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'SEMIANNUAL', months: 6 })}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                            style={{ color: 'var(--brand-teal-ink)' }}
                          >
                            {lang === 'ar' ? '6 شهور (10,000)' : '6M'}
                          </button>
                          <button
                            type="button"
                            disabled={extendMutation.isPending}
                            onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'ANNUAL', months: 12 })}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                            style={{ color: 'var(--semantic-success)' }}
                          >
                            {lang === 'ar' ? 'سنة (20,000)' : '1Y'}
                          </button>
                          <button
                            type="button"
                            title={lang === 'ar' ? 'ضبط متبقي 5 أيام لتجربة تنبيه آخر 7 أيام' : 'Set 5 days left to preview 7-day warning'}
                            onClick={() =>
                              setExpiryMutation.mutate({
                                lab,
                                endsAtUtc: new Date(Date.now() + 5 * 86_400_000).toISOString(),
                                status: lab.subscriptionStatus === 3 ? 0 : lab.subscriptionStatus,
                                isActive: true,
                              })
                            }
                            className="btn-surface cursor-pointer rounded-lg px-2 py-1 text-[10px] font-semibold"
                            style={{ color: 'var(--semantic-warning)' }}
                          >
                            {lang === 'ar' ? 'آخر 5 أيام' : '5d Left'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpiryMutation.mutate({
                                lab,
                                endsAtUtc: isSuspended || lab.isExpired
                                  ? new Date(Date.now() + 30 * 86_400_000).toISOString()
                                  : new Date(Date.now() - 60_000).toISOString(),
                                status: isSuspended || lab.isExpired ? 1 : 2,
                                isActive: true,
                              })
                            }
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                            style={{ color: isSuspended || lab.isExpired ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}
                          >
                            {isSuspended || lab.isExpired ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                            {isSuspended || lab.isExpired ? (lang === 'ar' ? 'فك القفل' : 'Unlock') : lang === 'ar' ? 'قفل الآن' : 'Expire'}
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
      )}

      {/* TAB 2: Support Grace Period Requests Queue (1–7 Days Max) */}
      {tab === 'grace' && (
        <SpotlightCard interactive={false} className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Headset weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h3 className="font-display text-sm font-bold">
                {lang === 'ar' ? 'طلبات الدعم الفني لمنح مهلة دفع (1 إلى 7 أيام بحد أقصى)' : 'Support Grace Period Queue (Max 7 Days)'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar'
                  ? 'عند قبول الطلب يعود المعمل للعمل بكامل كفاءته للمدة المحددة، وبمجرد انتهائها يُغلق تلقائياً ولا يسمح بأي مهلة أخرى.'
                  : 'Approving immediately unlocks full operations for the granted days (1–7). No second grace period is permitted.'}
              </p>
            </div>
          </div>

          {graceRequests.length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'لا توجد طلبات مهلة من المعامل حالياً.' : 'No grace period requests yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {graceRequests.map((g) => {
                const isPending = g.status === 'Pending'
                const daysChoice = approvedDaysDraft[g.id] ?? g.requestedDays
                return (
                  <div
                    key={g.id}
                    className="rounded-2xl border p-4 text-xs space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: isPending ? 'var(--accent-coral)' : 'var(--border-hairline)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">{g.labNameAr}</p>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? `مقدم الطلب: ${g.requestedByName}` : `By: ${g.requestedByName}`} · {fmtDate(g.createdAtUtc)}
                        </p>
                      </div>
                      <span
                        className="rounded-full px-3 py-1 text-[10px] font-bold"
                        style={{
                          backgroundColor: isPending
                            ? 'var(--semantic-warning-bg)'
                            : g.status === 'Approved'
                              ? 'var(--semantic-success-bg)'
                              : 'var(--bg-coral-tint)',
                          color: isPending
                            ? 'var(--semantic-warning)'
                            : g.status === 'Approved'
                              ? 'var(--semantic-success)'
                              : 'var(--accent-coral-ink)',
                        }}
                      >
                        {isPending
                          ? lang === 'ar'
                            ? `معلّق — يطلب ${g.requestedDays} أيام`
                            : `Pending (${g.requestedDays}d)`
                          : g.status === 'Approved'
                            ? lang === 'ar'
                              ? `مقبول (${g.approvedDays} أيام)`
                              : `Approved (${g.approvedDays}d)`
                            : lang === 'ar'
                              ? 'مرفوض'
                              : 'Rejected'}
                      </span>
                    </div>

                    <p className="rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                      <WarningCircle weight="duotone" size={14} className="inline me-1" style={{ color: 'var(--brand-teal-ink)' }} />
                      {g.reason}
                    </p>

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <select
                          value={daysChoice}
                          onChange={(e) => setApprovedDaysDraft((prev) => ({ ...prev, [g.id]: Number(e.target.value) }))}
                          className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                          style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                        >
                          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                            <option key={d} value={d}>
                              {lang === 'ar' ? `منح ${d} يوم مهلة` : `Grant ${d} day(s)`}
                            </option>
                          ))}
                        </select>
                        <input
                          value={adminNoteDraft[g.id] ?? ''}
                          onChange={(e) => setAdminNoteDraft((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          placeholder={lang === 'ar' ? 'ملاحظة للعميل (اختياري)...' : 'Admin note (optional)...'}
                          className="flex-1 min-w-[160px] rounded-xl border px-3 py-1.5 text-xs outline-none"
                          style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                        />
                        <button
                          type="button"
                          disabled={reviewGraceMutation.isPending}
                          onClick={() =>
                            reviewGraceMutation.mutate({
                              id: g.id,
                              approve: true,
                              approvedDays: daysChoice,
                              adminNotes: adminNoteDraft[g.id],
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white"
                          style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                        >
                          <CheckCircle weight="fill" size={14} />
                          {lang === 'ar' ? `قبول المهلة (${daysChoice} أيام)` : `Approve (${daysChoice}d)`}
                        </button>
                        <button
                          type="button"
                          disabled={reviewGraceMutation.isPending}
                          onClick={() =>
                            reviewGraceMutation.mutate({
                              id: g.id,
                              approve: false,
                              adminNotes: adminNoteDraft[g.id],
                            })
                          }
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                          style={{ color: 'var(--accent-coral-ink)' }}
                        >
                          <XCircle weight="duotone" size={14} />
                          {lang === 'ar' ? 'رفض' : 'Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </SpotlightCard>
      )}
    </div>
  )
}
