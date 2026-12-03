import {
  CheckCircle,
  Coins,
  FileXls,
  GearSix,
  Medal,
  SlidersHorizontal,
  TrendUp,
  UserCheck,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface TechServiceBreakdown {
  labServiceId: string
  serviceNameAr: string
  casesCount: number
  unitsCount: number
  ratePerUnit: number
  commissionAmount: number
}

interface TechProductivityRow {
  technicianUserId: string
  technicianName: string
  specialtyLabel: string
  payModel: number
  baseMonthlySalary: number
  defaultRatePerUnit: number
  remakePenaltyModel: number
  remakePenaltyValue: number
  completedStagesCount: number
  completedCasesCount: number
  totalUnitsProduced: number
  remakesCausedCount: number
  qualityRatePercent: number
  grossCommissionAmount: number
  remakeDeductionAmount: number
  netPayoutAmount: number
  isSettledForPeriod: boolean
  existingSettlementId?: string | null
  serviceBreakdown: TechServiceBreakdown[]
}

interface TechSettlementItem {
  id: string
  technicianUserId: string
  technicianName: string
  periodStartUtc: string
  periodEndUtc: string
  totalCases: number
  totalUnits: number
  remakesCaused: number
  qualityRatePercent: number
  netPayoutAmount: number
  postedByName: string
  postedAtUtc: string
}

interface TechReportDto {
  periodStartUtc: string
  periodEndUtc: string
  totalTechnicians: number
  totalCasesCompleted: number
  totalUnitsProduced: number
  totalRemakesCaused: number
  overallQualityRatePercent: number
  totalNetPayoutEgp: number
  topTechnicianName?: string | null
  rows: TechProductivityRow[]
  recentSettlements: TechSettlementItem[]
}

interface TechConfigDto {
  technicianUserId: string
  technicianName: string
  specialtyLabel: string
  payModel: number
  baseMonthlySalary: number
  defaultRatePerUnit: number
  serviceRates: Record<string, number>
  remakePenaltyModel: number
  remakePenaltyValue: number
  notes?: string | null
}

interface LabServiceOption {
  id: string
  nameAr: string
  category: string
}

const PAY_MODEL_LABELS: Record<number, { ar: string; en: string }> = {
  0: { ar: 'عمولة ثابتة بالوحدة', en: 'Fixed Per Unit' },
  1: { ar: 'سعر مختلف لكل نوع تركيبة', en: 'Per Service Rate' },
  2: { ar: 'راتب أساسي + عمولة بالوحدة', en: 'Base Salary + Per Unit' },
  3: { ar: 'راتب شهري ثابت فقط', en: 'Fixed Monthly Salary' },
}

const PENALTY_LABELS: Record<number, { ar: string; en: string }> = {
  0: { ar: 'بدون خصم على الـ Remake', en: 'No Remake Penalty' },
  1: { ar: 'خصم عمولة وحدات الإعادة', en: 'Deduct Unit Commission' },
  2: { ar: 'خصم مبلغ ثابت لكل حالة إعادة', en: 'Fixed Amount Per Remake' },
}

export function TechniciansPayrollView({ lang, financeLocked }: { lang: Lang; financeLocked: boolean }) {
  const isAr = lang === 'ar'
  const { user } = useAuth()
  const qc = useQueryClient()
  const canManage = user?.role === 'LabOwner' || user?.role === 'LabManager'

  const [fromDate, setFromDate] = useState(() => `${new Date().toISOString().slice(0, 8)}01`)
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null)
  const [editingTechId, setEditingTechId] = useState<string | null>(null)
  const [cfgPayModel, setCfgPayModel] = useState(0)
  const [cfgBaseSalary, setCfgBaseSalary] = useState('0')
  const [cfgDefaultRate, setCfgDefaultRate] = useState('40')
  const [cfgPenaltyModel, setCfgPenaltyModel] = useState(0)
  const [cfgPenaltyVal, setCfgPenaltyVal] = useState('0')
  const [cfgNotes, setCfgNotes] = useState('')
  const [cfgServiceRates, setCfgServiceRates] = useState<Record<string, string>>({})

  const fromIso = `${fromDate}T00:00:00Z`
  const toIso = `${toDate}T23:59:59Z`

  const reportQuery = useQuery({
    queryKey: ['tech-commissions-report', fromIso, toIso],
    queryFn: () =>
      authedJson<TechReportDto>(
        `/api/v1/lab/technician-commissions/report?fromUtc=${encodeURIComponent(fromIso)}&toUtc=${encodeURIComponent(toIso)}`,
      ),
  })

  const configsQuery = useQuery({
    queryKey: ['tech-commissions-configs'],
    queryFn: () => authedJson<TechConfigDto[]>('/api/v1/lab/technician-commissions/configs'),
    enabled: canManage,
  })

  const servicesQuery = useQuery({
    queryKey: ['lab-services-catalog'],
    queryFn: () => authedJson<LabServiceOption[]>('/api/v1/lab/services'),
    enabled: canManage,
  })

  const openConfigModal = (techId: string) => {
    const existing = configsQuery.data?.find((c) => c.technicianUserId === techId)
    setEditingTechId(techId)
    setCfgPayModel(existing?.payModel ?? 0)
    setCfgBaseSalary(String(existing?.baseMonthlySalary ?? 0))
    setCfgDefaultRate(String(existing?.defaultRatePerUnit ?? 40))
    setCfgPenaltyModel(existing?.remakePenaltyModel ?? 0)
    setCfgPenaltyVal(String(existing?.remakePenaltyValue ?? 0))
    setCfgNotes(existing?.notes ?? '')
    const mapped: Record<string, string> = {}
    if (existing?.serviceRates) {
      for (const [k, v] of Object.entries(existing.serviceRates)) mapped[k] = String(v)
    }
    setCfgServiceRates(mapped)
  }

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      if (!editingTechId) return
      const parsedRates: Record<string, number> = {}
      for (const [k, v] of Object.entries(cfgServiceRates)) {
        const n = Number(v)
        if (!Number.isNaN(n) && n > 0) parsedRates[k] = n
      }
      return authedJson(`/api/v1/lab/technician-commissions/configs/${editingTechId}`, {
        method: 'PUT',
        body: JSON.stringify({
          payModel: cfgPayModel,
          baseMonthlySalary: Number(cfgBaseSalary) || 0,
          defaultRatePerUnit: Number(cfgDefaultRate) || 0,
          serviceRates: parsedRates,
          remakePenaltyModel: cfgPenaltyModel,
          remakePenaltyValue: Number(cfgPenaltyVal) || 0,
          notes: cfgNotes || null,
        }),
      })
    },
    onSuccess: () => {
      setEditingTechId(null)
      setToast({ kind: 'ok', msg: isAr ? 'تم حفظ نظام عمولة الفني بنجاح ✓' : 'Technician commission plan saved ✓' })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-configs'] })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-report'] })
    },
    onError: (err) => setToast({ kind: 'err', msg: err instanceof Error ? err.message : 'Save failed' }),
  })

  const postExpenseMutation = useMutation({
    mutationFn: (techId: string) =>
      authedJson('/api/v1/lab/technician-commissions/post-expense', {
        method: 'POST',
        body: JSON.stringify({
          technicianUserId: techId,
          periodStartUtc: fromIso,
          periodEndUtc: toIso,
          notes: `تسوية عمولات الفترة ${fromDate} إلى ${toDate}`,
        }),
      }),
    onSuccess: () => {
      setToast({
        kind: 'ok',
        msg: isAr ? 'تم اعتماد المستحقات وترحيلها للمصروفات والمحاسبة بنجاح ✓' : 'Posted to Expenses & Accounting ✓',
      })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-report'] })
    },
    onError: (err) => setToast({ kind: 'err', msg: err instanceof Error ? err.message : 'Post failed' }),
  })

  const editingTechName = useMemo(
    () =>
      configsQuery.data?.find((c) => c.technicianUserId === editingTechId)?.technicianName ??
      reportQuery.data?.rows.find((r) => r.technicianUserId === editingTechId)?.technicianName ??
      '',
    [configsQuery.data, reportQuery.data, editingTechId],
  )

  const report = reportQuery.data
  const money = (v: number) => (financeLocked ? '••••••' : fmtMoney(v, lang))

  return (
    <div className="space-y-5">
      {/* Header & Period Filter */}
      <SpotlightCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(118, 171, 174, 0.14)', color: 'var(--brand-teal-ink)' }}
            >
              <Medal weight="duotone" size={24} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">
                {isAr ? 'إنتاجية وعمولات الفنيين ومؤشر الجودة (Remake Rate)' : 'Technician Productivity, Commissions & Quality'}
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {isAr
                  ? 'حساب الوحدات المنجزة ونسبة الجودة والـ Remake وصافي المستحقات مع الترحيل المباشر للمحاسبة وتصدير Excel'
                  : 'Automated units, Remake quality score, net payout & 1-click accounting posting'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border px-3 py-2 text-xs font-bold"
              style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
            />
            <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              →
            </span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl border px-3 py-2 text-xs font-bold"
              style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
            />
            <button
              type="button"
              onClick={() =>
                void downloadAuthedFile(
                  `/api/v1/lab/technician-commissions/export-excel?fromUtc=${encodeURIComponent(fromIso)}&toUtc=${encodeURIComponent(toIso)}`,
                  `Technician-Commissions-${fromDate}-${toDate}.xlsx`,
                )
              }
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <FileXls weight="duotone" size={16} className="text-emerald-600" />
              {isAr ? 'تصدير Excel' : 'Export Excel'}
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`mt-4 flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold ${
              toast.kind === 'ok'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{toast.msg}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}
      </SpotlightCard>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'إجمالي الوحدات المنجزة' : 'Units Produced'}</span>
            <TrendUp weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="mt-2 text-2xl font-black">{report?.totalUnitsProduced ?? 0}</div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {report?.totalCasesCompleted ?? 0} {isAr ? 'حالة مكتملة' : 'cases completed'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'مؤشر جودة المعمل العام' : 'Overall Quality Score'}</span>
            <UserCheck weight="duotone" size={18} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600">
            {report ? `${report.overallQualityRatePercent}%` : '—'}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {report?.totalRemakesCaused ?? 0} {isAr ? 'حالة Remake (خطأ معمل)' : 'lab-fault remakes'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'إجمالي صافي المستحقات' : 'Total Net Payout'}</span>
            <Coins weight="duotone" size={18} style={{ color: 'var(--brand-coral)' }} />
          </div>
          <div className="mt-2 text-2xl font-black">{money(report?.totalNetPayoutEgp ?? 0)}</div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {report?.totalTechnicians ?? 0} {isAr ? 'فني / مشرف' : 'technicians'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            <span>{isAr ? 'الأعلى إنتاجية في الفترة' : 'Top Producer'}</span>
            <Medal weight="duotone" size={18} className="text-amber-500" />
          </div>
          <div className="mt-2 truncate text-base font-extrabold">{report?.topTechnicianName || '—'}</div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {isAr ? 'بناءً على عدد الوحدات المنجزة' : 'By completed units'}
          </div>
        </SpotlightCard>
      </div>

      {/* Main Technician Table */}
      <SpotlightCard className="overflow-hidden p-0">
        <div className="border-b px-5 py-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="text-sm font-extrabold">
            {isAr ? 'تفصيل الإنتاجية والعمولات لكل فني' : 'Per-Technician Breakdown'}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-start text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-bold"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                <th className="px-4 py-3 text-start">{isAr ? 'الفني والنظام' : 'Technician'}</th>
                <th className="px-3 py-3 text-center">{isAr ? 'الحالات / الوحدات' : 'Cases / Units'}</th>
                <th className="px-3 py-3 text-center">{isAr ? 'حالات Remake' : 'Remakes'}</th>
                <th className="px-3 py-3 text-center">{isAr ? 'مؤشر الجودة' : 'Quality %'}</th>
                <th className="px-3 py-3 text-end">{isAr ? 'الأساسي + العمولة' : 'Base + Comm.'}</th>
                <th className="px-3 py-3 text-end">{isAr ? 'خصم Remake' : 'Deduction'}</th>
                <th className="px-3 py-3 text-end">{isAr ? 'صافي المستحق' : 'Net Payout'}</th>
                <th className="px-4 py-3 text-center">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {(report?.rows ?? []).map((row) => {
                const qualityColor =
                  row.qualityRatePercent >= 95
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : row.qualityRatePercent >= 85
                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                      : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                return (
                  <tr key={row.technicianUserId} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5">
                      <div className="font-extrabold">{row.technicianName}</div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {row.specialtyLabel || 'فني معمل'} · {PAY_MODEL_LABELS[row.payModel]?.[lang]}
                      </div>
                      {row.serviceBreakdown.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {row.serviceBreakdown.map((b) => (
                            <span
                              key={b.labServiceId}
                              className="rounded-md bg-[#76ABAE]/12 px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ color: 'var(--brand-teal-ink)' }}
                            >
                              {b.serviceNameAr}: {b.unitsCount} {isAr ? 'وحدة' : 'u'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <div className="font-extrabold">{row.totalUnitsProduced}</div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {row.completedCasesCount} {isAr ? 'حالة' : 'cases'}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      {row.remakesCausedCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/12 px-2 py-0.5 font-extrabold text-rose-600">
                          <WarningCircle weight="bold" size={12} /> {row.remakesCausedCount}
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-600">0</span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <span className={`inline-block rounded-lg px-2.5 py-1 font-black ${qualityColor}`}>
                        {row.qualityRatePercent}%
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-end font-semibold">
                      {row.baseMonthlySalary > 0 && (
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {isAr ? 'أساسي:' : 'Base:'} {money(row.baseMonthlySalary)}
                        </div>
                      )}
                      <div>{money(row.grossCommissionAmount)}</div>
                    </td>
                    <td className="px-3 py-3.5 text-end font-bold text-rose-600">
                      {row.remakeDeductionAmount > 0 ? `-${money(row.remakeDeductionAmount)}` : '—'}
                    </td>
                    <td className="px-3 py-3.5 text-end text-sm font-black" style={{ color: 'var(--brand-teal-ink)' }}>
                      {money(row.netPayoutAmount)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openConfigModal(row.technicianUserId)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <GearSix weight="duotone" size={14} />
                            {isAr ? 'إعدادات' : 'Config'}
                          </button>
                        )}
                        {canManage &&
                          (row.isSettledForPeriod ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/12 px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle weight="bold" size={13} />
                              {isAr ? 'مُرحّل للمصروفات' : 'Posted'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={row.netPayoutAmount <= 0 || postExpenseMutation.isPending}
                              onClick={() => postExpenseMutation.mutate(row.technicianUserId)}
                              className="btn-primary cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40"
                            >
                              {isAr ? 'ترحيل للمصروفات' : 'Post Expense'}
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {report && report.rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {isAr ? 'لا يوجد فنيون مسجلون حالياً في المعمل.' : 'No technicians found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SpotlightCard>

      {/* Recent Posted Settlements */}
      {report && report.recentSettlements.length > 0 && (
        <SpotlightCard className="p-5">
          <h3 className="mb-3 text-sm font-extrabold">
            {isAr ? 'سجل التسويات المعتمدة والمرحّلة للمحاسبة' : 'Posted Commission Settlements'}
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.recentSettlements.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border p-3 text-xs"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
              >
                <div className="flex items-center justify-between font-extrabold">
                  <span>{s.technicianName}</span>
                  <span style={{ color: 'var(--brand-teal-ink)' }}>{money(s.netPayoutAmount)}</span>
                </div>
                <div className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {fmtDate(s.periodStartUtc)} → {fmtDate(s.periodEndUtc)} · {s.totalUnits} {isAr ? 'وحدة' : 'u'} ·{' '}
                  {s.qualityRatePercent}%
                </div>
                <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? 'بواسطة:' : 'By:'} {s.postedByName}
                </div>
              </div>
            ))}
          </div>
        </SpotlightCard>
      )}

      {/* Technician Compensation Settings Modal */}
      {editingTechId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={() => setEditingTechId(null)}
        >
          <div
            className="bento-card flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-3.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
                <div>
                  <h3 className="text-sm font-extrabold">{isAr ? 'نظام محاسبة وعمولة الفني' : 'Commission Config'}</h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {editingTechName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingTechId(null)}
                className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X weight="bold" size={14} />
              </button>
            </div>

            <div className="space-y-3.5 overflow-y-auto p-5 text-xs">
              <div>
                <label className="mb-1 block font-bold">{isAr ? 'طريقة المحاسبة' : 'Pay Model'}</label>
                <select
                  value={cfgPayModel}
                  onChange={(e) => setCfgPayModel(Number(e.target.value))}
                  className="w-full rounded-xl border px-3 py-2.5 font-semibold"
                  style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                >
                  {Object.entries(PAY_MODEL_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v[lang]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold">{isAr ? 'الراتب الأساسي (ج.م)' : 'Base Salary (EGP)'}</label>
                  <input
                    type="number"
                    min="0"
                    value={cfgBaseSalary}
                    onChange={(e) => setCfgBaseSalary(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block font-bold">{isAr ? 'عمولة الوحدة الافتراضية (ج.م)' : 'Default Rate / Unit'}</label>
                  <input
                    type="number"
                    min="0"
                    value={cfgDefaultRate}
                    onChange={(e) => setCfgDefaultRate(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-bold">{isAr ? 'سياسة خصم الـ Remake' : 'Remake Penalty'}</label>
                  <select
                    value={cfgPenaltyModel}
                    onChange={(e) => setCfgPenaltyModel(Number(e.target.value))}
                    className="w-full rounded-xl border px-3 py-2 font-semibold"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                  >
                    {Object.entries(PENALTY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v[lang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-bold">{isAr ? 'قيمة الخصم (لو مبلغ ثابت)' : 'Fixed Penalty (EGP)'}</label>
                  <input
                    type="number"
                    min="0"
                    value={cfgPenaltyVal}
                    onChange={(e) => setCfgPenaltyVal(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                  />
                </div>
              </div>

              {cfgPayModel === 1 && servicesQuery.data && servicesQuery.data.length > 0 && (
                <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="font-extrabold">
                    {isAr ? 'تخصيص سعر العمولة لكل نوع تركيبة (اختياري):' : 'Custom Rate per Service (optional):'}
                  </div>
                  <div className="max-h-40 space-y-2 overflow-y-auto pe-1">
                    {servicesQuery.data.map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{s.nameAr}</span>
                        <input
                          type="number"
                          min="0"
                          placeholder={cfgDefaultRate}
                          value={cfgServiceRates[s.id] ?? ''}
                          onChange={(e) => setCfgServiceRates((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          className="w-24 rounded-lg border px-2 py-1 text-end font-bold"
                          style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-bold">{isAr ? 'ملاحظات' : 'Notes'}</label>
                <input
                  value={cfgNotes}
                  onChange={(e) => setCfgNotes(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2"
                  style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-subtle)' }}
                />
              </div>
            </div>

            <div
              className="flex items-center justify-end gap-2 border-t px-5 py-3"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                type="button"
                onClick={() => setEditingTechId(null)}
                className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={saveConfigMutation.isPending}
                onClick={() => saveConfigMutation.mutate()}
                className="btn-primary cursor-pointer rounded-xl px-5 py-2 text-xs font-bold"
              >
                {saveConfigMutation.isPending ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الإعدادات' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
