import {
  ArrowDown,
  ArrowUp,
  CheckCircle,
  Cube,
  DotsSixVertical,
  FloppyDisk,
  Gear,
  GitBranch,
  ListBullets,
  Package,
  PencilSimple,
  Plus,
  ShieldCheck,
  Sparkle,
  Stack,
  Trash,
  Tray,
  UsersThree,
  Wrench,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { authedJson } from '../api/client'
import { fmtMoney, pickLang } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

export interface DepartmentPermissionsDto {
  canStartWork: boolean
  canPauseWork: boolean
  canCompleteStage: boolean
  canTransferNext: boolean
  canReturnPrevious: boolean
  canPutOnHold: boolean
  canApproveStage: boolean
  canUploadFiles: boolean
  canReportProblem: boolean
}

export interface DepartmentMemberDto {
  id: string
  userId: string
  fullName: string
  roleInDepartment: string
  permissions: DepartmentPermissionsDto
  isActive: boolean
}

export interface DepartmentDto {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  description?: string | null
  colorHex: string
  iconName: string
  managerUserId?: string | null
  managerName?: string | null
  defaultPermissions: DepartmentPermissionsDto
  isActive: boolean
  sortOrder: number
  activeCasesCount: number
  members: DepartmentMemberDto[]
}

export interface WorkflowStageDto {
  id?: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  sortOrder: number
  departmentId?: string | null
  departmentName?: string | null
  mappedLegacyStage: number
  defaultAssigneeUserId?: string | null
  defaultAssigneeName?: string | null
  defaultAssigneeRole?: string | null
  estimatedHours: number
  isMandatory: boolean
  requiresManagerApproval: boolean
  requiresDoctorApproval: boolean
  allowReturnToPrevious: boolean
  allowedNextStageCodes: string[]
}

export interface WorkflowTemplateDto {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  description?: string | null
  isDefault: boolean
  isActive: boolean
  version: number
  linkedServicesCount: number
  stages: WorkflowStageDto[]
}

interface LabServiceDto {
  id: string
  code?: string | null
  category: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  description?: string | null
  material?: string | null
  unitType: number
  defaultPrice: number
  estimatedDays: number
  defaultStagesCsv: string
  workflowTemplateId?: string | null
  workflowTemplateNameAr?: string | null
  workflowTemplateNameEn?: string | null
  requiredDepartmentsCsv?: string | null
  requiresDoctorApproval: boolean
  isMockupService: boolean
  isActive: boolean
  sortOrder: number
}

interface StaffItem {
  id: string
  fullName: string
  role: string
  isActive: boolean
}

const DEFAULT_DEPT_PERMS: DepartmentPermissionsDto = {
  canStartWork: true,
  canPauseWork: true,
  canCompleteStage: true,
  canTransferNext: true,
  canReturnPrevious: true,
  canPutOnHold: false,
  canApproveStage: false,
  canUploadFiles: true,
  canReportProblem: true,
}

const COLOR_SWATCHES = ['#76ABAE', '#0284C7', '#4E8C90', '#D97706', '#16A34A', '#FF5722', '#7C3AED', '#303841']

const ICON_OPTIONS = [
  { key: 'Cube', Icon: Cube },
  { key: 'Tray', Icon: Tray },
  { key: 'Gear', Icon: Gear },
  { key: 'Sparkle', Icon: Sparkle },
  { key: 'ShieldCheck', Icon: ShieldCheck },
  { key: 'Wrench', Icon: Wrench },
  { key: 'Package', Icon: Package },
  { key: 'Stack', Icon: Stack },
]

export function renderDeptIcon(name: string, size = 18) {
  const found = ICON_OPTIONS.find((x) => x.key === name)
  const Comp = found?.Icon ?? Cube
  return <Comp weight="duotone" size={size} />
}

const inputCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none'
const inputStyle = {
  backgroundColor: 'var(--bg-surface-2)',
  borderColor: 'var(--border-hairline)',
  color: 'var(--ink-primary)',
}

export function DepartmentsAndWorkflowsView({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const canManage = user?.role === 'LabOwner' || user?.role === 'LabManager'
  const [tab, setTab] = useState<'departments' | 'services' | 'workflows'>('departments')
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  // Queries
  const deptsQuery = useQuery({
    queryKey: ['departments'],
    queryFn: () => authedJson<DepartmentDto[]>('/api/v1/departments?includeInactive=true'),
  })

  const workflowsQuery = useQuery({
    queryKey: ['workflows'],
    queryFn: () => authedJson<WorkflowTemplateDto[]>('/api/v1/workflows?includeInactive=true'),
  })

  const servicesQuery = useQuery({
    queryKey: ['lab-services-all'],
    queryFn: () => authedJson<LabServiceDto[]>('/api/v1/lab/services?includeInactive=true'),
  })

  const staffQuery = useQuery({
    queryKey: ['lab-staff-list'],
    queryFn: () => authedJson<{ items: StaffItem[] }>('/api/v1/lab/staff?pageSize=100'),
    enabled: canManage,
  })

  const depts = deptsQuery.data ?? []
  const workflows = workflowsQuery.data ?? []
  const services = servicesQuery.data ?? []
  const staff = (staffQuery.data?.items ?? []).filter((s) => s.isActive)

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['departments'] })
    void queryClient.invalidateQueries({ queryKey: ['workflows'] })
    void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
    void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
  }

  // ---- Department Form State ----
  const [deptModalOpen, setDeptModalOpen] = useState(false)
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null)
  const [dCode, setDCode] = useState('')
  const [dNameAr, setDNameAr] = useState('')
  const [dNameEn, setDNameEn] = useState('')
  const [dNameFr, setDNameFr] = useState('')
  const [dDesc, setDDesc] = useState('')
  const [dColor, setDColor] = useState('#76ABAE')
  const [dIcon, setDIcon] = useState('Cube')
  const [dManagerId, setDManagerId] = useState('')
  const [dActive, setDActive] = useState(true)
  const [dPerms, setDPerms] = useState<DepartmentPermissionsDto>(DEFAULT_DEPT_PERMS)

  // Members modal
  const [membersDept, setMembersDept] = useState<DepartmentDto | null>(null)
  const [membersDraft, setMembersDraft] = useState<{ userId: string; roleInDepartment: string; isActive: boolean }[]>([])

  const openNewDept = () => {
    setEditingDeptId(null)
    setDCode('')
    setDNameAr('')
    setDNameEn('')
    setDNameFr('')
    setDDesc('')
    setDColor('#76ABAE')
    setDIcon('Cube')
    setDManagerId('')
    setDActive(true)
    setDPerms(DEFAULT_DEPT_PERMS)
    setDeptModalOpen(true)
  }

  const openEditDept = (d: DepartmentDto) => {
    setEditingDeptId(d.id)
    setDCode(d.code)
    setDNameAr(d.nameAr)
    setDNameEn(d.nameEn)
    setDNameFr(d.nameFr ?? '')
    setDDesc(d.description ?? '')
    setDColor(d.colorHex)
    setDIcon(d.iconName)
    setDManagerId(d.managerUserId ?? '')
    setDActive(d.isActive)
    setDPerms(d.defaultPermissions ?? DEFAULT_DEPT_PERMS)
    setDeptModalOpen(true)
  }

  const saveDeptMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: dCode.trim() || null,
        nameAr: dNameAr.trim(),
        nameEn: dNameEn.trim() || dNameAr.trim(),
        nameFr: dNameFr.trim() || null,
        description: dDesc.trim() || null,
        colorHex: dColor,
        iconName: dIcon,
        managerUserId: dManagerId || null,
        defaultPermissions: dPerms,
        isActive: dActive,
        sortOrder: 0,
      }
      return editingDeptId
        ? authedJson(`/api/v1/departments/${editingDeptId}`, { method: 'PUT', body: JSON.stringify(payload) })
        : authedJson('/api/v1/departments', { method: 'POST', body: JSON.stringify(payload) })
    },
    onSuccess: () => {
      invalidateAll()
      setDeptModalOpen(false)
      showToast(pickLang(lang, 'تم حفظ القسم بنجاح ✓', 'Department saved ✓', 'Département enregistré ✓'))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const deleteDeptMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/departments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidateAll()
      showToast(pickLang(lang, 'تم حذف القسم', 'Department deleted', 'Département supprimé'))
    },
  })

  const reorderDeptMutation = useMutation({
    mutationFn: (orderedIds: string[]) =>
      authedJson('/api/v1/departments/reorder', { method: 'PATCH', body: JSON.stringify({ orderedIds }) }),
    onSuccess: invalidateAll,
  })

  const moveDeptOrder = (index: number, delta: -1 | 1) => {
    const next = [...depts]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    reorderDeptMutation.mutate(next.map((d) => d.id))
  }

  const saveMembersMutation = useMutation({
    mutationFn: () =>
      authedJson(`/api/v1/departments/${membersDept!.id}/members`, {
        method: 'PUT',
        body: JSON.stringify({ members: membersDraft }),
      }),
    onSuccess: () => {
      invalidateAll()
      setMembersDept(null)
      showToast(pickLang(lang, 'تم تحديث أعضاء القسم ✓', 'Department members updated ✓', 'Membres mis à jour ✓'))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  // ---- Service Form State ----
  const [svcModalOpen, setSvcModalOpen] = useState(false)
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null)
  const [sCode, setSCode] = useState('')
  const [sCat, setSCat] = useState('تركيبات ثابتة')
  const [sNameAr, setSNameAr] = useState('')
  const [sNameEn, setSNameEn] = useState('')
  const [sNameFr, setSNameFr] = useState('')
  const [sMaterial, setSMaterial] = useState('')
  const [sDesc, setSDesc] = useState('')
  const [sUnitType, setSUnitType] = useState(0)
  const [sPrice, setSPrice] = useState('1500')
  const [sDays, setSDays] = useState('3')
  const [sWfId, setSWfId] = useState('')
  const [sReqDocApproval, setSReqDocApproval] = useState(false)
  const [sActive, setSActive] = useState(true)

  const openNewSvc = () => {
    setEditingSvcId(null)
    setSCode('')
    setSCat('تركيبات ثابتة')
    setSNameAr('')
    setSNameEn('')
    setSNameFr('')
    setSMaterial('')
    setSDesc('')
    setSUnitType(0)
    setSPrice('1500')
    setSDays('3')
    setSWfId(workflows.find((w) => w.isDefault)?.id ?? '')
    setSReqDocApproval(false)
    setSActive(true)
    setSvcModalOpen(true)
  }

  const openEditSvc = (s: LabServiceDto) => {
    setEditingSvcId(s.id)
    setSCode(s.code ?? '')
    setSCat(s.category)
    setSNameAr(s.nameAr)
    setSNameEn(s.nameEn)
    setSNameFr(s.nameFr ?? '')
    setSMaterial(s.material ?? '')
    setSDesc(s.description ?? '')
    setSUnitType(s.unitType)
    setSPrice(String(s.defaultPrice))
    setSDays(String(s.estimatedDays))
    setSWfId(s.workflowTemplateId ?? '')
    setSReqDocApproval(s.requiresDoctorApproval)
    setSActive(s.isActive)
    setSvcModalOpen(true)
  }

  const saveSvcMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: sCode.trim() || null,
        category: sCat.trim() || 'تركيبات ثابتة',
        nameAr: sNameAr.trim(),
        nameEn: sNameEn.trim() || sNameAr.trim(),
        nameFr: sNameFr.trim() || null,
        material: sMaterial.trim() || null,
        description: sDesc.trim() || null,
        unitType: sUnitType,
        defaultPrice: Number(sPrice) || 0,
        estimatedDays: Math.max(1, Number(sDays) || 3),
        defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
        workflowTemplateId: sWfId || null,
        requiresDoctorApproval: sReqDocApproval,
        isMockupService: false,
        isActive: sActive,
      }
      return editingSvcId
        ? authedJson(`/api/v1/lab/services/${editingSvcId}`, { method: 'PUT', body: JSON.stringify(payload) })
        : authedJson('/api/v1/lab/services', { method: 'POST', body: JSON.stringify(payload) })
    },
    onSuccess: () => {
      invalidateAll()
      setSvcModalOpen(false)
      showToast(pickLang(lang, 'تم حفظ الخدمة وربطها بالمسار ✓', 'Service saved & linked ✓', 'Service enregistré ✓'))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  // ---- Workflow Builder State ----
  const [wfModalOpen, setWfModalOpen] = useState(false)
  const [editingWfId, setEditingWfId] = useState<string | null>(null)
  const [wCode, setWCode] = useState('')
  const [wNameAr, setWNameAr] = useState('')
  const [wNameEn, setWNameEn] = useState('')
  const [wNameFr, setWNameFr] = useState('')
  const [wDesc, setWDesc] = useState('')
  const [wIsDefault, setWIsDefault] = useState(false)
  const [wIsActive, setWIsActive] = useState(true)
  const [wStages, setWStages] = useState<WorkflowStageDto[]>([])
  const [dragIdx, setDragIdx] = useState<number | null>(null)

  const openNewWf = () => {
    setEditingWfId(null)
    setWCode('')
    setWNameAr('')
    setWNameEn('')
    setWNameFr('')
    setWDesc('')
    setWIsDefault(false)
    setWIsActive(true)
    setWStages([
      {
        code: 'reception',
        nameAr: 'الاستقبال',
        nameEn: 'Reception',
        nameFr: 'Réception',
        sortOrder: 1,
        departmentId: depts[0]?.id ?? null,
        mappedLegacyStage: 1,
        estimatedHours: 1,
        isMandatory: true,
        requiresManagerApproval: false,
        requiresDoctorApproval: false,
        allowReturnToPrevious: false,
        allowedNextStageCodes: [],
      },
      {
        code: 'design',
        nameAr: 'التصميم CAD',
        nameEn: 'CAD Design',
        nameFr: 'Conception CAO',
        sortOrder: 2,
        departmentId: depts[1]?.id ?? depts[0]?.id ?? null,
        mappedLegacyStage: 1,
        estimatedHours: 4,
        isMandatory: true,
        requiresManagerApproval: false,
        requiresDoctorApproval: false,
        allowReturnToPrevious: true,
        allowedNextStageCodes: [],
      },
    ])
    setWfModalOpen(true)
  }

  const openEditWf = (w: WorkflowTemplateDto) => {
    setEditingWfId(w.id)
    setWCode(w.code)
    setWNameAr(w.nameAr)
    setWNameEn(w.nameEn)
    setWNameFr(w.nameFr ?? '')
    setWDesc(w.description ?? '')
    setWIsDefault(w.isDefault)
    setWIsActive(w.isActive)
    setWStages(w.stages.map((s, idx) => ({ ...s, sortOrder: idx + 1 })))
    setWfModalOpen(true)
  }

  const addStageRow = () => {
    const idx = wStages.length + 1
    setWStages((prev) => [
      ...prev,
      {
        code: `stage-${idx}`,
        nameAr: '',
        nameEn: '',
        nameFr: '',
        sortOrder: idx,
        departmentId: depts[0]?.id ?? null,
        mappedLegacyStage: 1,
        estimatedHours: 4,
        isMandatory: true,
        requiresManagerApproval: false,
        requiresDoctorApproval: false,
        allowReturnToPrevious: true,
        allowedNextStageCodes: [],
      },
    ])
  }

  const moveStage = (from: number, to: number) => {
    if (to < 0 || to >= wStages.length || from === to) return
    const next = [...wStages]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setWStages(next.map((s, i) => ({ ...s, sortOrder: i + 1 })))
  }

  const updateStageField = <K extends keyof WorkflowStageDto>(idx: number, key: K, val: WorkflowStageDto[K]) => {
    setWStages((prev) => prev.map((s, i) => (i === idx ? { ...s, [key]: val } : s)))
  }

  const saveWfMutation = useMutation({
    mutationFn: () => {
      const payload = {
        code: wCode.trim() || null,
        nameAr: wNameAr.trim(),
        nameEn: wNameEn.trim() || wNameAr.trim(),
        nameFr: wNameFr.trim() || null,
        description: wDesc.trim() || null,
        isDefault: wIsDefault,
        isActive: wIsActive,
        stages: wStages.map((s, idx) => ({
          code: s.code.trim() || null,
          nameAr: s.nameAr.trim(),
          nameEn: s.nameEn.trim() || s.nameAr.trim(),
          nameFr: s.nameFr?.trim() || null,
          sortOrder: idx + 1,
          departmentId: s.departmentId || null,
          mappedLegacyStage: s.mappedLegacyStage,
          defaultAssigneeUserId: s.defaultAssigneeUserId || null,
          defaultAssigneeRole: s.defaultAssigneeRole || null,
          estimatedHours: Number(s.estimatedHours) || 4,
          isMandatory: s.isMandatory,
          requiresManagerApproval: s.requiresManagerApproval,
          requiresDoctorApproval: s.requiresDoctorApproval,
          allowReturnToPrevious: s.allowReturnToPrevious,
          allowedNextStageCodes: s.allowedNextStageCodes,
        })),
      }
      return editingWfId
        ? authedJson(`/api/v1/workflows/${editingWfId}`, { method: 'PUT', body: JSON.stringify(payload) })
        : authedJson('/api/v1/workflows', { method: 'POST', body: JSON.stringify(payload) })
    },
    onSuccess: () => {
      invalidateAll()
      setWfModalOpen(false)
      showToast(pickLang(lang, 'تم حفظ مسار الإنتاج بنجاح ✓', 'Workflow saved ✓', 'Flux de production enregistré ✓'))
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const seedStartersMutation = useMutation({
    mutationFn: () => authedJson('/api/v1/workflows/seed-starters', { method: 'POST' }),
    onSuccess: () => {
      invalidateAll()
      showToast(pickLang(lang, 'تم تحميل الأقسام والمسارات الجاهزة ✓', 'Starter departments & workflows loaded ✓', 'Modèles initiaux chargés ✓'))
    },
  })

  const deleteWfMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/workflows/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidateAll()
      showToast(pickLang(lang, 'تم حذف مسار الإنتاج', 'Workflow deleted', 'Flux supprimé'))
    },
  })

  return (
    <div className="space-y-5">
      {toast && (
        <div
          className="fixed bottom-5 end-5 z-50 rounded-2xl px-4 py-3 text-xs font-bold text-white shadow-xl"
          style={{ backgroundColor: 'var(--brand-teal-solid)' }}
        >
          {toast}
        </div>
      )}

      {/* Header & Tabs */}
      <SpotlightCard className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-black">
              {pickLang(lang, 'الأقسام ومسارات الإنتاج الديناميكية', 'Departments, Services & Dynamic Workflows', 'Départements, Services et Flux Dynamiques')}
            </h2>
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              {pickLang(
                lang,
                'صمّم أقسام المعمل ومسارات التصنيع الخاصة بكل خدمة بحرية كاملة — الحالات القديمة تحتفظ بنسخة المسار التي بدأت به.',
                'Customize lab departments and production pipelines per service — existing cases keep their immutable workflow snapshot.',
                'Personnalisez vos départements et flux de production par service — les dossiers existants conservent leur flux initial.',
              )}
            </p>
          </div>
          {canManage && (depts.length === 0 || workflows.length === 0) && (
            <button
              type="button"
              disabled={seedStartersMutation.isPending}
              onClick={() => seedStartersMutation.mutate()}
              className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
            >
              <Sparkle weight="duotone" size={16} />
              {pickLang(lang, 'تحميل أقسام ومسارات مقترحة', 'Load Starter Templates', 'Charger modèles de base')}
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ['departments', pickLang(lang, `الأقسام (${depts.length})`, `Departments (${depts.length})`, `Départements (${depts.length})`), Stack],
              ['services', pickLang(lang, `الخدمات والمسارات (${services.length})`, `Services (${services.length})`, `Services (${services.length})`), ListBullets],
              ['workflows', pickLang(lang, `مصمم مسارات الإنتاج (${workflows.length})`, `Workflow Builder (${workflows.length})`, `Créateur de Flux (${workflows.length})`), GitBranch],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                tab === key ? 'btn-coral' : 'btn-surface'
              }`}
            >
              <Icon weight="duotone" size={16} />
              {label}
            </button>
          ))}
        </div>
      </SpotlightCard>

      {/* TAB 1: DEPARTMENTS */}
      {tab === 'departments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">
              {pickLang(lang, 'أقسام الإنتاج داخل المعمل', 'Lab Production Departments', 'Départements du Laboratoire')}
            </h3>
            {canManage && (
              <button
                type="button"
                onClick={openNewDept}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
              >
                <Plus weight="bold" size={14} />
                {pickLang(lang, 'إضافة قسم جديد', 'Add Department', 'Nouveau Département')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {depts.map((d, idx) => (
              <SpotlightCard key={d.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm"
                        style={{ backgroundColor: d.colorHex }}
                      >
                        {renderDeptIcon(d.iconName, 20)}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-sm font-black">{pickLang(lang, d.nameAr, d.nameEn, d.nameFr ?? d.nameEn)}</h4>
                          <span className="font-mono text-[10px] opacity-60">{d.code}</span>
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {d.managerName
                            ? `${pickLang(lang, 'المدير:', 'Manager:', 'Responsable :')} ${d.managerName}`
                            : pickLang(lang, 'بدون مدير محدد', 'No manager assigned', 'Aucun responsable')}
                        </p>
                      </div>
                    </div>
                    <span
                      className="rounded-lg px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: d.isActive ? 'var(--semantic-success-bg)' : 'var(--bg-surface-subtle)',
                        color: d.isActive ? 'var(--semantic-success)' : 'var(--ink-muted)',
                      }}
                    >
                      {d.isActive
                        ? pickLang(lang, 'مفعّل', 'Active', 'Actif')
                        : pickLang(lang, 'معطّل', 'Inactive', 'Inactif')}
                    </span>
                  </div>

                  {d.description && (
                    <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                      {d.description}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    <span className="rounded-lg px-2.5 py-1 font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                      {d.activeCasesCount} {pickLang(lang, 'حالة نشطة', 'active cases', 'dossiers actifs')}
                    </span>
                    <span className="rounded-lg px-2.5 py-1 font-bold" style={{ backgroundColor: 'var(--bg-surface-subtle)', color: 'var(--ink-secondary)' }}>
                      {d.members.length} {pickLang(lang, 'فني/موظف', 'members', 'membres')}
                    </span>
                  </div>
                </div>

                {canManage && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveDeptOrder(idx, -1)} disabled={idx === 0} className="btn-surface cursor-pointer rounded-lg p-1.5 disabled:opacity-30" title="Up">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" onClick={() => moveDeptOrder(idx, 1)} disabled={idx === depts.length - 1} className="btn-surface cursor-pointer rounded-lg p-1.5 disabled:opacity-30" title="Down">
                        <ArrowDown size={13} />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMembersDept(d)
                          setMembersDraft(d.members.map((m) => ({ userId: m.userId, roleInDepartment: m.roleInDepartment, isActive: m.isActive })))
                        }}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <UsersThree size={13} />
                        {pickLang(lang, 'الموظفين', 'Staff', 'Équipe')}
                      </button>
                      <button type="button" onClick={() => openEditDept(d)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold">
                        <PencilSimple size={13} />
                        {pickLang(lang, 'تعديل', 'Edit', 'Modifier')}
                      </button>
                      <button type="button" aria-label={pickLang(lang, 'حذف القسم', 'Delete department', 'Supprimer le département')} title={pickLang(lang, 'حذف القسم', 'Delete department', 'Supprimer le département')} onClick={() => { if (window.confirm(pickLang(lang, `حذف قسم "${d.nameAr}"؟`, `Delete the "${d.nameEn || d.nameAr}" department?`, `Supprimer le département « ${d.nameEn || d.nameAr} » ?`))) deleteDeptMutation.mutate(d.id) }} className="cursor-pointer rounded-lg p-1.5" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                        <Trash size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </SpotlightCard>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SERVICES */}
      {tab === 'services' && (
        <SpotlightCard className="p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold">
              {pickLang(lang, 'كتالوج الخدمات وربط مسارات الإنتاج', 'Services Catalog & Workflow Linking', 'Catalogue des Services et Flux')}
            </h3>
            {canManage && (
              <button type="button" onClick={openNewSvc} className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold">
                <Plus weight="bold" size={14} />
                {pickLang(lang, 'خدمة جديدة', 'New Service', 'Nouveau Service')}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--ink-muted)' }}>
                  <th className="p-2 text-start">{pickLang(lang, 'الكود', 'Code', 'Code')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'الخدمة', 'Service', 'Service')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'الخامة', 'Material', 'Matériau')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'السعر', 'Price', 'Tarif')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'المدة', 'Days', 'Délai')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'مسار الإنتاج المربوط', 'Linked Workflow', 'Flux Lié')}</th>
                  <th className="p-2 text-start">{pickLang(lang, 'موافقة الطبيب', 'Doctor Approval', 'Validation Praticien')}</th>
                  <th className="p-2 text-end">{pickLang(lang, 'إجراء', 'Action', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                {services.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-surface-hover)]">
                    <td className="p-2 font-mono font-bold">{s.code || '—'}</td>
                    <td className="p-2">
                      <div className="font-bold">{pickLang(lang, s.nameAr, s.nameEn, s.nameFr ?? s.nameEn)}</div>
                      <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{s.category}</div>
                    </td>
                    <td className="p-2">{s.material || '—'}</td>
                    <td className="p-2 font-num font-bold">{fmtMoney(s.defaultPrice, lang)}</td>
                    <td className="p-2 font-num">{s.estimatedDays} {pickLang(lang, 'يوم', 'd', 'j')}</td>
                    <td className="p-2">
                      {s.workflowTemplateNameAr ? (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                          <GitBranch size={12} />
                          {pickLang(lang, s.workflowTemplateNameAr, s.workflowTemplateNameEn ?? s.workflowTemplateNameAr, s.workflowTemplateNameEn ?? s.workflowTemplateNameAr)}
                        </span>
                      ) : (
                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {pickLang(lang, 'قياسي (5 مراحل)', 'Standard (5 stages)', 'Standard (5 étapes)')}
                        </span>
                      )}
                    </td>
                    <td className="p-2">
                      {s.requiresDoctorApproval ? (
                        <span className="rounded-lg px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--semantic-warning-bg)', color: 'var(--semantic-warning)' }}>
                          {pickLang(lang, 'مطلوبة', 'Required', 'Requis')}
                        </span>
                      ) : (
                        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>—</span>
                      )}
                    </td>
                    <td className="p-2 text-end">
                      {canManage && (
                        <button type="button" onClick={() => openEditSvc(s)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold">
                          <PencilSimple size={12} /> {pickLang(lang, 'تعديل', 'Edit', 'Modifier')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SpotlightCard>
      )}

      {/* TAB 3: WORKFLOW BUILDER */}
      {tab === 'workflows' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">
              {pickLang(lang, 'مسارات الإنتاج المخصصة', 'Custom Production Workflows', 'Flux de Production Personnalisés')}
            </h3>
            {canManage && (
              <button type="button" onClick={openNewWf} className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold">
                <Plus weight="bold" size={14} />
                {pickLang(lang, 'إنشاء مسار إنتاج جديد', 'Create Workflow', 'Créer un Flux')}
              </button>
            )}
          </div>

          <div className="space-y-4">
            {workflows.map((w) => (
              <SpotlightCard key={w.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-black">{pickLang(lang, w.nameAr, w.nameEn, w.nameFr ?? w.nameEn)}</h4>
                      <span className="font-mono text-[10px] opacity-70">{w.code}</span>
                      <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-surface-subtle)' }}>
                        v{w.version}
                      </span>
                      {w.isDefault && (
                        <span className="rounded-md px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success)' }}>
                          {pickLang(lang, 'افتراضي', 'Default', 'Par défaut')}
                        </span>
                      )}
                    </div>
                    {w.description && <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>{w.description}</p>}
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => openEditWf(w)} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold">
                        <PencilSimple size={14} /> {pickLang(lang, 'تعديل المسار', 'Edit Builder', 'Éditer')}
                      </button>
                      <button type="button" aria-label={pickLang(lang, 'حذف المسار', 'Delete workflow', 'Supprimer le flux')} title={pickLang(lang, 'حذف المسار', 'Delete workflow', 'Supprimer le flux')} onClick={() => { if (window.confirm(pickLang(lang, `حذف مسار "${w.nameAr}"؟`, `Delete the "${w.nameEn || w.nameAr}" workflow?`, `Supprimer le flux « ${w.nameEn || w.nameAr} » ?`))) deleteWfMutation.mutate(w.id) }} className="cursor-pointer rounded-lg p-1.5" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                        <Trash size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Visual Pipeline Preview */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {w.stages.map((st, idx) => (
                    <div key={st.id ?? st.code} className="flex items-center gap-2">
                      <div className="rounded-xl border px-3 py-2 text-[11px]" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                        <div className="flex items-center gap-1.5 font-bold">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-white" style={{ backgroundColor: 'var(--brand-teal-solid)' }}>
                            {idx + 1}
                          </span>
                          <span>{pickLang(lang, st.nameAr, st.nameEn, st.nameFr ?? st.nameEn)}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {st.departmentName && <span>{st.departmentName}</span>}
                          <span>· {st.estimatedHours}h</span>
                          {st.isMandatory && <span className="font-bold text-[#2F6669]">{pickLang(lang, 'إلزامي', 'Req', 'Oblig.')}</span>}
                          {st.requiresManagerApproval && <span className="font-bold text-[#D97706]">{pickLang(lang, 'موافقة مدير', 'Mgr', 'Resp.')}</span>}
                          {st.requiresDoctorApproval && <span className="font-bold text-[#FF5722]">{pickLang(lang, 'موافقة طبيب', 'Dr Approval', 'Valid. Dr')}</span>}
                        </div>
                      </div>
                      {idx < w.stages.length - 1 && <span className="text-xs font-black opacity-40">→</span>}
                    </div>
                  ))}
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT DEPARTMENT */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setDeptModalOpen(false)}>
          <div className="card-surface max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">
                {editingDeptId
                  ? pickLang(lang, 'تعديل القسم', 'Edit Department', 'Modifier le département')
                  : pickLang(lang, 'إضافة قسم جديد', 'New Department', 'Nouveau département')}
              </h3>
              <button type="button" onClick={() => setDeptModalOpen(false)} className="cursor-pointer"><X size={18} /></button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الاسم بالعربي *', 'Arabic Name *', 'Nom (AR) *')}</label>
                <input value={dNameAr} onChange={(e) => setDNameAr(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الاسم بالإنجليزي', 'English Name', 'Nom (EN)')}</label>
                <input value={dNameEn} onChange={(e) => setDNameEn(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الاسم بالفرنسي', 'French Name', 'Nom (FR)')}</label>
                <input value={dNameFr} onChange={(e) => setDNameFr(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'كود القسم', 'Code', 'Code')}</label>
                <input value={dCode} onChange={(e) => setDCode(e.target.value)} placeholder="CAD / CAM / QC" className={inputCls} style={inputStyle} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الوصف', 'Description', 'Description')}</label>
              <textarea rows={2} value={dDesc} onChange={(e) => setDDesc(e.target.value)} className={inputCls} style={inputStyle} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'مدير القسم', 'Department Manager', 'Responsable')}</label>
                <select value={dManagerId} onChange={(e) => setDManagerId(e.target.value)} className={inputCls} style={inputStyle}>
                  <option value="">{pickLang(lang, '— بدون —', '— None —', '— Aucun —')}</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الحالة', 'Status', 'Statut')}</label>
                <label className="flex items-center gap-2 pt-1.5 text-xs font-semibold">
                  <input type="checkbox" checked={dActive} onChange={(e) => setDActive(e.target.checked)} />
                  {pickLang(lang, 'قسم مفعّل', 'Department Active', 'Département actif')}
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'اللون والأيقونة', 'Color & Icon', 'Couleur et Icône')}</label>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDColor(c)}
                    className={`h-7 w-7 cursor-pointer rounded-full border-2 ${dColor === c ? 'scale-110 border-black dark:border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ICON_OPTIONS.map(({ key, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDIcon(key)}
                    className={`cursor-pointer rounded-lg border p-2 ${dIcon === key ? 'border-[#FF5722] bg-[#FFF1EC]' : ''}`}
                    style={{ borderColor: dIcon === key ? 'var(--accent-coral)' : 'var(--border-hairline)' }}
                  >
                    <Icon weight="duotone" size={16} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'صلاحيات موظفي القسم الافتراضية', 'Default Department Staff Permissions', 'Permissions par défaut')}</label>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {(
                  [
                    ['canStartWork', pickLang(lang, 'بدء العمل', 'Start Work', 'Démarrer')],
                    ['canPauseWork', pickLang(lang, 'إيقاف مؤقت', 'Pause Work', 'Mettre en pause')],
                    ['canCompleteStage', pickLang(lang, 'إنهاء المرحلة', 'Complete Stage', 'Terminer étape')],
                    ['canTransferNext', pickLang(lang, 'تحويل للتالي', 'Transfer Next', 'Transférer')],
                    ['canReturnPrevious', pickLang(lang, 'إرجاع للسابق', 'Return Previous', 'Retourner')],
                    ['canPutOnHold', pickLang(lang, 'تعليق الحالة', 'Put on Hold', 'Mettre en attente')],
                    ['canApproveStage', pickLang(lang, 'اعتماد المرحلة', 'Approve Stage', 'Approuver')],
                    ['canReportProblem', pickLang(lang, 'الإبلاغ عن مشكلة', 'Report Problem', 'Signaler problème')],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={dPerms[k]}
                      onChange={(e) => setDPerms((p) => ({ ...p, [k]: e.target.checked }))}
                    />
                    {lbl}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeptModalOpen(false)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={!dNameAr.trim() || saveDeptMutation.isPending}
                onClick={() => saveDeptMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <FloppyDisk size={14} /> {pickLang(lang, 'حفظ القسم', 'Save Department', 'Enregistrer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DEPARTMENT MEMBERS */}
      {membersDept && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setMembersDept(null)}>
          <div className="card-surface max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">
                {pickLang(lang, `فريق قسم: ${membersDept.nameAr}`, `Department Team: ${membersDept.nameEn}`, `Équipe : ${membersDept.nameFr ?? membersDept.nameEn}`)}
              </h3>
              <button type="button" onClick={() => setMembersDept(null)} className="cursor-pointer"><X size={18} /></button>
            </div>

            <div className="space-y-2">
              {staff.map((st) => {
                const existing = membersDraft.find((m) => m.userId === st.id)
                return (
                  <div key={st.id} className="flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
                    <label className="flex items-center gap-2 font-bold">
                      <input
                        type="checkbox"
                        checked={Boolean(existing)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setMembersDraft((prev) => [...prev, { userId: st.id, roleInDepartment: 'Technician', isActive: true }])
                          } else {
                            setMembersDraft((prev) => prev.filter((m) => m.userId !== st.id))
                          }
                        }}
                      />
                      <span>{st.fullName}</span>
                      <span className="text-[10px] font-normal" style={{ color: 'var(--ink-muted)' }}>({st.role})</span>
                    </label>
                    {existing && (
                      <select
                        value={existing.roleInDepartment}
                        onChange={(e) =>
                          setMembersDraft((prev) => prev.map((m) => (m.userId === st.id ? { ...m, roleInDepartment: e.target.value } : m)))
                        }
                        className="rounded-lg border px-2 py-1 text-[11px]"
                        style={inputStyle}
                      >
                        <option value="Manager">Manager</option>
                        <option value="Lead">Lead</option>
                        <option value="Technician">Technician</option>
                        <option value="QC">QC</option>
                      </select>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMembersDept(null)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button type="button" disabled={saveMembersMutation.isPending} onClick={() => saveMembersMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'حفظ الأعضاء', 'Save Members', 'Enregistrer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT SERVICE */}
      {svcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setSvcModalOpen(false)}>
          <div className="card-surface max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">
                {editingSvcId
                  ? pickLang(lang, 'تعديل الخدمة وربط المسار', 'Edit Service & Workflow', 'Modifier le service')
                  : pickLang(lang, 'إضافة خدمة جديدة', 'New Service', 'Nouveau service')}
              </h3>
              <button type="button" onClick={() => setSvcModalOpen(false)} className="cursor-pointer"><X size={18} /></button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'اسم الخدمة عربي *', 'Arabic Name *', 'Nom (AR) *')}</label>
                <input value={sNameAr} onChange={(e) => setSNameAr(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'اسم الخدمة إنجليزي', 'English Name', 'Nom (EN)')}</label>
                <input value={sNameEn} onChange={(e) => setSNameEn(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الاسم فرنسي', 'French Name', 'Nom (FR)')}</label>
                <input value={sNameFr} onChange={(e) => setSNameFr(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'كود الخدمة', 'Service Code', 'Code Service')}</label>
                <input value={sCode} onChange={(e) => setSCode(e.target.value)} placeholder="ZIR-CRN" className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'التصنيف', 'Category', 'Catégorie')}</label>
                <input value={sCat} onChange={(e) => setSCat(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الخامة (Material)', 'Material', 'Matériau')}</label>
                <input value={sMaterial} onChange={(e) => setSMaterial(e.target.value)} placeholder="Zirconia / E.max" className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'السعر الافتراضي (ج.م)', 'Default Price (EGP)', 'Tarif par défaut')}</label>
                <input type="number" min="0" value={sPrice} onChange={(e) => setSPrice(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'مدة التنفيذ (أيام)', 'Estimated Days', 'Délai (jours)')}</label>
                <input type="number" min="1" value={sDays} onChange={(e) => setSDays(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'نوع الوحدة', 'Unit Type', 'Type unité')}</label>
                <select value={sUnitType} onChange={(e) => setSUnitType(Number(e.target.value))} className={inputCls} style={inputStyle}>
                  <option value={0}>{pickLang(lang, 'بالسن (Per Tooth)', 'Per Tooth', 'Par dent')}</option>
                  <option value={1}>{pickLang(lang, 'بالفك (Per Arch)', 'Per Arch', 'Par arcade')}</option>
                  <option value={2}>{pickLang(lang, 'مقطوعية (Flat)', 'Flat', 'Forfait')}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'مسار الإنتاج المربوط', 'Linked Workflow', 'Flux de production')}</label>
                <select value={sWfId} onChange={(e) => setSWfId(e.target.value)} className={inputCls} style={inputStyle}>
                  <option value="">{pickLang(lang, '— المسار القياسي —', '— Standard —', '— Standard —')}</option>
                  {workflows.filter((w) => w.isActive).map((w) => (
                    <option key={w.id} value={w.id}>{pickLang(lang, w.nameAr, w.nameEn, w.nameFr ?? w.nameEn)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs font-semibold">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={sReqDocApproval} onChange={(e) => setSReqDocApproval(e.target.checked)} />
                {pickLang(lang, 'تتطلب موافقة الطبيب على التصميم', 'Requires Doctor Design Approval', 'Requiert validation praticien')}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={sActive} onChange={(e) => setSActive(e.target.checked)} />
                {pickLang(lang, 'خدمة مفعّلة', 'Active', 'Actif')}
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSvcModalOpen(false)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button type="button" disabled={!sNameAr.trim() || saveSvcMutation.isPending} onClick={() => saveSvcMutation.mutate()} className="btn-coral cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'حفظ الخدمة', 'Save Service', 'Enregistrer')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: WORKFLOW BUILDER */}
      {wfModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3" onClick={() => setWfModalOpen(false)}>
          <div className="card-surface max-h-[92vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black">
                  {editingWfId
                    ? pickLang(lang, 'تعديل مسار الإنتاج (Workflow Builder)', 'Edit Workflow Builder', 'Modifier le Flux')
                    : pickLang(lang, 'تصميم مسار إنتاج جديد', 'Create Custom Workflow', 'Nouveau Flux de Production')}
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {pickLang(lang, 'اسحب المراحل لإعادة ترتيبها وحدد القسم والمدة وقواعد الاعتماد والانتقال لكل مرحلة.', 'Drag stages to reorder and configure department, duration, approvals, and allowed transitions.', 'Glissez les étapes pour les réordonner et configurez les règles de transition.')}
                </p>
              </div>
              <button type="button" onClick={() => setWfModalOpen(false)} className="cursor-pointer"><X size={18} /></button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'اسم المسار عربي *', 'Arabic Name *', 'Nom (AR) *')}</label>
                <input value={wNameAr} onChange={(e) => setWNameAr(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الاسم إنجليزي', 'English Name', 'Nom (EN)')}</label>
                <input value={wNameEn} onChange={(e) => setWNameEn(e.target.value)} className={inputCls} style={inputStyle} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold">{pickLang(lang, 'الكود', 'Code', 'Code')}</label>
                <input value={wCode} onChange={(e) => setWCode(e.target.value)} placeholder="WF-ZIRCONIA" className={inputCls} style={inputStyle} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={wIsDefault} onChange={(e) => setWIsDefault(e.target.checked)} />
                {pickLang(lang, 'المسار الافتراضي للمعمل', 'Default Lab Workflow', 'Flux par défaut')}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={wIsActive} onChange={(e) => setWIsActive(e.target.checked)} />
                {pickLang(lang, 'مفعّل', 'Active', 'Actif')}
              </label>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black">
                  {pickLang(lang, `مراحل الإنتاج (${wStages.length})`, `Production Stages (${wStages.length})`, `Étapes (${wStages.length})`)}
                </h4>
                <button type="button" onClick={addStageRow} className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold">
                  <Plus size={13} /> {pickLang(lang, 'إضافة مرحلة', 'Add Stage', 'Ajouter étape')}
                </button>
              </div>

              {wStages.map((st, idx) => (
                <div
                  key={idx}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null) moveStage(dragIdx, idx)
                    setDragIdx(null)
                  }}
                  className="rounded-xl border p-3"
                  style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <DotsSixVertical size={16} className="cursor-grab opacity-50" />
                      <span className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: 'var(--brand-teal-solid)' }}>
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold">{st.nameAr || pickLang(lang, 'مرحلة جديدة', 'New Stage', 'Nouvelle étape')}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => moveStage(idx, idx - 1)} disabled={idx === 0} className="btn-surface cursor-pointer rounded-lg p-1 disabled:opacity-30"><ArrowUp size={12} /></button>
                      <button type="button" onClick={() => moveStage(idx, idx + 1)} disabled={idx === wStages.length - 1} className="btn-surface cursor-pointer rounded-lg p-1 disabled:opacity-30"><ArrowDown size={12} /></button>
                      <button type="button" onClick={() => setWStages((p) => p.filter((_, i) => i !== idx))} disabled={wStages.length <= 1} className="cursor-pointer rounded-lg p-1 disabled:opacity-30" style={{ color: 'var(--accent-coral-ink)' }}><Trash size={12} /></button>
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input value={st.nameAr} onChange={(e) => updateStageField(idx, 'nameAr', e.target.value)} placeholder={pickLang(lang, 'اسم المرحلة عربي *', 'Arabic Name *', 'Nom (AR) *')} className={inputCls} style={inputStyle} />
                    <input value={st.nameEn} onChange={(e) => updateStageField(idx, 'nameEn', e.target.value)} placeholder={pickLang(lang, 'اسم المرحلة إنجليزي', 'English Name', 'Nom (EN)')} className={inputCls} style={inputStyle} />
                    <input value={st.code} onChange={(e) => updateStageField(idx, 'code', e.target.value)} placeholder="code (e.g. milling)" className={inputCls} style={inputStyle} />
                    <select value={st.departmentId ?? ''} onChange={(e) => updateStageField(idx, 'departmentId', e.target.value || null)} className={inputCls} style={inputStyle}>
                      <option value="">{pickLang(lang, '— اختر القسم —', '— Department —', '— Département —')}</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>{pickLang(lang, d.nameAr, d.nameEn, d.nameFr ?? d.nameEn)}</option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select value={st.defaultAssigneeUserId ?? ''} onChange={(e) => updateStageField(idx, 'defaultAssigneeUserId', e.target.value || null)} className={inputCls} style={inputStyle}>
                      <option value="">{pickLang(lang, '— فني افتراضي (اختياري) —', '— Default Technician —', '— Technicien par défaut —')}</option>
                      {staff.map((u) => (
                        <option key={u.id} value={u.id}>{u.fullName}</option>
                      ))}
                    </select>
                    <select value={st.mappedLegacyStage} onChange={(e) => updateStageField(idx, 'mappedLegacyStage', Number(e.target.value))} className={inputCls} style={inputStyle}>
                      <option value={1}>CAD / Design</option>
                      <option value={2}>CAM / Milling</option>
                      <option value={3}>Layering / Finishing</option>
                      <option value={4}>Glazing / Staining</option>
                      <option value={5}>QC / Packaging</option>
                    </select>
                    <input type="number" min="0.5" step="0.5" value={st.estimatedHours} onChange={(e) => updateStageField(idx, 'estimatedHours', Number(e.target.value) || 1)} placeholder={pickLang(lang, 'الساعات المقدرة', 'Est. Hours', 'Heures estimées')} className={inputCls} style={inputStyle} />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={st.isMandatory} onChange={(e) => updateStageField(idx, 'isMandatory', e.target.checked)} />
                      {pickLang(lang, 'إلزامية', 'Mandatory', 'Obligatoire')}
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={st.requiresManagerApproval} onChange={(e) => updateStageField(idx, 'requiresManagerApproval', e.target.checked)} />
                      {pickLang(lang, 'موافقة المدير', 'Manager Approval', 'Validation Resp.')}
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={st.requiresDoctorApproval} onChange={(e) => updateStageField(idx, 'requiresDoctorApproval', e.target.checked)} />
                      {pickLang(lang, 'موافقة الطبيب', 'Doctor Approval', 'Validation Dr')}
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input type="checkbox" checked={st.allowReturnToPrevious} onChange={(e) => updateStageField(idx, 'allowReturnToPrevious', e.target.checked)} />
                      {pickLang(lang, 'يسمح بالإرجاع للسابق', 'Allow Return', 'Retour autorisé')}
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setWfModalOpen(false)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold">
                {pickLang(lang, 'إلغاء', 'Cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={!wNameAr.trim() || wStages.length === 0 || saveWfMutation.isPending}
                onClick={() => saveWfMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                <CheckCircle weight="fill" size={14} /> {pickLang(lang, 'حفظ المسار', 'Save Workflow', 'Enregistrer le flux')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
