import { openInvoicePdf } from '../api/documents'
import {
  CheckSquare,
  CurrencyDollar,
  FilePdf,
  FileXls,
  MagnifyingGlass,
  Plus,
  Printer,
  Prohibit,
  Receipt,
  Square,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import {
  CASE_STATUS_META,
  INVOICE_STATUS_META,
  InvoiceMode,
  InvoiceStatus,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  fmtDate,
  fmtMoney,
  pickLang,
} from '../api/enums'
import { PaginationBar } from '../components/PaginationBar'
import { PeriodFilterBar } from '../components/PeriodFilterBar'
import { createDefaultPeriodFilter, resolvePeriodBounds, type PeriodFilterValue } from '../lib/periodFilter'
import { ListRowsSkeleton } from '../components/Skeleton'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { pressable } from '../lib/pressable'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'
import { useResettablePage } from '../hooks/useResettablePage'

interface InvoiceSummaryDto {
  id: string
  invoiceNumber: string
  invoiceMode: number
  documentType: number
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  issueDateUtc: string
  dueDateUtc: string
  status: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  lineCount: number
}

interface DoctorOptionDto {
  id: string
  code: string
  fullNameAr: string
  phone: string
  uninvoicedCasesCount: number
}

interface UninvoicedCaseDto {
  id: string
  caseNumber: string
  patientName: string
  clinicName?: string | null
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  createdAtUtc: string
  dueDateUtc: string
  totalAmount?: number | null
}

interface InvoicesViewProps {
  lang: Lang
  financeLocked: boolean
}

export function InvoicesView({ lang, financeLocked }: InvoicesViewProps) {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'registry' | 'builder'>('registry')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const INVOICES_PAGE_SIZE = 25
  const [modeFilter, setModeFilter] = useState<'all' | 'consolidated' | 'single'>('all')
  const [registryPeriod, setRegistryPeriod] = useState<PeriodFilterValue>(() => createDefaultPeriodFilter())

  // Selective Case Billing Builder state
  const [builderDoctorSearch, setBuilderDoctorSearch] = useState('')
  const [builderDoctorId, setBuilderDoctorId] = useState('')
  const [builderPeriod, setBuilderPeriod] = useState<PeriodFilterValue>(() => createDefaultPeriodFilter())
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([])
  const [builderDiscount, setBuilderDiscount] = useState('0')
  const [builderNotes, setBuilderNotes] = useState('')
  const [justIssuedInv, setJustIssuedInv] = useState<{ id: string; invoiceNumber: string } | null>(null)

  const registryBounds = useMemo(() => resolvePeriodBounds(registryPeriod, lang), [registryPeriod, lang])
  const builderBounds = useMemo(() => resolvePeriodBounds(builderPeriod, lang), [builderPeriod, lang])

  // Any change to these filters starts again from the first page.
  const [page, setPage] = useResettablePage(JSON.stringify([debouncedSearch, registryBounds.fromIso, registryBounds.toIso]))
  const [payTarget, setPayTarget] = useState<InvoiceSummaryDto | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState<number>(PaymentMethod.Cash)
  const [payRef, setPayRef] = useState('')
  const [voidTarget, setVoidTarget] = useState<InvoiceSummaryDto | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 4000)
  }

  const invoicesQuery = useQuery({
    queryKey: ['invoices', page, debouncedSearch, registryBounds.fromIso, registryBounds.toIso],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page), pageSize: String(INVOICES_PAGE_SIZE) })
      if (debouncedSearch.trim()) p.set('q', debouncedSearch.trim())
      if (registryBounds.fromIso) p.set('fromDate', registryBounds.fromIso)
      if (registryBounds.toIso) p.set('toDate', registryBounds.toIso)
      return authedJson<{ items: InvoiceSummaryDto[]; totalCount: number }>(`/api/v1/invoices?${p.toString()}`)
    },
    placeholderData: (prev) => prev,
  })

  const doctorsQuery = useQuery({
    queryKey: ['doctors-for-invoice-builder'],
    queryFn: () => authedJson<{ items: DoctorOptionDto[] }>('/api/v1/doctors?pageSize=100'),
    enabled: activeTab === 'builder',
  })

  const allDoctors = useMemo(() => doctorsQuery.data?.items ?? [], [doctorsQuery.data])
  const filteredBuilderDoctors = useMemo(() => {
    const q = builderDoctorSearch.trim().toLowerCase()
    if (!q) return allDoctors
    return allDoctors.filter(
      (d) =>
        (d.code ?? '').toLowerCase().includes(q) ||
        d.fullNameAr.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q),
    )
  }, [allDoctors, builderDoctorSearch])

  // The builder starts on the first doctor with unbilled cases.
  if (activeTab === 'builder' && !builderDoctorId && allDoctors.length > 0) {
    setBuilderDoctorId((allDoctors.find((d) => d.uninvoicedCasesCount > 0) ?? allDoctors[0]).id)
  }

  const builderCasesQuery = useQuery({
    queryKey: ['invoice-builder-cases', builderDoctorId, builderBounds.fromIso, builderBounds.toIso],
    queryFn: () => {
      const p = new URLSearchParams({
        doctorId: builderDoctorId,
        billingState: 'uninvoiced',
        pageSize: '100',
      })
      if (builderBounds.fromIso) p.set('fromDate', builderBounds.fromIso)
      if (builderBounds.toIso) p.set('toDate', builderBounds.toIso)
      return authedJson<{ items: UninvoicedCaseDto[] }>(`/api/v1/cases?${p.toString()}`)
    },
    enabled: activeTab === 'builder' && Boolean(builderDoctorId),
  })

  const builderCases = useMemo(() => builderCasesQuery.data?.items ?? [], [builderCasesQuery.data])

  // A ticked case that is no longer listed (other doctor, other period) does not count.
  const validSelectedIds = useMemo(
    () => selectedCaseIds.filter((id) => builderCases.some((c) => c.id === id)),
    [selectedCaseIds, builderCases],
  )

  const selectedCasesTotal = useMemo(
    () =>
      builderCases
        .filter((c) => validSelectedIds.includes(c.id))
        .reduce((sum, c) => sum + (c.totalAmount ?? 0), 0),
    [builderCases, validSelectedIds],
  )

  const toggleBuilderCase = (id: string) =>
    setSelectedCaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['invoice-builder-cases'] })
    void queryClient.invalidateQueries({ queryKey: ['doctor-invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['doctor-cases'] })
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    void queryClient.invalidateQueries({ queryKey: ['doctors'] })
  }

  const issueSelectedMutation = useMutation({
    mutationFn: () =>
      authedJson<{ id: string; invoiceNumber: string }>('/api/v1/invoices/consolidated', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: builderDoctorId,
          caseIds: validSelectedIds,
          discountAmount: Math.max(0, Number(builderDiscount) || 0),
          notes: builderNotes.trim() || null,
        }),
      }),
    onSuccess: (created) => {
      setSelectedCaseIds([])
      setBuilderDiscount('0')
      setBuilderNotes('')
      setJustIssuedInv(created)
      invalidate()
      showToast(
        pickLang(
          lang,
          `تم إصدار الفاتورة ${created.invoiceNumber} للحالات المحددة بنجاح ✓`,
          `Invoice ${created.invoiceNumber} issued for selected cases ✓`,
          `Facture ${created.invoiceNumber} émise ✓`,
        ),
      )
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Invoice error'),
  })

  const payMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/payments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: payTarget!.doctorId,
          amount: Number(payAmount),
          method: payMethod,
          referenceNumber: payRef.trim() || null,
          autoAllocateFifo: false,
          manualAllocations: [{ invoiceId: payTarget!.id, amount: Number(payAmount) }],
        }),
      }),
    onSuccess: () => {
      setPayTarget(null)
      setPayAmount('')
      setPayRef('')
      invalidate()
      showToast(lang === 'ar' ? 'تم تسجيل الدفعة وترحيل القيد المحاسبي بنجاح.' : 'Payment recorded and journal posted.')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Payment error'),
  })

  const voidMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/invoices/${voidTarget!.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason: voidReason.trim() }),
      }),
    onSuccess: () => {
      setVoidTarget(null)
      setVoidReason('')
      invalidate()
      showToast(lang === 'ar' ? 'تم إلغاء الفاتورة وعكس القيد المحاسبي وإتاحة الحالات للفوترة.' : 'Invoice voided and reversed cleanly.')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Void failed'),
  })

  const allInvoices = invoicesQuery.data?.items ?? []
  const invoices = allInvoices.filter((inv) => {
    if (modeFilter === 'consolidated') return inv.invoiceMode === InvoiceMode.Consolidated
    if (modeFilter === 'single') return inv.invoiceMode === InvoiceMode.SingleCase
    return true
  })

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          {toast}
        </div>
      )}

      {/* Primary Mode Switcher: Issued Registry vs Selective Case Invoicing Builder */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('registry')}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold transition"
          style={{
            background: activeTab === 'registry' ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
            color: activeTab === 'registry' ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <Receipt size={15} />
          {pickLang(lang, 'سجل الفواتير الصادرة', 'Issued Invoices', 'Factures émises')}
        </button>
        <button
          type="button"
          onClick={() => {
            setJustIssuedInv(null)
            setActiveTab('builder')
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold transition"
          style={{
            background: activeTab === 'builder' ? 'var(--accent-coral)' : 'var(--bg-surface-1)',
            color: activeTab === 'builder' ? '#FFFFFF' : 'var(--accent-coral-ink)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          <Plus size={15} />
          {pickLang(lang, 'اختيار حالات وإصدار فاتورة', 'Select Cases & Issue Invoice', 'Sélectionner des cas')}
        </button>
      </div>

      {activeTab === 'builder' ? (
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold">
                {pickLang(lang, 'إصدار فاتورة لحالات محددة (Selection)', 'Selective Case Invoicing', 'Facturation sélective')}
              </h2>
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {pickLang(
                  lang,
                  'اختر الدكتور والفترة (أسبوع / شهر / شهر معين / عدد أيام) ثم علّم على الحالات المطلوب فوترتها فقط.',
                  'Pick doctor & period, then check ONLY the specific cases you want to include in this invoice.',
                )}
              </p>
            </div>
            {justIssuedInv && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 text-xs" style={{ backgroundColor: 'var(--semantic-success-bg)', borderColor: 'var(--semantic-success)' }}>
                <bdi dir="ltr" className="font-mono-code font-bold">{justIssuedInv.invoiceNumber}</bdi>
                <button
                  type="button"
                  onClick={() => void openInvoicePdf(justIssuedInv.id, 'invoice', lang)}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                >
                  <FilePdf size={13} style={{ color: 'var(--accent-coral)' }} /> {pickLang(lang, 'الفاتورة A4', 'Invoice A4')}
                </button>
                <button
                  type="button"
                  onClick={() => void openInvoicePdf(justIssuedInv.id, 'receipt', lang)}
                  className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                >
                  <Printer size={13} /> {pickLang(lang, 'الإيصال', 'Receipt')}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5">
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-2"
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
                <input
                  value={builderDoctorSearch}
                  onChange={(e) => {
                    const v = e.target.value
                    setBuilderDoctorSearch(v)
                    const exact = allDoctors.find((d) => (d.code ?? '').toLowerCase() === v.trim().toLowerCase())
                    if (exact) setBuilderDoctorId(exact.id)
                  }}
                  placeholder={pickLang(lang, 'بحث بكود الدكتور أو الاسم أو الهاتف...', 'Search doctor code, name, phone...')}
                  className="w-full bg-transparent text-xs"
                />
              </div>
            </div>
            <div className="md:col-span-7">
              <select
                value={builderDoctorId}
                onChange={(e) => {
                  setBuilderDoctorId(e.target.value)
                  setSelectedCaseIds([])
                }}
                className="ui-control w-full"
              >
                {filteredBuilderDoctors.length === 0 && (
                  <option value="">{pickLang(lang, 'لا يوجد دكتور مطابق', 'No matching doctor')}</option>
                )}
                {filteredBuilderDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.code}] {d.fullNameAr} — {d.uninvoicedCasesCount} {pickLang(lang, 'حالة غير مفوترة', 'uninvoiced')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <PeriodFilterBar lang={lang} value={builderPeriod} onChange={setBuilderPeriod} compact />

          {/* Selection Action Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 text-xs"
            style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedCaseIds(
                    validSelectedIds.length === builderCases.length && builderCases.length > 0
                      ? []
                      : builderCases.map((c) => c.id),
                  )
                }
                className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold"
              >
                {validSelectedIds.length > 0 && validSelectedIds.length === builderCases.length ? (
                  <CheckSquare size={14} style={{ color: 'var(--brand-teal-ink)' }} />
                ) : (
                  <Square size={14} />
                )}
                {validSelectedIds.length === builderCases.length && builderCases.length > 0
                  ? pickLang(lang, 'إلغاء تحديد الكل', 'Deselect All')
                  : pickLang(lang, `تحديد الكل (${builderCases.length})`, `Select All (${builderCases.length})`)}
              </button>
              <span className="font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                {pickLang(lang, `المحدد: ${validSelectedIds.length} حالة`, `Selected: ${validSelectedIds.length} case(s)`)}
              </span>
              <span className={`font-num font-extrabold ${financeLocked ? 'finance-blur' : ''}`}>
                · {fmtMoney(selectedCasesTotal, lang)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={0}
                value={builderDiscount}
                onChange={(e) => setBuilderDiscount(e.target.value)}
                placeholder={pickLang(lang, 'خصم إضافي', 'Extra discount')}
                className="ui-control font-num h-8 w-28 text-xs"
                title={pickLang(lang, 'خصم إضافي على الفاتورة (ج.م)', 'Extra invoice discount (EGP)')}
              />
              <input
                value={builderNotes}
                onChange={(e) => setBuilderNotes(e.target.value)}
                placeholder={pickLang(lang, 'ملاحظة الفاتورة (اختياري)', 'Invoice note (optional)')}
                className="ui-control h-8 w-44 text-xs"
              />
              <button
                type="button"
                disabled={validSelectedIds.length === 0 || issueSelectedMutation.isPending}
                onClick={() => issueSelectedMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <Receipt size={14} />
                {issueSelectedMutation.isPending
                  ? pickLang(lang, 'جاري الإصدار...', 'Issuing...')
                  : pickLang(lang, `إصدار فاتورة للمحدد (${validSelectedIds.length})`, `Issue Invoice (${validSelectedIds.length})`)}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="w-10 px-3 py-2.5 text-center">#</th>
                  <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'الحالة والتاريخ', 'Case & Date')}</th>
                  <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'المريض والعيادة', 'Patient & Clinic')}</th>
                  <th className="px-3 py-2.5 text-start font-bold">{pickLang(lang, 'التركيبة والأسنان', 'Restoration & Teeth')}</th>
                  <th className="px-3 py-2.5 text-end font-bold">{pickLang(lang, 'القيمة', 'Amount')}</th>
                </tr>
              </thead>
              <tbody>
                {builderCasesQuery.isLoading ? (
                  <tr>
                    <td colSpan={5} className="p-4"><ListRowsSkeleton rows={4} /></td>
                  </tr>
                ) : builderCases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                      {pickLang(lang, 'لا توجد حالات غير مفوترة لهذا الدكتور في الفترة المختارة.', 'No uninvoiced cases for this doctor in the selected period.')}
                    </td>
                  </tr>
                ) : (
                  builderCases.map((c) => {
                    const checked = validSelectedIds.includes(c.id)
                    const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
                    return (
                      <tr
                        key={c.id}
                        {...pressable(() => toggleBuilderCase(c.id))}
                        // A selection row: Tab reaches it, Space or Enter ticks it, and it is read out as checked or not.
                        role="checkbox"
                        aria-checked={checked}
                        aria-label={`${c.caseNumber} · ${c.patientName}`}
                        className="cursor-pointer border-b transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: checked ? 'var(--bg-teal-tint)' : undefined,
                        }}
                      >
                        <td className="px-3 py-2.5 text-center">
                          {checked ? <CheckSquare size={16} style={{ color: 'var(--brand-teal-ink)' }} /> : <Square size={16} />}
                        </td>
                        <td className="px-3 py-2.5">
                          <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>{c.caseNumber}</bdi>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(c.createdAtUtc)}</span>
                            <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                              {lang === 'ar' ? st.ar : st.en}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold">{c.patientName}</p>
                          {c.clinicName && <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{c.clinicName}</p>}
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold">{lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn}</p>
                          <p className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            FDI: {c.toothNumbersSummary || '—'} · {c.totalUnits}u · {c.primaryShade}
                          </p>
                        </td>
                        <td className={`px-3 py-2.5 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                          {fmtMoney(c.totalAmount ?? 0, lang)}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <>
      {/* Search, Period & Mode Filter Header */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt size={20} style={{ color: 'var(--brand-teal-ink)' }} />
            <h2 className="font-display text-base font-bold">
              {lang === 'ar' ? `سجل الفواتير الصادرة (${invoices.length})` : `Issued Invoices Registry (${invoices.length})`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex min-w-[210px] items-center gap-2 rounded-xl border px-3 py-1.5"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث برقم الفاتورة أو كود / اسم الدكتور...' : 'Search invoice #, doctor code or name...'}
                className="w-full bg-transparent text-xs"
              />
            </div>

            {(
              [
                ['all', lang === 'ar' ? 'الكل' : 'All'],
                ['consolidated', lang === 'ar' ? 'مجمّعة' : 'Consolidated'],
                ['single', lang === 'ar' ? 'منفردة' : 'Single'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setModeFilter(k)}
                className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                style={{
                  background: modeFilter === k ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                  color: modeFilter === k ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                }}
              >
                {lbl}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                const qp = new URLSearchParams()
                if (registryBounds.fromIso) qp.set('from', registryBounds.fromIso)
                if (registryBounds.toIso) qp.set('to', registryBounds.toIso)
                const qs = qp.toString()
                void downloadAuthedFile(
                  `/api/v1/invoices/export-excel${qs ? `?${qs}` : ''}`,
                  `Denttag-Invoices-${new Date().toISOString().slice(0, 10)}.xlsx`,
                )
              }}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
              style={{ color: 'var(--semantic-success)' }}
            >
              <FileXls size={16} />
              {lang === 'ar' ? 'تصدير Excel' : 'Export Excel'}
            </button>
          </div>
        </div>

        <PeriodFilterBar lang={lang} value={registryPeriod} onChange={setRegistryPeriod} compact />
      </Card>

      {/* Mobile Native Invoices Cards (<md) */}
      <div className="space-y-3 md:hidden">
        {invoicesQuery.isLoading ? (
          <ListRowsSkeleton rows={5} />
        ) : invoices.length === 0 ? (
          <Card className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {lang === 'ar' ? 'لا توجد فواتير صادرة بعد.' : 'No invoices issued yet.'}
          </Card>
        ) : (
          invoices.map((inv) => {
            const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[1]
            return (
              <Card key={inv.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <bdi dir="ltr" className="font-mono-code text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {inv.invoiceNumber}
                    </bdi>
                    <p className="mt-0.5 text-sm font-bold">{inv.doctorNameAr}</p>
                    <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {inv.invoiceMode === InvoiceMode.Consolidated
                        ? lang === 'ar'
                          ? `مجمّعة (${inv.lineCount})`
                          : `Consolidated (${inv.lineCount})`
                        : lang === 'ar'
                          ? 'حالة مفردة'
                          : 'Single Case'}{' '}
                      · {fmtDate(inv.issueDateUtc)}
                    </p>
                  </div>
                  <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                    {lang === 'ar' ? st.ar : st.en}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'الإجمالي' : 'Total'}</p>
                    <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(inv.totalAmount, lang)}</p>
                  </div>
                  <div>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'المتبقي' : 'Balance'}</p>
                    <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: inv.balanceDue > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                      {fmtMoney(inv.balanceDue, lang)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void openInvoicePdf(inv.id, 'receipt', lang)}
                    className="btn-coral inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                  >
                    <Printer size={14} /> {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void openInvoicePdf(inv.id, 'invoice', lang)}
                    className="btn-surface inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold"
                  >
                    <FilePdf size={14} style={{ color: 'var(--accent-coral)' }} /> {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
                  </button>
                  {inv.status !== InvoiceStatus.Voided && inv.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayTarget(inv)
                        setPayAmount(String(inv.balanceDue))
                      }}
                      className="inline-flex flex-1 justify-center cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-bold text-white"
                      style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                    >
                      <CurrencyDollar size={13} /> {lang === 'ar' ? 'تحصيل' : 'Pay'}
                    </button>
                  )}
                </div>
              </Card>
            )
          })
        )}
      </div>

      {/* Desktop / Tablet Invoices Table (md+) */}
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الدكتور' : 'Doctor'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'النوع / التاريخ' : 'Mode / Date'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'المتبقي' : 'Balance'}</th>
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'تحميل PDF / تحصيل' : 'PDF / Pay'}</th>
              </tr>
            </thead>
            <tbody>
              {invoicesQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="p-4">
                    <ListRowsSkeleton rows={5} />
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'لا توجد فواتير صادرة بعد — أصدر فاتورة من شاشة الحالات أو الدكاترة.' : 'No invoices issued yet.'}
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[1]
                  return (
                    <tr key={inv.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                      <td className="px-4 py-3">
                        <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {inv.invoiceNumber}
                        </bdi>
                      </td>
                      <td className="px-4 py-3 font-semibold">{inv.doctorNameAr}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                          {inv.invoiceMode === InvoiceMode.Consolidated
                            ? lang === 'ar'
                              ? `مجمّعة (${inv.lineCount})`
                              : `Consolidated (${inv.lineCount})`
                            : lang === 'ar'
                              ? 'حالة مفردة'
                              : 'Single Case'}
                        </span>
                        <p className="font-num mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {fmtDate(inv.issueDateUtc)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                          {lang === 'ar' ? st.ar : st.en}
                        </span>
                      </td>
                      <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                        {fmtMoney(inv.totalAmount, lang)}
                      </td>
                      <td className={`px-4 py-3 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`} style={{ color: inv.balanceDue > 0 ? 'var(--accent-coral-ink)' : 'var(--semantic-success)' }}>
                        {fmtMoney(inv.balanceDue, lang)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title={pickLang(lang, 'إيصال استلام الحالات (80mm)', 'Cases receipt (80mm)', 'Reçu des cas (80mm)')}
                            onClick={() => void openInvoicePdf(inv.id, 'receipt', lang)}
                            className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                          >
                            <Printer size={13} />
                            {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                          </button>
                          <button
                            type="button"
                            title={pickLang(lang, 'الفاتورة (A4)', 'Invoice (A4)', 'Facture (A4)')}
                            onClick={() => void openInvoicePdf(inv.id, 'invoice', lang)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                          >
                            <FilePdf size={14} style={{ color: 'var(--accent-coral)' }} />
                            {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
                          </button>
                          {inv.status !== InvoiceStatus.Voided && inv.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayTarget(inv)
                                setPayAmount(String(inv.balanceDue))
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold text-white"
                              style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                            >
                              <CurrencyDollar size={12} />
                              {lang === 'ar' ? 'تحصيل' : 'Pay'}
                            </button>
                          )}
                          {inv.status !== InvoiceStatus.Voided && inv.paidAmount === 0 && (
                            <button
                              type="button"
                              title={lang === 'ar' ? 'إلغاء الفاتورة' : 'Void Invoice'}
                              onClick={() => setVoidTarget(inv)}
                              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                              style={{ color: 'var(--accent-coral-ink)' }}
                            >
                              <Prohibit size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <PaginationBar
        lang={lang}
        page={page}
        pageSize={INVOICES_PAGE_SIZE}
        totalCount={invoicesQuery.data?.totalCount ?? invoices.length}
        onPageChange={setPage}
        isFetching={invoicesQuery.isFetching}
      />
        </>
      )}

      <Modal
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        dismissible={!payMutation.isPending}
        size="sm"
        title={lang === 'ar' ? `تحصيل دفعة — ${payTarget?.invoiceNumber ?? ''}` : `Record payment — ${payTarget?.invoiceNumber ?? ''}`}
        description={
          payTarget
            ? lang === 'ar'
              ? `المتبقي على الفاتورة: ${payTarget.balanceDue.toLocaleString('en-US')} ج.م`
              : `Balance due: EGP ${payTarget.balanceDue.toLocaleString('en-US')}`
            : undefined
        }
        footer={
          <>
            <Button onClick={() => setPayTarget(null)} disabled={payMutation.isPending}>
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button variant="primary" loading={payMutation.isPending} disabled={!Number(payAmount)} onClick={() => payMutation.mutate()}>
              {lang === 'ar' ? 'تأكيد التحصيل وترحيل القيد' : 'Confirm payment'}
            </Button>
          </>
        }
      >
        {payTarget && (
          <div className="space-y-3">
            <Field label={lang === 'ar' ? 'المبلغ المدفوع (ج.م)' : 'Amount paid (EGP)'} required>
              <input
                type="number"
                min={1}
                max={payTarget.balanceDue}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="ui-control font-num font-bold"
              />
            </Field>
            <Field label={lang === 'ar' ? 'طريقة الدفع' : 'Payment method'}>
              <select value={payMethod} onChange={(e) => setPayMethod(Number(e.target.value))} className="ui-control">
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? v.ar : v.en}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={lang === 'ar' ? 'رقم مرجع التحويل / InstaPay' : 'Reference #'} hint={lang === 'ar' ? 'اختياري' : 'Optional'}>
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className="ui-control" />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={voidTarget !== null}
        onClose={() => setVoidTarget(null)}
        dismissible={!voidMutation.isPending}
        size="sm"
        title={lang === 'ar' ? `إلغاء الفاتورة ${voidTarget?.invoiceNumber ?? ''}` : `Void invoice ${voidTarget?.invoiceNumber ?? ''}`}
        description={lang === 'ar' ? 'هيتعمل قيد عكسي للفاتورة، والإلغاء مش بيترجع.' : 'A reversing entry is posted. Voiding cannot be undone.'}
        footer={
          <>
            <Button onClick={() => setVoidTarget(null)} disabled={voidMutation.isPending}>
              {lang === 'ar' ? 'تراجع' : 'Cancel'}
            </Button>
            <Button variant="danger" loading={voidMutation.isPending} disabled={!voidReason.trim()} onClick={() => voidMutation.mutate()}>
              {lang === 'ar' ? 'تأكيد الإلغاء' : 'Confirm void'}
            </Button>
          </>
        }
      >
        <Field label={lang === 'ar' ? 'سبب الإلغاء' : 'Reason'} required>
          <input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className="ui-control" />
        </Field>
      </Modal>
    </div>
  )
}
