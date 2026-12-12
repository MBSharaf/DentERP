import {
  Buildings,
  CheckCircle,
  CloudArrowUp,
  Lightning,
  Plus,
  Printer,
  Sparkle,
  UserCircle,
  UserPlus,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent, useMemo } from 'react'
import { authedFetch, authedJson } from '../api/client'
import {
  AttachmentCategory,
  DeliveryMethod,
  IMPRESSION_LABELS,
  MAX_UPLOAD_BYTES,
  ProductionStage,
  VITA_SHADES,
  fmtMoney,
} from '../api/enums'
import type { StickerCaseInfo } from '../components/CaseStickerPrintModal'
import { FdiOdontogram } from '../components/FdiOdontogram'
import { SpotlightCard } from '../components/SpotlightCard'
import { ToothShadeDiagramCanvas } from '../components/ToothShadeDiagramCanvas'
import { useAuth } from '../context/AuthContext'
import { translations, type Lang } from '../i18n/translations'

const CaseStickerPrintModal = lazy(() =>
  import('../components/CaseStickerPrintModal').then((m) => ({ default: m.CaseStickerPrintModal })),
)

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

interface NewCaseViewProps {
  lang: Lang
  onCaseCreated: (caseId: string) => void
}

export function NewCaseView({ lang, onCaseCreated }: NewCaseViewProps) {
  const t = translations[lang]
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const isSupervisor = user?.role === 'Supervisor'

  const defaultDue = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10)
  const [doctorId, setDoctorId] = useState('')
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
  const [createdTicketInfo, setCreatedTicketInfo] = useState<{ caseId: string; info: StickerCaseInfo } | null>(null)
  const [serviceId, setServiceId] = useState('')
  const [isMockup, setIsMockup] = useState(false)
  const [selectedTeeth, setSelectedTeeth] = useState<string[]>(['11', '12', '21'])
  const [shade, setShade] = useState('A2')
  const [impression, setImpression] = useState<number>(0)
  const [deposit, setDeposit] = useState<number>(0)
  const [discount, setDiscount] = useState<number>(0)
  const [stages, setStages] = useState<Record<number, boolean>>({
    [ProductionStage.Design]: true,
    [ProductionStage.Milling]: true,
    [ProductionStage.Layering]: true,
    [ProductionStage.Glazing]: true,
    [ProductionStage.QC]: true,
  })
  const [stagedFiles, setStagedFiles] = useState<File[]>([])
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Quick Add Doctor modal (Arabic name + Clinic Name + Phone + Address, NO English name!)
  const [quickDocOpen, setQuickDocOpen] = useState(false)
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
    enabled: isSupervisor,
  })

  const doctors = useMemo(() => doctorsQuery.data?.items ?? [], [doctorsQuery.data])
  const services = useMemo(() => servicesQuery.data ?? [], [servicesQuery.data])

  useEffect(() => {
    if (!doctorId && doctors.length > 0) {
      const first = doctors[0]
      setDoctorId(first.id)
      const defBranch = first.clinics?.find((c) => c.isDefault) ?? first.clinics?.[0]
      setClinicId(defBranch?.id ?? '')
      setPickupAddress(defBranch?.address ?? first.defaultClinicAddress ?? '')
    }
  }, [doctors, doctorId])

  useEffect(() => {
    if (!serviceId && services.length > 0) {
      const nonMockup = services.find((s) => !s.isMockupService) ?? services[0]
      setServiceId(nonMockup.id)
    }
  }, [services, serviceId])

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

  const createCaseMutation = useMutation({
    mutationFn: async (printTicket: boolean) => {
      if (!doctorId) throw new Error(lang === 'ar' ? 'اختر الدكتور أولاً' : 'Select a doctor first')
      if (!patientName.trim()) throw new Error(lang === 'ar' ? 'اكتب اسم المريض' : 'Patient name is required')
      if (!activeService) throw new Error(lang === 'ar' ? 'اختر نوع التركيبة' : 'Select a restoration service')
      if (selectedTeeth.length === 0) throw new Error(lang === 'ar' ? 'حدد سناً واحداً على الأقل من خريطة الأسنان' : 'Select at least one tooth')

      const selectedStages = isMockup
        ? [ProductionStage.Design]
        : Object.entries(stages)
            .filter(([, on]) => on)
            .map(([k]) => Number(k))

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
            },
          ],
          stages: !isMockup && activeService.workflowTemplateId ? null : (selectedStages.length > 0 ? selectedStages : [ProductionStage.Design]),
          workflowTemplateId: !isMockup && activeService.workflowTemplateId ? activeService.workflowTemplateId : null,
          shadeDiagramImageBase64: diagramImage,
          shadeDiagramNotesJson: diagramNotesJson || null,
          initialTechnicianId: isSupervisor && initialTechId ? initialTechId : null,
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

      const selectedDoc = doctors.find((d) => d.id === doctorId)
      const selectedClinic = selectedDoc?.clinics?.find((c) => c.id === clinicId) ?? selectedDoc?.clinics?.[0]
      const assignedTech = isSupervisor && initialTechId ? (techsQuery.data ?? []).find((t) => t.id === initialTechId) : null

      const ticketSnapshot: StickerCaseInfo = {
        caseNumber: created.caseNumber,
        patientName: patientName.trim(),
        doctorNameAr: selectedDoc?.fullNameAr ?? '',
        doctorCode: selectedDoc?.code ?? null,
        doctorPhone: selectedDoc?.phone ?? null,
        clinicName: selectedClinic?.name ?? selectedDoc?.defaultClinicName ?? null,
        clinicGovernorate: selectedClinic?.governorate ?? null,
        clinicCity: selectedClinic?.city ?? null,
        serviceSummary: activeService.nameAr,
        toothNumbersSummary: selectedTeeth.join(', '),
        totalUnits: selectedTeeth.length,
        shade,
        dueDateUtc: new Date(`${dueDate}T12:00:00Z`).toISOString(),
        createdAtUtc: new Date().toISOString(),
        isUrgent,
        isRemake: false,
        notes: notes.trim() || null,
        shadeDiagramImageBase64: diagramImage,
        shadeDiagramNotesJson: diagramNotesJson || null,
        items: [
          {
            serviceNameAr: activeService.nameAr,
            serviceNameEn: activeService.nameEn,
            toothNumbersCsv: selectedTeeth.join(', '),
            unitCount: selectedTeeth.length,
            shade,
          },
        ],
        stages: (selectedStages.length > 0 ? selectedStages : [ProductionStage.Design]).map((st, idx) => ({
          stage: st,
          assignedTechnicianName: idx === 0 && assignedTech ? assignedTech.fullName : null,
        })),
        labNameAr: user?.labNameAr ?? null,
        labNameEn: user?.labNameEn ?? null,
        totalAmount: created.totalAmount ?? null,
        discountAmount: discount,
        advanceDepositAmount: deposit,
      }

      return { created, printTicket, ticketSnapshot }
    },
    onSuccess: ({ created, printTicket, ticketSnapshot }) => {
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
      setDeposit(0)
      setDiscount(0)
      if (printTicket) {
        setCreatedTicketInfo({ caseId: created.id, info: ticketSnapshot })
      } else {
        setTimeout(() => onCaseCreated(created.id), 750)
      }
    },
    onError: (err) => {
      setStatusMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to create case',
      })
    },
  })

  const toggleTooth = (fdi: string) => {
    setSelectedTeeth((prev) => (prev.includes(fdi) ? prev.filter((item) => item !== fdi) : [...prev, fdi]))
  }

  const toggleStage = (key: number) => {
    if (isMockup && key !== ProductionStage.Design) return
    setStages((prev) => ({ ...prev, [key]: !prev[key] }))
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
    createCaseMutation.mutate(false)
  }

  const fieldCls =
    'w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-all duration-150 hover:border-[var(--border-strong)] focus:border-[var(--brand-teal)] focus:ring-2 focus:ring-[#76ABAE]/20'

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs"
        style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--border-hover)', color: 'var(--brand-teal-ink)' }}
      >
        <span className="inline-flex items-center gap-2 font-semibold">
          <Sparkle weight="duotone" size={16} />
          {t.casePreviewNote}
        </span>
        <span className="font-mono-code rounded-lg bg-black/10 px-2.5 py-0.5 font-bold">
          {lang === 'ar' ? 'تذكرة A5 + مخطط سنترال' : 'A5 Ticket + Tooth Map'}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
        {/* Card 1 (Top-Start / 1st on Mobile): Patient, Doctor, Clinic Branch & Due Date */}
        <SpotlightCard interactive={false} className="p-4 sm:p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h2 className="font-display text-lg font-bold">{t.caseTitle}</h2>
              <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {t.createdDate}: <bdi dir="ltr" className="font-mono-code font-medium">{new Date().toISOString().slice(0, 10)}</bdi>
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
                    <UserPlus weight="bold" size={13} />
                    {lang === 'ar' ? '+ إضافة دكتور جديد' : '+ Add Doctor'}
                  </button>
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
                  {doctors.length === 0 && <option value="">{lang === 'ar' ? 'أضف دكتور أولاً...' : 'Add a doctor first...'}</option>}
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullNameAr} {d.defaultClinicName ? `— ${d.defaultClinicName}` : ''} ({d.phone})
                    </option>
                  ))}
                </select>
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
                        <Buildings weight="duotone" size={12} />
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

              {isSupervisor && (
                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)' }}
                >
                  <label className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                    <UserCircle weight="duotone" size={16} />
                    {lang === 'ar'
                      ? 'تعيين فني مباشر على الحالة الآن (اختياري — لمسئول توزيع الحالات)'
                      : 'Assign Technician Directly (Optional — Dispatch Supervisor)'}
                  </label>
                  <select
                    value={initialTechId}
                    onChange={(e) => setInitialTechId(e.target.value)}
                    className={fieldCls}
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)', color: 'var(--ink-primary)' }}
                  >
                    <option value="">
                      {lang === 'ar' ? '— بدون تعيين مباشر (تذهب لقائمة التوزيع لاحقاً) —' : '— Leave unassigned for Dispatch Board —'}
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
                <Lightning weight="duotone" size={16} style={{ color: 'var(--accent-coral)' }} />
                <span>{t.urgentLabel}</span>
              </label>
            </div>
          </div>
        </SpotlightCard>

        {/* Card 2 (End Column on Desktop / 2nd on Mobile — DIRECTLY ABOVE Price Calculation & Production Stages!) */}
        <SpotlightCard interactive={false} className="p-4 sm:p-6 lg:col-span-5 lg:row-span-2">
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
                  <Plus weight="bold" size={12} />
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
              onToggle={toggleTooth}
              onSelectPreset={setSelectedTeeth}
              labels={{
                hint: t.odontogramHint,
                quickCentrals: t.quickCentrals,
                quickUpperAnt: t.quickUpperAnt,
                quickLowerAnt: t.quickLowerAnt,
                quickClear: t.quickClear,
              }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{t.shadeLabel}</label>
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
                    {VITA_SHADES.map((s) => (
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
        </SpotlightCard>

        {/* Card 3 (Directly BELOW Teeth Chart on Mobile & Below Box 1 on Desktop): Tooth Price Calc -> Stages -> Shade Diagram & Notes -> Submit */}
        <SpotlightCard interactive={false} className="p-4 sm:p-6 lg:col-span-7">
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
                    className="font-num mt-1 w-full rounded-lg border px-2.5 py-1 text-sm font-semibold outline-none focus:border-[var(--brand-teal)]"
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
                    className="font-num w-24 rounded-lg border px-2 py-1 text-xs font-semibold outline-none"
                    style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                  />
                </label>
              </div>
            </div>

            {/* Production Stages */}
            <div>
              <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>{t.stagesLabel}</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: ProductionStage.Design, label: t.stageDesign },
                  { key: ProductionStage.Milling, label: t.stageMilling },
                  { key: ProductionStage.Layering, label: t.stageLayering },
                  { key: ProductionStage.Glazing, label: t.stageGlazing },
                  { key: ProductionStage.QC, label: t.stageQc },
                ].map((st) => {
                  const active = isMockup ? st.key === ProductionStage.Design : Boolean(stages[st.key])
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => toggleStage(st.key)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--brand-teal-solid)' : 'var(--bg-surface-2)',
                        borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                        color: active ? '#ffffff' : 'var(--ink-muted)',
                      }}
                    >
                      {active && <CheckCircle weight="fill" size={14} />}
                      {st.label}
                    </button>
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
                  <CloudArrowUp weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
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
                      key={`${file.name}-${idx}`}
                      className="inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'transparent', color: 'var(--brand-teal-ink)' }}
                    >
                      <bdi dir="ltr" className="font-mono-code">
                        {file.name}
                      </bdi>
                      <button
                        type="button"
                        onClick={() => setStagedFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="cursor-pointer rounded-full p-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
                      >
                        <X weight="bold" size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Action CTAs — Unified A5 QR Ticket Print! */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" disabled={createCaseMutation.isPending} className="btn-coral flex-1 cursor-pointer rounded-2xl px-5 py-3 text-sm font-bold disabled:opacity-60">
                {createCaseMutation.isPending ? (lang === 'ar' ? 'جاري الحفظ...' : 'Saving...') : t.submitCaseBtn}
              </button>
              <button
                type="button"
                disabled={createCaseMutation.isPending}
                onClick={() => createCaseMutation.mutate(true)}
                className="btn-surface inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-60"
              >
                <Printer weight="duotone" size={18} />
                {t.submitPrintBtn}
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
        </SpotlightCard>
      </form>

      {/* Unified A5 QR Ticket Modal opened immediately on "Save & Print A5 QR Ticket" */}
      {createdTicketInfo && (
        <Suspense fallback={null}>
          <CaseStickerPrintModal
            lang={lang}
            info={createdTicketInfo.info}
            onClose={() => {
              const id = createdTicketInfo.caseId
              setCreatedTicketInfo(null)
              onCaseCreated(id)
            }}
          />
        </Suspense>
      )}

      {/* Quick Add Doctor Modal (Arabic Name + Clinic Name + Phone + Address — NO English name!) */}
      {quickDocOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={() => setQuickDocOpen(false)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'إضافة دكتور وعيادة جديدة' : 'Add New Doctor & Clinic'}</h3>
              <button type="button" onClick={() => setQuickDocOpen(false)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"><X weight="bold" size={14} /></button>
            </div>
            <input placeholder={lang === 'ar' ? 'اسم الدكتور * (مثال: د. محمد علي)' : 'Doctor Name *'} value={qdNameAr} onChange={(e) => setQdNameAr(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'اسم العيادة (مثال: عيادة سمايل — مدينة نصر)' : 'Clinic Name'} value={qdClinicName} onChange={(e) => setQdClinicName(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input dir="ltr" placeholder={lang === 'ar' ? 'رقم الهاتف * (010...)' : 'Phone *'} value={qdPhone} onChange={(e) => setQdPhone(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'عنوان العيادة' : 'Clinic Address'} value={qdAddress} onChange={(e) => setQdAddress(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <button type="button" disabled={!qdNameAr.trim() || !qdPhone.trim() || createDoctorMutation.isPending} onClick={() => createDoctorMutation.mutate()} className="btn-coral flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50">
              <Plus weight="bold" size={14} />
              {lang === 'ar' ? 'حفظ واختيار الدكتور' : 'Save & Select Doctor'}
            </button>
          </div>
        </div>
      )}

      {/* Quick Add Clinic Branch Modal */}
      {quickBranchOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={() => setQuickBranchOpen(false)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'إضافة فرع عيادة جديد للدكتور' : 'Add Clinic Branch'}</h3>
              <button type="button" onClick={() => setQuickBranchOpen(false)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"><X weight="bold" size={14} /></button>
            </div>
            <input placeholder={lang === 'ar' ? 'اسم الفرع * (مثال: فرع الشيخ زايد)' : 'Branch Name *'} value={qbName} onChange={(e) => setQbName(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'المنطقة / المدينة' : 'City / Area'} value={qbCity} onChange={(e) => setQbCity(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'عنوان الفرع بالتفصيل' : 'Branch Address'} value={qbAddr} onChange={(e) => setQbAddr(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <button type="button" disabled={!qbName.trim() || addBranchMutation.isPending} onClick={() => addBranchMutation.mutate()} className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold disabled:opacity-50">
              {lang === 'ar' ? 'حفظ واختيار الفرع' : 'Save & Select Branch'}
            </button>
          </div>
        </div>
      )}

      {/* Quick Add Custom Restoration Service Modal */}
      {quickSvcOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onClick={() => setQuickSvcOpen(false)}>
          <div className="bento-card w-full max-w-md space-y-3 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{lang === 'ar' ? 'إضافة نوع تركيبة جديد لمعملك' : 'Add Custom Restoration Type'}</h3>
              <button type="button" onClick={() => setQuickSvcOpen(false)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"><X weight="bold" size={14} /></button>
            </div>
            <input placeholder={lang === 'ar' ? 'اسم التركيبة * (مثال: زيركون ألماني متعدد الطبقات)' : 'Restoration Name *'} value={qsName} onChange={(e) => setQsName(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input placeholder={lang === 'ar' ? 'التصنيف (مثال: بورسلين، زيركون، إيماكس، متحرك)' : 'Category'} value={qsCategory} onChange={(e) => setQsCategory(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <input type="number" min={0} placeholder={lang === 'ar' ? 'السعر الافتراضي للوحدة (ج.م) *' : 'Unit Price (EGP) *'} value={qsPrice} onChange={(e) => setQsPrice(e.target.value)} className={`font-num ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            <button type="button" disabled={!qsName.trim() || !Number(qsPrice) || addServiceMutation.isPending} onClick={() => addServiceMutation.mutate()} className="btn-coral w-full cursor-pointer rounded-xl py-2.5 text-xs font-bold disabled:opacity-50">
              {lang === 'ar' ? 'إضافة للكتالوج واختيارها الآن' : 'Add & Select Restoration'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
