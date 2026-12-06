import {
  CheckCircle,
  Copy,
  Database,
  HardDrives,
  Heartbeat,
  Key,
  ShieldCheck,
  WarningOctagon,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtDate } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface SystemErrorLogItem {
  id: string
  correlationId: string
  path: string
  method: string
  statusCode: number
  tenantId?: string | null
  userEmail?: string | null
  exceptionType: string
  message: string
  createdAtUtc: string
}

interface SystemHealthReport {
  environmentName: string
  databaseHealthy: boolean
  databasePingMs: number
  diskFreeGb: number
  diskTotalGb: number
  storageUsedMb: number
  totalLabs: number
  totalUsers: number
  totalCases: number
  unhandledErrorsLast24h: number
  unhandledErrorsLast7d: number
  lastBackupAtUtc?: string | null
  lastBackupFileName?: string | null
  lastBackupSizeBytes?: number | null
  securityStatusSummaryAr: string
  recentErrors: SystemErrorLogItem[]
}

interface PasswordResetItem {
  id: string
  userFullName: string
  userRole: string
  email: string
  requestedPhone: string
  status: string
  failedAttempts: number
  issuedByName?: string | null
  expiresAtUtc: string
  createdAtUtc: string
}

interface IssuedResetCode {
  requestId: string
  email: string
  userFullName: string
  oneTimeCode: string
  expiresAtUtc: string
  instructionsAr: string
}

export function SystemHealthView({ lang }: { lang: Lang }) {
  const isAr = lang === 'ar'
  const qc = useQueryClient()
  const [issuedCode, setIssuedCode] = useState<IssuedResetCode | null>(null)
  const [copied, setCopied] = useState(false)

  const healthQuery = useQuery({
    queryKey: ['platform-system-health'],
    queryFn: () => authedJson<SystemHealthReport>('/api/v1/platform/system-health'),
    refetchInterval: 30_000,
  })

  const resetsQuery = useQuery({
    queryKey: ['auth-reset-requests'],
    queryFn: () => authedJson<PasswordResetItem[]>('/api/v1/auth/reset-requests'),
  })

  const issueCodeMutation = useMutation({
    mutationFn: (id: string) =>
      authedJson<IssuedResetCode>(`/api/v1/auth/reset-requests/${id}/issue-code`, { method: 'POST' }),
    onSuccess: (res) => {
      setIssuedCode(res)
      setCopied(false)
      void qc.invalidateQueries({ queryKey: ['auth-reset-requests'] })
    },
  })

  const h = healthQuery.data

  return (
    <div className="space-y-5">
      <SpotlightCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(118, 171, 174, 0.14)', color: 'var(--brand-teal-ink)' }}
            >
              <Heartbeat weight="duotone" size={24} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">
                {isAr ? 'صحة النظام ومراقبة الأخطاء والأمان (CEO)' : 'System Health, Error Monitor & Security'}
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {h?.securityStatusSummaryAr || 'Live SQL Server health, storage, automated backups & 500 error monitor'}
              </p>
            </div>
          </div>
          {h && (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/12 px-3 py-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck weight="duotone" size={16} />
              {h.environmentName} · SQL {h.databasePingMs}ms
            </span>
          )}
        </div>
      </SpotlightCard>

      {/* Health KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'قاعدة البيانات SQL Server' : 'SQL Server'}</span>
            <Database weight="duotone" size={18} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-black text-emerald-600">
            {h?.databaseHealthy ? (isAr ? 'متصلة وسليمة' : 'Healthy') : '—'}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {h ? `${h.totalLabs} معمل · ${h.totalUsers} مستخدم · ${h.totalCases} حالة` : '...'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'مساحة السيرفر والملفات' : 'Disk & Storage'}</span>
            <HardDrives weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="mt-2 text-xl font-black">
            {h ? `${h.diskFreeGb} GB` : '—'}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {h ? `${isAr ? 'متاح من' : 'free of'} ${h.diskTotalGb} GB · ${isAr ? 'ملفات المعامل:' : 'Uploads:'} ${h.storageUsedMb} MB` : '...'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'أخطاء السيرفر (500)' : 'Unhandled 500 Errors'}</span>
            <WarningOctagon
              weight="duotone"
              size={18}
              className={(h?.unhandledErrorsLast24h ?? 0) > 0 ? 'text-rose-500' : 'text-emerald-600'}
            />
          </div>
          <div
            className={`mt-2 text-xl font-black ${(h?.unhandledErrorsLast24h ?? 0) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}
          >
            {h?.unhandledErrorsLast24h ?? 0}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {isAr ? 'آخر 24 ساعة' : 'Last 24h'} · {h?.unhandledErrorsLast7d ?? 0} {isAr ? 'خلال 7 أيام' : 'in 7d'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'آخر نسخة احتياطية (Backup)' : 'Last Automated Backup'}</span>
            <CheckCircle weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="mt-2 text-sm font-black">
            {h?.lastBackupAtUtc ? fmtDate(h.lastBackupAtUtc) : isAr ? 'شغّل deploy/backup-denttag.ps1' : 'Not recorded yet'}
          </div>
          <div className="mt-1 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {h?.lastBackupFileName || (isAr ? 'السكريبت التلقائي جاهز داخل مجلد deploy/' : 'Automated script ready in deploy/')}
          </div>
        </SpotlightCard>
      </div>

      {/* Password Reset Requests Queue (Supervised 6-digit OTP) */}
      <SpotlightCard className="p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Key weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <div>
              <h2 className="text-sm font-extrabold">
                {isAr ? 'طلبات استعادة كلمة المرور (أصحاب المعامل)' : 'Password Reset Requests (Lab Owners)'}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isAr
                  ? 'بعد التأكد من هوية صاحب المعمل، أصدر له كود استعادة مؤقت من 6 أرقام (صالح 30 دقيقة ولمرة واحدة)'
                  : 'Verify owner identity, then issue a 6-digit 30-min single-use reset code'}
              </p>
            </div>
          </div>
        </div>

        {issuedCode && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
            <div>
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                {isAr ? `تم إصدار كود الاستعادة لـ ${issuedCode.userFullName} (${issuedCode.email}):` : `Code for ${issuedCode.email}:`}
              </div>
              <bdi dir="ltr" className="font-mono-code mt-1 block text-2xl font-black tracking-[0.25em] text-emerald-700 dark:text-emerald-300">
                {issuedCode.oneTimeCode}
              </bdi>
              <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {issuedCode.instructionsAr}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(issuedCode.oneTimeCode)
                setCopied(true)
              }}
              className="btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <Copy weight="bold" size={14} />
              {copied ? (isAr ? 'تم النسخ ✓' : 'Copied ✓') : isAr ? 'نسخ الكود' : 'Copy Code'}
            </button>
          </div>
        )}

        <div className="space-y-2">
          {(resetsQuery.data ?? []).map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
              style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
            >
              <div>
                <div className="font-extrabold">
                  {r.userFullName}{' '}
                  <bdi dir="ltr" className="font-mono-code font-semibold" style={{ color: 'var(--brand-teal-ink)' }}>
                    ({r.email})
                  </bdi>
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'الهاتف:' : 'Phone:'} <bdi dir="ltr">{r.requestedPhone}</bdi> · {r.userRole} ·{' '}
                  {fmtDate(r.createdAtUtc)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-slate-500/15 px-2.5 py-1 text-[11px] font-bold">{r.status}</span>
                {(r.status === 'PendingApproval' || r.status === 'CodeIssued') && (
                  <button
                    type="button"
                    disabled={issueCodeMutation.isPending}
                    onClick={() => issueCodeMutation.mutate(r.id)}
                    className="btn-primary cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-bold"
                  >
                    {isAr ? 'إصدار كود (6 أرقام)' : 'Issue 6-Digit Code'}
                  </button>
                )}
              </div>
            </div>
          ))}
          {(resetsQuery.data ?? []).length === 0 && (
            <div className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {isAr ? 'لا توجد طلبات استعادة كلمة مرور حالياً.' : 'No password reset requests.'}
            </div>
          )}
        </div>
      </SpotlightCard>

      {/* Recent Server Errors Table */}
      <SpotlightCard className="overflow-hidden p-0">
        <div className="border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="text-sm font-extrabold">
            {isAr ? 'سجل أخطاء السيرفر الحية (System Error Monitor)' : 'Live Server Error Log'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-start text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-bold"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                <th className="px-4 py-2.5 text-start">Correlation ID</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'المسار' : 'Endpoint'}</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'الخطأ' : 'Error'}</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'المستخدم' : 'User'}</th>
                <th className="px-4 py-2.5 text-end">{isAr ? 'الوقت' : 'Time'}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {(h?.recentErrors ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2.5 font-mono-code font-bold text-rose-600">{e.correlationId}</td>
                  <td className="px-3 py-2.5 font-mono-code">
                    {e.method} {e.path}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-bold">{e.exceptionType}</div>
                    <div className="line-clamp-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {e.message}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">{e.userEmail || '—'}</td>
                  <td className="px-4 py-2.5 text-end">{fmtDate(e.createdAtUtc)}</td>
                </tr>
              ))}
              {(h?.recentErrors ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs font-bold text-emerald-600">
                    {isAr ? 'ممتاز — لا توجد أي أخطاء 500 مسجلة على السيرفر ✓' : 'Zero unhandled 500 errors logged ✓'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SpotlightCard>
    </div>
  )
}
