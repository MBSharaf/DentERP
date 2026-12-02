import {
  CheckSquare,
  FileText,
  FileXls,
  FloppyDisk,
  MagnifyingGlass,
  MapPin,
  Plus,
  Receipt,
  Square,
  Stethoscope,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedJson, downloadAuthedFile } from '../api/client'
import { CASE_STATUS_META, fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import type { Lang } from '../i18n/translations'

interface DoctorSummaryDto {
  id: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  defaultClinicName?: string | null
  defaultClinicAddress?: string | null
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
  taxRegistrationNumber?: string | null
  etaReceiverType: string
  openingBalance: number
  clinics: { id: string; name: string; governorate: string; city: string; address: string; isDefault: boolean }[]
  priceList: { labServiceId: string; serviceNameAr: string; serviceNameEn: string; labDefaultPrice: number; customPrice?: number | null; effectivePrice: number }[]
}

interface DoctorCaseDto {
  id: string
  caseNumber: string
  patientName: string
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
  const [search, setSearch] = useState('')
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(initialDoctorId ?? null)
  const [activeTab, setActiveTab] = useState<'cases' | 'prices' | 'statement' | 'clinics'>('cases')
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([])
  const [priceDraft, setPriceDraft] = useState<Record<string, string>>({})
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  // Add Doctor form
  const [nameAr, setNameAr] = useState('')
  const [nameEn, setNameEn] = useState('')
  const [phone, setPhone] = useState('')
  const [taxNo, setTaxNo] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [clinicCity, setClinicCity] = useState('')
  const [clinicAddr, setClinicAddr] = useState('')

  useEffect(() => {
    if (initialDoctorId) setSelectedDoctorId(initialDoctorId)
  }, [initialDoctorId])

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3500)
  }

  const doctorsQuery = useQuery({
    queryKey: ['doctors', search],
    queryFn: () =>
      authedJson<{ items: DoctorSummaryDto[] }>(
        `/api/v1/doctors?pageSize=100${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
  })

  const doctors = doctorsQuery.data?.items ?? []

  useEffect(() => {
    if (!selectedDoctorId && doctors.length > 0) {
      setSelectedDoctorId(doctors[0].id)
    }
  }, [doctors, selectedDoctorId])

  const detailQuery = useQuery({
    queryKey: ['doctor-detail', selectedDoctorId],
    queryFn: () => authedJson<DoctorDetailDto>(`/api/v1/doctors/${selectedDoctorId}`),
    enabled: Boolean(selectedDoctorId),
  })

  const doctorCasesQuery = useQuery({
    queryKey: ['doctor-cases', selectedDoctorId],
    queryFn: () => authedJson<{ items: DoctorCaseDto[] }>(`/api/v1/cases?doctorId=${selectedDoctorId}&pageSize=100`),
    enabled: Boolean(selectedDoctorId),
  })

  const statementQuery = useQuery({
    queryKey: ['doctor-statement', selectedDoctorId],
    queryFn: () => authedJson<DoctorStatementDto>(`/api/v1/doctors/${selectedDoctorId}/statement`),
    enabled: Boolean(selectedDoctorId && activeTab === 'statement'),
  })

  useEffect(() => {
    if (detailQuery.data?.priceList) {
      const next: Record<string, string> = {}
      for (const p of detailQuery.data.priceList) {
        next[p.labServiceId] = p.customPrice != null ? String(p.customPrice) : ''
      }
      setPriceDraft(next)
    }
    setSelectedCaseIds([])
  }, [detailQuery.data])

  const addDoctorMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorDetailDto>('/api/v1/doctors', {
        method: 'POST',
        body: JSON.stringify({
          fullNameAr: nameAr.trim(),
          fullNameEn: nameEn.trim() || nameAr.trim(),
          phone: phone.trim(),
          taxRegistrationNumber: taxNo.trim() || null,
          etaReceiverType: taxNo.trim() ? 'B' : 'P',
          initialClinicName: clinicName.trim() || (lang === 'ar' ? 'العيادة الرئيسية' : 'Main Clinic'),
          initialClinicGovernorate: 'القاهرة',
          initialClinicCity: clinicCity.trim() || 'القاهرة',
          initialClinicAddress: clinicAddr.trim(),
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      setSelectedDoctorId(created.id)
      setAddModalOpen(false)
      setNameAr('')
      setNameEn('')
      setPhone('')
      setTaxNo('')
      setClinicName('')
      setClinicCity('')
      setClinicAddr('')
      showToast(lang === 'ar' ? 'تم تسجيل الدكتور بنجاح.' : 'Doctor added successfully.')
    },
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
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      showToast(
        lang === 'ar'
          ? `تم إصدار الفاتورة المجمّعة ${inv.invoiceNumber} — جاري تحميل PDF...`
          : `Consolidated Invoice ${inv.invoiceNumber} issued — downloading PDF...`,
      )
      await downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}.pdf`)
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
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      void queryClient.invalidateQueries({ queryKey: ['invoices'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      showToast(lang === 'ar' ? `تم إصدار الفاتورة ${inv.invoiceNumber}` : `Issued ${inv.invoiceNumber}`)
      await downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}.pdf`)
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
  })

  const doctorCases = doctorCasesQuery.data?.items ?? []
  const uninvoicedCases = doctorCases.filter((c) => !c.invoiceId)
  const detail = detailQuery.data

  const toggleSelectCase = (id: string) => {
    setSelectedCaseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const inputCls =
    'w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]'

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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left List: Doctors Directory */}
        <SpotlightCard interactive={false} className="p-4 lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-2 text-base font-bold">
              <Stethoscope weight="duotone" size={20} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? `الدكاترة (${doctors.length})` : `Doctors (${doctors.length})`}
            </h2>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
            >
              <Plus weight="bold" size={13} />
              {lang === 'ar' ? 'إضافة' : 'Add'}
            </button>
          </div>

          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-2"
            style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
          >
            <MagnifyingGlass weight="duotone" size={15} style={{ color: 'var(--ink-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'ar' ? 'بحث باسم الدكتور أو الهاتف...' : 'Search doctor or phone...'}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <div className="max-h-[620px] space-y-2 overflow-y-auto pe-0.5">
            {doctors.map((d) => {
              const active = d.id === selectedDoctorId
              return (
                <div
                  key={d.id}
                  onClick={() => setSelectedDoctorId(d.id)}
                  className="cursor-pointer rounded-2xl border p-3 transition-all duration-150 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                    borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{lang === 'ar' ? d.fullNameAr : d.fullNameEn}</p>
                    <span className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      {d.code}
                    </span>
                  </div>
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
            })}
          </div>
        </SpotlightCard>

        {/* Right Detail Workspace: Cases + Excel + Consolidated Invoice + Custom Prices + Statement */}
        <SpotlightCard interactive={false} className="p-5 lg:col-span-8 space-y-4">
          {!detail ? (
            <div className="py-20 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'اختر دكتوراً لعرض حالاته وتصدير Excel أو إصدار الفواتير.' : 'Select a doctor to inspect cases, export Excel, or issue consolidated invoices.'}
            </div>
          ) : (
            <>
              {/* Doctor Header + Primary Export/Billing Actions */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <h2 className="font-display text-xl font-bold">
                    {lang === 'ar' ? detail.fullNameAr : detail.fullNameEn}
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    <bdi dir="ltr" className="font-mono-code">{detail.code}</bdi> · {detail.phone}
                    {detail.taxRegistrationNumber && ` · Tax ID: ${detail.taxRegistrationNumber}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void downloadAuthedFile(
                        `/api/v1/doctors/${detail.id}/cases/export-excel?lang=${lang}`,
                        `${detail.fullNameEn.replace(/\s+/g, '_')}_cases.xlsx`,
                      )
                    }
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <FileXls weight="duotone" size={16} />
                    {lang === 'ar' ? 'تصدير كل الحالات Excel' : 'Export All Cases Excel'}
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
                      <Receipt weight="duotone" size={16} />
                      {selectedCaseIds.length > 0
                        ? lang === 'ar'
                          ? `إصدار فاتورة مجمّعة (${selectedCaseIds.length})`
                          : `Consolidated Invoice (${selectedCaseIds.length})`
                        : lang === 'ar'
                          ? `فاتورة مجمّعة لكل غير المفوتر (${uninvoicedCases.length})`
                          : `Bill All Uninvoiced (${uninvoicedCases.length})`}
                    </button>
                  )}
                </div>
              </div>

              {/* Sub Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['cases', lang === 'ar' ? `الحالات والفوترة (${doctorCases.length})` : `Cases & Billing (${doctorCases.length})`],
                    ['prices', lang === 'ar' ? 'أسعار خاصة بالدكتور' : 'Custom Price List'],
                    ['statement', lang === 'ar' ? 'كشف الحساب' : 'Account Statement'],
                    ['clinics', lang === 'ar' ? `العيادات (${detail.clinics.length})` : `Clinics (${detail.clinics.length})`],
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

              {/* Tab 1: Cases & Consolidated / Single Billing */}
              {activeTab === 'cases' && (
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
                              <CheckSquare weight="fill" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
                            ) : (
                              <Square size={16} />
                            )}
                          </button>
                        </th>
                        <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Case'}</th>
                        <th className="px-3 py-2.5 text-start font-bold">{lang === 'ar' ? 'المريض' : 'Patient'}</th>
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
                                <button type="button" onClick={() => toggleSelectCase(c.id)} className="cursor-pointer">
                                  {checked ? (
                                    <CheckSquare weight="fill" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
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
                            <td className="px-3 py-2.5 font-semibold">{c.patientName}</td>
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
                                  onClick={() => void downloadAuthedFile(`/api/v1/invoices/${c.invoiceId}/pdf?format=a4&lang=${lang}`, `${c.invoiceNumber}.pdf`)}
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
              )}

              {/* Tab 2: Custom Price List */}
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
                      <FloppyDisk weight="duotone" size={15} />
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
                          value={priceDraft[p.labServiceId] ?? ''}
                          onChange={(e) => setPriceDraft((prev) => ({ ...prev, [p.labServiceId]: e.target.value }))}
                          className="font-num w-32 rounded-xl border px-3 py-1.5 text-xs font-bold outline-none focus:border-[var(--brand-teal)]"
                          style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 3: Account Statement */}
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

              {/* Tab 4: Clinics */}
              {activeTab === 'clinics' && (
                <div className="space-y-2">
                  {detail.clinics.map((cl) => (
                    <div key={cl.id} className="flex items-start gap-3 rounded-xl border p-3.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                      <MapPin weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} className="shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">{cl.name}</p>
                        <p style={{ color: 'var(--ink-muted)' }}>{cl.governorate} · {cl.city} — {cl.address}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </SpotlightCard>
      </div>

      {/* Add Doctor Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setAddModalOpen(false)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'إضافة دكتور جديد' : 'Add New Doctor'}</h3>
              <button type="button" onClick={() => setAddModalOpen(false)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl">
                <X weight="bold" size={14} />
              </button>
            </div>
            <input placeholder={lang === 'ar' ? 'الاسم بالعربي *' : 'Name (Arabic) *'} value={nameAr} onChange={(e) => setNameAr(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input dir="ltr" placeholder="Name (English)" value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input dir="ltr" placeholder={lang === 'ar' ? 'رقم الهاتف *' : 'Phone *'} value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input dir="ltr" placeholder={lang === 'ar' ? 'الرقم الضريبي (اختياري لـ ETA B2B)' : 'Tax Reg # (optional for ETA B2B)'} value={taxNo} onChange={(e) => setTaxNo(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'اسم العيادة' : 'Clinic Name'} value={clinicName} onChange={(e) => setClinicName(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder={lang === 'ar' ? 'المنطقة / المدينة' : 'City'} value={clinicCity} onChange={(e) => setClinicCity(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input placeholder={lang === 'ar' ? 'العنوان بالتفصيل' : 'Address'} value={clinicAddr} onChange={(e) => setClinicAddr(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>
            <button
              type="button"
              disabled={!nameAr.trim() || !phone.trim() || addDoctorMutation.isPending}
              onClick={() => addDoctorMutation.mutate()}
              className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {lang === 'ar' ? 'حفظ الدكتور' : 'Save Doctor'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
