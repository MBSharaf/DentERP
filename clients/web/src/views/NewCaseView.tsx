import {
  Buildings,
  CheckCircle,
  CloudArrowUp,
  Eye,
  Lightning,
  MagnifyingGlass,
  MapPin,
  Phone,
  Plus,
  Printer,
  Receipt,
  UserCircle,
  UserPlus,
  X,
} from '../components/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, type FormEvent, useMemo } from 'react'
import { authedFetch, authedJson } from '../api/client'
import {
  AttachmentCategory,
  DeliveryMethod,
  IMPRESSION_LABELS,
  MAX_UPLOAD_BYTES,
  ProductionStage,
  VITA_3D_MASTER_SHADES,
  VITA_CLASSICAL_SHADES,
  VITA_SHADES,
  fmtDate,
  fmtMoney,
  pickLang,
} from '../api/enums'
import { openCaseReceipt, openCaseTicket } from '../api/documents'
import { FdiOdontogram } from '../components/FdiOdontogram'
import { EMPTY_ODONTOGRAM_STATE, serializeOdontogramState, type OdontogramState } from '../components/odontogramState'
import { Card } from '../components/ui/Card'
import { ToothShadeDiagramCanvas } from '../components/ToothShadeDiagramCanvas'
import { useAuth } from '../context/useAuth'
import { translations, type Lang } from '../i18n/translations'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'


interface DoctorClinicDto {
  id: string
  name: string
  governorate: string
  city: string
  address: string
  isDefault: boolean
}

interface DoctorSummary {
  id: string
  code?: string | null
  fullNameAr: string
  phone: string
  defaultClinicName?: string | null
  defaultClinicAddress?: string | null
  clinics: DoctorClinicDto[]
}

interface LabServiceDto {
  id: string
  category: string
  nameAr: string
  nameEn: string
  defaultPrice: number
  estimatedDays: number
  isMockupService: boolean
  isActive: boolean
  workflowTemplateId?: string | null
  workflowTemplateNameAr?: string | null
  workflowTemplateNameEn?: string | null
}

interface DoctorPriceDto {
  labServiceId: string
  labDefaultPrice: number
  customPrice?: number | null
  effectivePrice: number
}

interface CreatedCaseResponse {
  id: string
  caseNumber: string
  totalAmount?: number | null
}

interface LabProductionStageDto {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  colorHex: string
  sortOrder: number
  mappedLegacyStage: number
  isBuiltIn: boolean
  isActive: boolean
}

const DEFAULT_FALLBACK_STAGES: LabProductionStageDto[] = [
  { id: 'builtin-design', code: 'design', nameAr: 'التصميم CAD', nameEn: 'CAD Design', nameFr: 'Conception CAO', colorHex: '#76ABAE', sortOrder: 1, mappedLegacyStage: ProductionStage.Design, isBuiltIn: true, isActive: true },
  { id: 'builtin-milling', code: 'milling', nameAr: 'التفريز CAM', nameEn: 'CAM Milling', nameFr: 'Usinage FAO', colorHex: '#4E8C90', sortOrder: 2, mappedLegacyStage: ProductionStage.Milling, isBuiltIn: true, isActive: true },
  { id: 'builtin-layering', code: 'layering', nameAr: 'الطبقات / البورسلين', nameEn: 'Layering / Porcelain', nameFr: 'Stratification', colorHex: '#3A7578', sortOrder: 3, mappedLegacyStage: ProductionStage.Layering, isBuiltIn: true, isActive: true },
  { id: 'builtin-glazing', code: 'glazing', nameAr: 'الجليز', nameEn: 'Glazing', nameFr: 'Glaçage', colorHex: '#303841', sortOrder: 4, mappedLegacyStage: ProductionStage.Glazing, isBuiltIn: true, isActive: true },
  { id: 'builtin-qc', code: 'qc', nameAr: 'الجودة QC', nameEn: 'Quality QC', nameFr: 'Contrôle Qualité', colorHex: '#FF5722', sortOrder: 5, mappedLegacyStage: ProductionStage.QC, isBuiltIn: true, isActive: true },
]

const STAGE_COLOR_PRESETS = ['#3A7578', '#76ABAE', '#303841', '#FF5722', '#15803D', '#B45309', '#4F46E5', '#7E22CE']

interface NewCaseViewProps {
  lang: Lang
  onCaseCreated: (caseId: string) => void
}

const DEFAULT_TURNAROUND_DAYS = 4
const MS_PER_DAY = 86_400_000

export function NewCaseView({ lang, onCaseCreated }: NewCaseViewProps) {
  const t = translations[lang]
  const queryClient = useQueryClient()
  const { user } = useAuth()
  // Same rule the server enforces on InitialTechnicianId (StageAssignment policy).
  const canAssignTech =
    user?.role === 'LabOwner' ||
    user?.role === 'LabManager' ||
    user?.role === 'Supervisor' ||
    Boolean(user?.permissions?.canAssignTechnicians)
  const isOwnerOrManager = user?.role === 'LabOwner' || user?.role === 'LabManager'

  // Calendar days are the lab's (Cairo), not UTC: a case logged after 22:00 UTC belongs to the next day.
  const [todayIso] = useState(() => fmtDate(new Date().toISOString()))
  const [defaultDue] = useState(() => fmtDate(new Date(Date.now() + DEFAULT_TURNAROUND_DAYS * MS_PER_DAY).toISOString()))
  const [doctorId, setDoctorId] = useState('')
  const [doctorSearch, setDoctorSearch] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [initialTechId, setInitialTechId] = useState('')
  const [patientName, setPatientName] = useState('')
  const [dueDate, setDueDate] = useState(defaultDue)
  const [pickupAddress, setPickupAddress] = useState('')
  const [isUrgent, setIsUrgent] = useState(false)
  const [notes, setNotes] = useState('')
  const [diagramImage, setDiagramImage] = useState<string | null>(null)
  const [diagramNotesJson, setDiagramNotesJson] = useState<string>('')
  const [diagramResetKey, setDiagramResetKey] = useState(0)
  const [serviceId, setServiceId] = useState('')
  const [isMockup, setIsMockup] = useState(false)
  const [odontogramState, setOdontogramState] = useState<OdontogramState>(EMPTY_ODONTOGRAM_STATE)
  const [selectedTeeth, setSelectedTeeth] = useState<string[]>([])
  const [shadeSystem, setShadeSystem] = useState<'classical' | '3d-master'>('classical')
  const [shade, setShade] = useState('A2')
  const [impression, setImpression] = useState<number>(0)
  const [deposit, setDeposit] = useState<number>(0)
  const [discount, setDiscount] = useState<number>(0)
  const [selectedStageCodes, setSelectedStageCodes] = useState<string[]>(['design', 'milling', 'layering', 'glazing', 'qc'])
  const [stagesInitialized, setStagesInitialized] = useState(false)
  const [quickStageOpen, setQuickStageOpen] = useState(false)
  const [newStageNameAr, setNewStageNameAr] = useState('')
  const [newStageNameEn, setNewStageNameEn] = useState('')
  const [newStageColor, setNewStageColor] = useState('#3A7578')
  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Quick Add Doctor modal (Arabic name + Optional Code + Clinic Name + Phone + Address)
  const [quickDocOpen, setQuickDocOpen] = useState(false)
  const [qdCode, setQdCode] = useState('')
  const [qdNameAr, setQdNameAr] = useState('')
  const [qdClinicName, setQdClinicName] = useState('')
  const [qdPhone, setQdPhone] = useState('')
  const [qdAddress, setQdAddress] = useState('')

  // Quick Add Clinic Branch modal
  const [quickBranchOpen, setQuickBranchOpen] = useState(false)
  const [qbName, setQbName] = useState('')
  const [qbCity, setQbCity] = useState('القاهرة')
  const [qbAddr, setQbAddr] = useState('')

  // Quick Add Custom Restoration Service modal
  const [quickSvcOpen, setQuickSvcOpen] = useState(false)
  const [qsName, setQsName] = useState('')
  const [qsCategory, setQsCategory] = useState('تركيبات ثابتة')
  const [qsPrice, setQsPrice] = useState('')

  const doctorsQuery = useQuery({
    queryKey: ['doctors-select'],
    queryFn: () => authedJson<{ items: DoctorSummary[] }>('/api/v1/doctors?pageSize=100'),
  })

  const servicesQuery = useQuery({
    queryKey: ['lab-services'],
    queryFn: () => authedJson<LabServiceDto[]>('/api/v1/lab/services'),
  })

  const doctorPricesQuery = useQuery({
    queryKey: ['doctor-prices', doctorId],
    queryFn: () => authedJson<DoctorPriceDto[]>(`/api/v1/doctors/${doctorId}/prices`),
    enabled: Boolean(doctorId),
  })

  const techsQuery = useQuery({
    queryKey: ['technicians'],
    queryFn: () => authedJson<{ id: string; fullName: string; specialtyLabel: string; role: string }[]>('/api/v1/lab/staff/technicians'),
    enabled: canAssignTech,
  })

  const labStagesQuery = useQuery({
    queryKey: ['lab-production-stages'],
    queryFn: () => authedJson<LabProductionStageDto[]>('/api/v1/cases/lab-stages'),
    staleTime: 60_000,
  })

  const labStages = useMemo(
    () => (labStagesQuery.data && labStagesQuery.data.length > 0 ? labStagesQuery.data : DEFAULT_FALLBACK_STAGES),
    [labStagesQuery.data],
  )

  // Every lab stage is ticked the first time the list arrives.
  if (!stagesInitialized && labStagesQuery.data && labStagesQuery.data.length > 0) {
    setSelectedStageCodes(labStagesQuery.data.map((s) => s.code))
    setStagesInitialized(true)
  }

  const doctors = useMemo(() => doctorsQuery.data?.items ?? [], [doctorsQuery.data])
  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase()
    if (!q) return doctors
    return doctors.filter(
      (d) =>
        (d.code ?? '').toLowerCase().includes(q) ||
        d.fullNameAr.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q) ||
        (d.defaultClinicName ?? '').toLowerCase().includes(q) ||
        (d.defaultClinicAddress ?? '').toLowerCase().includes(q) ||
        (d.clinics ?? []).some((c) => c.name.toLowerCase().includes(q) || c.address.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)),
    )
  }, [doctors, doctorSearch])
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data])

  // Until the user chooses, the first doctor (with their default branch) and the first real service are picked.
  if (!doctorId && doctors.length > 0) {
    const first = doctors[0]
    const defBranch = first.clinics?.find((c) => c.isDefault) ?? first.clinics?.[0]
    setDoctorId(first.id)
    setClinicId(defBranch?.id ?? '')
    setPickupAddress(defBranch?.address ?? first.defaultClinicAddress ?? '')
  }
  if (!serviceId && services.length > 0) {
    setServiceId((services.find((s) => !s.isMockupService) ?? services[0]).id)
  }

  const selectedDoctor = doctors.find((d) => d.id === doctorId)
  const doctorClinics = selectedDoctor?.clinics ?? []
  const mockupService = services.find((s) => s.isMockupService)
  const activeService = (isMockup && mockupService ? mockupService : services.find((s) => s.id === serviceId)) ?? services[0]

  const priceRow = doctorPricesQuery.data?.find((p) => p.labServiceId === activeService?.id)
  const unitPrice = priceRow?.effectivePrice ?? activeService?.defaultPrice ?? 0
  const isCustomRate = Boolean(priceRow?.customPrice)
  const subtotal = unitPrice * selectedTeeth.length
  const totalAmount = Math.max(0, subtotal - discount)
  const remaining = Math.max(0, totalAmount - deposit)

  const handleDiagramChange = useCallback((img: string | null, notesStr: string) => {
    setDiagramImage(img)
    setDiagramNotesJson(notesStr)
  }, [])

  const createDoctorMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorSummary>('/api/v1/doctors', {
        method: 'POST',
        body: JSON.stringify({
          code: qdCode.trim() || null,
          fullNameAr: qdNameAr.trim(),
          phone: qdPhone.trim(),
          initialClinicName: qdClinicName.trim() || `عيادة ${qdNameAr.trim()}`,
          initialClinicGovernorate: 'القاهرة',
          initialClinicCity: 'القاهرة',
          initialClinicAddress: qdAddress.trim(),
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors-select'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      setDoctorId(created.id)
      const defBranch = created.clinics?.[0]
      setClinicId(defBranch?.id ?? '')
      setPickupAddress(qdAddress.trim())
      setQuickDocOpen(false)
      setQdCode('')
      setQdNameAr('')
      setQdClinicName('')
      setQdPhone('')
      setQdAddress('')
    },
  })

  const addBranchMutation = useMutation({
    mutationFn: () =>
      authedJson<DoctorClinicDto>(`/api/v1/doctors/${doctorId}/clinics`, {
        method: 'POST',
        body: JSON.stringify({
          name: qbName.trim(),
          governorate: 'القاهرة',
          city: qbCity.trim() || 'القاهرة',
          address: qbAddr.trim(),
          isDefault: false,
        }),
      }),
    onSuccess: (branch) => {
      void queryClient.invalidateQueries({ queryKey: ['doctors-select'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      setClinicId(branch.id)
      setPickupAddress(branch.address)
      setQuickBranchOpen(false)
      setQbName('')
      setQbAddr('')
    },
  })

  const addServiceMutation = useMutation({
    mutationFn: () =>
      authedJson<LabServiceDto>('/api/v1/lab/services', {
        method: 'POST',
        body: JSON.stringify({
          category: qsCategory.trim() || 'تركيبات ثابتة',
          nameAr: qsName.trim(),
          nameEn: qsName.trim(),
          unitType: 0,
          defaultPrice: Number(qsPrice),
          estimatedDays: 3,
          defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
          isMockupService: false,
          isActive: true,
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      setServiceId(created.id)
      setIsMockup(false)
      setQuickSvcOpen(false)
      setQsName('')
      setQsPrice('')
    },
  })

  const addStageMutation = useMutation({
    mutationFn: () =>
      authedJson<LabProductionStageDto>('/api/v1/cases/lab-stages', {
        method: 'POST',
        body: JSON.stringify({
          nameAr: newStageNameAr.trim(),
          nameEn: newStageNameEn.trim() || null,
          colorHex: newStageColor,
        }),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['lab-production-stages'] })
      setSelectedStageCodes((prev) => (prev.includes(created.code) ? prev : [...prev, created.code]))
      setQuickStageOpen(false)
      setNewStageNameAr('')
      setNewStageNameEn('')
      setNewStageColor('#3A7578')
      setStatusMessage({
        kind: 'ok',
        text: pickLang(
          lang,
          `تمت إضافة المرحلة «${created.nameAr}» وتفعيلها تلقائياً في خط الإنتاج ✓`,
          `Stage "${created.nameEn}" added and synced to the production board ✓`,
          `Étape « ${created.nameFr ?? created.nameEn} » ajoutée à la production ✓`,
        ),
      })
    },
    onError: (err) => {
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to add stage',
      })
    },
  })

  const deleteStageMutation = useMutation({
    mutationFn: (stageId: string) =>
      authedJson(`/api/v1/cases/lab-stages/${stageId}`, { method: 'DELETE' }),
    onSuccess: (_, stageId) => {
      const removed = labStages.find((s) => s.id === stageId)
      if (removed) {
        setSelectedStageCodes((prev) => prev.filter((c) => c !== removed.code))
      }
      void queryClient.invalidateQueries({ queryKey: ['lab-production-stages'] })
    },
  })

  const createCaseMutation = useMutation({
    /** printJob: optional tab opened on click for either internal bench ticket (QR) or doctor delivery receipt. */
    mutationFn: async (printJob: { kind: 'ticket' | 'receipt'; tab: Window | null } | null) => {
      if (!doctorId) throw new Error(lang === 'ar' ? 'اختر الدكتور أولاً' : 'Select a doctor first')
      if (!patientName.trim()) throw new Error(lang === 'ar' ? 'اكتب اسم المريض' : 'Patient name is required')
      if (!activeService) throw new Error(lang === 'ar' ? 'اختر نوع التركيبة' : 'Select a restoration service')
      if (selectedTeeth.length === 0) throw new Error(lang === 'ar' ? 'حدد سناً واحداً على الأقل من خريطة الأسنان' : 'Select at least one tooth')

      const orderedActiveCodes = isMockup
        ? ['design']
        : labStages.filter((s) => selectedStageCodes.includes(s.code)).map((s) => s.code)
      const finalStageCodes = orderedActiveCodes.length > 0 ? orderedActiveCodes : ['design']

      const created = await authedJson<CreatedCaseResponse>('/api/v1/cases', {
        method: 'POST',
        body: JSON.stringify({
          doctorId,
          clinicId: clinicId || null,
          patientName: patientName.trim(),
          impressionMode: impression,
          deliveryMethod: DeliveryMethod.LabCourier,
          pickupAddress: pickupAddress.trim(),
          dueDateUtc: new Date(`${dueDate}T12:00:00Z`).toISOString(),
          isUrgent,
          isMockup,
          notes: notes.trim(),
          discountAmount: discount,
          advanceDepositAmount: deposit,
          items: [
            {
              labServiceId: activeService.id,
              toothNumbersCsv: selectedTeeth.join(', '),
              shade,
              odontogramJson: serializeOdontogramState(odontogramState),
            },
          ],
          stages: isMockup ? [ProductionStage.Design] : null,
          stageCodes: isMockup ? null : finalStageCodes,
          workflowTemplateId: null,
          shadeDiagramImageBase64: diagramImage,
          shadeDiagramNotesJson: diagramNotesJson || null,
          initialTechnicianId: canAssignTech && initialTechId ? initialTechId : null,
        }),
      })

      // Upload all staged clinical photos / STL / PDF attachments in parallel (eliminates sequential waterfall!)
      if (stagedFiles.length > 0) {
        await Promise.all(
          stagedFiles.map((file) => {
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
            return authedFetch(`/api/v1/cases/${created.id}/attachments`, { method: 'POST', body: fd })
          }),
        )
      }

      return { created, printJob }
    },
    onSuccess: ({ created, printJob }) => {
      void queryClient.invalidateQueries({ queryKey: ['cases'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard-executive'] })
      void queryClient.invalidateQueries({ queryKey: ['doctors'] })
      setStatusMessage({
        kind: 'ok',
        text:
          lang === 'ar'
            ? `تم تسجيل الحالة ${created.caseNumber} وحفظ المخطط والملاحظات بنجاح ✓`
            : `Case ${created.caseNumber} saved with notes & diagram ✓`,
      })
      setPatientName('')
      setNotes('')
      setDiagramImage(null)
      setDiagramNotesJson('')
      setDiagramResetKey((k) => k + 1)
      setStagedFiles([])
      setOdontogramState(EMPTY_ODONTOGRAM_STATE)
      setSelectedTeeth([])
      setDeposit(0)
      setDiscount(0)
      if (printJob?.tab) {
        if (printJob.kind === 'receipt') void openCaseReceipt(created.id, lang, printJob.tab).catch(() => undefined)
        else void openCaseTicket(created.id, lang, printJob.tab).catch(() => undefined)
      }
      setTimeout(() => onCaseCreated(created.id), 750)
    },
    onError: (err, printJob) => {
      printJob?.tab?.close()
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to create case',
      })
    },
  })

  const toggleStage = (code: string) => {
    if (isMockup && code !== 'design') return
    setSelectedStageCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]))
  }

  const handleFileSelect = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? [])
    const oversized = files.find((f) => f.size > MAX_UPLOAD_BYTES)
    if (oversized) {
      setStatusMessage({
        kind: 'err',
        text:
          lang === 'ar'
            ? `الملف "${oversized.name}" أكبر من الحد الأقصى المسموح به (50 MB).`
            : `File "${oversized.name}" exceeds the 50 MB maximum upload limit.`,
      })
      return
    }
    if (files.length) setStagedFiles((prev) => [...prev, ...files])
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setStatusMessage(null)
    createCaseMutation.mutate(null)
  }

  const fieldCls = 'ui-control w-full'

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
        style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--border-hover)', color: 'var(--brand-teal-ink)' }}
      >
        <span className="inline-flex items-center gap-2 font-semibold">
          <Eye size={16} />
          {t.casePreviewNote}
        </span>
        <span className="font-mono-code rounded-lg bg-black/10 px-2.5 py-0.5 font-bold">
          {pickLang(lang, 'تذكرة A6 للحالة', 'A6 case ticket', 'Fiche A6 du cas')}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Card 1 (Top-Start / 1st on Mobile): Patient, Doctor, Clinic Branch & Due Date */}
        <Card className="p-4 sm:p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h2 className="font-display text-lg font-bold">{t.caseTitle}</h2>
              <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.createdDate}: <bdi dir="ltr" className="font-mono-code font-medium">{todayIso}</bdi>
              </span>
            </div>

            <div className="space-y-3.5 rounded-2xl border p-3.5 sm:p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div>
                <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.patientLabel} *
                </label>
                <input
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder={t.patientPlaceholder}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    {t.doctorLabel} *
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickDocOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold transition hover:opacity-80"
                    style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                  >
                    <UserPlus size={13} />
                    {lang === 'ar' ? '+ إضافة دكتور جديد' : '+ Add Doctor'}
                  </button>
                </div>
                <div className="mb-2 flex items-center gap-2 rounded-xl border px-3 py-1.5" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
                  <input
                    type="text"
                    value={doctorSearch}
                    onChange={(e) => {
                      const val = e.target.value
                      setDoctorSearch(val)
                      const trimmed = val.trim().toLowerCase()
                      if (trimmed) {
                        const exactCode = doctors.find((d) => (d.code ?? '').toLowerCase() === trimmed)
                        if (exactCode) {
                          setDoctorId(exactCode.id)
                          const defBranch = exactCode.clinics?.find((c) => c.isDefault) ?? exactCode.clinics?.[0]
                          setClinicId(defBranch?.id ?? '')
                          setPickupAddress(defBranch?.address ?? exactCode.defaultClinicAddress ?? '')
                        }
                      }
                    }}
                    placeholder={pickLang(lang, 'بحث بكود الدكتور (مثال DR-0001) أو الاسم أو العيادة أو الموبايل...', 'Search by doctor code (e.g. DR-0001), name, clinic, or phone...')}
                    className="w-full bg-transparent text-xs"
                  />
                </div>
                <select
                  value={doctorId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setDoctorId(nextId)
                    const doc = doctors.find((d) => d.id === nextId)
                    const defBranch = doc?.clinics?.find((c) => c.isDefault) ?? doc?.clinics?.[0]
                    setClinicId(defBranch?.id ?? '')
                    setPickupAddress(defBranch?.address ?? doc?.defaultClinicAddress ?? '')
                  }}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                >
                  {filteredDoctors.length === 0 && <option value="">{lang === 'ar' ? 'لا يوجد دكتور مطابق — أضف دكتور جديد' : 'No matching doctor'}</option>}
                  {filteredDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code ? `[${d.code}] ` : ''}{d.fullNameAr} {d.defaultClinicName ? `— ${d.defaultClinicName}` : ''} ({d.phone})
                    </option>
                  ))}
                </select>
                {selectedDoctor && (
                  <div
                    className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
                    style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedDoctor.code && (
                        <bdi dir="ltr" className="font-mono-code rounded-md bg-white/80 px-2 py-0.5 text-[10px] font-extrabold text-[#303841]">
                          {selectedDoctor.code}
                        </bdi>
                      )}
                      <span className="font-bold">{selectedDoctor.fullNameAr}</span>
                      <span className="inline-flex items-center gap-1 font-num">
                        <Phone size={11} /> {selectedDoctor.phone}
                      </span>
                      {(selectedDoctor.defaultClinicAddress || pickupAddress) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={11} /> {pickupAddress || selectedDoctor.defaultClinicAddress}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-semibold opacity-80">
                      {pickLang(lang, 'مزامنة تلقائية مع الإيصال ✓', 'Synced to Receipt ✓', 'Synchronisé avec le reçu ✓')}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      {t.clinicBranchLabel}
                    </label>
                    {doctorId && (
                      <button
                        type="button"
                        onClick={() => setQuickBranchOpen(true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--brand-teal-ink)' }}
                      >
                        <Buildings size={12} />
                        {lang === 'ar' ? '+ فرع جديد' : '+ Branch'}
                      </button>
                    )}
                  </div>
                  <select
                    value={clinicId}
                    onChange={(e) => {
                      const bId = e.target.value
                      setClinicId(bId)
                      const br = doctorClinics.find((c) => c.id === bId)
                      if (br) setPickupAddress(br.address)
                    }}
                    className={fieldCls}
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  >
                    {doctorClinics.length === 0 ? (
                      <option value="">{lang === 'ar' ? 'لا توجد فروع مسجلة — اضغط + فرع جديد' : 'No branches yet'}</option>
                    ) : (
                      doctorClinics.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.name} {cl.city ? `(${cl.city})` : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                    {t.dueDateLabel}
                  </label>
                  <input
                    type="date"
                    dir="ltr"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={`font-num ${fieldCls}`}
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.clinicAddressLabel}
                </label>
                <input
                  type="text"
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  placeholder={lang === 'ar' ? 'عنوان فرع العيادة للاستلام والتسليم...' : 'Clinic branch address...'}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                />
              </div>

              {canAssignTech && (
                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}
                >
                  <label className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <UserCircle size={16} />
                    {pickLang(lang, 'الفني المسئول (اختياري)', 'Assigned technician (optional)', 'Technicien assigné (facultatif)')}
                  </label>
                  <select
                    value={initialTechId}
                    onChange={(e) => setInitialTechId(e.target.value)}
                    className={fieldCls}
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  >
                    <option value="">
                      {pickLang(lang, 'بدون تعيين — تتوزع لاحقاً من لوحة التوزيع', 'Unassigned — assign later from the dispatch board', 'Non assigné — à répartir plus tard')}
                    </option>
                    {(techsQuery.data ?? []).map((tech) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.fullName} {tech.specialtyLabel ? `(${tech.specialtyLabel})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label
                className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: isUrgent ? 'var(--bg-coral-tint)' : 'var(--bg-surface-solid)',
                  borderColor: isUrgent ? 'var(--accent-coral)' : 'var(--border-hairline)',
                  color: isUrgent ? 'var(--accent-coral-ink)' : 'var(--ink-secondary)',
                }}
              >
                <input type="checkbox" checked={isUrgent} onChange={(e) => setIsUrgent(e.target.checked)} className="h-4 w-4 accent-[#FF5722]" />
                <Lightning size={16} style={{ color: 'var(--accent-coral)' }} />
                <span>{t.urgentLabel}</span>
              </label>
            </div>
          </div>
        </Card>

        {/* Card 2 (End Column on Desktop / 2nd on Mobile — DIRECTLY ABOVE Price Calculation & Production Stages!) */}
        <Card className="p-4 sm:p-6 lg:col-span-5 lg:row-span-2">
          <div className="space-y-4">
            <div className="border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h2 className="font-display text-lg font-bold">{t.teethSectionTitle}</h2>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.restorationLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setQuickSvcOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}
                >
                  <Plus size={12} />
                  {lang === 'ar' ? 'إضافة نوع تركيبة' : 'Add Restoration'}
                </button>
              </div>
              <select
                value={serviceId}
                disabled={isMockup}
                onChange={(e) => setServiceId(e.target.value)}
                className={`${fieldCls} disabled:opacity-50`}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
              >
                {services
                  .filter((s) => !s.isMockupService)
                  .map((sv) => (
                    <option key={sv.id} value={sv.id}>
                      {lang === 'ar' ? sv.nameAr : sv.nameEn} — {fmtMoney(sv.defaultPrice, lang)}
                    </option>
                  ))}
              </select>
            </div>

            <label
              className="flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors hover:border-[var(--brand-teal)]"
              style={{
                backgroundColor: isMockup ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                borderColor: isMockup ? 'var(--brand-teal)' : 'var(--border-hairline)',
              }}
            >
              <input type="checkbox" checked={isMockup} onChange={(e) => setIsMockup(e.target.checked)} className="mt-1 h-4 w-4 accent-[#3A7578]" />
              <span>
                <strong className="block text-xs font-bold">{t.mockupTitle}</strong>
                <small className="block text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  {t.mockupDesc}
                </small>
              </span>
            </label>

            <FdiOdontogram
              lang={lang}
              selected={selectedTeeth}
              value={odontogramState}
              onChange={(next, billed) => {
                setOdontogramState(next)
                setSelectedTeeth(billed)
              }}
              labels={{
                hint: t.odontogramHint,
                quickClear: t.quickClear,
              }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{t.shadeLabel}</label>
                  <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShadeSystem('classical')
                        if (!VITA_CLASSICAL_SHADES.some((s) => s.code === shade)) setShade('A2')
                      }}
                      className="cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors"
                      style={{
                        backgroundColor: shadeSystem === 'classical' ? 'var(--brand-teal-solid)' : 'transparent',
                        color: shadeSystem === 'classical' ? '#FFFFFF' : 'var(--ink-muted)',
                      }}
                    >
                      Classical
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShadeSystem('3d-master')
                        if (!VITA_3D_MASTER_SHADES.some((s) => s.code === shade)) setShade('2M2')
                      }}
                      className="cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors"
                      style={{
                        backgroundColor: shadeSystem === '3d-master' ? 'var(--brand-teal-solid)' : 'transparent',
                        color: shadeSystem === '3d-master' ? '#FFFFFF' : 'var(--ink-muted)',
                      }}
                    >
                      3D-Master
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-10 w-10 shrink-0 rounded-xl border shadow-inner transition-colors"
                    style={{ backgroundColor: VITA_SHADES.find((s) => s.code === shade)?.swatch ?? '#EFE6CE', borderColor: 'var(--border-strong)' }}
                  />
                  <select
                    value={shade}
                    onChange={(e) => setShade(e.target.value)}
                    className={`font-num font-semibold ${fieldCls}`}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  >
                    {(shadeSystem === '3d-master' ? VITA_3D_MASTER_SHADES : VITA_CLASSICAL_SHADES).map((s) => (
                      <option key={s.code} value={s.code}>{s.code}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{t.impressionLabel}</label>
                <select
                  value={impression}
                  onChange={(e) => setImpression(Number(e.target.value))}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                >
                  {IMPRESSION_LABELS.map((imp) => (
                    <option key={imp.value} value={imp.value}>{lang === 'ar' ? imp.ar : imp.en}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </Card>

        {/* Card 3 (Directly BELOW Teeth Chart on Mobile & Below Box 1 on Desktop): Tooth Price Calc -> Stages -> Shade Diagram & Notes -> Submit */}
        <Card className="p-4 sm:p-6 lg:col-span-7">
          <div className="space-y-4">
            {/* Live Tooth & Price Calculation Summary */}
            <div aria-live="polite" className="rounded-2xl border p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryPatient}</p>
                  <p className="mt-1 truncate text-sm font-bold">{patientName || '—'}</p>
                </div>
                <div className="rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryTeethCount}</p>
                  <p className="font-num mt-1 text-xl font-bold">{selectedTeeth.length}</p>
                </div>
                <div className="rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryType}</p>
                  <p className="mt-1 truncate text-xs font-bold">
                    {activeService ? (lang === 'ar' ? activeService.nameAr : activeService.nameEn) : '—'}
                  </p>
                </div>
                <div className="bento-hero rounded-2xl p-3.5">
                  <p className="text-[11px] text-white/70">{t.summaryTotal}</p>
                  <p className="font-num mt-1 text-lg font-bold">{fmtMoney(totalAmount, lang)}</p>
                </div>
                <div className="rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <label className="block text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryDeposit}</label>
                  <input
                    type="number"
                    min={0}
                    max={totalAmount}
                    value={deposit}
                    onChange={(e) => setDeposit(Math.max(0, Number(e.target.value) || 0))}
                    className="font-num mt-1 w-full rounded-lg border px-2.5 py-1 text-sm font-semibold focus:border-[var(--brand-teal)]"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
                <div className="rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                  <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{t.summaryRemaining}</p>
                  <p className="font-num mt-1 text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    {fmtMoney(remaining, lang)}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="rounded-full px-3 py-1 font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                  {isCustomRate ? t.summaryPriceBadgeDoctor : t.summaryPriceBadgeLab} · {fmtMoney(unitPrice, lang)} / {t.unitSingular}
                </span>
                <label className="inline-flex items-center gap-2">
                  <span style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'خصم:' : 'Discount:'}</span>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                    className="font-num w-24 rounded-lg border px-2 py-1 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                  />
                </label>
              </div>
            </div>

            {/* Production Stages — Dynamic per-lab stages + Highlighted "+ Add Stage" bar above */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{t.stagesLabel}</p>
                <button
                  type="button"
                  onClick={() => setQuickStageOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3.5 py-1.5 text-xs font-bold transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--bg-coral-tint)',
                    borderColor: 'var(--accent-coral)',
                    color: 'var(--accent-coral-ink)',
                  }}
                >
                  <Plus size={14} />
                  <span>{pickLang(lang, 'إضافة مرحلة جديدة', 'Add new stage', 'Ajouter une étape')}</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {labStages.map((st) => {
                  const active = isMockup ? st.code === 'design' : selectedStageCodes.includes(st.code)
                  const stageLabel = pickLang(lang, st.nameAr, st.nameEn, st.nameFr ?? st.nameEn)
                  return (
                    <div key={st.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => toggleStage(st.code)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          !st.isBuiltIn && isOwnerOrManager ? 'rounded-s-full' : 'rounded-full'
                        }`}
                        style={{
                          backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                          borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                          color: active ? '#ffffff' : 'var(--ink-muted)',
                        }}
                      >
                        {active && <CheckCircle size={14} />}
                        {!st.isBuiltIn && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: active ? '#ffffff' : st.colorHex }}
                          />
                        )}
                        {stageLabel}
                      </button>
                      {!st.isBuiltIn && isOwnerOrManager && (
                        <button
                          type="button"
                          title={pickLang(lang, 'حذف المرحلة المخصصة', 'Remove custom stage', 'Supprimer l’étape')}
                          aria-label={pickLang(lang, `حذف مرحلة ${st.nameAr}`, `Remove stage ${st.nameEn}`)}
                          disabled={deleteStageMutation.isPending}
                          onClick={() => deleteStageMutation.mutate(st.id)}
                          className="inline-flex h-full cursor-pointer items-center rounded-e-full border border-s-0 px-2 py-1.5 text-[11px] transition-colors hover:bg-[var(--bg-coral-tint)]"
                          style={{
                            backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                            borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                            color: active ? '#ffffff' : 'var(--ink-muted)',
                          }}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Technical Notes + Central Incisor Editable Diagram + 50MB Attachments */}
            <div className="space-y-3 rounded-2xl border p-3.5 sm:p-4" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div>
                <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                  {t.notesLabel}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t.notesPlaceholder}
                  className={`resize-none ${fieldCls}`}
                  style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                />
              </div>

              <ToothShadeDiagramCanvas key={diagramResetKey} lang={lang} onChange={handleDiagramChange} />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold">
                  <CloudArrowUp size={18} style={{ color: 'var(--brand-teal-ink)' }} />
                  {t.attachBtn}
                  <input
                    type="file"
                    multiple
                    accept=".stl,.ply,.obj,.dcm,.png,.jpg,.jpeg,.webp,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      handleFileSelect(e.target.files)
                      e.target.value = ''
                    }}
                  />
                </label>
                <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {t.attachHint}
                </span>
              </div>

              {stagedFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {stagedFiles.map((file, idx) => (
                    <span
                      key={`${file.name}-${file.size}-${file.lastModified}`}
                      className="inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'transparent', color: 'var(--brand-teal-ink)' }}
                    >
                      <bdi dir="ltr" className="font-mono-code">
                        {file.name}
                      </bdi>
                      <button aria-label="إزالة الملف · Remove file"
                        type="button"
                        onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="cursor-pointer rounded-full p-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button type="submit" disabled={createCaseMutation.isPending} className="btn-coral flex-1 cursor-pointer rounded-2xl px-5 py-3 text-sm font-bold disabled:opacity-60">
                {createCaseMutation.isPending ? (lang === 'ar' ? 'جاري الحفظ...' : 'Saving...') : t.submitCaseBtn}
              </button>
              <button
                type="button"
                disabled={createCaseMutation.isPending}
                onClick={() => createCaseMutation.mutate({ kind: 'ticket', tab: window.open('', '_blank') })}
                className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold disabled:opacity-60"
                style={{ color: 'var(--brand-teal-ink)' }}
              >
                <Printer size={16} />
                {t.submitPrintBtn}
              </button>
              <button
                type="button"
                disabled={createCaseMutation.isPending}
                onClick={() => createCaseMutation.mutate({ kind: 'receipt', tab: window.open('', '_blank') })}
                className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold disabled:opacity-60"
              >
                <Receipt size={16} />
                {pickLang(lang, 'حفظ وطباعة الإيصال (للدكتور)', 'Save & Print Receipt', 'Enregistrer & Reçu')}
              </button>
            </div>

            {statusMessage && (
              <div
                className="rounded-xl px-4 py-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: statusMessage.kind === 'ok' ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                  color: statusMessage.kind === 'ok' ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                }}
              >
                {statusMessage.text}
              </div>
            )}
          </div>
        </Card>
      </form>


      <Modal
        open={quickDocOpen}
        onClose={() => setQuickDocOpen(false)}
        dismissible={!createDoctorMutation.isPending}
        size="sm"
        title={lang === 'ar' ? 'إضافة دكتور وعيادة جديدة' : 'Add a doctor and clinic'}
        footer={
          <>
            <Button onClick={() => setQuickDocOpen(false)}>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button variant="primary" icon={Plus} loading={createDoctorMutation.isPending} disabled={!qdNameAr.trim() || !qdPhone.trim()} onClick={() => createDoctorMutation.mutate()}>
              {lang === 'ar' ? 'حفظ واختيار الدكتور' : 'Save and select'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={pickLang(lang, 'كود الدكتور (اختياري — يتولد تلقائياً لو فارغ)', 'Doctor Code (optional)')}>
            <input dir="ltr" value={qdCode} onChange={(e) => setQdCode(e.target.value)} placeholder="DR-0105 / 5315" className="ui-control font-mono-code w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'اسم الدكتور' : 'Doctor name'} required>
            <input value={qdNameAr} onChange={(e) => setQdNameAr(e.target.value)} placeholder={lang === 'ar' ? 'مثال: د. محمد علي' : 'e.g. Dr. Mohamed Ali'} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'اسم العيادة' : 'Clinic name'}>
            <input value={qdClinicName} onChange={(e) => setQdClinicName(e.target.value)} placeholder={lang === 'ar' ? 'مثال: عيادة سمايل — مدينة نصر' : 'e.g. Smile Clinic'} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'رقم الموبايل' : 'Mobile'} required>
            <input dir="ltr" inputMode="tel" value={qdPhone} onChange={(e) => setQdPhone(e.target.value)} placeholder="01xxxxxxxxx" className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'عنوان العيادة' : 'Clinic address'}>
            <input value={qdAddress} onChange={(e) => setQdAddress(e.target.value)} className="ui-control w-full" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={quickBranchOpen}
        onClose={() => setQuickBranchOpen(false)}
        dismissible={!addBranchMutation.isPending}
        size="sm"
        title={lang === 'ar' ? 'إضافة فرع عيادة للدكتور' : 'Add a clinic branch'}
        footer={
          <>
            <Button onClick={() => setQuickBranchOpen(false)}>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button variant="primary" loading={addBranchMutation.isPending} disabled={!qbName.trim()} onClick={() => addBranchMutation.mutate()}>
              {lang === 'ar' ? 'حفظ واختيار الفرع' : 'Save and select'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={lang === 'ar' ? 'اسم الفرع' : 'Branch name'} required>
            <input value={qbName} onChange={(e) => setQbName(e.target.value)} placeholder={lang === 'ar' ? 'مثال: فرع الشيخ زايد' : 'e.g. Sheikh Zayed branch'} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'المنطقة / المدينة' : 'City / area'}>
            <input value={qbCity} onChange={(e) => setQbCity(e.target.value)} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'العنوان بالتفصيل' : 'Address'}>
            <input value={qbAddr} onChange={(e) => setQbAddr(e.target.value)} className="ui-control w-full" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={quickStageOpen}
        onClose={() => setQuickStageOpen(false)}
        dismissible={!addStageMutation.isPending}
        size="sm"
        title={pickLang(lang, 'إضافة مرحلة تصنيع جديدة للمعمل', 'Add a custom production stage', 'Ajouter une étape de fabrication')}
        footer={
          <>
            <Button onClick={() => setQuickStageOpen(false)}>{pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}</Button>
            <Button
              variant="primary"
              icon={Plus}
              loading={addStageMutation.isPending}
              disabled={!newStageNameAr.trim()}
              onClick={() => addStageMutation.mutate()}
            >
              {pickLang(lang, 'حفظ وإضافة لخط الإنتاج', 'Save & add to board', 'Enregistrer')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            {pickLang(
              lang,
              'ستُحفظ المرحلة في قاعدة بيانات معملك وتظهر تلقائياً في نموذج الحالات الجديدة وفي خط إنتاج المراحل (Kanban).',
              'This stage is saved for your lab and appears automatically in New Case intake and on the Production Board.',
              'Cette étape est enregistrée pour votre laboratoire et apparaît automatiquement dans le tableau de production.',
            )}
          </p>
          <Field label={pickLang(lang, 'اسم المرحلة (بالعربي)', 'Stage name (Arabic)', 'Nom de l’étape')} required>
            <input
              autoFocus
              value={newStageNameAr}
              onChange={(e) => setNewStageNameAr(e.target.value)}
              placeholder={pickLang(lang, 'مثال: التلبيد / الصب / البروفة / التلميع', 'e.g. Sintering, Casting, Polishing')}
              className="ui-control w-full"
            />
          </Field>
          <Field label={pickLang(lang, 'الاسم بالإنجليزية (اختياري)', 'English name (optional)', 'Nom anglais (optionnel)')}>
            <input
              dir="ltr"
              value={newStageNameEn}
              onChange={(e) => setNewStageNameEn(e.target.value)}
              placeholder="e.g. Sintering"
              className="ui-control w-full"
            />
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              {pickLang(lang, 'لون المرحلة في خط الإنتاج', 'Board column color', 'Couleur')}
            </p>
            <div className="flex flex-wrap gap-2">
              {STAGE_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewStageColor(hex)}
                  aria-label={hex}
                  className="h-7 w-7 cursor-pointer rounded-full border-2 transition-transform"
                  style={{
                    backgroundColor: hex,
                    borderColor: newStageColor === hex ? 'var(--ink-primary)' : 'transparent',
                    transform: newStageColor === hex ? 'scale(1.12)' : undefined,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={quickSvcOpen}
        onClose={() => setQuickSvcOpen(false)}
        dismissible={!addServiceMutation.isPending}
        size="sm"
        title={lang === 'ar' ? 'إضافة نوع تركيبة جديد' : 'Add a restoration type'}
        footer={
          <>
            <Button onClick={() => setQuickSvcOpen(false)}>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
            <Button variant="primary" loading={addServiceMutation.isPending} disabled={!qsName.trim() || !Number(qsPrice)} onClick={() => addServiceMutation.mutate()}>
              {lang === 'ar' ? 'إضافة للكتالوج واختيارها' : 'Add and select'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={lang === 'ar' ? 'اسم التركيبة' : 'Restoration name'} required>
            <input value={qsName} onChange={(e) => setQsName(e.target.value)} placeholder={lang === 'ar' ? 'مثال: زيركون ألماني متعدد الطبقات' : 'e.g. Multilayer zirconia'} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'التصنيف' : 'Category'}>
            <input value={qsCategory} onChange={(e) => setQsCategory(e.target.value)} placeholder={lang === 'ar' ? 'بورسلين، زيركون، إيماكس، متحرك' : 'Porcelain, zirconia, e.max…'} className="ui-control w-full" />
          </Field>
          <Field label={lang === 'ar' ? 'السعر الافتراضي للوحدة (ج.م)' : 'Unit price (EGP)'} required>
            <input type="number" min={0} value={qsPrice} onChange={(e) => setQsPrice(e.target.value)} className="ui-control font-num w-full" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
