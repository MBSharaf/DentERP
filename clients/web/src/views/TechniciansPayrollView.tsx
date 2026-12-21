import {
  CheckCircle,
  Coins,
  FileXls,
  GearSix,
  Medal,
  Plus,
  TrendUp,
  UserCheck,
  UserPlus,
  UsersThree,
  WarningCircle,
  X,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import { ROLE_LABELS, fmtDate, fmtMoney, pickLang } from '../api/enums'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { useAuth } from '../context/useAuth'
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
  weeklySalary?: number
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
  role?: string
  isActive?: boolean
  phone?: string | null
  activeCasesCount?: number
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
  activeEmployeesCount?: number
  inactiveEmployeesCount?: number
}

interface TechConfigDto {
  technicianUserId: string
  technicianName: string
  specialtyLabel: string
  payModel: number
  baseMonthlySalary: number
  weeklySalary?: number
  defaultRatePerUnit: number
  serviceRates: Record<string, number>
  remakePenaltyModel: number
  remakePenaltyValue: number
  notes?: string | null
  role?: string
  isActive?: boolean
  phone?: string | null
}

interface LabServiceOption {
  id: string
  nameAr: string
  category: string
}

/** Mirrors the server's TechnicianPayModel enum. */
const PayModel = {
  PerUnit: 0,
  PerService: 1,
  MonthlyPlusUnit: 2,
  FixedMonthly: 3,
  FixedWeekly: 4,
  WeeklyPlusUnit: 5,
} as const

const PAY_MODEL_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  [PayModel.PerUnit]: { ar: 'بالوحدة فقط (Unit)', en: 'Per Unit Only', fr: 'À l’unité' },
  [PayModel.PerService]: { ar: 'سعر مختلف لكل تركيبة', en: 'Per Service Rate', fr: 'Tarif par service' },
  [PayModel.MonthlyPlusUnit]: { ar: 'راتب شهري + بالوحدة', en: 'Monthly + Per Unit', fr: 'Mensuel + Unité' },
  [PayModel.FixedMonthly]: { ar: 'راتب شهري ثابت', en: 'Fixed Monthly Salary', fr: 'Salaire mensuel' },
  [PayModel.FixedWeekly]: { ar: 'راتب أسبوعي ثابت', en: 'Fixed Weekly Salary', fr: 'Salaire hebdomadaire' },
  [PayModel.WeeklyPlusUnit]: { ar: 'راتب أسبوعي + بالوحدة', en: 'Weekly + Per Unit', fr: 'Hebdomadaire + Unité' },
}

const MONTHLY_MODELS: number[] = [PayModel.MonthlyPlusUnit, PayModel.FixedMonthly]
const WEEKLY_MODELS: number[] = [PayModel.FixedWeekly, PayModel.WeeklyPlusUnit]
const UNIT_MODELS: number[] = [PayModel.PerUnit, PayModel.PerService, PayModel.MonthlyPlusUnit, PayModel.WeeklyPlusUnit]
const PURE_UNIT_MODELS: number[] = [PayModel.PerUnit, PayModel.PerService]

/** Suggested rate when a technician's plan is opened for the first time. */
const DEFAULT_UNIT_RATE = 35
const MIN_PASSWORD_LENGTH = 8
const WEEK_DAYS_BACK = 6
const QUALITY_GOOD_PERCENT = 95
const QUALITY_FAIR_PERCENT = 85

function qualityClass(percent: number): string {
  if (percent >= QUALITY_GOOD_PERCENT) return 'bg-success-tint text-success'
  if (percent >= QUALITY_FAIR_PERCENT) return 'bg-warning-tint text-warning'
  return 'bg-danger-tint text-danger'
}

const PENALTY_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  0: { ar: 'بدون خصم على الـ Remake', en: 'No Remake Penalty', fr: 'Aucune pénalité' },
  1: { ar: 'خصم عمولة وحدات الإعادة', en: 'Deduct Unit Commission', fr: 'Déduire commission' },
  2: { ar: 'خصم مبلغ ثابت لكل إعادة', en: 'Fixed Amount Per Remake', fr: 'Montant fixe' },
}

const TEAM_ROLE_OPTIONS = [
  { value: 'Technician', ar: 'فني معمل', en: 'Technician' },
  { value: 'Supervisor', ar: 'مشرف إنتاج', en: 'Supervisor' },
  { value: 'Receptionist', ar: 'موظف / موظفة استقبال', en: 'Receptionist' },
  { value: 'LabManager', ar: 'مدير المعمل', en: 'Lab Manager' },
  { value: 'Accountant', ar: 'محاسب', en: 'Accountant' },
  { value: 'Milling', ar: 'فني خرط وبلوكات', en: 'Milling Specialist' },
  { value: 'DataEntry', ar: 'مدخل بيانات', en: 'Data Entry' },
  { value: 'Courier', ar: 'مندوب توصيل', en: 'Courier' },
]

function isProductionRole(role?: string): boolean {
  return role === 'Technician' || role === 'Supervisor' || role === 'Milling' || !role
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function todayYmd(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function startOfMonthYmd(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`
}

function lastMonthRangeYmd(): [string, string] {
  const now = new Date()
  const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  // Day 0 of this month is the last day of the previous one.
  return [ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), ymd(new Date(now.getFullYear(), now.getMonth(), 0))]
}

function shiftDaysYmd(daysBack: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysBack)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function TechniciansPayrollView({ lang, financeLocked }: { lang: Lang; financeLocked: boolean }) {
  const isAr = lang === 'ar'
  const { user } = useAuth()
  const qc = useQueryClient()
  const isOwner = user?.role === 'LabOwner'
  const canManage = isOwner || user?.role === 'LabManager'

  const [fromDate, setFromDate] = useState(startOfMonthYmd)
  const [toDate, setToDate] = useState(todayYmd)
  const [teamFilter, setTeamFilter] = useState<'all' | 'active' | 'inactive' | 'techs' | 'staff'>('all')
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null)

  // Compensation Plan modal
  const [editingTechId, setEditingTechId] = useState<string | null>(null)
  const [cfgPayModel, setCfgPayModel] = useState(0)
  const [cfgBaseSalary, setCfgBaseSalary] = useState('0')
  const [cfgWeeklySalary, setCfgWeeklySalary] = useState('0')
  const [cfgDefaultRate, setCfgDefaultRate] = useState(String(DEFAULT_UNIT_RATE))
  const [cfgPenaltyModel, setCfgPenaltyModel] = useState(0)
  const [cfgPenaltyVal, setCfgPenaltyVal] = useState('0')
  const [cfgNotes, setCfgNotes] = useState('')
  const [cfgServiceRates, setCfgServiceRates] = useState<Record<string, string>>({})

  // Quick Add Employee modal (Owner only)
  const [addEmpOpen, setAddEmpOpen] = useState(false)
  const [empName, setEmpName] = useState('')
  const [empEmail, setEmpEmail] = useState('')
  const [empPhone, setEmpPhone] = useState('')
  const [empPassword, setEmpPassword] = useState('')
  const [empRole, setEmpRole] = useState('Receptionist')
  const [empSpecialty, setEmpSpecialty] = useState('')

  const [postTarget, setPostTarget] = useState<TechProductivityRow | null>(null)
  const isPeriodValid = fromDate <= toDate
  const fromIso = `${fromDate}T00:00:00Z`
  const toIso = `${toDate}T23:59:59Z`

  const reportQuery = useQuery({
    queryKey: ['tech-commissions-report', fromIso, toIso],
    queryFn: () =>
      authedJson<TechReportDto>(
        `/api/v1/lab/technician-commissions/report?fromUtc=${encodeURIComponent(fromIso)}&toUtc=${encodeURIComponent(toIso)}`,
      ),
    enabled: isPeriodValid,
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
    const row = reportQuery.data?.rows.find((r) => r.technicianUserId === techId)
    const defaultModel = isProductionRole(existing?.role ?? row?.role) ? PayModel.PerUnit : PayModel.FixedMonthly
    setEditingTechId(techId)
    setCfgPayModel(existing?.payModel ?? row?.payModel ?? defaultModel)
    setCfgBaseSalary(String(existing?.baseMonthlySalary ?? 0))
    setCfgWeeklySalary(String(existing?.weeklySalary ?? row?.weeklySalary ?? 0))
    setCfgDefaultRate(String(existing?.defaultRatePerUnit ?? (defaultModel === PayModel.PerUnit ? DEFAULT_UNIT_RATE : 0)))
    setCfgPenaltyModel(existing?.remakePenaltyModel ?? 0)
    setCfgPenaltyVal(String(existing?.remakePenaltyValue ?? 0))
    setCfgNotes(existing?.notes ?? '')
    setCfgServiceRates(Object.fromEntries(Object.entries(existing?.serviceRates ?? {}).map(([k, v]) => [k, String(v)])))
  }

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      if (!editingTechId) return
      // Blank or zero rates fall back to the default per-unit rate on the server.
      const parsedRates = Object.fromEntries(
        Object.entries(cfgServiceRates)
          .map(([k, v]) => [k, Number(v)] as const)
          .filter(([, n]) => !Number.isNaN(n) && n > 0),
      )
      return authedJson(`/api/v1/lab/technician-commissions/configs/${editingTechId}`, {
        method: 'PUT',
        body: JSON.stringify({
          payModel: cfgPayModel,
          baseMonthlySalary: Number(cfgBaseSalary) || 0,
          weeklySalary: Number(cfgWeeklySalary) || 0,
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
      setToast({ kind: 'ok', msg: pickLang(lang, 'تم حفظ نظام الراتب والمستحقات بنجاح ✓', 'Payroll plan saved ✓', 'Plan de paie enregistré ✓') })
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
          notes: `راتب ومستحقات الفترة ${fromDate} إلى ${toDate}`,
        }),
      }),
    onSuccess: () => {
      setPostTarget(null)
      setToast({
        kind: 'ok',
        msg: pickLang(lang, 'تم ترحيل الراتب إلى مصروفات الرواتب والأرباح والخسائر (P&L) بنجاح ✓', 'Salary posted to Expenses & P&L ✓', 'Salaire enregistré en comptabilité ✓'),
      })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-report'] })
      void qc.invalidateQueries({ queryKey: ['accounting-pnl'] })
      void qc.invalidateQueries({ queryKey: ['accounting-expenses'] })
      void qc.invalidateQueries({ queryKey: ['dashboard-executive'] })
    },
    onError: (err) => {
      setPostTarget(null)
      setToast({ kind: 'err', msg: err instanceof Error ? err.message : 'Post failed' })
    },
  })

  const addEmployeeMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/lab/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: empName.trim(),
          email: empEmail.trim(),
          phone: empPhone.trim(),
          password: empPassword,
          role: empRole,
          canViewPrices: empRole === 'LabManager' || empRole === 'Accountant',
          specialtyLabel: empSpecialty.trim() || null,
        }),
      }),
    onSuccess: () => {
      setAddEmpOpen(false)
      setEmpName('')
      setEmpEmail('')
      setEmpPhone('')
      setEmpPassword('')
      setEmpSpecialty('')
      setToast({ kind: 'ok', msg: pickLang(lang, 'تمت إضافة الموظف لفريق المعمل بنجاح ✓', 'Employee added to Lab Team ✓') })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-report'] })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-configs'] })
      void qc.invalidateQueries({ queryKey: ['lab-staff'] })
    },
    onError: (err) => setToast({ kind: 'err', msg: err instanceof Error ? err.message : 'Error' }),
  })

  const toggleActiveMutation = useMutation({
    mutationFn: (row: TechProductivityRow) =>
      authedJson(`/api/v1/lab/staff/${row.technicianUserId}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: row.technicianName,
          phone: row.phone ?? '',
          role: row.role ?? 'Technician',
          canViewPrices: row.role === 'LabManager' || row.role === 'Accountant',
          isActive: row.isActive === false,
          specialtyLabel: row.specialtyLabel || null,
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tech-commissions-report'] })
      void qc.invalidateQueries({ queryKey: ['tech-commissions-configs'] })
      void qc.invalidateQueries({ queryKey: ['lab-staff'] })
      setToast({ kind: 'ok', msg: pickLang(lang, 'تم تحديث حالة الموظف (شغال / غير شغال) ✓', 'Employee status updated ✓') })
    },
    onError: (err) => setToast({ kind: 'err', msg: err instanceof Error ? err.message : 'Error' }),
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
  const allRows = useMemo(() => report?.rows ?? [], [report])
  const activeCount = report?.activeEmployeesCount ?? allRows.filter((r) => r.isActive !== false).length
  const inactiveCount = report?.inactiveEmployeesCount ?? allRows.filter((r) => r.isActive === false).length

  const filteredRows = useMemo(() => {
    return allRows.filter((r) => {
      if (teamFilter === 'active') return r.isActive !== false
      if (teamFilter === 'inactive') return r.isActive === false
      if (teamFilter === 'techs') return isProductionRole(r.role)
      if (teamFilter === 'staff') return !isProductionRole(r.role)
      return true
    })
  }, [allRows, teamFilter])

  const showMonthlyField = MONTHLY_MODELS.includes(cfgPayModel)
  const showWeeklyField = WEEKLY_MODELS.includes(cfgPayModel)
  const showUnitField = UNIT_MODELS.includes(cfgPayModel)

  return (
    <div className="space-y-4">
      {/* Header & Period Filter */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(118, 171, 174, 0.14)', color: 'var(--brand-teal-ink)' }}
            >
              <UsersThree size={24} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold">
                {pickLang(lang, 'فريق المعمل والرواتب', 'Lab Team & Payroll', 'Équipe du labo & Paie')}
              </h1>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(
                  lang,
                  'كل موظفين المعمل (فنيين، استقبال، مديرين، محاسبين، مناديب) — شغال / غير شغال، حساب بالوحدة أو أسبوعي أو شهري مع الترحيل المباشر للأرباح والخسائر',
                  'All lab staff (technicians, reception, managers, accountants, couriers) with unit, weekly, or monthly pay posted straight to P&L',
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFromDate(shiftDaysYmd(WEEK_DAYS_BACK))
                setToDate(todayYmd())
              }}
              className="btn-surface cursor-pointer rounded-xl px-2.5 py-2 text-xs font-bold"
            >
              {pickLang(lang, 'أسبوع', 'Week', 'Semaine')}
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate(startOfMonthYmd())
                setToDate(todayYmd())
              }}
              className="btn-surface cursor-pointer rounded-xl px-2.5 py-2 text-xs font-bold"
            >
              {pickLang(lang, 'هذا الشهر', 'This Month', 'Ce mois')}
            </button>
            <button
              type="button"
              onClick={() => {
                const [from, to] = lastMonthRangeYmd()
                setFromDate(from)
                setToDate(to)
              }}
              className="btn-surface cursor-pointer rounded-xl px-2.5 py-2 text-xs font-bold"
            >
              {pickLang(lang, 'الشهر اللي فات', 'Last Month', 'Mois dernier')}
            </button>
            <input
              type="date"
              dir="ltr"
              aria-label={pickLang(lang, 'من تاريخ', 'From date')}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="ui-control font-num h-9 text-xs font-bold"
            />
            <span className="text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>→</span>
            <input
              type="date"
              dir="ltr"
              aria-label={pickLang(lang, 'إلى تاريخ', 'To date')}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="ui-control font-num h-9 text-xs font-bold"
            />
            {isOwner && (
              <button
                type="button"
                onClick={() => setAddEmpOpen(true)}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <UserPlus size={15} />
                {pickLang(lang, 'إضافة موظف', 'Add Staff', 'Ajouter')}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void downloadAuthedFile(
                  `/api/v1/lab/technician-commissions/export-excel?fromUtc=${encodeURIComponent(fromIso)}&toUtc=${encodeURIComponent(toIso)}`,
                  `Lab-Team-Payroll-${fromDate}-${toDate}.xlsx`,
                )
              }
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <FileXls size={16} className="text-success" />
              Excel
            </button>
          </div>
        </div>

        {!isPeriodValid && (
          <p role="alert" className="mt-4 rounded-xl bg-warning-tint px-4 py-2.5 text-xs font-bold text-warning">
            {pickLang(lang, 'تاريخ البداية لازم يكون قبل تاريخ النهاية.', 'The start date must be on or before the end date.')}
          </p>
        )}

        {toast && (
          <div
            role={toast.kind === 'err' ? 'alert' : 'status'}
            className={`mt-4 flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold ${
              toast.kind === 'ok' ? 'bg-success-tint text-success' : 'bg-danger-tint text-danger'
            }`}
          >
            <span>{toast.msg}</span>
            <button aria-label="إغلاق التنبيه · Dismiss" type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}
      </Card>

      {/* Lab Team Mini-Dashboard KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            <span>{pickLang(lang, 'إجمالي الفريق', 'Total Team')}</span>
            <UsersThree size={17} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="font-num mt-1.5 text-2xl font-black">{report?.totalTechnicians ?? 0}</div>
          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'كل موظفين وفنيين المعمل', 'All lab staff & techs')}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-bold text-success">
            <span>{pickLang(lang, 'شغال حالياً', 'Active Now')}</span>
            <UserCheck size={17} className="text-success" />
          </div>
          <div className="font-num mt-1.5 text-2xl font-black text-success">{activeCount}</div>
          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'حساب نشط بالمعمل', 'Active accounts')}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
            <span>{pickLang(lang, 'غير شغال', 'Inactive')}</span>
            <WarningCircle size={17} style={{ color: 'var(--accent-coral-ink)' }} />
          </div>
          <div className="font-num mt-1.5 text-2xl font-black" style={{ color: 'var(--accent-coral-ink)' }}>{inactiveCount}</div>
          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'حساب موقوف / إجازة', 'Deactivated / paused')}
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            <span>{pickLang(lang, 'الوحدات والجودة', 'Units & Quality')}</span>
            <TrendUp size={17} style={{ color: 'var(--brand-teal-ink)' }} />
          </div>
          <div className="font-num mt-1.5 text-2xl font-black">{report?.totalUnitsProduced ?? 0}</div>
          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {report ? `${report.overallQualityRatePercent}% ${pickLang(lang, 'جودة', 'quality')}` : '—'}
          </div>
        </Card>

        <Card className="col-span-2 p-4 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--ink-muted)' }}>
            <span>{pickLang(lang, 'إجمالي الرواتب والمستحقات', 'Total Payroll')}</span>
            <Coins size={17} style={{ color: 'var(--accent-coral)' }} />
          </div>
          <div className="font-num mt-1.5 text-xl font-black" style={{ color: 'var(--brand-teal-ink)' }}>
            {money(report?.totalNetPayoutEgp ?? 0)}
          </div>
          <div className="mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(lang, 'الراتب الشهري محسوب على أيام الفترة المختارة', 'Monthly pay counts only the selected days', 'Salaire mensuel au prorata des jours choisis')}
          </div>
        </Card>
      </div>

      {/* Team Directory & Payroll Table */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--border-hairline)' }}>
          <h2 className="text-sm font-extrabold">
            {pickLang(lang, `قائمة فريق المعمل (${filteredRows.length})`, `Lab Team Directory (${filteredRows.length})`)}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', pickLang(lang, 'الكل', 'All')],
                ['active', pickLang(lang, `شغال (${activeCount})`, `Active (${activeCount})`)],
                ['inactive', pickLang(lang, `غير شغال (${inactiveCount})`, `Inactive (${inactiveCount})`)],
                ['techs', pickLang(lang, 'الفنيين والإنتاج', 'Technicians')],
                ['staff', pickLang(lang, 'الاستقبال والإدارة والموظفين', 'Admin & Reception')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                aria-pressed={teamFilter === k}
                onClick={() => setTeamFilter(k)}
                className="cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition"
                style={{
                  backgroundColor: teamFilter === k ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                  color: teamFilter === k ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-start text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-bold"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-subtle)', color: 'var(--ink-muted)' }}
              >
                <th className="px-4 py-3 text-start">{pickLang(lang, 'الموظف والوظيفة', 'Employee & Role')}</th>
                <th className="px-3 py-3 text-center">{pickLang(lang, 'الحالة', 'Status')}</th>
                <th className="px-3 py-3 text-start">{pickLang(lang, 'طريقة المرتب', 'Pay Mode')}</th>
                <th className="px-3 py-3 text-center">{pickLang(lang, 'حالات / وحدات', 'Cases / Units')}</th>
                <th className="px-3 py-3 text-center">{pickLang(lang, 'الجودة', 'Quality')}</th>
                <th className="px-3 py-3 text-end">{pickLang(lang, 'الراتب + العمولة', 'Salary + Comm.')}</th>
                <th className="px-3 py-3 text-end">{pickLang(lang, 'صافي المستحق', 'Net Payout')}</th>
                <th className="px-4 py-3 text-center">{pickLang(lang, 'إجراءات', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
              {filteredRows.map((row) => {
                const isTech = isProductionRole(row.role)
                const roleMeta = row.role ? ROLE_LABELS[row.role] : null
                const roleName = roleMeta ? pickLang(lang, roleMeta.ar, roleMeta.en, roleMeta.fr) : row.role || 'فني'
                const payMeta = PAY_MODEL_LABELS[row.payModel] ?? PAY_MODEL_LABELS[0]
                const active = row.isActive !== false
                const qualityColor = qualityClass(row.qualityRatePercent)

                return (
                  <tr key={row.technicianUserId} className={`hover:bg-black/[0.02] dark:hover:bg-white/[0.02] ${!active ? 'opacity-65' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-extrabold">{row.technicianName}</span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                        >
                          {roleName}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {row.specialtyLabel || roleName}
                        {row.phone ? ` · ${row.phone}` : ''}
                      </div>
                      {row.serviceBreakdown.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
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
                    <td className="px-3 py-3 text-center">
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: active ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                          color: active ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                        }}
                      >
                        {active ? pickLang(lang, 'شغال', 'Active') : pickLang(lang, 'غير شغال', 'Inactive')}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold">{pickLang(lang, payMeta.ar, payMeta.en, payMeta.fr)}</div>
                      {WEEKLY_MODELS.includes(row.payModel) && (
                        <div className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {money(row.weeklySalary ?? 0)} / {pickLang(lang, 'أسبوع', 'wk')}
                        </div>
                      )}
                      {PURE_UNIT_MODELS.includes(row.payModel) && (
                        <div className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {money(row.defaultRatePerUnit)} / {pickLang(lang, 'وحدة', 'unit')}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {isTech ? (
                        <>
                          <div className="font-num font-extrabold">{row.totalUnitsProduced} {pickLang(lang, 'وحدة', 'u')}</div>
                          <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {row.completedCasesCount} {pickLang(lang, 'مكتملة', 'done')}
                            {(row.activeCasesCount ?? 0) > 0 ? ` · ${row.activeCasesCount} ${pickLang(lang, 'جارية', 'active')}` : ''}
                          </div>
                        </>
                      ) : (
                        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {isTech ? (
                        <span className={`inline-block rounded-lg px-2 py-0.5 font-black ${qualityColor}`}>
                          {row.qualityRatePercent}%
                        </span>
                      ) : (
                        <span style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-end font-semibold">
                      {row.baseMonthlySalary > 0 && (
                        <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {pickLang(lang, 'راتب:', 'Salary:')} {money(row.baseMonthlySalary)}
                        </div>
                      )}
                      {row.grossCommissionAmount > 0 && <div>{pickLang(lang, 'عمولة:', 'Comm:')} {money(row.grossCommissionAmount)}</div>}
                      {row.remakeDeductionAmount > 0 && (
                        <div className="text-[10px] text-danger">-{money(row.remakeDeductionAmount)}</div>
                      )}
                      {row.baseMonthlySalary === 0 && row.grossCommissionAmount === 0 && <span style={{ color: 'var(--ink-muted)' }}>0</span>}
                    </td>
                    <td className="px-3 py-3 text-end font-num text-sm font-black" style={{ color: 'var(--brand-teal-ink)' }}>
                      {money(row.netPayoutAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            aria-label={pickLang(lang, `نظام راتب ${row.technicianName}`, `Pay plan for ${row.technicianName}`)}
                            onClick={() => openConfigModal(row.technicianUserId)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <GearSix size={13} />
                            {pickLang(lang, 'الراتب', 'Pay')}
                          </button>
                        )}
                        {canManage &&
                          (row.isSettledForPeriod ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-success-tint px-2.5 py-1.5 text-[11px] font-bold text-success">
                              <CheckCircle size={13} />
                              {pickLang(lang, 'مُرحّل للأرباح', 'In P&L')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={row.netPayoutAmount <= 0 || postExpenseMutation.isPending}
                              aria-label={pickLang(lang, `ترحيل راتب ${row.technicianName} للأرباح`, `Post ${row.technicianName}'s pay to P&L`)}
                              onClick={() => setPostTarget(row)}
                              title={pickLang(lang, 'اعتماد وترحيل الراتب إلى مصروفات الرواتب في الأرباح والخسائر', 'Post salary to P&L Expenses')}
                              className="btn-coral cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-40"
                            >
                              {pickLang(lang, 'ترحيل للأرباح', 'Post to P&L')}
                            </button>
                          ))}
                        {isOwner && (
                          <button
                            type="button"
                            disabled={toggleActiveMutation.isPending}
                            aria-label={active ? pickLang(lang, `إيقاف ${row.technicianName}`, `Pause ${row.technicianName}`) : pickLang(lang, `تشغيل ${row.technicianName}`, `Activate ${row.technicianName}`)}
                            onClick={() => toggleActiveMutation.mutate(row)}
                            className="btn-surface cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-bold"
                            style={{ color: active ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}
                          >
                            {active ? pickLang(lang, 'إيقاف', 'Pause') : pickLang(lang, 'تشغيل', 'Activate')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {reportQuery.isPending && isPeriodValid && (
                <tr>
                  <td colSpan={8} role="status" className="px-4 py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'جاري تحميل فريق المعمل...', 'Loading the lab team...')}
                  </td>
                </tr>
              )}
              {!reportQuery.isPending && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {pickLang(lang, 'لا يوجد موظفين في هذا التصنيف — اضغط «إضافة موظف» لإضافة فريق المعمل.', 'No team members match this filter.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Recent Posted Settlements */}
      {report && report.recentSettlements.length > 0 && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
              <Medal size={16} style={{ color: 'var(--brand-teal-ink)' }} />
              {pickLang(lang, 'الرواتب والمستحقات المرحّلة للأرباح والخسائر (P&L)', 'Salaries Posted to P&L')}
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.recentSettlements.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border p-3 text-xs"
                style={{ borderColor: 'var(--border-hairline)', background: 'var(--bg-surface-subtle)' }}
              >
                <div className="flex items-center justify-between font-extrabold">
                  <span>{s.technicianName}</span>
                  <span style={{ color: 'var(--brand-teal-ink)' }}>{money(s.netPayoutAmount)}</span>
                </div>
                <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {fmtDate(s.periodStartUtc)} → {fmtDate(s.periodEndUtc)}
                  {s.totalUnits > 0 ? ` · ${s.totalUnits} ${isAr ? 'وحدة' : 'u'}` : ''}
                </div>
                <div className="mt-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'بواسطة:', 'By:')} {s.postedByName}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Employee Compensation Plan Modal (Unit / Weekly / Monthly / Hybrid) */}
      {editingTechId && (
        <Modal
          open
          onClose={() => setEditingTechId(null)}
          dismissible={!saveConfigMutation.isPending}
          size="md"
          title={pickLang(lang, 'تحديد طريقة المرتب والمستحقات', 'Employee Pay & Salary Settings')}
          description={editingTechName}
          footer={
            <>
              <Button onClick={() => setEditingTechId(null)}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
              <Button variant="primary" loading={saveConfigMutation.isPending} onClick={() => saveConfigMutation.mutate()}>
                {pickLang(lang, 'حفظ نظام المرتب', 'Save Pay Plan')}
              </Button>
            </>
          }
        >
          <div className="space-y-3.5 text-xs">
            <Field label={pickLang(lang, 'طريقة حساب المرتب', 'Pay Mode')}>
              <select value={cfgPayModel} onChange={(e) => setCfgPayModel(Number(e.target.value))} className="ui-control w-full font-semibold">
                {Object.entries(PAY_MODEL_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {pickLang(lang, v.ar, v.en, v.fr)}
                  </option>
                ))}
              </select>
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {showMonthlyField && (
                <Field label={pickLang(lang, 'الراتب الشهري (ج.م)', 'Monthly Salary (EGP)')}>
                  <input type="number" min="0" dir="ltr" value={cfgBaseSalary} onChange={(e) => setCfgBaseSalary(e.target.value)} className="ui-control font-num w-full font-bold" />
                </Field>
              )}
              {showWeeklyField && (
                <Field label={pickLang(lang, 'الراتب الأسبوعي (ج.م / أسبوع)', 'Weekly Salary (EGP / week)')}>
                  <input type="number" min="0" dir="ltr" value={cfgWeeklySalary} onChange={(e) => setCfgWeeklySalary(e.target.value)} className="ui-control font-num w-full font-bold" />
                </Field>
              )}
              {showUnitField && (
                <Field label={pickLang(lang, 'سعر الوحدة / Unit (ج.م)', 'Rate per Unit (EGP)')}>
                  <input type="number" min="0" dir="ltr" value={cfgDefaultRate} onChange={(e) => setCfgDefaultRate(e.target.value)} className="ui-control font-num w-full font-bold" />
                </Field>
              )}
            </div>

            {showUnitField && (
              <div className="grid grid-cols-2 gap-3">
                <Field label={pickLang(lang, 'سياسة خصم الإعادة (Remake)', 'Remake Penalty')}>
                  <select value={cfgPenaltyModel} onChange={(e) => setCfgPenaltyModel(Number(e.target.value))} className="ui-control w-full font-semibold">
                    {Object.entries(PENALTY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {pickLang(lang, v.ar, v.en, v.fr)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={pickLang(lang, 'قيمة الخصم الثابت', 'Fixed Penalty (EGP)')}>
                  <input type="number" min="0" dir="ltr" value={cfgPenaltyVal} onChange={(e) => setCfgPenaltyVal(e.target.value)} className="ui-control font-num w-full font-bold" />
                </Field>
              </div>
            )}

            {cfgPayModel === PayModel.PerService && servicesQuery.data && servicesQuery.data.length > 0 && (
              <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="font-extrabold">{pickLang(lang, 'تخصيص سعر العمولة لكل نوع تركيبة:', 'Custom Rate per Service:')}</div>
                <div className="max-h-40 space-y-2 overflow-y-auto pe-1">
                  {servicesQuery.data.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{s.nameAr}</span>
                      <input
                        type="number"
                        min="0"
                        dir="ltr"
                        aria-label={pickLang(lang, `سعر الوحدة لـ ${s.nameAr}`, `Rate per unit for ${s.nameAr}`)}
                        placeholder={cfgDefaultRate}
                        value={cfgServiceRates[s.id] ?? ''}
                        onChange={(e) => setCfgServiceRates((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        className="ui-control font-num w-24 text-end font-bold"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Field label={pickLang(lang, 'ملاحظات', 'Notes')}>
              <input value={cfgNotes} onChange={(e) => setCfgNotes(e.target.value)} className="ui-control w-full" />
            </Field>
          </div>
        </Modal>
      )}

      {/* Posting pays the net amount in cash from the treasury, so it is confirmed first. */}
      <Modal
        open={postTarget !== null}
        onClose={() => setPostTarget(null)}
        dismissible={!postExpenseMutation.isPending}
        size="sm"
        title={pickLang(lang, 'تأكيد ترحيل الراتب', 'Confirm salary posting')}
        footer={
          <>
            <Button onClick={() => setPostTarget(null)}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
            <Button
              variant="primary"
              loading={postExpenseMutation.isPending}
              onClick={() => postTarget && postExpenseMutation.mutate(postTarget.technicianUserId)}
            >
              {pickLang(lang, 'تأكيد الترحيل', 'Post salary')}
            </Button>
          </>
        }
      >
        {postTarget && (
          <div className="space-y-2 text-sm">
            <p>
              {pickLang(lang, 'هيتسجل مصروف رواتب لـ', 'A salaries expense will be recorded for')} <strong>{postTarget.technicianName}</strong>{' '}
              {pickLang(lang, 'بمبلغ', 'of')} <strong className="font-num">{money(postTarget.netPayoutAmount)}</strong>
            </p>
            <p className="font-num text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(lang, 'عن الفترة', 'For the period')} <bdi dir="ltr">{fromDate} → {toDate}</bdi>
            </p>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(
                lang,
                'المبلغ بيتخصم نقدي من الخزنة ويظهر في الأرباح والخسائر، ومش هينفع ترحّل نفس الفترة تاني.',
                'It is paid in cash from the treasury, shows in P&L, and the same period cannot be posted again.',
              )}
            </p>
          </div>
        )}
      </Modal>

      {/* Quick Add Employee Modal (Owner Only) */}
      <Modal
        open={addEmpOpen}
        onClose={() => setAddEmpOpen(false)}
        dismissible={!addEmployeeMutation.isPending}
        size="md"
        title={pickLang(lang, 'إضافة موظف جديد لفريق المعمل', 'Add Lab Team Member')}
        footer={
          <>
            <Button onClick={() => setAddEmpOpen(false)}>{pickLang(lang, 'إلغاء', 'Cancel')}</Button>
            <Button
              variant="primary"
              icon={Plus}
              loading={addEmployeeMutation.isPending}
              disabled={!empName.trim() || !empEmail.trim() || empPassword.length < MIN_PASSWORD_LENGTH}
              onClick={() => addEmployeeMutation.mutate()}
            >
              {pickLang(lang, 'إضافة للفريق', 'Add Employee')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={pickLang(lang, 'الاسم بالكامل', 'Full Name')} required>
            <input value={empName} onChange={(e) => setEmpName(e.target.value)} placeholder={pickLang(lang, 'مثال: سارة أحمد — استقبال', 'e.g. Sara Ahmed')} className="ui-control w-full" />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={pickLang(lang, 'الوظيفة / الدور', 'Role')} required>
              <select value={empRole} onChange={(e) => setEmpRole(e.target.value)} className="ui-control w-full">
                {TEAM_ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {isAr ? r.ar : r.en}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={pickLang(lang, 'التخصص / المسمى (اختياري)', 'Title / Specialty')}>
              <input value={empSpecialty} onChange={(e) => setEmpSpecialty(e.target.value)} placeholder={pickLang(lang, 'مثال: استقبال / زيركون / مدير', 'Reception / Zirconia / Manager')} className="ui-control w-full" />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={pickLang(lang, 'البريد الإلكتروني', 'Email')} required>
              <input type="email" dir="ltr" value={empEmail} onChange={(e) => setEmpEmail(e.target.value)} className="ui-control w-full" />
            </Field>
            <Field label={pickLang(lang, 'رقم الهاتف', 'Phone')}>
              <input dir="ltr" value={empPhone} onChange={(e) => setEmpPhone(e.target.value)} placeholder="01xxxxxxxxx" className="ui-control w-full" />
            </Field>
          </div>
          <Field label={pickLang(lang, 'كلمة المرور (8 أحرف على الأقل)', 'Password (min 8 chars)')} required>
            <input type="password" dir="ltr" value={empPassword} onChange={(e) => setEmpPassword(e.target.value)} className="ui-control w-full" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
