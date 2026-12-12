import {
  ArrowCounterClockwise,
  Barcode,
  CloudArrowUp,
  CubeTransparent,
  DownloadSimple,
  Eye,
  FilePdf,
  FloppyDisk,
  Lightning,
  MagnifyingGlass,
  MapPin,
  Paperclip,
  PencilSimple,
  Plus,
  Printer,
  Receipt,
  Trash,
  Truck,
  UserCircle,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { authedFetch, authedJson, downloadAuthedFile } from '../api/client'
import {
  AttachmentCategory,
  CASE_STATUS_META,
  CaseStatus,
  MAX_UPLOAD_BYTES,
  fmtBytes,
  fmtDate,
  fmtMoney,
  pickLang,
} from '../api/enums'
import { AdvancedRemakeModal } from '../components/AdvancedRemakeModal'
import { CaseDesignsPanel } from '../components/CaseDesignsPanel'
import { CaseMessagesPanel } from '../components/CaseMessagesPanel'
import { CaseOutsourcingPanel } from '../components/CaseOutsourcingPanel'
import { DynamicCaseStagesPanel, type DynamicCaseStage } from '../components/DynamicCaseStagesPanel'
import { PaginationBar } from '../components/PaginationBar'
import { ListRowsSkeleton, PageSkeleton } from '../components/Skeleton'
import { SpotlightCard } from '../components/SpotlightCard'
import { parseShadeDiagramJson, ToothShadeDiagramCanvas } from '../components/ToothShadeDiagramCanvas'
import { useAuth } from '../context/AuthContext'
import { useDebounce } from '../hooks/useDebounce'
import type { Lang } from '../i18n/translations'

const StlViewerModal = lazy(() => import('../components/StlViewerModal').then((m) => ({ default: m.StlViewerModal })))
const CaseStickerPrintModal = lazy(() =>
  import('../components/CaseStickerPrintModal').then((m) => ({ default: m.CaseStickerPrintModal })),
)

interface CaseSummaryDto {
  id: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  clinicName?: string | null
  patientName: string
  primaryCategory?: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  currentStageId?: string | null
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  progressPercent: number
  isUrgent: boolean
  isMockup: boolean
  isRemake?: boolean
  originalResponsibleTechnicianName?: string | null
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
  clinicId?: string | null
  clinicName?: string | null
  patientName: string
  pickupAddress: string
  dueDateUtc: string
  isUrgent: boolean
  isMockup: boolean
  notes: string
  shadeDiagramImageBase64?: string | null
  shadeDiagramNotesJson?: string | null
  status: number
  subtotal?: number | null
  discountAmount?: number | null
  totalAmount?: number | null
  advanceDepositAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  parentCaseId?: string | null
  remakeReason?: string | null
  originalResponsibleTechnicianId?: string | null
  originalResponsibleTechnicianName?: string | null
  originalStageAttributionJson?: string | null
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
  stages: DynamicCaseStage[]
  workflowTemplateId?: string | null
  workflowTemplateName?: string | null
  currentDepartmentId?: string | null
  currentDepartmentName?: string | null
  isOnHold?: boolean
  holdReason?: string | null
  doctorCode?: string | null
  clinicGovernorate?: string | null
  clinicCity?: string | null
  parentCaseNumber?: string | null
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

interface TechnicianSummaryDto {
  id: string
  fullName: string
  role: string
  specialtyLabel: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  activeAssignedStagesCount: number
  completedStagesCount: number
  remakesAttributedCount: number
}

interface StageAttributionEntry {
  Stage?: string
  stage?: string
  TechnicianName?: string
  technicianName?: string
  CompletedAtUtc?: string
  completedAtUtc?: string
}

interface CasesViewProps {
  lang: Lang
  financeLocked: boolean
  initialCaseId?: string | null
  onClearInitialCase?: () => void
  onOpenNewCase: () => void
}

function parseAttribution(json?: string | null): StageAttributionEntry[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function CasesView({
  lang,
  financeLocked,
  initialCaseId,
  onClearInitialCase,
  onOpenNewCase,
}: CasesViewProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search, 280)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [billingFilter, setBillingFilter] = useState<string>('all')
  const [urgentOnly, setUrgentOnly] = useState(false)
  const [remakeOnly, setRemakeOnly] = useState(false)
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(initialCaseId ?? null)
  const [previewAttachment, setPreviewAttachment] = useState<CaseDetailDto['attachments'][number] | null>(null)
  const [stickerOpen, setStickerOpen] = useState(false)
  const [editingDiagram, setEditingDiagram] = useState(false)
  const [draftNotes, setDraftNotes] = useState('')
  const [draftDiagramImg, setDraftDiagramImg] = useState<string | null>(null)
  const [draftDiagramJson, setDraftDiagramJson] = useState<string>('')
  const [remakeOpen, setRemakeOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const canAssign = isOwnerOrManager || user?.role === 'Supervisor' || Boolean(user?.permissions?.canAssignTechnicians)
  const canManageInvoices = isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.permissions?.canManageInvoices)
  const canCreate = isOwnerOrManager || user?.role === 'Supervisor' || user?.role === 'Receptionist' || Boolean(user?.permissions?.canCreateCases)
  const isScopedTech = user?.role === 'Technician' || Boolean(user?.permissions?.onlyAssignedCases)
  const canSeePrices = isOwnerOrManager || user?.role === 'Accountant' || Boolean(user?.canViewPrices || user?.permissions?.canViewPrices)

  useEffect(() => {
    if (initialCaseId) setSelectedCaseId(initialCaseId)
  }, [initialCaseId])

  useEffect(() => {
    setEditingDiagram(false)
  }, [selectedCaseId])

  const handleDraftDiagramChange = useCallback((img: string | null, notesStr: string) => {
    setDraftDiagramImg(img)
    setDraftDiagramJson(notesStr)
  }, [])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, statusFilter, billingFilter, urgentOnly])

  const queryParams = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) })
  if (debouncedSearch.trim()) queryParams.set('q', debouncedSearch.trim())
  if (statusFilter !== '') queryParams.set('status', statusFilter)
  if (billingFilter !== 'all') queryParams.set('billingState', billingFilter)
  if (urgentOnly) queryParams.set('urgentOnly', 'true')

  const casesQuery = useQuery({
    queryKey: ['cases', page, debouncedSearch, statusFilter, billingFilter, urgentOnly],
    queryFn: () => authedJson<{ items: CaseSummaryDto[]; totalCount: number }>(`/api/v1/cases?${queryParams.toString()}`),
    placeholderData: (prev) => prev,
  })

  const detailQuery = useQuery({
    queryKey: ['case-detail', selectedCaseId],
    queryFn: () => authedJson<CaseDetailDto>(`/api/v1/cases/${selectedCaseId}`),
    enabled: Boolean(selectedCaseId),
  })

  const techniciansQuery = useQuery({
    queryKey: ['lab-technicians'],
    queryFn: () => authedJson<TechnicianSummaryDto[]>('/api/v1/lab/staff/technicians'),
    enabled: canAssign,
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['cases'] })
    void queryClient.invalidateQueries({ queryKey: ['production-cases'] })
    void queryClient.invalidateQueries({ queryKey: ['lab-technicians'] })
    void queryClient.invalidateQueries({ queryKey: ['case-detail', selectedCaseId] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
    void queryClient.invalidateQueries({ queryKey: ['invoices'] })
    void queryClient.invalidateQueries({ queryKey: ['doctors'] })
  }

  const assignStageMutation = useMutation({
    mutationFn: ({ caseId, stageId, technicianId }: { caseId: string; stageId: string; technicianId: string | null }) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/stages/${stageId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ technicianId }),
      }),
    onSuccess: () => {
      invalidateAll()
      showToast(lang === 'ar' ? 'تم تعيين الفني على المرحلة بنجاح.' : 'Technician assigned to stage.')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Assign error'),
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
          ? `تم إصدار الفاتورة ${inv.invoiceNumber} — جاري تحميل إيصال 80mm للدكتور...`
          : `Invoice ${inv.invoiceNumber} issued — downloading 80mm doctor slip...`,
      )
      await downloadAuthedFile(`/api/v1/invoices/${inv.id}/pdf?format=thermal80&lang=${lang}`, `${inv.invoiceNumber}-80mm.pdf`)
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Error'),
  })

  const uploadAttachment = async (caseId: string, file: File) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast(
        lang === 'ar'
          ? `الملف "${file.name}" يتجاوز الحد الأقصى المسموح به (50 MB).`
          : `File "${file.name}" exceeds the strict 50 MB upload limit.`,
      )
      return
    }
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
      showToast(lang === 'ar' ? 'فشل رفع الملف — تحقق من النوع والحجم (حد أقصى 50MB).' : 'Upload failed — check type and 50MB limit.')
      return
    }
    invalidateAll()
    showToast(lang === 'ar' ? `تم رفع الملف ${file.name}` : `Uploaded ${file.name}`)
  }

  const saveDiagramMutation = useMutation({
    mutationFn: (caseId: string) =>
      authedJson<CaseDetailDto>(`/api/v1/cases/${caseId}/shade-diagram`, {
        method: 'PATCH',
        body: JSON.stringify({
          shadeDiagramImageBase64: draftDiagramImg,
          shadeDiagramNotesJson: draftDiagramJson || null,
          notes: draftNotes,
        }),
      }),
    onSuccess: () => {
      invalidateAll()
      setEditingDiagram(false)
      showToast(lang === 'ar' ? 'تم حفظ مخطط السنة السنترال والملاحظات في السيرفر ✓' : 'Shade diagram & notes saved ✓')
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'Save error'),
  })

  const deleteAttachment = async (caseId: string, attId: string) => {
    await authedJson(`/api/v1/cases/${caseId}/attachments/${attId}`, { method: 'DELETE' })
    invalidateAll()
    showToast(lang === 'ar' ? 'تم حذف المرفق.' : 'Attachment removed.')
  }

  const allCases = casesQuery.data?.items ?? []
  const remakeCasesCount = allCases.filter((c) => c.isRemake).length
  const cases = remakeOnly ? allCases.filter((c) => c.isRemake) : allCases
  const detail = detailQuery.data
  const technicians = techniciansQuery.data ?? []
  const stageAttributions = parseAttribution(detail?.originalStageAttributionJson)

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

      {/* Scoped Technician Banner */}
      {isScopedTech && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <div className="flex items-center gap-2">
            <UserCircle weight="duotone" size={20} />
            <div>
              <p className="font-bold">
                {lang === 'ar'
                  ? `مساحة عمل الفني: ${user?.fullName}${user?.specialtyLabel ? ` (${user.specialtyLabel})` : ''}`
                  : `Technician Workspace: ${user?.fullName}${user?.specialtyLabel ? ` (${user.specialtyLabel})` : ''}`}
              </p>
              <p className="text-[11px] opacity-85">
                {lang === 'ar'
                  ? 'تظهر لك هنا الحالات المعيّنة لك فقط حسب تخصصك — افتح أي حالة واضغط "إنهاء المرحلة" فور الانتهاء.'
                  : 'Showing only cases assigned to you for your specialty — open any case and click Complete Stage when done.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {remakeCasesCount > 0 && (
              <button
                type="button"
                onClick={() => setRemakeOnly((prev) => !prev)}
                className="cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold text-white shadow-xs"
                style={{ backgroundColor: 'var(--accent-coral)' }}
              >
                ⚡ {lang === 'ar' ? `لديك ${remakeCasesCount} حالة Remake (اضغط للعرض)` : `${remakeCasesCount} Remake(s) Assigned`}
              </button>
            )}
            {user?.allowedCategoriesCsv && (
              <span className="rounded-full bg-white/70 px-3 py-1 text-[11px] font-bold text-[#303841]">
                {lang === 'ar' ? `التخصص: ${user.allowedCategoriesCsv}` : `Specialty: ${user.allowedCategoriesCsv}`}
              </span>
            )}
          </div>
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
              <option value="">{pickLang(lang, 'كل الحالات', 'All Statuses', 'Tous les statuts')}</option>
              {Object.entries(CASE_STATUS_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {pickLang(lang, v.ar, v.en, v.fr)}
                </option>
              ))}
            </select>

            {canSeePrices && (
              <select
                value={billingFilter}
                onChange={(e) => setBillingFilter(e.target.value)}
                className={inputCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              >
                <option value="all">{pickLang(lang, 'الفوترة: الكل', 'Billing: All', 'Facturation : Tout')}</option>
                <option value="uninvoiced">{pickLang(lang, 'غير مفوترة فقط', 'Uninvoiced Only', 'Non facturés')}</option>
                <option value="invoiced">{pickLang(lang, 'مفوترة فقط', 'Invoiced Only', 'Facturés')}</option>
              </select>
            )}

            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{
                borderColor: urgentOnly ? 'var(--accent-coral)' : 'var(--border-hairline)',
                backgroundColor: urgentOnly ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
              }}
            >
              <input type="checkbox" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} className="accent-[#FF5722]" />
              <Lightning weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} />
              {pickLang(lang, 'مستعجل', 'Urgent', 'Urgent')}
            </label>

            <label
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{
                borderColor: remakeOnly ? 'var(--accent-coral)' : 'var(--border-hairline)',
                backgroundColor: remakeOnly ? 'var(--bg-coral-tint)' : 'var(--bg-surface-2)',
                color: remakeOnly ? 'var(--accent-coral-ink)' : undefined,
              }}
            >
              <input type="checkbox" checked={remakeOnly} onChange={(e) => setRemakeOnly(e.target.checked)} className="accent-[#FF5722]" />
              <ArrowCounterClockwise weight="duotone" size={14} style={{ color: 'var(--accent-coral)' }} />
              {pickLang(lang, `إعادة (${remakeCasesCount})`, `Remake (${remakeCasesCount})`, `Reprises (${remakeCasesCount})`)}
            </label>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={onOpenNewCase}
              className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
            >
              <Plus weight="bold" size={14} />
              {pickLang(lang, 'حالة جديدة', 'New Case', 'Nouveau cas')}
            </button>
          )}
        </div>
      </SpotlightCard>

      {/* Mobile Native Case Cards (<md) — Zero horizontal table squish! */}
      <div className="space-y-3 md:hidden">
        {casesQuery.isLoading ? (
          <ListRowsSkeleton rows={5} />
        ) : cases.length === 0 ? (
          <SpotlightCard interactive={false} className="p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {isScopedTech
              ? lang === 'ar'
                ? 'لا توجد حالات معيّنة لك حالياً.'
                : 'No cases currently assigned to you.'
              : lang === 'ar'
                ? 'لا توجد حالات مطابقة للبحث.'
                : 'No cases match the current filters.'}
          </SpotlightCard>
        ) : (
          cases.map((c) => {
            const st = CASE_STATUS_META[c.status] ?? CASE_STATUS_META[0]
            return (
              <SpotlightCard
                key={c.id}
                interactive={false}
                className="p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2" onClick={() => setSelectedCaseId(c.id)}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <bdi dir="ltr" className="font-mono-code text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                        {c.caseNumber}
                      </bdi>
                      {c.isUrgent && <Lightning weight="fill" size={13} style={{ color: 'var(--accent-coral)' }} />}
                      {c.isRemake && (
                        <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                          {lang === 'ar' ? 'إعادة' : 'Remake'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold">{c.patientName}</p>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {c.doctorNameAr}
                      {c.clinicName ? ` · ${c.clinicName}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                    {lang === 'ar' ? st.ar : st.en}
                  </span>
                </div>

                <div className="rounded-xl border px-3 py-2 text-[11px] space-y-1" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="font-semibold">{lang === 'ar' ? c.primaryServiceAr : c.primaryServiceEn}</p>
                  <p className="font-mono-code text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    FDI: {c.toothNumbersSummary || '—'} · {c.totalUnits}u · {c.primaryShade} · {fmtDate(c.dueDateUtc)}
                  </p>
                  <div className="flex items-center gap-2 pt-0.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                      <div className="h-full rounded-full" style={{ width: `${c.progressPercent}%`, backgroundColor: 'var(--brand-teal)' }} />
                    </div>
                    <span className="font-num text-[10px] font-bold">{c.progressPercent}%</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {canSeePrices ? (
                    <div className="text-xs leading-tight">
                      <span className={`block font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                        {c.totalAmount != null ? fmtMoney(c.totalAmount, lang) : '—'}
                      </span>
                      {c.invoiceNumber && (
                        <bdi dir="ltr" className="block font-mono-code text-[10px] font-semibold" style={{ color: 'var(--semantic-success)' }}>
                          {c.invoiceNumber}
                        </bdi>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {c.assignedTechnicianName || ''}
                    </span>
                  )}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedCaseId(c.id)}
                      className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                    >
                      <Eye weight="bold" size={13} />
                      {lang === 'ar' ? 'التفاصيل' : 'Open'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCaseId(c.id)
                        setStickerOpen(true)
                      }}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      <Barcode weight="duotone" size={14} /> A5 QR
                    </button>
                  </div>
                </div>
              </SpotlightCard>
            )
          })
        )}
      </div>

      {/* Desktop / Tablet Cases Table (md+) */}
      <SpotlightCard interactive={false} className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'رقم الحالة', 'Case #', 'N° Cas')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'المريض / الدكتور والفرع', 'Patient / Doctor & Branch', 'Patient / Dentiste')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'التركيبة والأسنان', 'Restoration & Teeth', 'Prothèse & Dents')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'الحالة والفني المعيّن', 'Status & Assigned Tech', 'Statut & Prothésiste')}</th>
                <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'التسليم', 'Due', 'Échéance')}</th>
                {canSeePrices && <th className="px-4 py-3 text-start font-bold">{pickLang(lang, 'القيمة / الفاتورة', 'Total / Billing', 'Montant / Facture')}</th>}
                <th className="px-4 py-3 text-end font-bold">{pickLang(lang, 'إجراءات', 'Actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {casesQuery.isLoading ? (
                <tr>
                  <td colSpan={canSeePrices ? 7 : 6} className="p-4">
                    <ListRowsSkeleton rows={6} />
                  </td>
                </tr>
              ) : cases.length === 0 ? (
                <tr>
                  <td colSpan={canSeePrices ? 7 : 6} className="px-4 py-10 text-center" style={{ color: 'var(--ink-muted)' }}>
                    {isScopedTech
                      ? lang === 'ar'
                        ? 'لا توجد حالات معيّنة لك حالياً.'
                        : 'No cases currently assigned to you.'
                      : lang === 'ar'
                        ? 'لا توجد حالات مطابقة للبحث.'
                        : 'No cases match the current filters.'}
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
                        {c.isRemake && (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                            {lang === 'ar' ? 'إعادة' : 'Remake'}
                            {c.originalResponsibleTechnicianName ? ` · ${c.originalResponsibleTechnicianName}` : ''}
                          </span>
                        )}
                        {c.attachmentCount > 0 && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            <Paperclip size={11} /> {c.attachmentCount}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold">{c.patientName}</p>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {c.doctorNameAr}
                          {c.clinicName ? ` · ${c.clinicName}` : ''}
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.fg }}>
                            {lang === 'ar' ? st.ar : st.en}
                          </span>
                          {c.assignedTechnicianName && (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-secondary)' }}>
                              <UserCircle size={11} />
                              {c.assignedTechnicianName}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                            <div className="h-full rounded-full" style={{ width: `${c.progressPercent}%`, backgroundColor: 'var(--brand-teal)' }} />
                          </div>
                          <span className="font-num text-[10px] font-semibold">{c.progressPercent}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-num">{fmtDate(c.dueDateUtc)}</td>
                      {canSeePrices && (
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
                      )}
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
                            title={lang === 'ar' ? 'طباعة تذكرة المعمل A5 + QR / ستيكر' : 'Print Unified A5 QR Ticket / Sticker'}
                            onClick={() => {
                              setSelectedCaseId(c.id)
                              setStickerOpen(true)
                            }}
                            className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                            style={{ color: 'var(--brand-teal-ink)' }}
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

      <PaginationBar
        lang={lang}
        page={page}
        pageSize={PAGE_SIZE}
        totalCount={casesQuery.data?.totalCount ?? cases.length}
        onPageChange={setPage}
        isFetching={casesQuery.isFetching}
      />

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
              <div className="py-4">
                <PageSkeleton />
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
                      {detail.doctorNameAr} · {detail.doctorPhone}
                    </p>
                    {(detail.clinicName || detail.pickupAddress) && (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--brand-teal-ink)' }}>
                        <MapPin weight="duotone" size={13} />
                        {detail.clinicName ? `${detail.clinicName} — ` : ''}
                        {detail.pickupAddress}
                      </p>
                    )}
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

                {/* Remake Attribution Banner (Requirement #7) */}
                {(detail.parentCaseId || detail.originalResponsibleTechnicianName || detail.remakeReason) && (
                  <div
                    className="rounded-2xl border p-4 space-y-2 text-xs"
                    style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)' }}
                  >
                    <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                      <WarningCircle weight="fill" size={18} />
                      <span>{lang === 'ar' ? 'تتبّع إعادة التصنيع (Remake Attribution)' : 'Remake Attribution Tracking'}</span>
                    </div>
                    {detail.originalResponsibleTechnicianName && (
                      <p className="font-bold">
                        {lang === 'ar' ? 'الفني المسئول عن الحالة الأصلية: ' : 'Original Responsible Technician: '}
                        <span style={{ color: 'var(--accent-coral-ink)' }}>{detail.originalResponsibleTechnicianName}</span>
                      </p>
                    )}
                    {detail.remakeReason && (
                      <p>
                        <strong>{lang === 'ar' ? 'سبب الإعادة: ' : 'Remake Reason: '}</strong>
                        {detail.remakeReason}
                      </p>
                    )}
                    {stageAttributions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {stageAttributions.map((a, idx) => (
                          <span
                            key={idx}
                            className="rounded-lg bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#303841]"
                          >
                            {a.Stage ?? a.stage}: {a.TechnicianName ?? a.technicianName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Action Bar — Unified A5 QR Lab Ticket (Old separate Job Ticket PDF removed!) */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStickerOpen(true)}
                    className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    <Barcode weight="duotone" size={16} />
                    {lang === 'ar' ? 'إيصال / فاتورة 80mm للدكتور & تذكرة' : '80mm Doctor Slip & Lab Ticket'}
                  </button>

                  {canManageInvoices && (
                    !detail.invoiceId ? (
                      <button
                        type="button"
                        disabled={invoiceMutation.isPending}
                        onClick={() => invoiceMutation.mutate(detail.id)}
                        className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                      >
                        <Receipt weight="duotone" size={15} />
                        {lang === 'ar' ? 'إصدار فاتورة للحالة (80mm PDF)' : 'Issue Invoice (80mm PDF)'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void downloadAuthedFile(`/api/v1/invoices/${detail.invoiceId}/pdf?format=thermal80&lang=${lang}`, `${detail.invoiceNumber}-80mm.pdf`)}
                          className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                        >
                          <Receipt weight="duotone" size={15} />
                          {lang === 'ar' ? `فاتورة 80mm (${detail.invoiceNumber})` : `80mm Slip (${detail.invoiceNumber})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => void downloadAuthedFile(`/api/v1/invoices/${detail.invoiceId}/pdf?format=a4&lang=${lang}`, `${detail.invoiceNumber}-A4.pdf`)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                          style={{ color: 'var(--semantic-success)' }}
                        >
                          <FilePdf weight="duotone" size={15} />
                          A4
                        </button>
                      </>
                    )
                  )}

                  {canAssign && detail.status < CaseStatus.Delivered && (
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

                  {canAssign && (
                    <button
                      type="button"
                      onClick={() => setRemakeOpen(true)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                    >
                      <ArrowCounterClockwise weight="duotone" size={15} style={{ color: 'var(--accent-coral)' }} />
                      {lang === 'ar' ? 'إعادة تصنيع (Remake)' : 'Create Remake'}
                    </button>
                  )}
                </div>

                {/* Items, Notes & Central Incisor Shade Diagram */}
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
                      {canSeePrices && (
                        <p className={`font-num font-bold ${financeLocked ? 'finance-blur' : ''}`}>
                          {item.lineTotal != null ? fmtMoney(item.lineTotal, lang) : '—'}
                        </p>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                      {lang === 'ar' ? 'الملاحظات الفنية ومخطط السنة السنترال' : 'Technical Notes & Central Incisor Diagram'}
                    </p>
                    {!editingDiagram ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftNotes(detail.notes ?? '')
                          setDraftDiagramImg(detail.shadeDiagramImageBase64 ?? null)
                          setDraftDiagramJson(detail.shadeDiagramNotesJson ?? '')
                          setEditingDiagram(true)
                        }}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold"
                        style={{ color: 'var(--brand-teal-ink)' }}
                      >
                        <PencilSimple weight="bold" size={13} />
                        {detail.shadeDiagramImageBase64 || detail.notes
                          ? lang === 'ar'
                            ? 'تعديل المخطط والملاحظات'
                            : 'Edit Diagram & Notes'
                          : lang === 'ar'
                            ? '+ إضافة ملاحظات ومخطط لون'
                            : '+ Add Shade Diagram & Notes'}
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingDiagram(false)}
                          className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-semibold"
                        >
                          {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={saveDiagramMutation.isPending}
                          onClick={() => saveDiagramMutation.mutate(detail.id)}
                          className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1 text-[11px] font-bold disabled:opacity-50"
                        >
                          <FloppyDisk weight="bold" size={13} />
                          {saveDiagramMutation.isPending
                            ? lang === 'ar'
                              ? 'جاري الحفظ...'
                              : 'Saving...'
                            : lang === 'ar'
                              ? 'حفظ التعديلات'
                              : 'Save Changes'}
                        </button>
                      </div>
                    )}
                  </div>

                  {editingDiagram ? (
                    <div className="space-y-2.5 pt-1">
                      <textarea
                        rows={2}
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        placeholder={lang === 'ar' ? 'اكتب الملاحظات الفنية للمعمل هنا...' : 'Write technical notes here...'}
                        className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]"
                        style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                      />
                      <ToothShadeDiagramCanvas
                        key={`edit-${detail.id}`}
                        lang={lang}
                        initialNotesJson={detail.shadeDiagramNotesJson}
                        onChange={handleDraftDiagramChange}
                      />
                    </div>
                  ) : (
                    <>
                      {detail.notes ? (
                        <p className="rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-secondary)' }}>
                          {detail.notes}
                        </p>
                      ) : (
                        <p className="text-[11px] italic" style={{ color: 'var(--ink-muted)' }}>
                          {lang === 'ar' ? 'لا توجد ملاحظات مكتوبة — اضغط «إضافة ملاحظات ومخطط لون» للكتابة.' : 'No notes yet.'}
                        </p>
                      )}
                      {(() => {
                        const savedPins = parseShadeDiagramJson(detail.shadeDiagramNotesJson).pins
                        return savedPins.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {savedPins.map((p) => (
                              <span
                                key={p.id}
                                className="rounded-lg border px-2 py-0.5 text-[10px] font-bold"
                                style={{ borderColor: p.color, color: p.color, backgroundColor: 'var(--bg-surface-solid)' }}
                              >
                                {p.text}
                              </span>
                            ))}
                          </div>
                        ) : null
                      })()}
                      {detail.shadeDiagramImageBase64 && (
                        <div className="pt-1">
                          <img
                            src={
                              detail.shadeDiagramImageBase64.startsWith('data:')
                                ? detail.shadeDiagramImageBase64
                                : `data:image/png;base64,${detail.shadeDiagramImageBase64}`
                            }
                            alt="Central Incisor Shade Diagram"
                            loading="lazy"
                            decoding="async"
                            className="max-h-56 w-auto rounded-xl border bg-white p-2 shadow-sm"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Production Stages Pipeline (Dynamic Workflow + 9 Stage Actions + Audit Logs) */}
                <DynamicCaseStagesPanel
                  lang={lang}
                  caseId={detail.id}
                  workflowName={detail.workflowTemplateName}
                  stages={detail.stages}
                  technicians={technicians}
                  canAssign={canAssign}
                  isScopedTech={isScopedTech}
                  currentUserId={user?.userId}
                  onAssignTech={(stageId, technicianId) =>
                    assignStageMutation.mutate({ caseId: detail.id, stageId, technicianId })
                  }
                  onNotify={showToast}
                />

                {/* Design & Approval Versioning (STL, OBJ, PLY, PDF, PNG, JPG, HTML) */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold">
                    {pickLang(lang, 'التصميم والموافقة (Design & Approval)', 'Design & Approval', 'Conception et approbation')}
                  </p>
                  <CaseDesignsPanel
                    key={detail.id}
                    lang={lang}
                    mode="lab"
                    uploadLabel={pickLang(lang, 'رفع إصدار تصميم', 'Upload Design Version', 'Téléverser une conception')}
                    onDesignChanged={invalidateAll}
                    endpoints={{
                      list: `/api/v1/cases/${detail.id}/designs`,
                      upload: `/api/v1/cases/${detail.id}/designs`,
                      download: (id) => `/api/v1/cases/${detail.id}/designs/${id}/download`,
                      sendForApproval: (id) => `/api/v1/cases/${detail.id}/designs/${id}/send`,
                      addComment: (id) => `/api/v1/cases/${detail.id}/designs/${id}/comments`,
                      commentAttachment: (dId, cId) => `/api/v1/cases/${detail.id}/designs/${dId}/comments/${cId}/attachment`,
                      referenceDownload: (id) => `/api/v1/cases/${detail.id}/designs/${id}/reference`,
                    }}
                  />
                </div>

                {/* Doctor Conversation vs Strictly Isolated Internal Lab Notes */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-xs font-bold">
                    {pickLang(lang, 'التواصل مع الطبيب والملاحظات الداخلية', 'Doctor Chat & Internal Lab Notes', 'Messagerie dentiste & notes internes')}
                  </p>
                  <CaseMessagesPanel key={`msg-${detail.id}`} lang={lang} caseId={detail.id} />
                </div>

                {/* External Manufacturing (Outsourcing) */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <CaseOutsourcingPanel
                    key={`out-${detail.id}`}
                    lang={lang}
                    caseId={detail.id}
                    items={detail.items}
                    stages={detail.stages}
                    canCreate={canAssign}
                  />
                </div>

                {/* Attachments Vault + 3D STL Viewer (50MB Strict Cap) */}
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold">
                        {lang === 'ar' ? `ملفات ومرفقات الحالة (${detail.attachments.length})` : `Case Files & 3D Scans (${detail.attachments.length})`}
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? 'الحد الأقصى لحجم الملف: 50 MB' : 'Maximum upload size: 50 MB per file'}
                      </p>
                    </div>
                    <label className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold">
                      <CloudArrowUp weight="duotone" size={15} style={{ color: 'var(--brand-teal-ink)' }} />
                      {lang === 'ar' ? 'رفع ملف (حد أقصى 50MB)' : 'Upload File (Max 50MB)'}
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
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                            >
                              <CubeTransparent weight="duotone" size={13} style={{ color: 'var(--brand-teal-ink)' }} />
                              {['.stl', '.obj', '.ply'].includes(att.extension.toLowerCase())
                                ? lang === 'ar'
                                  ? 'معاينة 3D'
                                  : '3D View'
                                : lang === 'ar'
                                  ? 'معاينة'
                                  : 'Preview'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void downloadAuthedFile(`/api/v1/cases/${detail.id}/attachments/${att.id}/download`, att.originalFileName)}
                              className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                            >
                              <DownloadSimple weight="bold" size={13} />
                            </button>
                            {!isScopedTech && (
                              <button
                                type="button"
                                onClick={() => void deleteAttachment(detail.id, att.id)}
                                className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                                style={{ color: 'var(--accent-coral-ink)' }}
                              >
                                <Trash weight="duotone" size={13} />
                              </button>
                            )}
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

      {/* Advanced Item-Level & Full Case Remake Modal */}
      {remakeOpen && detail && (
        <AdvancedRemakeModal
          lang={lang}
          caseId={detail.id}
          caseNumber={detail.caseNumber}
          items={detail.items}
          technicians={technicians}
          onClose={() => setRemakeOpen(false)}
          onSuccess={(createdNo) => {
            invalidateAll()
            setRemakeOpen(false)
            showToast(
              pickLang(
                lang,
                `تم إنشاء طلب إعادة التصنيع ${createdNo} بنجاح.`,
                `Remake ${createdNo} created successfully.`,
                `Reprise ${createdNo} créée avec succès.`,
              ),
            )
          }}
        />
      )}

      {/* 3D STL/OBJ/PLY/Image/PDF Preview Modal (Lazy Loaded — 0KB on initial load!) */}
      {previewAttachment && detail && (
        <Suspense fallback={null}>
          <StlViewerModal
            lang={lang}
            caseId={detail.id}
            attachment={previewAttachment}
            onClose={() => setPreviewAttachment(null)}
          />
        </Suspense>
      )}

      {/* Unified A5 QR Lab Ticket & Box Sticker Print Modal (Lazy Loaded) */}
      {stickerOpen && detail && (
        <Suspense fallback={null}>
          <CaseStickerPrintModal
            lang={lang}
            info={{
              caseNumber: detail.caseNumber,
              patientName: detail.patientName,
              doctorNameAr: detail.doctorNameAr,
              doctorCode: detail.doctorCode,
              doctorPhone: detail.doctorPhone,
              clinicName: detail.clinicName,
              clinicGovernorate: detail.clinicGovernorate,
              clinicCity: detail.clinicCity,
              serviceSummary: detail.items.map((i) => i.serviceNameAr).join(' + '),
              toothNumbersSummary: detail.items.map((i) => i.toothNumbersCsv).join(' · '),
              totalUnits: detail.items.reduce((acc, i) => acc + i.unitCount, 0),
              shade: detail.items[0]?.shade || 'A2',
              dueDateUtc: detail.dueDateUtc,
              createdAtUtc: detail.createdAtUtc,
              isUrgent: detail.isUrgent,
              isRemake: Boolean(detail.parentCaseId) || detail.status === CaseStatus.Remake,
              parentCaseNumber: detail.parentCaseNumber,
              remakeReason: detail.remakeReason,
              notes: detail.notes,
              shadeDiagramImageBase64: detail.shadeDiagramImageBase64,
              shadeDiagramNotesJson: detail.shadeDiagramNotesJson,
              items: detail.items,
              stages: detail.stages,
              labNameAr: user?.labNameAr,
              labNameEn: user?.labNameEn,
              invoiceNumber: detail.invoiceNumber,
              totalAmount: canSeePrices ? detail.totalAmount : null,
              discountAmount: detail.discountAmount,
              advanceDepositAmount: detail.advanceDepositAmount,
            }}
            onClose={() => setStickerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  )
}
