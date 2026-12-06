import {
  Buildings,
  Check,
  ClockCounterClockwise,
  FloppyDisk,
  ImageSquare,
  ListBullets,
  PencilSimple,
  Plus,
  ShieldCheck,
  Stamp,
  Trash,
  UsersThree,
  X,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedFetch, authedJson, fetchAuthedBlobUrl, type UserPermissions } from '../api/client'
import { ROLE_LABELS, fmtDate, fmtMoney } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

interface CustomField {
  key: string
  labelAr: string
  labelEn: string
  value: string
}

interface PaymentInst {
  method: string
  details: string
}

interface DisplayOptions {
  showPatientName: boolean
  showTeethFdi: boolean
  showShade: boolean
  showStamp: boolean
  showPaymentInstructions: boolean
  showQrCode: boolean
}

interface LabProfileDto {
  id: string
  nameAr: string
  nameEn: string
  taglineAr?: string | null
  taglineEn?: string | null
  hasLogo: boolean
  hasStamp: boolean
  governorate: string
  city: string
  address: string
  phonePrimary: string
  phoneSecondary?: string | null
  whatsApp?: string | null
  email?: string | null
  website?: string | null
  taxRegistrationNumber?: string | null
  commercialRegister?: string | null
  defaultVatRate: number
  invoicePrefix: string
  casePrefix: string
  invoiceFooterAr?: string | null
  invoiceFooterEn?: string | null
  paymentInstructions: PaymentInst[]
  customInvoiceFields: CustomField[]
  displayOptions: DisplayOptions
}

interface LabServiceDto {
  id: string
  category: string
  nameAr: string
  nameEn: string
  unitType: number
  defaultPrice: number
  estimatedDays: number
  defaultStagesCsv: string
  isMockupService: boolean
  isActive: boolean
  sortOrder: number
}

interface StaffMemberDto {
  id: string
  fullName: string
  email: string
  phone: string
  role: string
  canViewPrices: boolean
  isActive: boolean
  specialtyLabel: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  permissions: UserPermissions
}

interface AuditLogDto {
  id: string
  actorName: string
  actorRole: string
  action: string
  entityType: string
  entityId: string
  createdAtUtc: string
}

const STAGE_OPTIONS = [
  { code: 'Design', ar: 'التصميم CAD', en: 'CAD Design' },
  { code: 'Milling', ar: 'التفريز CAM', en: 'CAM Milling' },
  { code: 'Layering', ar: 'الطبقات / البورسلين', en: 'Layering / Porcelain' },
  { code: 'Glazing', ar: 'الجليز', en: 'Glazing' },
  { code: 'QC', ar: 'الجودة QC', en: 'Quality QC' },
]

const CATEGORY_PRESETS = ['زيركون', 'إيماكس', 'بورسلين', 'فينير', 'زراعة', 'متحرك', 'مؤقت', 'Mockup']

function defaultPermissionsForRole(role: string): UserPermissions {
  switch (role) {
    case 'LabOwner':
    case 'LabManager':
      return {
        canViewAllCases: true,
        canCreateCases: true,
        canAssignTechnicians: true,
        canManageCatalog: true,
        canManageDoctors: true,
        canManageInvoices: true,
        canManageInventory: true,
        canViewFinance: true,
        canViewPrices: true,
        onlyAssignedCases: false,
        canManageBlocks: true,
        canLinkCaseBlocks: true,
      }
    case 'Supervisor':
      return {
        canViewAllCases: true,
        canCreateCases: true,
        canAssignTechnicians: true,
        canManageCatalog: false,
        canManageDoctors: true,
        canManageInvoices: false,
        canManageInventory: false,
        canViewFinance: false,
        canViewPrices: false,
        onlyAssignedCases: false,
      }
    case 'Accountant':
      return {
        canViewAllCases: true,
        canCreateCases: false,
        canAssignTechnicians: false,
        canManageCatalog: false,
        canManageDoctors: true,
        canManageInvoices: true,
        canManageInventory: true,
        canViewFinance: true,
        canViewPrices: true,
        onlyAssignedCases: false,
      }
    case 'Receptionist':
      return {
        canViewAllCases: true,
        canCreateCases: true,
        canAssignTechnicians: false,
        canManageCatalog: false,
        canManageDoctors: true,
        canManageInvoices: false,
        canManageInventory: false,
        canViewFinance: false,
        canViewPrices: false,
        onlyAssignedCases: false,
      }
    case 'DataEntry':
      return {
        canViewAllCases: true,
        canCreateCases: true,
        canAssignTechnicians: false,
        canManageCatalog: false,
        canManageDoctors: true,
        canManageInvoices: false,
        canManageInventory: false,
        canViewFinance: false,
        canViewPrices: false,
        onlyAssignedCases: false,
      }
    case 'Milling':
      return {
        canViewAllCases: true,
        canCreateCases: false,
        canAssignTechnicians: false,
        canManageCatalog: false,
        canManageDoctors: false,
        canManageInvoices: false,
        canManageInventory: false,
        canViewFinance: false,
        canViewPrices: false,
        onlyAssignedCases: false,
        canManageBlocks: true,
        canLinkCaseBlocks: true,
      }
    default: // Technician
      return {
        canViewAllCases: false,
        canCreateCases: false,
        canAssignTechnicians: false,
        canManageCatalog: false,
        canManageDoctors: false,
        canManageInvoices: false,
        canManageInventory: false,
        canViewFinance: false,
        canViewPrices: false,
        onlyAssignedCases: true,
      }
  }
}

export function LabProfileView({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const { refreshMe, user } = useAuth()
  const isLabOwner = user?.role === 'LabOwner'
  const [resetPw, setResetPw] = useState('')
  const [tab, setTab] = useState<'profile' | 'catalog' | 'staff' | 'audit'>('profile')
  const [draft, setDraft] = useState<LabProfileDto | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [stampUrl, setStampUrl] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // New Service form (Lab-Controlled Restoration Types)
  const [svcCat, setSvcCat] = useState('زيركون')
  const [svcNameAr, setSvcNameAr] = useState('')
  const [svcPrice, setSvcPrice] = useState('')
  const [svcDays, setSvcDays] = useState('3')
  const [svcStages, setSvcStages] = useState('Design,Milling,Layering,Glazing,QC')

  // Inline Edit Service state
  const [editingSvc, setEditingSvc] = useState<LabServiceDto | null>(null)

  // New Staff form with Specialty, Allowed Stages/Categories & Granular Permissions
  const [stName, setStName] = useState('')
  const [stEmail, setStEmail] = useState('')
  const [stPhone, setStPhone] = useState('')
  const [stPass, setStPass] = useState('')
  const [stRole, setStRole] = useState('Technician')
  const [stSpecialty, setStSpecialty] = useState('')
  const [stAllowedStages, setStAllowedStages] = useState<string[]>(['Layering', 'Glazing'])
  const [stAllowedCats, setStAllowedCats] = useState('')
  const [stPerms, setStPerms] = useState<UserPermissions>(defaultPermissionsForRole('Technician'))

  // Edit Existing Staff Permissions modal
  const [editingStaff, setEditingStaff] = useState<StaffMemberDto | null>(null)
  const [issuedResetCode, setIssuedResetCode] = useState<{
    email: string
    userFullName: string
    oneTimeCode: string
    instructionsAr: string
  } | null>(null)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3500)
  }

  const profileQuery = useQuery({
    queryKey: ['lab-profile'],
    queryFn: () => authedJson<LabProfileDto>('/api/v1/lab/profile'),
  })

  const servicesQuery = useQuery({
    queryKey: ['lab-services-all'],
    queryFn: () => authedJson<LabServiceDto[]>('/api/v1/lab/services?includeInactive=true'),
    enabled: tab === 'catalog',
  })

  const staffQuery = useQuery({
    queryKey: ['lab-staff'],
    queryFn: () => authedJson<{ items: StaffMemberDto[] }>('/api/v1/lab/staff?pageSize=100'),
    enabled: tab === 'staff' && isLabOwner,
  })

  const resetRequestsQuery = useQuery({
    queryKey: ['lab-reset-requests'],
    queryFn: () =>
      authedJson<
        {
          id: string
          userFullName: string
          userRole: string
          email: string
          requestedPhone: string
          status: string
          createdAtUtc: string
        }[]
      >('/api/v1/auth/reset-requests'),
    enabled: tab === 'staff' && isLabOwner,
  })

  const issueResetCodeMutation = useMutation({
    mutationFn: (id: string) =>
      authedJson<{ email: string; userFullName: string; oneTimeCode: string; instructionsAr: string }>(
        `/api/v1/auth/reset-requests/${id}/issue-code`,
        { method: 'POST' },
      ),
    onSuccess: (res) => {
      setIssuedResetCode(res)
      void queryClient.invalidateQueries({ queryKey: ['lab-reset-requests'] })
      showToast(lang === 'ar' ? `تم إصدار كود الاستعادة (${res.oneTimeCode}) بنجاح.` : `Reset code issued: ${res.oneTimeCode}`)
    },
  })

  const auditQuery = useQuery({
    queryKey: ['lab-audit'],
    queryFn: () => authedJson<{ items: AuditLogDto[] }>('/api/v1/lab/audit-logs?pageSize=50'),
    enabled: tab === 'audit',
  })

  useEffect(() => {
    if (profileQuery.data) {
      setDraft(profileQuery.data)
      if (profileQuery.data.hasLogo) {
        void fetchAuthedBlobUrl('/api/v1/lab/profile/logo').then(setLogoUrl)
      } else {
        setLogoUrl(null)
      }
      if (profileQuery.data.hasStamp) {
        void fetchAuthedBlobUrl('/api/v1/lab/profile/stamp').then(setStampUrl)
      } else {
        setStampUrl(null)
      }
    }
  }, [profileQuery.data])

  const saveProfileMutation = useMutation({
    mutationFn: () =>
      authedJson<LabProfileDto>('/api/v1/lab/profile', {
        method: 'PUT',
        body: JSON.stringify(draft),
      }),
    onSuccess: async (saved) => {
      setDraft(saved)
      void queryClient.invalidateQueries({ queryKey: ['lab-profile'] })
      await refreshMe()
      showToast(lang === 'ar' ? 'تم حفظ ملف المعمل وتحديث الفواتير فوراً!' : 'Lab profile & invoice branding saved!')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Save failed'),
  })

  const uploadBrandAsset = async (kind: 'logo' | 'stamp', file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await authedFetch(`/api/v1/lab/profile/${kind}`, { method: 'POST', body: fd })
    if (!res.ok) {
      showToast(lang === 'ar' ? 'فشل رفع الصورة' : 'Image upload failed')
      return
    }
    void queryClient.invalidateQueries({ queryKey: ['lab-profile'] })
    showToast(lang === 'ar' ? 'تم رفع الصورة بنجاح' : 'Brand image uploaded')
  }

  const deleteBrandAsset = async (kind: 'logo' | 'stamp') => {
    await authedJson(`/api/v1/lab/profile/${kind}`, { method: 'DELETE' })
    void queryClient.invalidateQueries({ queryKey: ['lab-profile'] })
    showToast(lang === 'ar' ? 'تم حذف الصورة' : 'Brand image removed')
  }

  // Lab-Controlled Restoration Types CRUD
  const addServiceMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/lab/services', {
        method: 'POST',
        body: JSON.stringify({
          category: svcCat.trim() || 'عام',
          nameAr: svcNameAr.trim(),
          nameEn: svcNameAr.trim(),
          unitType: 0,
          defaultPrice: Number(svcPrice),
          estimatedDays: Math.max(1, Number(svcDays) || 3),
          defaultStagesCsv: svcStages.trim() || 'Design,Milling,Layering,Glazing,QC',
          isMockupService: svcCat.toLowerCase().includes('mockup'),
          isActive: true,
        }),
      }),
    onSuccess: () => {
      setSvcNameAr('')
      setSvcPrice('')
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      showToast(lang === 'ar' ? 'تم إضافة نوع التركيبة للمعمل وسيظهر فوراً في حالة جديدة.' : 'Restoration type added to your lab catalog.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const updateServiceMutation = useMutation({
    mutationFn: (svc: LabServiceDto) =>
      authedJson(`/api/v1/lab/services/${svc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          category: svc.category,
          nameAr: svc.nameAr,
          nameEn: svc.nameAr,
          unitType: svc.unitType,
          defaultPrice: Number(svc.defaultPrice),
          estimatedDays: Math.max(1, Number(svc.estimatedDays) || 3),
          defaultStagesCsv: svc.defaultStagesCsv,
          isMockupService: svc.isMockupService,
          isActive: svc.isActive,
          sortOrder: svc.sortOrder,
        }),
      }),
    onSuccess: () => {
      setEditingSvc(null)
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      showToast(lang === 'ar' ? 'تم تعديل نوع التركيبة بنجاح.' : 'Restoration type updated.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const deleteServiceMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/lab/services/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      showToast(lang === 'ar' ? 'تم حذف / تعطيل نوع التركيبة.' : 'Restoration type deleted/deactivated.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  // Granular Staff Management
  const addStaffMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/lab/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: stName.trim(),
          email: stEmail.trim(),
          phone: stPhone.trim(),
          password: stPass,
          role: stRole,
          canViewPrices: stPerms.canViewPrices,
          specialtyLabel: stSpecialty.trim(),
          allowedStagesCsv: stAllowedStages.join(','),
          allowedCategoriesCsv: stAllowedCats.trim(),
          permissions: stPerms,
        }),
      }),
    onSuccess: () => {
      setStName('')
      setStEmail('')
      setStPhone('')
      setStPass('')
      setStSpecialty('')
      setStAllowedCats('')
      void queryClient.invalidateQueries({ queryKey: ['lab-staff'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-technicians'] })
      showToast(lang === 'ar' ? 'تم إنشاء حساب المستخدم وتطبيق الصلاحيات بنجاح.' : 'User account & permissions created.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const updateStaffMutation = useMutation({
    mutationFn: (u: StaffMemberDto) =>
      authedJson(`/api/v1/lab/staff/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fullName: u.fullName,
          phone: u.phone,
          role: u.role,
          canViewPrices: u.permissions.canViewPrices,
          isActive: u.isActive,
          specialtyLabel: u.specialtyLabel,
          allowedStagesCsv: u.allowedStagesCsv,
          allowedCategoriesCsv: u.allowedCategoriesCsv,
          permissions: u.permissions,
        }),
      }),
    onSuccess: () => {
      setEditingStaff(null)
      void queryClient.invalidateQueries({ queryKey: ['lab-staff'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-technicians'] })
      showToast(lang === 'ar' ? 'تم تحديث صلاحيات وتخصص المستخدم بنجاح.' : 'Staff permissions & specialty updated.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const resetStaffPasswordMutation = useMutation({
    mutationFn: ({ id, newPassword }: { id: string; newPassword: string }) =>
      authedJson(`/api/v1/lab/staff/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      }),
    onSuccess: () => {
      setResetPw('')
      showToast(lang === 'ar' ? 'تم تغيير كلمة المرور وتسجيل خروج المستخدم من كل الأجهزة.' : 'Password changed and all sessions signed out.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const toggleStageInList = (csv: string, code: string) => {
    const parts = csv
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
    return parts.includes(code) ? parts.filter((x) => x !== code).join(',') : [...parts, code].join(',')
  }

  const fieldCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]'

  const PERM_META: { key: keyof UserPermissions; ar: string; en: string }[] = [
    { key: 'onlyAssignedCases', ar: 'يرى حالاته المعيّنة له فقط', en: 'Only Assigned Cases' },
    { key: 'canViewAllCases', ar: 'عرض كل حالات المعمل', en: 'View All Lab Cases' },
    { key: 'canCreateCases', ar: 'تسجيل حالات جديدة', en: 'Create New Cases' },
    { key: 'canAssignTechnicians', ar: 'توزيع الحالات على الفنيين (Assign)', en: 'Assign Technicians' },
    { key: 'canManageCatalog', ar: 'إدارة أنواع التركيبات', en: 'Manage Restorations' },
    { key: 'canManageDoctors', ar: 'إدارة الدكاترة والفروع', en: 'Manage Doctors' },
    { key: 'canManageInvoices', ar: 'إصدار الفواتير والتحصيل', en: 'Manage Invoices' },
    { key: 'canManageInventory', ar: 'إدارة المخزن والمشتريات', en: 'Manage Warehouse' },
    { key: 'canViewFinance', ar: 'عرض الأرباح والمحاسبة', en: 'View Finance & P&L' },
    { key: 'canViewPrices', ar: 'رؤية الأسعار والتكاليف', en: 'View Case Prices' },
    { key: 'canManageBlocks', ar: 'إدارة مخزون البلوكات (الخرط)', en: 'Manage Milling Blocks' },
    { key: 'canLinkCaseBlocks', ar: 'ربط الحالات بالبلوكات', en: 'Link Cases to Blocks' },
  ]

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-2xl border px-4 py-2.5 text-xs font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}>
          {toast}
        </div>
      )}

      {/* Sub Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['profile', Buildings, lang === 'ar' ? 'ملف المعمل ومعاينة الفاتورة' : 'Lab Profile & Invoice Preview'],
            ['catalog', ListBullets, lang === 'ar' ? 'أنواع التركيبات والأسعار' : 'Restoration Types & Prices'],
            ['staff', UsersThree, lang === 'ar' ? 'الفنيين والصلاحيات' : 'Technicians & Permissions'],
            ['audit', ClockCounterClockwise, lang === 'ar' ? 'سجل الرقابة (Audit Log)' : 'Audit Log'],
          ] as const
        ).filter(([key]) => key !== 'staff' || isLabOwner).map(([key, Icon, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold transition"
            style={{
              background: tab === key ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
              color: tab === key ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
            }}
          >
            <Icon weight="duotone" size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Lab Profile + Live Invoice Preview */}
      {tab === 'profile' && draft && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left Editor */}
          <SpotlightCard interactive={false} className="p-5 xl:col-span-7 space-y-4">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <h2 className="font-display text-base font-bold">
                  {lang === 'ar' ? 'تخصيص بيانات المعمل المطبوعة على الفاتورة' : 'Customize Lab Branding & Invoice Details'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar' ? 'أضف أو عدّل أو امسح أي حقل وشاهد التحديث لحظياً في الفاتورة.' : 'Add, edit, or delete any printed field with live invoice preview.'}
                </p>
              </div>
              <button
                type="button"
                disabled={saveProfileMutation.isPending}
                onClick={() => saveProfileMutation.mutate()}
                className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
              >
                <FloppyDisk weight="duotone" size={16} />
                {lang === 'ar' ? 'حفظ التغييرات' : 'Save Profile'}
              </button>
            </div>

            {/* Logo & Stamp Uploaders */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-2.5">
                  {logoUrl ? <img src={logoUrl} alt="Logo" className="h-10 w-10 rounded-xl object-contain bg-white p-1" /> : <ImageSquare weight="duotone" size={28} style={{ color: 'var(--brand-teal-ink)' }} />}
                  <div className="text-xs">
                    <p className="font-bold">{lang === 'ar' ? 'لوجو المعمل' : 'Lab Logo'}</p>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>PNG / JPG</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold">
                    {lang === 'ar' ? 'رفع' : 'Upload'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadBrandAsset('logo', f) }} />
                  </label>
                  {draft.hasLogo && (
                    <button type="button" onClick={() => void deleteBrandAsset('logo')} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg" style={{ color: 'var(--accent-coral-ink)' }}>
                      <Trash size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-2.5">
                  {stampUrl ? <img src={stampUrl} alt="Stamp" className="h-10 w-10 rounded-xl object-contain bg-white p-1" /> : <Stamp weight="duotone" size={28} style={{ color: 'var(--brand-teal-ink)' }} />}
                  <div className="text-xs">
                    <p className="font-bold">{lang === 'ar' ? 'ختم المعمل' : 'Lab Stamp'}</p>
                    <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>PNG</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="btn-surface cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold">
                    {lang === 'ar' ? 'رفع' : 'Upload'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadBrandAsset('stamp', f) }} />
                  </label>
                  {draft.hasStamp && (
                    <button type="button" onClick={() => void deleteBrandAsset('stamp')} className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg" style={{ color: 'var(--accent-coral-ink)' }}>
                      <Trash size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Core Identity Fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'اسم المعمل (عربي)' : 'Lab Name (AR)'}</label>
                <input value={draft.nameAr} onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'اسم المعمل (إنجليزي)' : 'Lab Name (EN)'}</label>
                <input dir="ltr" value={draft.nameEn} onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'العنوان بالتفصيل' : 'Address'}</label>
                <input value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الهاتف الرئيسي' : 'Primary Phone'}</label>
                <input dir="ltr" value={draft.phonePrimary} onChange={(e) => setDraft({ ...draft, phonePrimary: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الرقم الضريبي (اختياري للطباعة)' : 'Tax Reg # (optional)'}</label>
                <input dir="ltr" value={draft.taxRegistrationNumber ?? ''} onChange={(e) => setDraft({ ...draft, taxRegistrationNumber: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'السجل التجاري' : 'Commercial Register'}</label>
                <input dir="ltr" value={draft.commercialRegister ?? ''} onChange={(e) => setDraft({ ...draft, commercialRegister: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'نسبة ضريبة القيمة المضافة %' : 'Default VAT %'}</label>
                <input type="number" min={0} max={25} value={draft.defaultVatRate} onChange={(e) => setDraft({ ...draft, defaultVatRate: Number(e.target.value) || 0 })} className={`font-num ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'بادئة رقم الفاتورة' : 'Invoice Prefix'}</label>
                <input dir="ltr" value={draft.invoicePrefix} onChange={(e) => setDraft({ ...draft, invoicePrefix: e.target.value.toUpperCase() })} className={`font-mono-code ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
            </div>

            {/* Dynamic Payment Instructions */}
            <div className="space-y-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{lang === 'ar' ? 'طرق الدفع المطبوعة (InstaPay / بنك / فودافون كاش)' : 'Printed Payment Instructions'}</span>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, paymentInstructions: [...draft.paymentInstructions, { method: 'InstaPay', details: '' }] })}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                >
                  <Plus size={12} /> {lang === 'ar' ? 'إضافة' : 'Add'}
                </button>
              </div>
              {draft.paymentInstructions.map((pi, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input value={pi.method} onChange={(e) => { const next = [...draft.paymentInstructions]; next[i] = { ...pi, method: e.target.value }; setDraft({ ...draft, paymentInstructions: next }) }} placeholder="Method" className={`w-36 ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }} />
                  <input value={pi.details} onChange={(e) => { const next = [...draft.paymentInstructions]; next[i] = { ...pi, details: e.target.value }; setDraft({ ...draft, paymentInstructions: next }) }} placeholder="Details / IBAN / Handle" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }} />
                  <button type="button" onClick={() => setDraft({ ...draft, paymentInstructions: draft.paymentInstructions.filter((_, idx) => idx !== i) })} className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg" style={{ color: 'var(--accent-coral-ink)' }}>
                    <Trash size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* Dynamic Custom Invoice Fields */}
            <div className="space-y-2 rounded-2xl border p-3.5" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{lang === 'ar' ? 'حقول إضافية مخصصة على الفاتورة' : 'Custom Invoice Header Fields'}</span>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, customInvoiceFields: [...draft.customInvoiceFields, { key: `f${Date.now()}`, labelAr: 'حقل جديد', labelEn: 'Custom Field', value: '' }] })}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                >
                  <Plus size={12} /> {lang === 'ar' ? 'إضافة حقل' : 'Add Field'}
                </button>
              </div>
              {draft.customInvoiceFields.map((cf, i) => (
                <div key={cf.key + i} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input value={cf.labelAr} onChange={(e) => { const next = [...draft.customInvoiceFields]; next[i] = { ...cf, labelAr: e.target.value }; setDraft({ ...draft, customInvoiceFields: next }) }} placeholder="التسمية عربي" className={`sm:col-span-4 ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }} />
                  <input value={cf.labelEn} onChange={(e) => { const next = [...draft.customInvoiceFields]; next[i] = { ...cf, labelEn: e.target.value }; setDraft({ ...draft, customInvoiceFields: next }) }} placeholder="English Label" className={`sm:col-span-3 ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }} />
                  <input value={cf.value} onChange={(e) => { const next = [...draft.customInvoiceFields]; next[i] = { ...cf, value: e.target.value }; setDraft({ ...draft, customInvoiceFields: next }) }} placeholder="القيمة" className={`sm:col-span-4 ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }} />
                  <button type="button" onClick={() => setDraft({ ...draft, customInvoiceFields: draft.customInvoiceFields.filter((_, idx) => idx !== i) })} className="btn-surface flex h-8 w-full cursor-pointer items-center justify-center rounded-lg sm:col-span-1" style={{ color: 'var(--accent-coral-ink)' }}>
                    <Trash size={13} />
                  </button>
                </div>
              ))}
            </div>

            {/* Footer & Display Checkboxes */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'تذييل الفاتورة / الضمان (عربي)' : 'Invoice Footer / Warranty'}</label>
              <input value={draft.invoiceFooterAr ?? ''} onChange={(e) => setDraft({ ...draft, invoiceFooterAr: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              {(
                [
                  ['showPatientName', lang === 'ar' ? 'إظهار اسم المريض' : 'Show Patient'],
                  ['showTeethFdi', lang === 'ar' ? 'إظهار أرقام FDI' : 'Show FDI Teeth'],
                  ['showShade', lang === 'ar' ? 'إظهار اللون Shade' : 'Show Shade'],
                  ['showStamp', lang === 'ar' ? 'إظهار ختم المعمل' : 'Show Stamp'],
                  ['showPaymentInstructions', lang === 'ar' ? 'إظهار طرق الدفع' : 'Show Payment Info'],
                  ['showQrCode', lang === 'ar' ? 'إظهار QR' : 'Show QR'],
                ] as const
              ).map(([k, lbl]) => (
                <label key={k} className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                  <input
                    type="checkbox"
                    checked={draft.displayOptions[k]}
                    onChange={(e) => setDraft({ ...draft, displayOptions: { ...draft.displayOptions, [k]: e.target.checked } })}
                    className="accent-[#3A7578]"
                  />
                  {lbl}
                </label>
              ))}
            </div>
          </SpotlightCard>

          {/* Right: Live Branded Invoice Paper Preview */}
          <SpotlightCard interactive={false} className="p-5 xl:col-span-5">
            <p className="mb-3 text-xs font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
              {lang === 'ar' ? 'معاينة حية للفاتورة المطبوعة (Live Preview)' : 'Live Printed Invoice Preview'}
            </p>
            <div className="rounded-2xl border bg-white p-5 text-[#222831] shadow-lg space-y-4">
              <div className="flex items-start justify-between border-b-2 border-[#76ABAE] pb-3">
                <div className="flex items-center gap-3">
                  {logoUrl && <img src={logoUrl} alt="Logo" className="h-12 w-12 object-contain" />}
                  <div>
                    <h3 className="text-base font-bold text-[#303841]">{lang === 'ar' ? draft.nameAr : draft.nameEn}</h3>
                    <p className="text-[11px] text-[#5B6470]">{draft.address}</p>
                    <p className="text-[10px] text-[#5B6470]">
                      {draft.phonePrimary} {draft.taxRegistrationNumber ? `· Tax: ${draft.taxRegistrationNumber}` : ''}
                    </p>
                    {draft.customInvoiceFields.map((cf) => (
                      <p key={cf.key} className="text-[10px] text-[#3A7578] font-semibold">
                        {lang === 'ar' ? cf.labelAr : cf.labelEn}: {cf.value}
                      </p>
                    ))}
                  </div>
                </div>
                <div className="text-end">
                  <span className="rounded-lg bg-[#303841] px-2.5 py-1 text-[10px] font-bold text-white">
                    {draft.invoicePrefix}-2026-00001
                  </span>
                </div>
              </div>

              <table className="w-full text-[11px]">
                <thead>
                  <tr className="bg-[#303841] text-white">
                    <th className="p-1.5 text-start">{lang === 'ar' ? 'البيان' : 'Item'}</th>
                    {draft.displayOptions.showPatientName && <th className="p-1.5 text-start">{lang === 'ar' ? 'المريض' : 'Patient'}</th>}
                    {draft.displayOptions.showTeethFdi && <th className="p-1.5 text-start">FDI</th>}
                    {draft.displayOptions.showShade && <th className="p-1.5 text-start">Shade</th>}
                    <th className="p-1.5 text-end">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-gray-200">
                    <td className="p-1.5 font-semibold">{lang === 'ar' ? 'تاج إيماكس بريس' : 'E.max Press Crown'}</td>
                    {draft.displayOptions.showPatientName && <td className="p-1.5">أحمد طارق</td>}
                    {draft.displayOptions.showTeethFdi && <td className="p-1.5 font-mono-code">11, 21</td>}
                    {draft.displayOptions.showShade && <td className="p-1.5">A2</td>}
                    <td className="p-1.5 text-end font-num font-bold">4,400</td>
                  </tr>
                </tbody>
              </table>

              <div className="flex items-end justify-between pt-2">
                <div className="space-y-0.5 text-[10px] text-[#5B6470]">
                  {draft.displayOptions.showPaymentInstructions &&
                    draft.paymentInstructions.map((p, i) => (
                      <p key={i}>
                        <strong>{p.method}:</strong> {p.details}
                      </p>
                    ))}
                </div>
                <div className="rounded-xl bg-[#F5F5F5] px-3 py-2 text-end">
                  <p className="text-[10px] text-[#5B6470]">
                    VAT ({draft.defaultVatRate}%): {((4400 * draft.defaultVatRate) / 100).toLocaleString('en-US')}
                  </p>
                  <p className="font-num text-sm font-bold text-[#303841]">
                    {fmtMoney(4400 * (1 + draft.defaultVatRate / 100), lang)}
                  </p>
                </div>
              </div>

              {draft.displayOptions.showStamp && stampUrl && (
                <div className="flex justify-end">
                  <img src={stampUrl} alt="Stamp" className="h-14 object-contain opacity-85" />
                </div>
              )}

              {draft.invoiceFooterAr && (
                <p className="border-t border-gray-200 pt-2 text-center text-[10px] text-[#5B6470]">
                  {draft.invoiceFooterAr}
                </p>
              )}
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* Tab 2: Lab-Managed Restoration Types (Full Add / Edit / Delete CRUD) */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4 space-y-3">
            <div>
              <h3 className="font-display text-sm font-bold">
                {lang === 'ar' ? 'إضافة نوع تركيبة جديد خاص بمعملك' : 'Add Custom Lab Restoration Type'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar'
                  ? 'كل معمل يتحكم بالكامل في أنواع التركيبات التي يشتغل عليها وأسعارها — وتظهر فوراً في شاشة تسجيل حالة جديدة.'
                  : 'Each lab controls its own restoration catalog — changes immediately appear in New Case.'}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
              <div className="sm:col-span-2">
                <input
                  list="lab-restoration-cats"
                  value={svcCat}
                  onChange={(e) => setSvcCat(e.target.value)}
                  placeholder={lang === 'ar' ? 'الفئة (زيركون...)' : 'Category'}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
                <datalist id="lab-restoration-cats">
                  {CATEGORY_PRESETS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="sm:col-span-4">
                <input
                  value={svcNameAr}
                  onChange={(e) => setSvcNameAr(e.target.value)}
                  placeholder={lang === 'ar' ? 'اسم التركيبة * (مثال: تاج زيركون مالتي لاير)' : 'Restoration Name *'}
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={0}
                  value={svcPrice}
                  onChange={(e) => setSvcPrice(e.target.value)}
                  placeholder={lang === 'ar' ? 'السعر (ج.م) *' : 'Price (EGP) *'}
                  className={`font-num ${fieldCls}`}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={svcDays}
                  onChange={(e) => setSvcDays(e.target.value)}
                  placeholder={lang === 'ar' ? 'أيام التنفيذ' : 'Days'}
                  className={`font-num ${fieldCls}`}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <button
                type="button"
                disabled={!svcNameAr.trim() || !Number(svcPrice) || addServiceMutation.isPending}
                onClick={() => addServiceMutation.mutate()}
                className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50 sm:col-span-2"
              >
                {lang === 'ar' ? '+ إضافة تركيبة' : '+ Add Type'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'المراحل الافتراضية:' : 'Default Stages:'}</span>
              {STAGE_OPTIONS.map((st) => {
                const active = svcStages.split(',').map((s) => s.trim()).includes(st.code)
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => setSvcStages((prev) => toggleStageInList(prev, st.code))}
                    className="cursor-pointer rounded-lg border px-2.5 py-1 text-[10px] font-bold transition"
                    style={{
                      backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                      borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                      color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {lang === 'ar' ? st.ar : st.en}
                  </button>
                )
              })}
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الفئة' : 'Category'}</th>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'اسم التركيبة' : 'Restoration Type'}</th>
                    <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'السعر الافتراضي' : 'Default Rate'}</th>
                    <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'أيام التنفيذ' : 'Days'}</th>
                    <th className="px-4 py-2.5 text-center">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'تعديل / حذف' : 'Edit / Delete'}</th>
                  </tr>
                </thead>
                <tbody>
                  {(servicesQuery.data ?? []).map((s) => {
                    const isEditing = editingSvc?.id === s.id
                    return (
                      <tr key={s.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: s.isActive ? 1 : 0.6 }}>
                        <td className="px-4 py-2.5 font-semibold">
                          {isEditing ? (
                            <input
                              value={editingSvc.category}
                              onChange={(e) => setEditingSvc({ ...editingSvc, category: e.target.value })}
                              className={fieldCls}
                              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                            />
                          ) : (
                            s.category
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-bold">
                          {isEditing ? (
                            <input
                              value={editingSvc.nameAr}
                              onChange={(e) => setEditingSvc({ ...editingSvc, nameAr: e.target.value })}
                              className={fieldCls}
                              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                            />
                          ) : (
                            s.nameAr
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-end font-num font-bold">
                          {isEditing ? (
                            <input
                              type="number"
                              min={0}
                              value={editingSvc.defaultPrice}
                              onChange={(e) => setEditingSvc({ ...editingSvc, defaultPrice: Number(e.target.value) || 0 })}
                              className={`font-num w-28 ${fieldCls}`}
                              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                            />
                          ) : (
                            fmtMoney(s.defaultPrice, lang)
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-end font-num">
                          {isEditing ? (
                            <input
                              type="number"
                              min={1}
                              value={editingSvc.estimatedDays}
                              onChange={(e) => setEditingSvc({ ...editingSvc, estimatedDays: Number(e.target.value) || 1 })}
                              className={`font-num w-16 ${fieldCls}`}
                              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                            />
                          ) : (
                            `${s.estimatedDays}d`
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {isEditing ? (
                            <label className="inline-flex cursor-pointer items-center gap-1 text-[11px]">
                              <input
                                type="checkbox"
                                checked={editingSvc.isActive}
                                onChange={(e) => setEditingSvc({ ...editingSvc, isActive: e.target.checked })}
                                className="accent-[#3A7578]"
                              />
                              {lang === 'ar' ? 'نشط' : 'Active'}
                            </label>
                          ) : (
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: s.isActive ? 'var(--semantic-success-bg)' : 'var(--bg-surface-subtle)',
                                color: s.isActive ? 'var(--semantic-success)' : 'var(--ink-muted)',
                              }}
                            >
                              {s.isActive ? (lang === 'ar' ? 'نشط' : 'Active') : lang === 'ar' ? 'مخفي' : 'Hidden'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  disabled={updateServiceMutation.isPending}
                                  onClick={() => updateServiceMutation.mutate(editingSvc)}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold text-white"
                                  style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                                >
                                  <Check weight="bold" size={12} /> {lang === 'ar' ? 'حفظ' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSvc(null)}
                                  className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                                >
                                  <X weight="bold" size={12} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditingSvc(s)}
                                  className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                                  title={lang === 'ar' ? 'تعديل' : 'Edit'}
                                >
                                  <PencilSimple weight="duotone" size={14} style={{ color: 'var(--brand-teal-ink)' }} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteServiceMutation.mutate(s.id)}
                                  className="btn-surface flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg"
                                  style={{ color: 'var(--accent-coral-ink)' }}
                                  title={lang === 'ar' ? 'حذف' : 'Delete'}
                                >
                                  <Trash weight="duotone" size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* Tab 3: Technicians, Supervisors & Granular Permissions */}
      {tab === 'staff' && isLabOwner && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
              <p className="text-xs font-bold">
                {lang === 'ar' ? 'إضافة فني / مسئول توزيع حالات / مدير / محاسب وتخصيص صلاحياته' : 'Add Staff / Technician & Configure Permissions'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <input value={stName} onChange={(e) => setStName(e.target.value)} placeholder={lang === 'ar' ? 'الاسم الكامل *' : 'Full Name *'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={stEmail} onChange={(e) => setStEmail(e.target.value)} placeholder="Email *" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={stPhone} onChange={(e) => setStPhone(e.target.value)} placeholder={lang === 'ar' ? 'الهاتف' : 'Phone'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input type="password" dir="ltr" value={stPass} onChange={(e) => setStPass(e.target.value)} placeholder="Password (Aa1...) *" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <select
                value={stRole}
                onChange={(e) => {
                  const r = e.target.value
                  setStRole(r)
                  setStPerms(defaultPermissionsForRole(r))
                }}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              >
                <option value="Technician">{lang === 'ar' ? 'فني معمل (Technician)' : 'Technician'}</option>
                <option value="Supervisor">{lang === 'ar' ? 'مسئول توزيع الحالات (Supervisor)' : 'Dispatch Supervisor'}</option>
                <option value="LabManager">{lang === 'ar' ? 'مدير المعمل (LabManager)' : 'Lab Manager'}</option>
                <option value="Accountant">{lang === 'ar' ? 'محاسب (Accountant)' : 'Accountant'}</option>
                <option value="Receptionist">{lang === 'ar' ? 'استقبال (Receptionist)' : 'Receptionist'}</option>
                <option value="DataEntry">{lang === 'ar' ? 'إدخال بيانات (Data Entry)' : 'Data Entry'}</option>
                <option value="Milling">{lang === 'ar' ? 'مسئول الخرط (Milling)' : 'Milling Operator'}</option>
              </select>
              <button
                type="button"
                disabled={!stName.trim() || !stEmail.trim() || !stPass || addStaffMutation.isPending}
                onClick={() => addStaffMutation.mutate()}
                className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50"
              >
                {lang === 'ar' ? '+ إنشاء الحساب' : '+ Create Account'}
              </button>
            </div>

            {/* Technician Specialty, Allowed Stages & Allowed Categories */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                value={stSpecialty}
                onChange={(e) => setStSpecialty(e.target.value)}
                placeholder={lang === 'ar' ? 'التخصص (مثال: فني بورسلين وإيماكس / فني CAD/CAM)' : 'Specialty label (e.g., Porcelain Specialist)'}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
              <input
                value={stAllowedCats}
                onChange={(e) => setStAllowedCats(e.target.value)}
                placeholder={lang === 'ar' ? 'فئات التركيبات المسموحة مفصولة بفاصلة (مثال: بورسلين,إيماكس) — اتركه فارغاً للكل' : 'Allowed restoration categories CSV (blank = all)'}
                className={fieldCls}
                style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-semibold" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'المراحل المسموحة للفني:' : 'Allowed Stages:'}
              </span>
              {STAGE_OPTIONS.map((st) => {
                const active = stAllowedStages.includes(st.code)
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() =>
                      setStAllowedStages((prev) =>
                        prev.includes(st.code) ? prev.filter((x) => x !== st.code) : [...prev, st.code],
                      )
                    }
                    className="cursor-pointer rounded-lg border px-2.5 py-1 text-[10px] font-bold transition"
                    style={{
                      backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                      borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                      color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {lang === 'ar' ? st.ar : st.en}
                  </button>
                )
              })}
            </div>

            {/* Granular Permission Checkboxes */}
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <p className="mb-2 text-[11px] font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                {lang === 'ar' ? 'صلاحيات المستخدم الدقيقة:' : 'Granular User Permissions:'}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-[11px]">
                {PERM_META.map((pm) => (
                  <label key={pm.key} className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(stPerms[pm.key])}
                      onChange={(e) => setStPerms((prev) => ({ ...prev, [pm.key]: e.target.checked }))}
                      className="accent-[#3A7578]"
                    />
                    <span>{lang === 'ar' ? pm.ar : pm.en}</span>
                  </label>
                ))}
              </div>
            </div>
          </SpotlightCard>

          {/* Staff Table */}
          <SpotlightCard interactive={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الاسم والتخصص' : 'Name & Specialty'}</th>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'البريد' : 'Email'}</th>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الدور' : 'Role'}</th>
                    <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'نطاق الظهور والمراحل' : 'Scope & Stages'}</th>
                    <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'تعديل الصلاحيات' : 'Permissions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {(staffQuery.data?.items ?? []).map((u) => {
                    const roleLbl = ROLE_LABELS[u.role]
                    return (
                      <tr key={u.id} className="border-b" style={{ borderColor: 'var(--border-hairline)', opacity: u.isActive ? 1 : 0.55 }}>
                        <td className="px-4 py-2.5">
                          <p className="font-bold">{u.fullName}</p>
                          {u.specialtyLabel && (
                            <p className="text-[10px]" style={{ color: 'var(--brand-teal-ink)' }}>{u.specialtyLabel}</p>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono-code">{u.email}</td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                            {roleLbl ? (lang === 'ar' ? roleLbl.ar : roleLbl.en) : u.role}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1 text-[10px]">
                            {u.permissions?.onlyAssignedCases ? (
                              <span className="rounded-md px-1.5 py-0.5 font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                                {lang === 'ar' ? 'حالاته المعيّنة فقط' : 'Assigned Only'}
                              </span>
                            ) : (
                              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--bg-surface-2)' }}>
                                {lang === 'ar' ? 'كل حالات المعمل' : 'All Cases'}
                              </span>
                            )}
                            {u.allowedStagesCsv && (
                              <span className="font-mono-code rounded-md px-1.5 py-0.5" style={{ backgroundColor: 'var(--bg-surface-2)', color: 'var(--ink-muted)' }}>
                                {u.allowedStagesCsv}
                              </span>
                            )}
                            {u.allowedCategoriesCsv && (
                              <span className="rounded-md px-1.5 py-0.5 font-semibold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                                {u.allowedCategoriesCsv}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-end">
                          {u.role !== 'LabOwner' && (
                            <button
                              type="button"
                              onClick={() => setEditingStaff({ ...u, permissions: { ...u.permissions } })}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                            >
                              <PencilSimple weight="duotone" size={13} style={{ color: 'var(--brand-teal-ink)' }} />
                              {lang === 'ar' ? 'تعديل الصلاحيات' : 'Edit'}
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightCard>

          {/* Lab Staff Password Reset Requests (Supervised 6-Digit OTP) */}
          <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold">
                {lang === 'ar' ? 'طلبات استعادة كلمة مرور الفريق (كود مؤقت 6 أرقام)' : 'Staff Password Reset Requests'}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar'
                  ? 'لو نسي أي فني أو موظف كلمة المرور، يظهر طلبه هنا وتقدر تصدر له كود استعادة مؤقت (صالح 30 دقيقة ولمرة واحدة).'
                  : 'Issue a 30-min 6-digit one-time reset code when lab staff forget their password.'}
              </p>
            </div>
            {issuedResetCode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs">
                <div>
                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                    {issuedResetCode.userFullName} ({issuedResetCode.email})
                  </p>
                  <bdi dir="ltr" className="font-mono-code text-xl font-black tracking-[0.25em] text-emerald-700 dark:text-emerald-300">
                    {issuedResetCode.oneTimeCode}
                  </bdi>
                </div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(issuedResetCode.oneTimeCode)}
                  className="btn-coral cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold"
                >
                  {lang === 'ar' ? 'نسخ الكود' : 'Copy Code'}
                </button>
              </div>
            )}
            {(resetRequestsQuery.data ?? []).length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'لا توجد طلبات استعادة كلمة مرور للفريق حالياً.' : 'No staff password reset requests.'}
              </p>
            ) : (
              <div className="space-y-2">
                {(resetRequestsQuery.data ?? []).map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
                    style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
                  >
                    <div>
                      <span className="font-bold">{req.userFullName}</span>{' '}
                      <bdi dir="ltr" className="font-mono-code text-[11px]" style={{ color: 'var(--brand-teal-ink)' }}>
                        ({req.email})
                      </bdi>
                      <span className="ms-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        · {req.requestedPhone}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold">{req.status}</span>
                      {(req.status === 'PendingApproval' || req.status === 'CodeIssued') && (
                        <button
                          type="button"
                          disabled={issueResetCodeMutation.isPending}
                          onClick={() => issueResetCodeMutation.mutate(req.id)}
                          className="btn-coral cursor-pointer rounded-lg px-3 py-1 text-[11px] font-bold"
                        >
                          {lang === 'ar' ? 'إصدار كود' : 'Issue Code'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* Tab 4: Audit Log */}
      {tab === 'audit' && (
        <SpotlightCard interactive={false} className="overflow-hidden">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'المستخدم' : 'Actor'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الإجراء' : 'Action'}</th>
                <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'العنصر' : 'Entity'}</th>
              </tr>
            </thead>
            <tbody>
              {(auditQuery.data?.items ?? []).map((a) => (
                <tr key={a.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                  <td className="px-4 py-2.5 font-num">{fmtDate(a.createdAtUtc)}</td>
                  <td className="px-4 py-2.5 font-semibold">{a.actorName} ({a.actorRole})</td>
                  <td className="px-4 py-2.5 font-mono-code">{a.action}</td>
                  <td className="px-4 py-2.5">{a.entityType}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SpotlightCard>
      )}

      {/* Edit Staff Permissions Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditingStaff(null)}>
          <div className="bento-card w-full max-w-xl space-y-3 p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="font-display text-base font-bold">
                {lang === 'ar' ? `تعديل صلاحيات: ${editingStaff.fullName}` : `Edit Permissions: ${editingStaff.fullName}`}
              </h3>
              <button type="button" onClick={() => setEditingStaff(null)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl">
                <X weight="bold" size={14} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الاسم' : 'Full Name'}</label>
                <input value={editingStaff.fullName} onChange={(e) => setEditingStaff({ ...editingStaff, fullName: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الدور' : 'Role'}</label>
                <select
                  value={editingStaff.role}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      role: e.target.value,
                      permissions: defaultPermissionsForRole(e.target.value),
                    })
                  }
                  className={fieldCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="Technician">{lang === 'ar' ? 'فني معمل (Technician)' : 'Technician'}</option>
                  <option value="Supervisor">{lang === 'ar' ? 'مسئول توزيع الحالات (Supervisor)' : 'Dispatch Supervisor'}</option>
                  <option value="LabManager">{lang === 'ar' ? 'مدير المعمل (LabManager)' : 'Lab Manager'}</option>
                  <option value="Accountant">{lang === 'ar' ? 'محاسب (Accountant)' : 'Accountant'}</option>
                  <option value="Receptionist">{lang === 'ar' ? 'استقبال (Receptionist)' : 'Receptionist'}</option>
                <option value="DataEntry">{lang === 'ar' ? 'إدخال بيانات (Data Entry)' : 'Data Entry'}</option>
                <option value="Milling">{lang === 'ar' ? 'مسئول الخرط (Milling)' : 'Milling Operator'}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'التخصص' : 'Specialty'}</label>
                <input value={editingStaff.specialtyLabel} onChange={(e) => setEditingStaff({ ...editingStaff, specialtyLabel: e.target.value })} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'فئات التركيبات المسموحة' : 'Allowed Categories CSV'}</label>
                <input value={editingStaff.allowedCategoriesCsv} onChange={(e) => setEditingStaff({ ...editingStaff, allowedCategoriesCsv: e.target.value })} placeholder="بورسلين,إيماكس" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-semibold" style={{ color: 'var(--ink-muted)' }}>{lang === 'ar' ? 'المراحل المسموحة:' : 'Allowed Stages:'}</span>
              {STAGE_OPTIONS.map((st) => {
                const active = editingStaff.allowedStagesCsv.split(',').map((s) => s.trim()).includes(st.code)
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() =>
                      setEditingStaff({
                        ...editingStaff,
                        allowedStagesCsv: toggleStageInList(editingStaff.allowedStagesCsv, st.code),
                      })
                    }
                    className="cursor-pointer rounded-lg border px-2.5 py-1 text-[10px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--bg-teal-tint)' : 'var(--bg-surface-2)',
                      borderColor: active ? 'var(--brand-teal)' : 'var(--border-hairline)',
                      color: active ? 'var(--brand-teal-ink)' : 'var(--ink-muted)',
                    }}
                  >
                    {lang === 'ar' ? st.ar : st.en}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              {PERM_META.map((pm) => (
                <label key={pm.key} className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(editingStaff.permissions[pm.key])}
                    onChange={(e) =>
                      setEditingStaff({
                        ...editingStaff,
                        permissions: { ...editingStaff.permissions, [pm.key]: e.target.checked },
                      })
                    }
                    className="accent-[#3A7578]"
                  />
                  <span>{lang === 'ar' ? pm.ar : pm.en}</span>
                </label>
              ))}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold">
              <input
                type="checkbox"
                checked={editingStaff.isActive}
                onChange={(e) => setEditingStaff({ ...editingStaff, isActive: e.target.checked })}
                className="accent-[#3A7578]"
              />
              {lang === 'ar' ? 'الحساب نشط (يمكنه تسجيل الدخول)' : 'Account Active'}
            </label>

            <div className="flex items-end gap-2 border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'كلمة مرور جديدة' : 'New password'}</label>
                <input type="password" value={resetPw} onChange={(e) => setResetPw(e.target.value)} autoComplete="new-password" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <button
                type="button"
                disabled={resetPw.length < 8 || resetStaffPasswordMutation.isPending}
                onClick={() => resetStaffPasswordMutation.mutate({ id: editingStaff.id, newPassword: resetPw })}
                className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {lang === 'ar' ? 'تغيير كلمة المرور' : 'Reset password'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStaff(null)} className="btn-surface cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold">
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={updateStaffMutation.isPending}
                onClick={() => updateStaffMutation.mutate(editingStaff)}
                className="btn-coral cursor-pointer rounded-xl px-5 py-2 text-xs font-bold"
              >
                {lang === 'ar' ? 'حفظ الصلاحيات' : 'Save Permissions'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
