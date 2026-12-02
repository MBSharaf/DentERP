import {
  ArrowCounterClockwise,
  CheckCircle,
  CloudArrowUp,
  CubeTransparent,
  DownloadSimple,
  Eye,
  FilePdf,
  Lightning,
  MagnifyingGlass,
  Paperclip,
  Play,
  Plus,
  Printer,
  Receipt,
  Trash,
  Truck,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile } from '../api/client'
import {
  AttachmentCategory,
  CASE_STATUS_META,
  CaseStatus,
  RemakeFaultParty,
  STAGE_META,
  STAGE_STATUS_META,
  StageStatus,
  fmtBytes,
  fmtDate,
  fmtMoney,
} from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { StlViewerModal } from '../components/StlViewerModal'
import type { Lang } from '../i18n/translations'

interface CaseSummaryDto {
  id: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  patientName: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  progressPercent: number
  isUrgent: boolean
  isMockup: boolean
  dueDateUtc: string
  createdAtUtc: string
  totalAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  attachmentCount: number
}

interface CaseDetailDto {
  id: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  doctorPhone: string
  clinicName?: string | null
  patientName: string
  pickupAddress: string
  dueDateUtc: string
  isUrgent: boolean
  isMockup: boolean
  notes: string
  status: number
  subtotal?: number | null
  discountAmount?: number | null
  totalAmount?: number | null
  advanceDepositAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  remakeReason?: string | null
  createdAtUtc: string
  items: {
    id: string
    serviceNameAr: string
    serviceNameEn: string
    toothNumbersCsv: string
    unitCount: number
    shade: string
    unitPrice?: number | null
    lineTotal?: number | null
  }[]
  stages: {
    id: string
    stage: number
    sortOrder: number
    status: number
    assignedTechnicianName?: string | null
    notes: string
    completedAtUtc?: string | null
  }[]
  attachments: {
    id: string
    originalFileName: string
    contentType: string
    extension: string
    sizeBytes: number
    uploadedByName: string
    uploadedAtUtc: string
  }[]
  history: {
    id: string
    actorName: string
    action: string
    details?: string | null
    createdAtUtc: string
  }[]
}

interface CasesViewProps {
  lang: Lang
  financeLocked: boolean
  initialCaseId?: string | null
  onClearInitialCase?: () => void
  onOpenNewCase: () => void
}

export function CasesView({
  lang,
  financeLocked,
  initialCaseId,
  onClearInitialCase,
  onOpenNewCase,
}: CasesViewProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [billingFilter, setBillingFilter] = useState<string>('all')
  const [urgentOnly, setUrgentOnly] = useState(false)
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId ?? null)
  const [previewAttachment, setPreviewAttachment] = useState<CaseDetailDto['attachments'][number] | null>(null)
  const [remakeOpen, setRemakeOpen] = useState(false)
  const [remakeReason, setRemakeReason] = useState('')
  const [remakeFault, setRemakeFault] = useState<number>(RemakeFaultParty.LabFault)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (initialCaseId) setSelectedCaseId(initialCaseId)
  }, [initialCaseId])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3200)
  }

  const queryParams = new URLSearchParams({ pageSize: '50' })
  if (search.trim()) queryParams.set('q', search.trim())
  if (statusFilter !== '') queryParams.set('status', statusFilter)
  if (billingFilter !== 'all') queryParams.set('billingState', billingFilter)
  if (urgentOnly) queryParams.set('urgentOnly', 'true')

  const casesQuery = useQuery({
    queryKey: ['cases', search, statusFilter, billingFilter, urgentOnly],
    queryFn: () => authedJson<{ items: CaseSummaryDto[]; totalCount: number }>(`/api/v1/cases?${queryParams.toString()}`),
  })

  const detailQuery = useQuery({
    queryKey: ['case-detail', selectedCaseId],
    queryFn: () => authedJson<CaseDetailDto>(`/api/v1/cases/${selectedCaseId}`),
    enabled: Boolean(selectedCaseId),
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['case-detail', selectedCaseId] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['doctors'] })
  }

  const stageMutation = useMutation({
    mutationFn: ({ caseId, stageId, status }: { caseId: string; stageId: string; status: number }) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/stages/${stageId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => {
      invalidateAll()
      showToast(lang === 'ar' ? 'تم تحديث مرحلة التصنيع.' : 'Production stage updated.')
    },
  })

  const deliverMutation = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/delivery`, {
        method: 'PATCH',
        body: JSON.stringify({ note: lang === 'ar' ? 'تم التسليم للعيادة' : 'Delivered to clinic' }),
      }),
    onSuccess: () => {
      invalidateAll()
      showToast(lang === 'ar' ? 'تم تسجيل تسليم الحالة بنجاح.' : 'Case marked as delivered.')
    },
  })

  const invoiceMutation = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<{ id: string; invoiceNumber: string }>('/api/v1/invoices/single-case', {
        method: 'POST',
        body: JSON.stringify({ caseId }),
      }),
    onSuccess: async (inv) => {
      invalidateAll()
      showToast(
        lang === 'ar'
          ? `تم إصدار الفاتورة ${inv.invoiceNumber} — جاري تحميل PDF...`
          : `Invoice ${inv.invoiceNumber} issued — downloading PDF...`,
      )
      await downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=a4&lang=${lang}`, `${inv.invoiceNumber}.pdf`)
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Error'),
  })

  const remakeMutation = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/remake`, {
        method: 'POST',
        body: JSON.stringify({
          reason: remakeReason.trim(),
          faultParty: remakeFault,
          dueDateUtc: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        }),
      }),
    onSuccess: (created) => {
      invalidateAll()
      setRemakeOpen(false)
      setRemakeReason('')
      setSelectedCaseId(created.id)
      showToast(
        lang === 'ar'
          ? `تم إنشاء حالة إعادة التصنيع ${created.caseNumber}.`
          : `Remake case ${created.caseNumber} created.`,
      )
    },
  })

  const uploadAttachment = async (caseId: string, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    const lower = file.name.toLowerCase()
    const cat =
      lower.endsWith('.stl') || lower.endsWith('.ply') || lower.endsWith('.obj') || lower.endsWith('.dcm')
        ? AttachmentCategory.IntraoralScan
        : lower.endsWith('.pdf')
          ? AttachmentCategory.RxPrescription
          : AttachmentCategory.ClinicalPhoto
    fd.append('category', String(cat))
    const res = await authedFetch(`/api/v1/cases/${caseId}/attachments`, { method: 'POST', body: fd })
    if (!res.ok) {
      showToast(lang === 'ar' ? 'فشل رفع الملف — تحقق من النوع والحجم.' : 'Upload failed — check file type/size.')
      return
    }
    invalidateAll()
    showToast(lang === 'ar' ? `تم رفع الملف ${file.name}` : `Uploaded ${file.name}`)
  }

  const deleteAttachment = async (caseId: string, attId: string) => {
    await authedJson(`/api/v1/cases/${caseId}/attachments/${attId}`, { method: 'DELETE' })
    invalidateAll()
    showToast(lang === 'ar' ? 'تم حذف المرفق.' : 'Attachment removed.')
  }

  const cases = casesQuery.data?.items ?? []
  const detail = detailQuery.data

  const inputCls =
    'rounded-xl border px-3 py-2 text-xs outline-none transition hover:border-[var(--border-strong)] focus:border-[var(--brand-teal)]'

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

      {/* Filters Toolbar */}
      <SpotlightCard interactive={false} className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div
              className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3 py-2"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
            >
              <MagnifyingGlass weight="duotone" size={16} style={{ color: 'var(--brand-teal-ink)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'ابحث برقم الحالة أو اسم الدكتور أو المريض...' : 'Search case #, doctor, or patient...'}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            >
              <option value="">{lang === 'ar' ? 'كل الحالات' : 'All Statuses'}</option>
              {Object.entries(CASE_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {lang === 'ar' ? v.ar : v.en}
                </option>
              ))}
            </select>

            <select
              value={billingFilter}
              onChange={(e) => setBillingFilter(e.target.value)}
              className={inputCls}
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            >
              <option value="all">{lang === 'ar' ? 'الفوترة: الكل' : 'Billing: All'}</option>
              <option value="uninvoiced">{lang === 'ar' ? 'غير مفوترة فقط' : 'Uninvoiced Only'}</option>
              <option value="invoiced">{lang === 'ar' ? 'مفوترة فقط' : 'Invoiced Only'}</option>
            </select>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold" style={{ borderColor: urgentOnly ? 'var(--accent-coral)' : 'var(--border-hairline)', backgroundColor: urgentOnly ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)' }}>
              <input type="checkbox" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} className="accent-[#FF5722]" />
              <Lightning weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} />
              {lang === 'ar' ? 'مستعجل' : 'Urgent'}
            </label>
          </div>

          <button
            type="button"
            onClick={onOpenNewCase}
            className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
          >
            <Plus weight="bold" size={14} />
            {lang === 'ar' ? 'حالة جديدة' : 'New Case'}
          </button>
        </div>
      </SpotlightCard>

      {/* Cases Table */}
      <SpotlightCard interactive={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'رقم الحالة' : 'Case #'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المريض / الدكتور' : 'Patient / Doctor'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'التركيبة والأسنان' : 'Restoration & Teeth'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة والتقدم' : 'Status & Progress'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'التسليم' : 'Due'}</th>
                <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'القيمة / الفاتورة' : 'Total / Billing'}</th>
                <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {casesQuery.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'جاري تحميل الحالات...' : 'Loading cases...'}
                  </td>
                </tr>
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {lang === 'ar' ? 'لا توجد حالات مطابقة للبحث.' : 'No cases match the current filters.'}
                  </td>
                </tr>
              ) : (
                cases.map((c) => {
                  const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCaseId(c.id)}
                      className="cursor-pointer border-b transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <bdi dir="ltr" className="font-mono-code font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                            {c.caseNumber}
                          </bdi>
                          {c.isUrgent && <Lightning weight="fill" size={13} style={{ color: 'var(--accent-coral)' }} />}
                        </div>
                        {c.attachmentCount > 0 && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            <Paperclip size={11} /> {c.attachmentCount}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold">{c.patientName}</p>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? c.doctorNameAr : c.doctorNameEn}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">
                          {lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn}
                        </p>
                        <p className="font-mono-code text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          FDI: {c.toothNumbersSummary || '—'} · {c.totalUnits}u · {c.primaryShade}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                          {lang === 'ar' ? st.ar : st.en}
                        </span>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                            <div className="h-full rounded-full" style={{ width: `${c.progressPercent}%`, backgroundColor: 'var(--brand-teal)' }} />
                          </div>
                          <span className="font-num text-[10px] font-semibold">{c.progressPercent}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-num">{fmtDate(c.dueDateUtc)}</td>
                      <td className="px-4 py-3">
                        <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                          {c.totalAmount != null ? fmtMoney(c.totalAmount, lang) : '—'}
                        </p>
                        {c.invoiceNumber ? (
                          <bdi dir="ltr" className="font-mono-code text-[10px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
                            {c.invoiceNumber}
                          </bdi>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'var(--accent-coral-ink)' }}>
                            {lang === 'ar' ? 'غير مفوترة' : 'Uninvoiced'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedCaseId(c.id)}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                          >
                            <Eye weight="duotone" size={14} />
                            {lang === 'ar' ? 'التفاصيل' : 'Open'}
                          </button>
                          <button
                            type="button"
                            title={lang === 'ar' ? 'تحميل تذكرة المعمل PDF' : 'Download Job Ticket PDF'}
                            onClick={() => void downloadAuthedFile(`/api/v1/cases/${c.id}/job-ticket.pdf?lang=${lang}`, `${c.caseNumber}-ticket.pdf`)}
                            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                          >
                            <Printer weight="duotone" size={14} />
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
      </SpotlightCard>

      {/* Case Detail Slide-Over Drawer */}
      {selectedCaseId && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-sm"
          onClick={() => {
            setSelectedCaseId(null)
            onClearInitialCase?.()
          }}
        >
          <div
            className="bento-card flex h-full w-full max-w-2xl flex-col overflow-y-auto rounded-none sm:rounded-s-3xl p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {detailQuery.isLoading || !detail ? (
              <div className="py-20 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'جاري تحميل تفاصيل الحالة...' : 'Loading case details...'}
              </div>
            ) : (
              <div className="space-y-5">
                {/* Drawer Header */}
                <div className="flex items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <bdi dir="ltr" className="font-mono-code text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                        {detail.caseNumber}
                      </bdi>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: (CASE_STATUS_META[detail.status] ?? CASE_STATUS_META[0]).bg,
                          color: (CASE_STATUS_META[detail.status] ?? CASE_STATUS_META[0]).fg,
                        }}
                      >
                        {lang === 'ar'
                          ? (CASE_STATUS_META[detail.status] ?? CASE_STATUS_META[0]).ar
                          : (CASE_STATUS_META[detail.status] ?? CASE_STATUS_META[0]).en}
                      </span>
                      {detail.isUrgent && (
                        <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                          {lang === 'ar' ? 'مستعجل' : 'Urgent'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-1 text-xl font-bold">{detail.patientName}</h3>
                    <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? detail.doctorNameAr : detail.doctorNameEn} · {detail.doctorPhone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCaseId(null)
                      onClearInitialCase?.()
                    }}
                    className="btn-surface flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl"
                  >
                    <X weight="bold" size={16} />
                  </button>
                </div>

                {/* Action Bar */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadAuthedFile(`/api/v1/cases/${detail.id}/job-ticket.pdf?lang=${lang}`, `${detail.caseNumber}-ticket.pdf`)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Printer weight="duotone" size={15} />
                    {lang === 'ar' ? 'تذكرة المعمل PDF' : 'Job Ticket PDF'}
                  </button>

                  {!detail.invoiceId ? (
                    <button
                      type="button"
                      disabled={invoiceMutation.isPending}
                      onClick={() => invoiceMutation.mutate(detail.id)}
                      className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      <Receipt weight="duotone" size={15} />
                      {lang === 'ar' ? 'إصدار فاتورة للحالة (PDF)' : 'Issue Single Invoice (PDF)'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void downloadAuthedFile(`/api/v1/invoices/${detail.invoiceId}/pdf?format=a4&lang=${lang}`, `${detail.invoiceNumber}.pdf`)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      style={{ color: 'var(--semantic-success)' }}
                    >
                      <FilePdf weight="duotone" size={15} />
                      {lang === 'ar' ? `تحميل الفاتورة ${detail.invoiceNumber}` : `Download ${detail.invoiceNumber}`}
                    </button>
                  )}

                  {detail.status < CaseStatus.Delivered && (
                    <button
                      type="button"
                      disabled={deliverMutation.isPending}
                      onClick={() => deliverMutation.mutate(detail.id)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                    >
                      <Truck weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'تسليم للعيادة' : 'Mark Delivered'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setRemakeOpen(true)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <ArrowCounterClockwise weight="duotone" size={15} style={{ color: 'var(--accent-coral)' }} />
                    {lang === 'ar' ? 'إعادة تصنيع (Remake)' : 'Create Remake'}
                  </button>
                </div>

                {/* Items & Financials */}
                <div className="rounded-2xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold">{lang === 'ar' ? 'التركيبات والأسنان (FDI)' : 'Restorations & FDI Teeth'}</p>
                  {detail.items.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                      <div>
                        <p className="font-bold">{lang === 'ar' ? item.serviceNameAr : item.serviceNameEn}</p>
                        <p className="font-mono-code text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          FDI: {item.toothNumbersCsv} · {item.unitCount}u · Shade {item.shade}
                        </p>
                      </div>
                      <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                        {item.lineTotal != null ? fmtMoney(item.lineTotal, lang) : '—'}
                      </p>
                    </div>
                  ))}
                  {detail.notes && (
                    <p className="text-xs italic" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? 'ملاحظات: ' : 'Notes: '}
                      {detail.notes}
                    </p>
                  )}
                </div>

                {/* Production Stages Pipeline */}
                <div className="rounded-2xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold">{lang === 'ar' ? 'مراحل التصنيع (تحديث بضغطة واحدة)' : 'Production Stages (1-Click Update)'}</p>
                  <div className="space-y-2">
                    {detail.stages.map((st) => {
                      const meta = STAGE_META[st.stage] ?? { ar: `مرحلة ${st.stage}`, en: `Stage ${st.stage}`, code: '' }
                      const statusMeta = STAGE_STATUS_META[st.status] ?? STAGE_STATUS_META[0]
                      return (
                        <div key={st.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                          <div className="flex items-center gap-2.5">
                            <span className="font-bold">{lang === 'ar' ? meta.ar : meta.en}</span>
                            <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}>
                              {lang === 'ar' ? statusMeta.ar : statusMeta.en}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {st.status !== StageStatus.InProgress && st.status !== StageStatus.Completed && (
                              <button
                                type="button"
                                onClick={() => stageMutation.mutate({ caseId: detail.id, stageId: st.id, status: StageStatus.InProgress })}
                                className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                              >
                                <Play weight="fill" size={11} style={{ color: 'var(--brand-teal-ink)' }} />
                                {lang === 'ar' ? 'ابدأ' : 'Start'}
                              </button>
                            )}
                            {st.status !== StageStatus.Completed && (
                              <button
                                type="button"
                                onClick={() => stageMutation.mutate({ caseId: detail.id, stageId: st.id, status: StageStatus.Completed })}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                                style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                              >
                                <CheckCircle weight="fill" size={12} />
                                {lang === 'ar' ? 'إنهاء' : 'Complete'}
                              </button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Attachments Vault + 3D STL Viewer */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">
                      {lang === 'ar' ? `ملفات ومرفقات الحالة (${detail.attachments.length})` : `Case Files & 3D Scans (${detail.attachments.length})`}
                    </p>
                    <label className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold">
                      <CloudArrowUp weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'رفع ملف (STL / صورة / PDF)' : 'Upload File'}
                      <input
                        type="file"
                        accept=".stl,.ply,.obj,.dcm,.png,.jpg,.jpeg,.webp,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) void uploadAttachment(detail.id, f)
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>

                  {detail.attachments.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {lang === 'ar' ? 'لا توجد ملفات مرفوعة لهذه الحالة بعد.' : 'No files uploaded for this case yet.'}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detail.attachments.map((att) => (
                        <div key={att.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                          <div className="min-w-0">
                            <bdi dir="ltr" className="font-mono-code block truncate font-bold">
                              {att.originalFileName}
                            </bdi>
                            <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                              {fmtBytes(att.sizeBytes)} · {att.uploadedByName} · {fmtDate(att.uploadedAtUtc)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(att)}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                            >
                              <CubeTransparent weight="duotone" size={13} style={{ color: 'var(--brand-teal-ink)' }} />
                              {lang === 'ar' ? 'معاينة' : 'Preview'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void downloadAuthedFile(`/api/v1/cases/${detail.id}/attachments/${att.id}/download`, att.originalFileName)}
                              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                            >
                              <DownloadSimple weight="bold" size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteAttachment(detail.id, att.id)}
                              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                              style={{ color: 'var(--accent-coral-ink)' }}
                            >
                              <Trash weight="duotone" size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Case Audit History */}
                <div className="rounded-2xl border p-4 space-y-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold">{lang === 'ar' ? 'سجل الحركات (Audit Trail)' : 'Case Timeline'}</p>
                  {detail.history.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span>
                        <strong>{h.actorName}</strong> · {h.action} {h.details ? `— ${h.details}` : ''}
                      </span>
                      <span className="font-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
                        {fmtDate(h.createdAtUtc)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Remake Modal */}
      {remakeOpen && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setRemakeOpen(false)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-base font-bold">
              {lang === 'ar' ? `إعادة تصنيع الحالة ${detail.caseNumber}` : `Remake Case ${detail.caseNumber}`}
            </h3>
            <select
              value={remakeFault}
              onChange={(e) => setRemakeFault(Number(e.target.value))}
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            >
              <option value={RemakeFaultParty.LabFault}>
                {lang === 'ar' ? 'خطأ معمل (مجاني 0 ج.م)' : 'Lab Fault (Free — 0 EGP)'}
              </option>
              <option value={RemakeFaultParty.ClinicFault}>
                {lang === 'ar' ? 'خطأ عيادة / تعديل دكتور (مدفوع)' : 'Clinic Fault (Billable)'}
              </option>
            </select>
            <textarea
              rows={3}
              value={remakeReason}
              onChange={(e) => setRemakeReason(e.target.value)}
              placeholder={lang === 'ar' ? 'سبب الإعادة (مثال: تعديل اللون أو الإطباق)...' : 'Reason for remake...'}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRemakeOpen(false)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold">
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!remakeReason.trim() || remakeMutation.isPending}
                onClick={() => remakeMutation.mutate(detail.id)}
                className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {lang === 'ar' ? 'تأكيد إعادة التصنيع' : 'Create Remake'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3D STL/OBJ/Image/PDF Preview Modal */}
      {previewAttachment && detail && (
        <StlViewerModal
          lang={lang}
          caseId={detail.id}
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </div>
  )
}
