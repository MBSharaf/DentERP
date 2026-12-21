import { openInvoicePdf } from '../api/documents'
import {
  CheckSquare,
  DownloadSimple,
  FilePdf,
  FileText,
  FileXls,
  FloppyDisk,
  MagnifyingGlass,
  MapPin,
  PencilSimple,
  Plus,
  Printer,
  Receipt,
  Square,
  Stethoscope,
  Trash,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, useMemo } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import { DoctorPortalAccess } from '../components/DoctorPortalAccess'
import { PaginationBar } from '../components/PaginationBar'
import { PeriodFilterBar } from '../components/PeriodFilterBar'
import { createDefaultPeriodFilter, resolvePeriodBounds, type PeriodFilterValue } from '../lib/periodFilter'
import { ListRowsSkeleton } from '../components/Skeleton'
import { useAuth } from '../context/useAuth'
import { useDebounce } from '../hooks/useDebounce'
import { CASE_STATUS_META, INVOICE_STATUS_META, InvoiceMode, InvoiceStatus, fmtDate, fmtMoney, pickLang } from '../api/enums'
import { Card } from '../components/ui/Card'
import type { Lang } from '../i18n/translations'
import { Button } from '../components/ui/Button'
import { Modal } from '../components/ui/Modal'
import { pressable } from '../lib/pressable'
import { useResettablePage } from '../hooks/useResettablePage'
import { useOnValueChange } from '../hooks/useOnValueChange'

interface DoctorClinicDto {
  id: string
  name: string
  governorate: string
  city: string
  address: string
  phone?: string | null
  isDefault: boolean
}

interface DoctorSummaryDto {
  id: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  defaultClinicName?: string | null
  defaultClinicAddress?: string | null
  clinics?: DoctorClinicDto[]
  totalCasesCount: number
  activeCasesCount: number
  uninvoicedCasesCount: number
  balanceDue: number
}

interface DoctorDetailDto {
  id: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  whatsApp?: string | null
  openingBalance: number
  clinics: DoctorClinicDto[]
  priceList: {
    labServiceId: string
    serviceNameAr: string
    serviceNameEn: string
    labDefaultPrice: number
    customPrice?: number | null
    effectivePrice: number
  }[]
}

interface DoctorCaseDto {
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
  dueDateUtc: string
  totalAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
}

interface DoctorInvoiceDto {
  id: string
  invoiceNumber: string
  invoiceMode: number
  issueDateUtc: string
  dueDateUtc: string
  status: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  lineCount: number
}

interface DoctorStatementDto {
  openingBalance: number
  totalInvoiced: number
  totalPaid: number
  closingBalance: number
  entries: {
    dateUtc: string
    reference: string
    type: string
    description: string
    debit: number
    credit: number
    runningBalance: number
  }[]
}

interface DoctorsViewProps {
  lang: Lang
  financeLocked: boolean
  initialDoctorId?: string | null
  onOpenCase: (caseId: string) => void
}

export function DoctorsView({ lang, financeLocked, initialDoctorId, onOpenCase }: DoctorsViewProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const isLabOwner = user?.role === 'LabOwner'
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const DOCTORS_PAGE_SIZE = 30
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(initialDoctorId ?? null)
  const [activeTab, setActiveTab] = useState<'cases' | 'invoices' | 'prices' | 'statement' | 'clinics'>('cases')
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([])
  const [casesPeriod, setCasesPeriod] = useState<PeriodFilterValue>(() => createDefaultPeriodFilter())
  const [invoicesPeriod, setInvoicesPeriod] = useState<PeriodFilterValue>(() => createDefaultPeriodFilter())
  const casesBounds = useMemo(() => resolvePeriodBounds(casesPeriod, lang), [casesPeriod, lang])
  const invoicesBounds = useMemo(() => resolvePeriodBounds(invoicesPeriod, lang), [invoicesPeriod, lang])
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({})
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Add Doctor form (Code optional + Arabic name + Clinic Name)
  const [docCode, setDocCode] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [phone, setPhone] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [clinicGov, setClinicGov] = useState('القاهرة')
  const [clinicCity, setClinicCity] = useState('')
  const [clinicAddr, setClinicAddr] = useState('')

  // Edit Doctor modal (Code + Name + Phone + WhatsApp)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editCode, setEditCode] = useState('')
  const [editNameAr, setEditNameAr] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editWhatsApp, setEditWhatsApp] = useState('')

  // Add Clinic Branch form
  const [branchName, setBranchName] = useState('')
  const [branchGov, setBranchGov] = useState('القاهرة')
  const [branchCity, setBranchCity] = useState('')
  const [branchAddr, setBranchAddr] = useState('')
  const [branchPhone, setBranchPhone] = useState('')

  useOnValueChange(initialDoctorId, (id) => {
    if (id) setSelectedDoctorId(id)
  })

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3500)
  }

  // Any change to these filters starts again from the first page.
  const [page, setPage] = useResettablePage(JSON.stringify([debouncedSearch]))

  const doctorsQuery = useQuery({
    queryKey: ['doctors', page, debouncedSearch],
    queryFn: () =>
      authedJson<{ items: DoctorSummaryDto[]; totalCount: number }>(
        `/api/v1/doctors?page=${page}&pageSize=${DOCTORS_PAGE_SIZE}${debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : ''}`,
      ),
    placeholderData: (prev) => prev,
  })

  const doctors = useMemo(() => doctorsQuery.data?.items ?? [], [doctorsQuery.data])

  // The first doctor is selected until the user picks one.
  if (!selectedDoctorId && doctors.length > 0) setSelectedDoctorId(doctors[0].id)

  const detailQuery = useQuery({
    queryKey: ['doctor-detail', selectedDoctorId],
    queryFn: () => authedJson<DoctorDetailDto>(`/api/v1/doctors/${selectedDoctorId}`),
    enabled: Boolean(selectedDoctorId),
  })

  const doctorCasesQuery = useQuery({
    queryKey: ['doctor-cases', selectedDoctorId, casesBounds.fromIso, casesBounds.toIso],
    queryFn: () => {
      const p = new URLSearchParams({ doctorId: selectedDoctorId!, pageSize: '100' })
      if (casesBounds.fromIso) p.set('fromDate', casesBounds.fromIso)
      if (casesBounds.toIso) p.set('toDate', casesBounds.toIso)
      return authedJson<{ items: DoctorCaseDto[] }>(`/api/v1/cases?${p.toString()}`)
    },
    enabled: Boolean(selectedDoctorId),
  })

  // Permanently fetch doctor's issued invoices (period-filtered) so Consolidated Invoices can ALWAYS be re-downloaded!
  const doctorInvoicesQuery = useQuery({
    queryKey: ['doctor-invoices', selectedDoctorId, invoicesBounds.fromIso, invoicesBounds.toIso],
    queryFn: () => {
      const p = new URLSearchParams({ doctorId: selectedDoctorId!, pageSize: '100' })
      if (invoicesBounds.fromIso) p.set('fromDate', invoicesBounds.fromIso)
      if (invoicesBounds.toIso) p.set('toDate', invoicesBounds.toIso)
      return authedJson<{ items: DoctorInvoiceDto[] }>(`/api/v1/invoices?${p.toString()}`)
    },
    enabled: Boolean(selectedDoctorId),
  })

  const statementQuery = useQuery({
    queryKey: ['doctor-statement', selectedDoctorId],
    queryFn: () => authedJson<DoctorStatementDto>(`/api/v1/doctors/${selectedDoctorId}/statement`),
    enabled: Boolean(selectedDoctorId && activeTab === 'statement'),
  })

  useOnValueChange(detailQuery.data, () => {
    if (detailQuery.data?.priceList) {
      const next: Record<string, string> = {}
      for (const p of detailQuery.data.priceList) {
        next[p.labServiceId] = p.customPrice != null ? String(p.customPrice) : ''
      }
      setPriceDraft(next)
    }
    setSelectedCaseIds([])
  })

  const addDoctorMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorDetailDto>('/api/v1/doctors', {
        method: 'POST',
        body: JSON.stringify({
          code: docCode.trim() || null,
          fullNameAr: nameAr.trim(),
          phone: phone.trim(),
          initialClinicName: clinicName.trim() || (lang === 'ar' ? 'العيادة الرئيسية' : 'Main Clinic'),
          initialClinicGovernorate: clinicGov.trim() || 'القاهرة',
          initialClinicCity: clinicCity.trim() || 'القاهرة',
          initialClinicAddress: clinicAddr.trim(),
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      setSelectedDoctorId(created.id)
      setAddModalOpen(false)
      setDocCode('')
      setNameAr('')
      setPhone('')
      setClinicName('')
      setClinicCity('')
      setClinicAddr('')
      showToast(lang === 'ar' ? `تم تسجيل الدكتور بكود ${created.code} بنجاح.` : `Doctor added (${created.code}).`)
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const updateDoctorMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorDetailDto>(`/api/v1/doctors/${selectedDoctorId}`, {
        method: 'PUT',
        body: JSON.stringify({
          code: editCode.trim() || null,
          fullNameAr: editNameAr.trim(),
          phone: editPhone.trim(),
          whatsApp: editWhatsApp.trim() || null,
          openingBalance: detailQuery.data?.openingBalance ?? 0,
        }),
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', selectedDoctorId] })
      setEditModalOpen(false)
      showToast(pickLang(lang, `تم تحديث بيانات الدكتور (${updated.code}) ✓`, `Doctor updated (${updated.code}) ✓`))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const addClinicBranchMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorClinicDto>(`/api/v1/doctors/${selectedDoctorId}/clinics`, {
        method: 'POST',
        body: JSON.stringify({
          name: branchName.trim(),
          governorate: branchGov.trim() || 'القاهرة',
          city: branchCity.trim() || 'القاهرة',
          address: branchAddr.trim(),
          phone: branchPhone.trim() || null,
          isDefault: false,
        }),
      }),
    onSuccess: () => {
      setBranchName('')
      setBranchCity('')
      setBranchAddr('')
      setBranchPhone('')
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      showToast(lang === 'ar' ? 'تم إضافة فرع العيادة بنجاح.' : 'Clinic branch added.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const deleteClinicBranchMutation = useMutation({
    mutationFn: (clinicId: string) =>
      authedJson(`/api/v1/doctors/${selectedDoctorId}/clinics/${clinicId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      showToast(lang === 'ar' ? 'تم حذف فرع العيادة.' : 'Clinic branch removed.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const consolidatedInvoiceMutation = useMutation({
    mutationFn: (caseIds: string[]) =>
      authedJson<{ id: string; invoiceNumber: string }>('/api/v1/invoices/consolidated', {
        method: 'POST',
        body: JSON.stringify({ doctorId: selectedDoctorId, caseIds }),
      }),
    onSuccess: async (inv) => {
      setSelectedCaseIds([])
      void queryClient.invalidateQueries({ queryKey: ['doctor-cases', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-invoices', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      showToast(
        lang === 'ar'
          ? `تم إصدار الفاتورة المجمّعة ${inv.invoiceNumber} — وتظل متاحة دائماً لإعادة التحميل!`
          : `Consolidated Invoice ${inv.invoiceNumber} issued — always available to re-download!`,
      )
      await openInvoicePdf(inv.id, 'invoice', lang)
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Billing failed'),
  })

  const singleInvoiceMutation = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<{ id: string; invoiceNumber: string }>('/api/v1/invoices/single-case', {
        method: 'POST',
        body: JSON.stringify({ caseId }),
      }),
    onSuccess: async (inv) => {
      void queryClient.invalidateQueries({ queryKey: ['doctor-cases', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-invoices', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      showToast(lang === 'ar' ? `تم إصدار الفاتورة ${inv.invoiceNumber}` : `Issued ${inv.invoiceNumber}`)
      await openInvoicePdf(inv.id, 'invoice', lang)
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Billing failed'),
  })

  const savePricesMutation = useMutation({
    mutationFn: () => {
      const prices = Object.entries(priceDraft).map(([labServiceId, val]) => ({
        labServiceId,
        customPrice: val.trim() === '' ? null : Number(val),
      }))
      return authedJson(`/api/v1/doctors/${selectedDoctorId}/prices`, {
        method: 'PUT',
        body: JSON.stringify({ prices }),
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['doctor-detail', selectedDoctorId] })
      void queryClient.invalidateQueries({ queryKey: ['doctor-prices', selectedDoctorId] })
      showToast(lang === 'ar' ? 'تم حفظ قائمة الأسعار الخاصة بالدكتور.' : 'Doctor custom price list saved.')
    },
    // The typed prices stay in the boxes, so the user can correct them and save again.
    onError: (e) => showToast(e instanceof Error ? e.message : pickLang(lang, 'ما قدرناش نحفظ الأسعار.', 'The price list could not be saved.')),
  })

  const doctorCases = doctorCasesQuery.data?.items ?? []
  const uninvoicedCases = doctorCases.filter((c) => !c.invoiceId)
  const doctorInvoices = doctorInvoicesQuery.data?.items ?? []
  const consolidatedInvoices = doctorInvoices.filter(
    (inv) => inv.invoiceMode === InvoiceMode.Consolidated && inv.status !== InvoiceStatus.Voided,
  )
  const latestConsolidated = consolidatedInvoices[0] ?? null
  const detail = detailQuery.data

  const toggleSelectCase = (id: string) => {
    setSelectedCaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const inputCls = 'ui-control w-full'

  const exportDoctorsWorkbook = async () => {
    try {
      await downloadAuthedFile('/api/v1/doctors/export-excel', 'denttag-doctors.xlsx')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed')
    }
  }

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

      {/* Mobile Quick Doctor Switcher (<lg) so users see Cases & Invoices immediately without scrolling 600px */}
      <div className="space-y-2 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex flex-1 items-center gap-2 rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }}
          >
            <MagnifyingGlass size={15} style={{ color: 'var(--ink-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pickLang(lang, 'بحث بكود الدكتور أو الاسم أو العيادة أو العنوان...', 'Search by code, doctor, clinic, address...')}
              aria-label={pickLang(lang, 'بحث في الدكاترة', 'Search doctors', 'Rechercher des dentistes')}
              className="w-full bg-transparent text-xs"
            />
          </div>
          {!financeLocked && (
            <button
              type="button"
              onClick={() => void exportDoctorsWorkbook()}
              aria-label={pickLang(lang, 'تصدير الدكاترة والفروع Excel', 'Export doctors & branches to Excel', 'Exporter dentistes et cabinets')}
              className="btn-surface inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl px-3 py-2"
              style={{ color: 'var(--brand-teal-ink)' }}
            >
              <FileXls size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="btn-coral inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <Plus size={14} />
            {lang === 'ar' ? 'إضافة دكتور' : 'Add'}
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {doctors.map((d) => {
            const active = d.id === selectedDoctorId
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDoctorId(d.id)}
                className="shrink-0 cursor-pointer rounded-2xl border px-3.5 py-2 text-start text-xs transition"
                style={{
                  backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-1)',
                  borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                }}
              >
                <p className="font-bold">{d.fullNameAr}</p>
                <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                  {d.totalCasesCount} {lang === 'ar' ? 'حالة' : 'cases'} · {financeLocked ? '•••' : fmtMoney(d.balanceDue, lang)}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {/* Desktop Left List: Doctors Directory */}
        <Card className="hidden p-4 lg:col-span-4 lg:block space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-base font-bold">
              <Stethoscope size={20} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? `الدكاترة (${doctors.length})` : `Doctors (${doctors.length})`}
            </h2>
            <div className="flex items-center gap-1.5">
            {!financeLocked && (
              <button
                type="button"
                onClick={() => void exportDoctorsWorkbook()}
                title={pickLang(lang, 'تصدير الدكاترة والفروع Excel', 'Export doctors & branches to Excel', 'Exporter dentistes et cabinets')}
                aria-label={pickLang(lang, 'تصدير الدكاترة والفروع Excel', 'Export doctors & branches to Excel', 'Exporter dentistes et cabinets')}
                className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold"
                style={{ color: 'var(--brand-teal-ink)' }}
              >
                <FileXls size={15} />
                Excel
              </button>
            )}
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <Plus size={13} />
              {lang === 'ar' ? 'إضافة دكتور' : 'Add'}
            </button>
            </div>
          </div>

          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <MagnifyingGlass size={15} style={{ color: 'var(--ink-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pickLang(lang, 'بحث بكود الدكتور أو الاسم أو العنوان أو الهاتف...', 'Search code, doctor, address, phone...')}
              aria-label={pickLang(lang, 'بحث في الدكاترة', 'Search doctors', 'Rechercher des dentistes')}
              className="w-full bg-transparent text-xs"
            />
          </div>

          <div className="max-h-[620px] space-y-2 overflow-y-auto pe-0.5">
            {doctorsQuery.isLoading ? (
              <ListRowsSkeleton rows={5} />
            ) : (
            doctors.map((d) => {
              const active = d.id === selectedDoctorId
              return (
                <div
                  key={d.id}
                  {...pressable(() => setSelectedDoctorId(d.id))}
                  className="cursor-pointer rounded-2xl border p-3 transition-all duration-150 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                    borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{d.fullNameAr}</p>
                    <span className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {d.code}
                    </span>
                  </div>
                  {d.defaultClinicName && (
                    <p className="text-[11px] font-medium" style={{ color: 'var(--brand-teal-ink)' }}>
                      {d.defaultClinicName}
                      {d.clinics && d.clinics.length > 1
                        ? lang === 'ar'
                          ? ` (+${d.clinics.length - 1} فرع)`
                          : ` (+${d.clinics.length - 1} branch)`
                        : ''}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {d.phone} · {d.totalCasesCount} {lang === 'ar' ? 'حالة' : 'cases'}
                    {d.uninvoicedCasesCount > 0 && (
                      <span style={{ color: 'var(--accent-coral-ink)' }}>
                        {' '}
                        · {d.uninvoicedCasesCount} {lang === 'ar' ? 'غير مفوترة' : 'unbilled'}
                      </span>
                    )}
                  </p>
                  <p className={`font-num mt-1 text-xs font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                    {lang === 'ar' ? 'الرصيد المستحق: ' : 'Balance: '}
                    {fmtMoney(d.balanceDue, lang)}
                  </p>
                </div>
              )
            })
            )}
          </div>
          <PaginationBar
            lang={lang}
            page={page}
            pageSize={DOCTORS_PAGE_SIZE}
            totalCount={doctorsQuery.data?.totalCount ?? doctors.length}
            onPageChange={setPage}
            isFetching={doctorsQuery.isFetching}
          />
        </Card>

        {/* Right Detail Workspace: Cases + Permanent Consolidated Invoice Re-Download + Prices + Statement + Branches */}
        <Card className="p-5 lg:col-span-8 space-y-4">
          {!detail ? (
            <div className="py-20 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'اختر دكتوراً لعرض حالاته وفروعه وتصدير Excel أو إصدار وإعادة تحميل الفواتير.' : 'Select a doctor to inspect cases, branches, Excel export, or invoices.'}
            </div>
          ) : (
            <>
              {/* Doctor Header + Primary Export / Billing / Permanent Consolidated Re-Download */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono-code rounded-lg px-2 py-0.5 text-xs font-extrabold"
                      style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                    >
                      <bdi dir="ltr">{detail.code}</bdi>
                    </span>
                    <h2 className="font-display text-xl font-bold">{detail.fullNameAr}</h2>
                    {(isLabOwner || user?.role === 'LabManager') && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditCode(detail.code)
                          setEditNameAr(detail.fullNameAr)
                          setEditPhone(detail.phone)
                          setEditWhatsApp(detail.whatsApp ?? '')
                          setEditModalOpen(true)
                        }}
                        title={pickLang(lang, 'تعديل كود وبيانات الدكتور', 'Edit doctor code & details')}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold"
                        style={{ color: 'var(--brand-teal-ink)' }}
                      >
                        <PencilSimple size={13} />
                        {pickLang(lang, 'تعديل', 'Edit', 'Modifier')}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {detail.phone}
                    {detail.clinics.length > 0 && (
                      <> · {detail.clinics.length} {lang === 'ar' ? 'فرع عيادة' : 'clinic branch(es)'}</>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(isLabOwner || user?.role === 'LabManager') && (
                    <DoctorPortalAccess
                      key={detail.id}
                      lang={lang}
                      doctorId={detail.id}
                      defaultPhone={detail.phone ?? ''}
                      doctorName={lang === 'ar' ? detail.fullNameAr : detail.fullNameEn || detail.fullNameAr}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const p = new URLSearchParams({ lang })
                      if (casesBounds.fromIso) p.set('fromDate', casesBounds.fromIso)
                      if (casesBounds.toIso) p.set('toDate', casesBounds.toIso)
                      void downloadAuthedFile(
                        `/api/v1/doctors/${detail.id}/cases/export-excel?${p.toString()}`,
                        `${detail.code}_cases.xlsx`,
                      )
                    }}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <FileXls size={16} />
                    {pickLang(lang, 'كشف حالات الدكتور Excel', 'Doctor cases Excel', 'Cas du dentiste Excel')}
                  </button>

                  {uninvoicedCases.length > 0 && (
                    <button
                      type="button"
                      disabled={consolidatedInvoiceMutation.isPending}
                      onClick={() =>
                        consolidatedInvoiceMutation.mutate(
                          selectedCaseIds.length > 0 ? selectedCaseIds : uninvoicedCases.map((c) => c.id),
                        )
                      }
                      className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      <Receipt size={16} />
                      {selectedCaseIds.length > 0
                        ? lang === 'ar'
                          ? `إصدار فاتورة مجمّعة (${selectedCaseIds.length})`
                          : `Consolidated Invoice (${selectedCaseIds.length})`
                        : lang === 'ar'
                          ? `إصدار فاتورة مجمّعة (${uninvoicedCases.length})`
                          : `Bill All Uninvoiced (${uninvoicedCases.length})`}
                    </button>
                  )}

                  {/* Permanent Re-Download Button — NEVER disappears after issuance! */}
                  {latestConsolidated && (
                    <button
                      type="button"
                      onClick={() =>
                        void openInvoicePdf(latestConsolidated.id, 'invoice', lang)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition hover:brightness-110"
                      style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                    >
                      <DownloadSimple size={15} />
                      {lang === 'ar'
                        ? `إعادة تحميل الفاتورة المجمّعة (${latestConsolidated.invoiceNumber})`
                        : `Re-Download Consolidated (${latestConsolidated.invoiceNumber})`}
                    </button>
                  )}
                </div>
              </div>

              {/* Sub Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['cases', lang === 'ar' ? `الحالات والفوترة (${doctorCases.length})` : `Cases & Billing (${doctorCases.length})`],
                    ['invoices', lang === 'ar' ? `الفواتير الصادرة (${doctorInvoices.length})` : `Issued Invoices (${doctorInvoices.length})`],
                    ['clinics', lang === 'ar' ? `فروع العيادة (${detail.clinics.length})` : `Clinic Branches (${detail.clinics.length})`],
                    ['prices', lang === 'ar' ? 'أسعار خاصة بالدكتور' : 'Custom Prices'],
                    ['statement', lang === 'ar' ? 'كشف الحساب' : 'Statement'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className="cursor-pointer rounded-xl px-3.5 py-2 text-xs font-bold transition"
                    style={{
                      background: activeTab === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                      color: activeTab === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Tab 1: Cases & Permanent Consolidated Invoice Strip */}
              {activeTab === 'cases' && (
                <div className="space-y-4">
                  <PeriodFilterBar
                    lang={lang}
                    value={casesPeriod}
                    onChange={(next) => {
                      setCasesPeriod(next)
                      setSelectedCaseIds([])
                    }}
                    compact
                  />

                  {uninvoicedCases.length > 0 && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
                      style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {pickLang(
                            lang,
                            `المحدد للفوترة: ${selectedCaseIds.length} من ${uninvoicedCases.length} حالة غير مفوترة`,
                            `Selected to bill: ${selectedCaseIds.length} of ${uninvoicedCases.length} uninvoiced`,
                          )}
                        </span>
                        {selectedCaseIds.length > 0 && (
                          <span className={`font-num font-extrabold ${financeLocked ? 'finance-blur' : ''}`}>
                            · {fmtMoney(doctorCases.filter((c) => selectedCaseIds.includes(c.id)).reduce((s, c) => s + (c.totalAmount ?? 0), 0), lang)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedCaseIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedCaseIds([])}
                            className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold"
                          >
                            {pickLang(lang, 'إلغاء التحديد', 'Clear')}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={consolidatedInvoiceMutation.isPending}
                          onClick={() =>
                            consolidatedInvoiceMutation.mutate(
                              selectedCaseIds.length > 0 ? selectedCaseIds : uninvoicedCases.map((c) => c.id),
                            )
                          }
                          className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                        >
                          <Receipt size={13} />
                          {selectedCaseIds.length > 0
                            ? pickLang(lang, `إصدار فاتورة للمحدد (${selectedCaseIds.length})`, `Bill Selected (${selectedCaseIds.length})`)
                            : pickLang(lang, `فوترة الكل في الفترة (${uninvoicedCases.length})`, `Bill All in Period (${uninvoicedCases.length})`)}
                        </button>
                      </div>
                    </div>
                  )}
                  {/* Permanent Consolidated Invoices Quick Re-Download Bar */}
                  {consolidatedInvoices.length > 0 && (
                    <div
                      className="rounded-2xl border p-3.5 space-y-2"
                      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}
                    >
                      <p className="text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                        {lang === 'ar'
                          ? `الفواتير المجمّعة الصادرة للدكتور (${consolidatedInvoices.length}) — متاحة دائماً للتحميل في أي وقت:`
                          : `Issued Consolidated Invoices (${consolidatedInvoices.length}) — always available to re-download:`}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {consolidatedInvoices.map((inv) => (
                          <div
                            key={inv.id}
                            className="inline-flex items-center gap-2 rounded-xl border bg-white/90 px-3 py-1.5 text-[11px] text-[#303841]"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <bdi dir="ltr" className="font-mono-code font-bold">{inv.invoiceNumber}</bdi>
                            <span className="font-num text-[10px] text-[#5B6470]">
                              ({fmtDate(inv.issueDateUtc)} · {inv.lineCount} {lang === 'ar' ? 'حالة' : 'cases'})
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void openInvoicePdf(inv.id, 'invoice', lang)
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#303841] px-2 py-0.5 text-[10px] font-bold text-white hover:opacity-90"
                            >
                              <FilePdf size={12} /> {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void openInvoicePdf(inv.id, 'receipt', lang)
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#303841]/25 px-2 py-0.5 text-[10px] font-bold text-[#303841] hover:bg-black/5"
                            >
                              <Printer size={12} /> {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                    <table className="w-full text-start text-xs">
                      <thead>
                        <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                          <th className="px-3 py-2.5 text-center w-9">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedCaseIds(
                                  selectedCaseIds.length === uninvoicedCases.length
                                    ? []
                                    : uninvoicedCases.map((c) => c.id),
                                )
                              }
                              className="cursor-pointer"
                            >
                              {selectedCaseIds.length > 0 && selectedCaseIds.length === uninvoicedCases.length ? (
                                <CheckSquare size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                              ) : (
                                <Square size={16} />
                              )}
                            </button>
                          </th>
                          <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Case'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'المريض / الفرع' : 'Patient / Branch'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'التركيبة' : 'Restoration'}</th>
                          <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'القيمة' : 'Total'}</th>
                          <th className="px-3 py-2.5 text-end font-bold">{lang === 'ar' ? 'الفاتورة' : 'Invoice'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {doctorCases.map((c) => {
                          const checked = selectedCaseIds.includes(c.id)
                          const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
                          return (
                            <tr key={c.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                              <td className="px-3 py-2.5 text-center">
                                {!c.invoiceId && (
                                  <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    aria-label={pickLang(lang, `تحديد الحالة ${c.caseNumber} للفوترة`, `Select case ${c.caseNumber} for invoicing`)}
                                    onClick={() => toggleSelectCase(c.id)}
                                    className="cursor-pointer"
                                  >
                                    {checked ? (
                                      <CheckSquare size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                                    ) : (
                                      <Square size={16} />
                                    )}
                                  </button>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenCase(c.id)}
                                  className="font-mono-code cursor-pointer font-bold hover:underline"
                                  style={{ color: 'var(--brand-teal-ink)' }}
                                >
                                  {c.caseNumber}
                                </button>
                                <div>
                                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                                    {lang === 'ar' ? st.ar : st.en}
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <p className="font-semibold">{c.patientName}</p>
                                {c.clinicName && (
                                  <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{c.clinicName}</p>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                {lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn} ({c.totalUnits}u · {c.primaryShade})
                              </td>
                              <td className={`px-3 py-2.5 font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                                {fmtMoney(c.totalAmount, lang)}
                              </td>
                              <td className="px-3 py-2.5 text-end">
                                {c.invoiceId ? (
                                  <button
                                    type="button"
                                    onClick={() => void openInvoicePdf(c.invoiceId, 'invoice', lang)}
                                    className="font-mono-code inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                                    style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}
                                  >
                                    <FileText size={12} /> {c.invoiceNumber}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={singleInvoiceMutation.isPending}
                                    onClick={() => singleInvoiceMutation.mutate(c.id)}
                                    className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold"
                                  >
                                    {lang === 'ar' ? 'فاتورة منفردة' : 'Single Invoice'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 2: Permanent Issued Invoices List (Consolidated & Single — Always Downloadable) */}
              {activeTab === 'invoices' && (
                <div className="space-y-3">
                  <PeriodFilterBar lang={lang} value={invoicesPeriod} onChange={setInvoicesPeriod} compact />
                <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                  <table className="w-full text-start text-xs">
                    <thead>
                      <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                        <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'النوع والتاريخ' : 'Type & Date'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                        <th className="px-3 py-2.5 text-end font-bold">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                        <th className="px-3 py-2.5 text-end font-bold">{lang === 'ar' ? 'المتبقي' : 'Balance'}</th>
                        <th className="px-3 py-2.5 text-end font-bold">{lang === 'ar' ? 'إعادة تحميل PDF' : 'Re-Download PDF'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doctorInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--ink-muted)' }}>
                            {lang === 'ar' ? 'لم تصدر فواتير لهذا الدكتور بعد.' : 'No invoices issued for this doctor yet.'}
                          </td>
                        </tr>
                      ) : (
                        doctorInvoices.map((inv) => {
                          const st = INVOICE_STATUS_META[inv.status] ?? INVOICE_STATUS_META[1]
                          return (
                            <tr key={inv.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                              <td className="px-3 py-2.5 font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                                {inv.invoiceNumber}
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                                  style={{
                                    backgroundColor: inv.invoiceMode === InvoiceMode.Consolidated ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                                    color: inv.invoiceMode === InvoiceMode.Consolidated ? 'var(--brand-teal-ink)' : 'var(--ink-secondary)',
                                  }}
                                >
                                  {inv.invoiceMode === InvoiceMode.Consolidated
                                    ? lang === 'ar'
                                      ? `فاتورة مجمّعة (${inv.lineCount})`
                                      : `Consolidated (${inv.lineCount})`
                                    : lang === 'ar'
                                      ? 'فاتورة حالة مفردة'
                                      : 'Single Case'}
                                </span>
                                <p className="font-num mt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                                  {fmtDate(inv.issueDateUtc)}
                                </p>
                              </td>
                              <td className="px-3 py-2.5">
                                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                                  {lang === 'ar' ? st.ar : st.en}
                                </span>
                              </td>
                              <td className={`px-3 py-2.5 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                                {fmtMoney(inv.totalAmount, lang)}
                              </td>
                              <td className={`px-3 py-2.5 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                                {fmtMoney(inv.balanceDue, lang)}
                              </td>
                              <td className="px-3 py-2.5 text-end">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void openInvoicePdf(inv.id, 'invoice', lang)}
                                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                                  >
                                    <FilePdf size={14} style={{ color: 'var(--accent-coral)' }} />
                                    {pickLang(lang, 'الفاتورة', 'Invoice', 'Facture')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void openInvoicePdf(inv.id, 'receipt', lang)}
                                    className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                                  >
                                    <Printer size={13} />
                                    {pickLang(lang, 'الإيصال', 'Receipt', 'Reçu')}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                </div>
              )}

              {/* Tab 3: Clinic Branches Management (Multi-Branch Support) */}
              {activeTab === 'clinics' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                    <p className="text-xs font-bold">
                      {lang === 'ar' ? '+ إضافة فرع عيادة جديد للدكتور' : '+ Add New Clinic Branch'}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        placeholder={lang === 'ar' ? 'اسم الفرع * (مثال: فرع التجمع الخامس)' : 'Branch Name *'}

                        aria-label={lang === 'ar' ? 'اسم الفرع * (مثال: فرع التجمع الخامس)' : 'Branch Name *'}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                      />
                      <input
                        dir="ltr"
                        value={branchPhone}
                        onChange={(e) => setBranchPhone(e.target.value)}
                        placeholder={lang === 'ar' ? 'هاتف الفرع (اختياري)' : 'Branch Phone (optional)'}

                        aria-label={lang === 'ar' ? 'هاتف الفرع (اختياري)' : 'Branch Phone (optional)'}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                      />
                      <input
                        value={branchGov}
                        onChange={(e) => setBranchGov(e.target.value)}
                        placeholder={lang === 'ar' ? 'المحافظة' : 'Governorate'}

                        aria-label={lang === 'ar' ? 'المحافظة' : 'Governorate'}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                      />
                      <input
                        value={branchCity}
                        onChange={(e) => setBranchCity(e.target.value)}
                        placeholder={lang === 'ar' ? 'المنطقة / المدينة' : 'Area / City'}

                        aria-label={lang === 'ar' ? 'المنطقة / المدينة' : 'Area / City'}
                        className={inputCls}
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={branchAddr}
                        onChange={(e) => setBranchAddr(e.target.value)}
                        placeholder={lang === 'ar' ? 'عنوان الفرع بالتفصيل' : 'Full Branch Address'}

                        aria-label={lang === 'ar' ? 'عنوان الفرع بالتفصيل' : 'Full Branch Address'}
                        className={`flex-1 ${inputCls}`}
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                      />
                      <button
                        type="button"
                        disabled={!branchName.trim() || addClinicBranchMutation.isPending}
                        onClick={() => addClinicBranchMutation.mutate()}
                        className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Plus size={14} />
                        {lang === 'ar' ? 'حفظ الفرع' : 'Add Branch'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {detail.clinics.map((cl) => (
                      <div
                        key={cl.id}
                        className="flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs"
                        style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex items-start gap-3">
                          <MapPin size={18} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0 mt-0.5" />
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-bold">{cl.name}</p>
                              {cl.isDefault && (
                                <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                                  {lang === 'ar' ? 'الفرع الرئيسي' : 'Primary'}
                                </span>
                              )}
                            </div>
                            <p style={{ color: 'var(--ink-muted)' }}>
                              {cl.governorate} · {cl.city} — {cl.address}
                              {cl.phone ? ` · ${cl.phone}` : ''}
                            </p>
                          </div>
                        </div>
                        {detail.clinics.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteClinicBranchMutation.mutate(cl.id)}
                            className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg"
                            style={{ color: 'var(--accent-coral-ink)' }}
                            title={lang === 'ar' ? 'حذف الفرع' : 'Delete branch'}
                          >
                            <Trash size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 4: Custom Price List */}
              {activeTab === 'prices' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar'
                        ? 'اترك السعر الخاص فارغاً لاستخدام السعر الافتراضي للمعمل.'
                        : 'Leave custom rate empty to inherit the lab catalog price.'}
                    </p>
                    <button
                      type="button"
                      disabled={savePricesMutation.isPending}
                      onClick={() => savePricesMutation.mutate()}
                      className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      <FloppyDisk size={15} />
                      {lang === 'ar' ? 'حفظ الأسعار' : 'Save Price List'}
                    </button>
                  </div>
                  <div className="max-h-[420px] space-y-2 overflow-y-auto">
                    {detail.priceList.map((p) => (
                      <div key={p.labServiceId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                        <div>
                          <p className="font-bold">{lang === 'ar' ? p.serviceNameAr : p.serviceNameEn}</p>
                          <p className="font-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {lang === 'ar' ? 'سعر المعمل الافتراضي: ' : 'Lab Default: '}
                            {fmtMoney(p.labDefaultPrice, lang)}
                          </p>
                        </div>
                        <input
                          type="number"
                          min={0}
                          placeholder={String(p.labDefaultPrice)}
                          aria-label={pickLang(lang, `سعر خاص لـ ${p.serviceNameAr}`, `Custom price for ${p.serviceNameEn}`)}
                          value={priceDraft[p.labServiceId] ?? ''}
                          onChange={(e) => setPriceDraft((prev) => ({ ...prev, [p.labServiceId]: e.target.value }))}
                          className="font-num w-32 rounded-xl border px-3 py-1.5 text-xs font-bold focus:border-[var(--brand-teal)]"
                          style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 5: Account Statement */}
              {activeTab === 'statement' && (
                <div className="space-y-3">
                  {statementQuery.data && (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                          { l: lang === 'ar' ? 'رصيد افتتاحي' : 'Opening', v: statementQuery.data.openingBalance },
                          { l: lang === 'ar' ? 'إجمالي الفواتير' : 'Total Invoiced', v: statementQuery.data.totalInvoiced },
                          { l: lang === 'ar' ? 'إجمالي المدفوع' : 'Total Paid', v: statementQuery.data.totalPaid },
                          { l: lang === 'ar' ? 'الرصيد المتبقي' : 'Closing Balance', v: statementQuery.data.closingBalance },
                        ].map((b) => (
                          <div key={b.l} className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                            <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{b.l}</p>
                            <p className={`font-num mt-1 text-sm font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                              {fmtMoney(b.v, lang)}
                            </p>
                          </div>
                        ))}
                      </div>
                      <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
                        <table className="w-full text-start text-xs">
                          <thead>
                            <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                              <th className="px-3 py-2 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                              <th className="px-3 py-2 text-start">{lang === 'ar' ? 'المرجع' : 'Ref'}</th>
                              <th className="px-3 py-2 text-start">{lang === 'ar' ? 'البيان' : 'Description'}</th>
                              <th className="px-3 py-2 text-end">{lang === 'ar' ? 'مدين' : 'Debit'}</th>
                              <th className="px-3 py-2 text-end">{lang === 'ar' ? 'دائن' : 'Credit'}</th>
                              <th className="px-3 py-2 text-end">{lang === 'ar' ? 'الرصيد' : 'Balance'}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {statementQuery.data.entries.map((row, idx) => (
                              <tr key={idx} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                                <td className="px-3 py-2 font-num">{fmtDate(row.dateUtc)}</td>
                                <td className="px-3 py-2 font-mono-code font-semibold">{row.reference}</td>
                                <td className="px-3 py-2">{row.description}</td>
                                <td className={`px-3 py-2 text-end font-num ${financeLocked ? 'finance-blur' : ''}`}>{row.debit > 0 ? fmtMoney(row.debit, lang) : '—'}</td>
                                <td className={`px-3 py-2 text-end font-num ${financeLocked ? 'finance-blur' : ''}`} style={{ color: 'var(--semantic-success)' }}>{row.credit > 0 ? fmtMoney(row.credit, lang) : '—'}</td>
                                <td className={`px-3 py-2 text-end font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>{fmtMoney(row.runningBalance, lang)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Add Doctor Modal (Arabic Name + Clinic Name — NO English Name) */}
      {addModalOpen && (
        <Modal
          open
          onClose={() => setAddModalOpen(false)}
          dismissible={!addDoctorMutation.isPending}
          size="md"
          title={lang === 'ar' ? 'إضافة دكتور جديد' : 'Add a doctor'}
          footer={
            <>
            <Button onClick={() => setAddModalOpen(false)}>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button variant="primary" loading={addDoctorMutation.isPending} disabled={!nameAr.trim() || !phone.trim()} onClick={() => addDoctorMutation.mutate()}>
              {lang === 'ar' ? 'حفظ الدكتور والعيادة' : 'Save doctor and clinic'}
            </Button>
            </>
          }
        >
          <div className="space-y-3">
            <input
              dir="ltr"
              placeholder={pickLang(lang, 'كود الدكتور (اختياري — مثل 5315 أو DR-0100)', 'Doctor Code (optional — auto-generated if blank)')}

              aria-label={pickLang(lang, 'كود الدكتور (اختياري — مثل 5315 أو DR-0100)', 'Doctor Code (optional — auto-generated if blank)')}
              value={docCode}
              onChange={(e) => setDocCode(e.target.value)}
              className={`font-mono-code ${inputCls}`}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              placeholder={lang === 'ar' ? 'اسم الدكتور * (مثال: د. محمد سامي)' : 'Doctor Name *'}

              aria-label={lang === 'ar' ? 'اسم الدكتور * (مثال: د. محمد سامي)' : 'Doctor Name *'}
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              placeholder={lang === 'ar' ? 'اسم العيادة (الفرع الرئيسي) *' : 'Clinic Name *'}

              aria-label={lang === 'ar' ? 'اسم العيادة (الفرع الرئيسي) *' : 'Clinic Name *'}
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <input
              dir="ltr"
              placeholder={lang === 'ar' ? 'رقم الهاتف *' : 'Phone *'}

              aria-label={lang === 'ar' ? 'رقم الهاتف *' : 'Phone *'}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder={lang === 'ar' ? 'المحافظة' : 'Governorate'}

                aria-label={lang === 'ar' ? 'المحافظة' : 'Governorate'}
                value={clinicGov}
                onChange={(e) => setClinicGov(e.target.value)}
                className={inputCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <input
                placeholder={lang === 'ar' ? 'المنطقة / المدينة' : 'Area / City'}

                aria-label={lang === 'ar' ? 'المنطقة / المدينة' : 'Area / City'}
                value={clinicCity}
                onChange={(e) => setClinicCity(e.target.value)}
                className={inputCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
            </div>
            <input
              placeholder={lang === 'ar' ? 'العنوان بالتفصيل' : 'Detailed Address'}

              aria-label={lang === 'ar' ? 'العنوان بالتفصيل' : 'Detailed Address'}
              value={clinicAddr}
              onChange={(e) => setClinicAddr(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </Modal>
      )}
      {/* Edit Doctor Modal (Code + Name + Phone + WhatsApp) */}
      {editModalOpen && detail && (
        <Modal
          open
          onClose={() => setEditModalOpen(false)}
          dismissible={!updateDoctorMutation.isPending}
          size="sm"
          title={pickLang(lang, 'تعديل كود وبيانات الدكتور', 'Edit Doctor Code & Info')}
          footer={
            <>
              <Button onClick={() => setEditModalOpen(false)}>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
              <Button variant="primary" loading={updateDoctorMutation.isPending} disabled={!editNameAr.trim() || !editPhone.trim()} onClick={() => updateDoctorMutation.mutate()}>
                {pickLang(lang, 'حفظ التعديلات', 'Save Changes', 'Enregistrer')}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {pickLang(lang, 'كود الدكتور', 'Doctor Code')}
              </label>
              <input dir="ltr" value={editCode} onChange={(e) => setEditCode(e.target.value)} className={`font-mono-code ${inputCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {pickLang(lang, 'اسم الدكتور', 'Doctor Name')} *
              </label>
              <input value={editNameAr} onChange={(e) => setEditNameAr(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {pickLang(lang, 'رقم الهاتف', 'Phone')} *
              </label>
              <input dir="ltr" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {pickLang(lang, 'واتساب', 'WhatsApp')}
              </label>
              <input dir="ltr" value={editWhatsApp} onChange={(e) => setEditWhatsApp(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
