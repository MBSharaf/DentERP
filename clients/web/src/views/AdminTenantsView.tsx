import {
  Buildings,
  CalendarPlus,
  CheckCircle,
  ClockCountdown,
  Eye,
  FileXls,
  Headset,
  Image as ImageIcon,
  MagnifyingGlass,
  Megaphone,
  PauseCircle,
  PencilSimple,
  PlayCircle,
  Plus,
  Receipt,
  ShieldCheck,
  ShieldWarning,
  SignOut,
  Tag,
  Trash,
  UsersThree,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  authedJson,
  downloadAuthedFile,
  fetchAuthedBlobUrl,
  type GraceRequestSummary,
  type PaymentReceiptItem,
  type PlatformAnnouncementItem,
  type PlatformAuditLogItem,
  type PlatformPermissions,
  type PlatformStaffItem,
  type PromoCodeItem,
} from '../api/client'
import { fmtDate, fmtMoney, ROLE_LABELS } from '../api/enums'
import { SpotlightCard } from '../components/SpotlightCard'
import { TenantProfile360Drawer } from '../components/TenantProfile360Drawer'
import { useAuth } from '../context/AuthContext'
import type { Lang } from '../i18n/translations'

export type PlatformControlSection =
  | 'tenants'
  | 'receipts'
  | 'grace'
  | 'promos'
  | 'broadcasts'
  | 'staff'
  | 'audit'

interface LabTenantSummaryDto {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  governorate: string
  phonePrimary: string
  subscriptionPlanCode: string
  subscriptionPlan: string
  monthlyPriceEgp: number
  subscriptionStatus: number
  trialStartedAtUtc: string
  subscriptionEndsAtUtc: string
  isExpired: boolean
  isInGracePeriod: boolean
  graceUsedInCurrentCycle: boolean
  daysRemaining: number
  lastRenewalReference?: string | null
  isActive: boolean
  createdAtUtc: string
}

const DEFAULT_ROLE_PERMS: Record<string, PlatformPermissions> = {
  PlatformAdmin: {
    canViewCeoAnalytics: true,
    canApprovePayments: true,
    canApproveGraceRequests: true,
    maxGraceApprovalDays: 365,
    canManageTenants: true,
    canManagePromoCodes: true,
    canSendBroadcasts: true,
    canManagePlatformStaff: true,
    canViewAuditLogs: true,
    canExportReports: true,
    canViewFinance: true,
    canManageSupportTickets: true,
  },
  PlatformOps: {
    canViewCeoAnalytics: false,
    canApprovePayments: true,
    canApproveGraceRequests: true,
    maxGraceApprovalDays: 7,
    canManageTenants: true,
    canManagePromoCodes: false,
    canSendBroadcasts: true,
    canManagePlatformStaff: false,
    canViewAuditLogs: true,
    canExportReports: true,
    canViewFinance: true,
    canManageSupportTickets: true,
  },
}

function InlineReceiptThumbnail({
  receiptId,
  fileName,
  lang,
  onZoom,
}: {
  receiptId: string
  fileName?: string | null
  lang: Lang
  onZoom: () => void
}) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null)
  const [imgFailed, setImgFailed] = useState(false)
  const isPdf = (fileName ?? '').toLowerCase().endsWith('.pdf')

  useEffect(() => {
    let active = true
    let createdUrl: string | null = null
    if (!isPdf) {
      void fetchAuthedBlobUrl(`/api/v1/platform/payment-receipts/${receiptId}/file`).then((u) => {
        if (active && u) {
          createdUrl = u
          setThumbUrl(u)
        } else if (u) {
          URL.revokeObjectURL(u)
        }
      })
    }
    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [receiptId, isPdf])

  return (
    <button
      type="button"
      onClick={onZoom}
      className="group relative flex h-24 w-28 shrink-0 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border transition hover:border-[var(--brand-teal)]"
      style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-strong)' }}
      title={lang === 'ar' ? 'اضغط لتكبير صورة إيصال التحويل' : 'Click to enlarge transfer receipt'}
    >
      {isPdf || imgFailed ? (
        <div className="p-2 text-center">
          <ImageIcon weight="duotone" size={24} className="mx-auto" style={{ color: 'var(--brand-teal-ink)' }} />
          <span className="mt-1 block text-[9px] font-bold">
            {isPdf ? 'PDF إيصال' : lang === 'ar' ? 'ملف إيصال' : 'Receipt File'}
          </span>
        </div>
      ) : thumbUrl ? (
        <>
          <img
            src={thumbUrl}
            alt={fileName || 'Receipt'}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
          <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-center text-[9px] font-bold text-white">
            {lang === 'ar' ? 'تكبير الإيصال' : 'Zoom'}
          </span>
        </>
      ) : (
        <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>...</span>
      )}
    </button>
  )
}

interface AdminTenantsViewProps {
  lang: Lang
  section?: PlatformControlSection
  initialTenantId?: string | null
  onClearInitialTenant?: () => void
}

export function AdminTenantsView({ lang, section = 'tenants', initialTenantId, onClearInitialTenant }: AdminTenantsViewProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const isCeo = user?.role === 'PlatformAdmin'
  const perms: PlatformPermissions = user?.platformPermissions ?? DEFAULT_ROLE_PERMS[user?.role ?? 'PlatformOps'] ?? DEFAULT_ROLE_PERMS.PlatformOps
  const canManageTenants = isCeo || perms.canManageTenants
  const canExport = isCeo || perms.canExportReports
  const maxGraceDays = isCeo ? 365 : Math.max(1, Math.min(7, perms.maxGraceApprovalDays || 7))

  const [toast, setToast] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(initialTenantId ?? null)
  const [graceStatusFilter, setGraceStatusFilter] = useState<string>('')

  useEffect(() => {
    if (initialTenantId) {
      setSelectedTenantId(initialTenantId)
      onClearInitialTenant?.()
    }
  }, [initialTenantId, onClearInitialTenant])

  // Tenants filters
  const [search, setSearch] = useState('')

  // Receipts state
  const [receiptStatusFilter, setReceiptStatusFilter] = useState<string>('')
  const [receiptNoteDraft, setReceiptNoteDraft] = useState<Record<string, string>>({})
  const [previewReceipt, setPreviewReceipt] = useState<{ title: string; url: string; fileName: string } | null>(null)

  // Grace state
  const [approvedDaysDraft, setApprovedDaysDraft] = useState<Record<string, number>>({})
  const [adminNoteDraft, setAdminNoteDraft] = useState<Record<string, string>>({})

  // Promo form state
  const [promoCode, setPromoCode] = useState('')
  const [promoDesc, setPromoDesc] = useState('')
  const [promoType, setPromoType] = useState<number>(0) // 0=Fixed, 1=Percent
  const [promoValue, setPromoValue] = useState('500')
  const [promoPlan, setPromoPlan] = useState('')
  const [promoMaxUses, setPromoMaxUses] = useState('50')
  const [promoExpires, setPromoExpires] = useState('')

  // Broadcast form state
  const [bTitle, setBTitle] = useState('')
  const [bMessage, setBMessage] = useState('')
  const [bSeverity, setBSeverity] = useState<'Info' | 'Success' | 'Warning'>('Info')
  const [bTargetTenant, setBTargetTenant] = useState('')
  const [bExpires, setBExpires] = useState('')

  // Platform Staff Modal / Form state (NO Sales role!)
  const [staffModalOpen, setStaffModalOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState<PlatformStaffItem | null>(null)
  const [sFullName, setSFullName] = useState('')
  const [sEmail, setSEmail] = useState('')
  const [sPhone, setSPhone] = useState('010')
  const [sPassword, setSPassword] = useState('')
  const [sRole, setSRole] = useState<string>('PlatformOps')
  const [sActive, setSActive] = useState(true)
  const [sPerms, setSPerms] = useState<PlatformPermissions>(DEFAULT_ROLE_PERMS.PlatformOps)

  // Audit log filters
  const [auditSearch, setAuditSearch] = useState('')
  const [auditAlertsOnly, setAuditAlertsOnly] = useState(false)

  useEffect(() => {
    return () => {
      if (previewReceipt?.url) URL.revokeObjectURL(previewReceipt.url)
    }
  }, [previewReceipt])

  const showToast = (msg: string) => {
    setErrorBanner(null)
    setToast(msg)
    setTimeout(() => setToast(null), 4500)
  }

  const showError = (err: unknown) => {
    setToast(null)
    setErrorBanner(err instanceof Error ? err.message : 'Operation failed')
  }

  // Queries — enabled only for the active section (or tenant lookup dropdown for broadcasts)
  const tenantsQuery = useQuery({
    queryKey: ['admin-tenants', search],
    queryFn: () =>
      authedJson<{ items: LabTenantSummaryDto[]; totalCount: number }>(
        `/api/v1/admin/tenants?pageSize=100${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
      ),
    enabled: section === 'tenants' || section === 'broadcasts',
  })

  const receiptsQuery = useQuery({
    queryKey: ['platform-receipts', receiptStatusFilter],
    queryFn: () =>
      authedJson<PaymentReceiptItem[]>(
        `/api/v1/platform/payment-receipts${receiptStatusFilter ? `?status=${receiptStatusFilter}` : ''}`,
      ),
    enabled: section === 'receipts',
  })

  const graceQuery = useQuery({
    queryKey: ['admin-grace-requests'],
    queryFn: () => authedJson<GraceRequestSummary[]>('/api/v1/admin/grace-requests'),
    enabled: section === 'grace',
  })

  const promosQuery = useQuery({
    queryKey: ['platform-promos'],
    queryFn: () => authedJson<PromoCodeItem[]>('/api/v1/platform/promo-codes'),
    enabled: section === 'promos',
  })

  const broadcastsQuery = useQuery({
    queryKey: ['platform-announcements'],
    queryFn: () => authedJson<PlatformAnnouncementItem[]>('/api/v1/platform/announcements'),
    enabled: section === 'broadcasts',
  })

  const staffQuery = useQuery({
    queryKey: ['platform-staff'],
    queryFn: () => authedJson<PlatformStaffItem[]>('/api/v1/platform/staff'),
    enabled: section === 'staff',
  })

  const auditQuery = useQuery({
    queryKey: ['platform-audit', auditAlertsOnly, auditSearch],
    queryFn: () =>
      authedJson<{ items: PlatformAuditLogItem[]; totalCount: number }>(
        `/api/v1/platform/audit-logs?pageSize=60&alertsOnly=${auditAlertsOnly}${auditSearch.trim() ? `&search=${encodeURIComponent(auditSearch.trim())}` : ''}`,
      ),
    enabled: section === 'audit',
  })

  const invalidatePlatform = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-tenants'] })
    void queryClient.invalidateQueries({ queryKey: ['platform-receipts'] })
    void queryClient.invalidateQueries({ queryKey: ['admin-grace-requests'] })
    void queryClient.invalidateQueries({ queryKey: ['platform-promos'] })
    void queryClient.invalidateQueries({ queryKey: ['platform-announcements'] })
    void queryClient.invalidateQueries({ queryKey: ['platform-staff'] })
    void queryClient.invalidateQueries({ queryKey: ['platform-audit'] })
    void queryClient.invalidateQueries({ queryKey: ['ceo-dashboard'] })
  }

  // Mutations
  const extendMutation = useMutation({
    mutationFn: ({ id, planCode, months }: { id: string; planCode: string; months: number }) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${id}/extend`, {
        method: 'POST',
        body: JSON.stringify({ months, planCode }),
      }),
    onSuccess: (updated) => {
      invalidatePlatform()
      showToast(
        lang === 'ar'
          ? `تم تفعيل "${updated.subscriptionPlan}" لمعمل "${updated.nameAr}" حتى ${fmtDate(updated.subscriptionEndsAtUtc)}.`
          : `Activated "${updated.subscriptionPlan}" for "${updated.nameEn}".`,
      )
    },
    onError: showError,
  })

  const setExpiryMutation = useMutation({
    mutationFn: ({ lab, endsAtUtc, status, isActive }: { lab: LabTenantSummaryDto; endsAtUtc: string; status: number; isActive: boolean }) =>
      authedJson<LabTenantSummaryDto>(`/api/v1/admin/tenants/${lab.id}/subscription`, {
        method: 'PUT',
        body: JSON.stringify({
          subscriptionPlanCode: lab.subscriptionPlanCode,
          subscriptionPlan: lab.subscriptionPlan,
          subscriptionStatus: status,
          subscriptionEndsAtUtc: endsAtUtc,
          isActive,
          monthlyPriceEgp: lab.monthlyPriceEgp,
        }),
      }),
    onSuccess: (updated) => {
      invalidatePlatform()
      showToast(
        lang === 'ar'
          ? `تم تحديث حالة معمل "${updated.nameAr}" (${fmtDate(updated.subscriptionEndsAtUtc)}).`
          : `Updated "${updated.nameEn}".`,
      )
    },
    onError: showError,
  })

  const reviewReceiptMutation = useMutation({
    mutationFn: ({ id, approve, reviewNotes }: { id: string; approve: boolean; reviewNotes?: string }) =>
      authedJson<PaymentReceiptItem>(`/api/v1/platform/payment-receipts/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve, reviewNotes }),
      }),
    onSuccess: (r) => {
      invalidatePlatform()
      showToast(
        lang === 'ar'
          ? r.status === 'Approved'
            ? `تم اعتماد إيصال "${r.labNameAr}" وتفعيل ${r.planNameAr} فوراً!`
            : `تم رفض إيصال "${r.labNameAr}".`
          : `Receipt ${r.status} for "${r.labNameAr}".`,
      )
    },
    onError: showError,
  })

  const reviewGraceMutation = useMutation({
    mutationFn: ({ id, approve, approvedDays, adminNotes }: { id: string; approve: boolean; approvedDays?: number; adminNotes?: string }) =>
      authedJson<GraceRequestSummary>(`/api/v1/admin/grace-requests/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ approve, approvedDays, adminNotes }),
      }),
    onSuccess: (reviewed) => {
      invalidatePlatform()
      showToast(
        lang === 'ar'
          ? reviewed.status === 'Approved'
            ? `تمت الموافقة على مهلة ${reviewed.approvedDays} أيام لمعمل "${reviewed.labNameAr}" وعاد للعمل فوراً!`
            : `تم رفض طلب المهلة لمعمل "${reviewed.labNameAr}".`
          : `Grace request ${reviewed.status}.`,
      )
    },
    onError: showError,
  })

  const createPromoMutation = useMutation({
    mutationFn: () =>
      authedJson<PromoCodeItem>('/api/v1/platform/promo-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: promoCode.trim().toUpperCase(),
          description: promoDesc.trim(),
          discountType: promoType,
          discountValue: Number(promoValue) || 0,
          applicablePlanCode: promoPlan || null,
          maxRedemptions: promoMaxUses ? Number(promoMaxUses) : null,
          expiresAtUtc: promoExpires ? new Date(promoExpires).toISOString() : null,
          isActive: true,
        }),
      }),
    onSuccess: (created) => {
      setPromoCode('')
      setPromoDesc('')
      invalidatePlatform()
      showToast(lang === 'ar' ? `تم إنشاء كود الخصم "${created.code}" بنجاح.` : `Created promo "${created.code}".`)
    },
    onError: showError,
  })

  const togglePromoMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      authedJson<PromoCodeItem>(`/api/v1/platform/promo-codes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      invalidatePlatform()
      showToast(lang === 'ar' ? 'تم تحديث حالة الكوبون.' : 'Promo updated.')
    },
    onError: showError,
  })

  const deletePromoMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/platform/promo-codes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidatePlatform()
      showToast(lang === 'ar' ? 'تم حذف كود الخصم.' : 'Promo deleted.')
    },
    onError: showError,
  })

  const createBroadcastMutation = useMutation({
    mutationFn: () =>
      authedJson<PlatformAnnouncementItem>('/api/v1/platform/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: bTitle.trim(),
          message: bMessage.trim(),
          severity: bSeverity,
          targetTenantId: bTargetTenant || null,
          expiresAtUtc: bExpires ? new Date(bExpires).toISOString() : null,
        }),
      }),
    onSuccess: () => {
      setBTitle('')
      setBMessage('')
      setBTargetTenant('')
      invalidatePlatform()
      showToast(lang === 'ar' ? 'تم نشر الإشعار للمعامل بنجاح!' : 'Announcement broadcasted!')
    },
    onError: showError,
  })

  const deleteBroadcastMutation = useMutation({
    mutationFn: (id: string) => authedJson(`/api/v1/platform/announcements/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidatePlatform()
      showToast(lang === 'ar' ? 'تم حذف الإشعار.' : 'Announcement removed.')
    },
    onError: showError,
  })

  const saveStaffMutation = useMutation({
    mutationFn: () => {
      if (editingStaff) {
        return authedJson<PlatformStaffItem>(`/api/v1/platform/staff/${editingStaff.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            fullName: sFullName.trim(),
            phone: sPhone.trim(),
            role: sRole,
            isActive: sActive,
            permissions: sPerms,
          }),
        })
      }
      return authedJson<PlatformStaffItem>('/api/v1/platform/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: sFullName.trim(),
          email: sEmail.trim(),
          phone: sPhone.trim(),
          password: sPassword,
          role: sRole,
          permissions: sPerms,
        }),
      })
    },
    onSuccess: (saved) => {
      setStaffModalOpen(false)
      setEditingStaff(null)
      invalidatePlatform()
      showToast(lang === 'ar' ? `تم حفظ صلاحيات "${saved.fullName}" بنجاح.` : `Saved "${saved.fullName}".`)
    },
    onError: showError,
  })

  const revokeStaffMutation = useMutation({
    mutationFn: ({ id, deactivateAccount }: { id: string; deactivateAccount: boolean }) =>
      authedJson(`/api/v1/platform/staff/${id}/revoke-sessions`, {
        method: 'POST',
        body: JSON.stringify({ deactivateAccount }),
      }),
    onSuccess: (_, vars) => {
      invalidatePlatform()
      showToast(
        lang === 'ar'
          ? vars.deactivateAccount
            ? 'تم طرد جميع جلسات الموظف وإيقاف حسابه فوراً وتسجيل التنبيه في سجل الرقابة.'
            : 'تم تسجيل خروج الموظف من جميع أجهزته فوراً.'
          : 'Sessions revoked successfully.',
      )
    },
    onError: showError,
  })

  const openReceiptPreview = async (r: PaymentReceiptItem) => {
    const url = await fetchAuthedBlobUrl(`/api/v1/platform/payment-receipts/${r.id}/file`)
    if (!url) {
      showError(new Error(lang === 'ar' ? 'تعذّر تحميل ملف الإيصال.' : 'Could not load receipt file.'))
      return
    }
    setPreviewReceipt({
      title: `${r.labNameAr} — ${r.transferReference}`,
      url,
      fileName: r.receiptFileName || 'receipt.png',
    })
  }

  const openCreateStaffModal = () => {
    setEditingStaff(null)
    setSFullName('')
    setSEmail('')
    setSPhone('010')
    setSPassword('')
    setSRole('PlatformOps')
    setSActive(true)
    setSPerms(DEFAULT_ROLE_PERMS.PlatformOps)
    setStaffModalOpen(true)
  }

  const openEditStaffModal = (member: PlatformStaffItem) => {
    setEditingStaff(member)
    setSFullName(member.fullName)
    setSEmail(member.email)
    setSPhone(member.phone)
    setSPassword('')
    setSRole(member.role)
    setSActive(member.isActive)
    setSPerms(member.permissions)
    setStaffModalOpen(true)
  }

  const inputCls =
    'w-full rounded-xl border px-3 py-2 text-xs outline-none transition focus:border-[var(--brand-teal)]'

  const labs = tenantsQuery.data?.items ?? []
  const receipts = receiptsQuery.data ?? []
  const graceRequests = graceQuery.data ?? []
  const promos = promosQuery.data ?? []
  const broadcasts = broadcastsQuery.data ?? []
  const staffList = staffQuery.data ?? []
  const auditLogs = auditQuery.data?.items ?? []

  return (
    <div className="space-y-4">
      {/* Feedback Banners */}
      {toast && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-teal-tint)', borderColor: 'var(--brand-teal)', color: 'var(--brand-teal-ink)' }}
        >
          <CheckCircle weight="fill" size={15} className="inline me-1.5" />
          {toast}
        </div>
      )}
      {errorBanner && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}
        >
          <WarningCircle weight="fill" size={15} className="inline me-1.5" />
          {errorBanner}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 1: LABORATORIES DIRECTORY + 360° DRAWER                       */}
      {/* ===================================================================== */}
      {section === 'tenants' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Buildings weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold">
                  {lang === 'ar' ? `إدارة المعامل وملف 360° (${labs.length})` : `Laboratories & Tenant 360° (${labs.length})`}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'اضغط "ملف 360°" لأي معمل لرؤية الاستهلاك ومساحة التخزين والمدفوعات'
                    : 'Click "360° Profile" on any lab to inspect activity, storage, and payment history'}
                </p>
              </div>
            </div>
            <div
              className="flex w-full sm:w-auto sm:min-w-[260px] items-center gap-2 rounded-xl border px-3 py-2"
              style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }}
            >
              <MagnifyingGlass weight="duotone" size={15} style={{ color: 'var(--ink-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lang === 'ar' ? 'بحث باسم المعمل أو الهاتف...' : 'Search lab name or phone...'}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
          </div>

          {/* Desktop Table */}
          <SpotlightCard interactive={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المعمل والباقة' : 'Lab & Plan'}</th>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المتبقي' : 'Remaining'}</th>
                    <th className="px-4 py-3 text-end font-bold">{lang === 'ar' ? 'إجراءات' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {labs.map((lab) => {
                    const isSuspended = lab.subscriptionStatus === 3 || !lab.isActive
                    const isTrial = lab.subscriptionStatus === 0 && !lab.isExpired && !isSuspended && !lab.isInGracePeriod
                    const statusLabel = isSuspended
                      ? lang === 'ar' ? 'موقوف' : 'Suspended'
                      : lab.isExpired
                        ? lang === 'ar' ? 'منتهي (مقفول)' : 'Expired'
                        : lab.isInGracePeriod
                          ? lang === 'ar' ? 'مهلة دعم' : 'Grace'
                          : isTrial
                            ? lang === 'ar' ? 'تجريبي' : 'Trial'
                            : lang === 'ar' ? 'نشط مدفوع' : 'Paid Active'
                    return (
                      <tr key={lab.id} className="border-b hover:bg-[var(--bg-surface-hover)]" style={{ borderColor: 'var(--border-hairline)' }}>
                        <td className="px-4 py-3">
                          <p className="font-bold">{lab.nameAr}</p>
                          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {lab.subscriptionPlan} · {lab.governorate} · <span dir="ltr">{lab.phonePrimary}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: isSuspended || lab.isExpired ? 'var(--bg-coral-tint)' : lab.isInGracePeriod ? 'var(--semantic-warning-bg)' : isTrial ? 'var(--bg-teal-tint)' : 'var(--semantic-success-bg)',
                              color: isSuspended || lab.isExpired ? 'var(--accent-coral-ink)' : lab.isInGracePeriod ? 'var(--semantic-warning)' : isTrial ? 'var(--brand-teal-ink)' : 'var(--semantic-success)',
                            }}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-num font-bold inline-flex items-center gap-1">
                            <ClockCountdown size={14} style={{ color: lab.isExpired ? 'var(--accent-coral)' : 'var(--brand-teal-ink)' }} />
                            {lab.daysRemaining} {lang === 'ar' ? 'يوم' : 'd'}
                          </p>
                          <p className="font-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>{fmtDate(lab.subscriptionEndsAtUtc)}</p>
                        </td>
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTenantId(lab.id)}
                              className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold"
                              style={{ color: 'var(--brand-teal-ink)' }}
                            >
                              <Eye size={13} /> {lang === 'ar' ? 'ملف 360°' : '360°'}
                            </button>
                            {canManageTenants && (
                              <>
                                <button
                                  type="button"
                                  disabled={extendMutation.isPending}
                                  onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'MONTHLY', months: 1 })}
                                  className="btn-coral inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                                >
                                  <CalendarPlus size={12} /> {lang === 'ar' ? 'شهر' : '1M'}
                                </button>
                                <button
                                  type="button"
                                  disabled={extendMutation.isPending}
                                  onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'SEMIANNUAL', months: 6 })}
                                  className="btn-surface cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold"
                                >
                                  {lang === 'ar' ? '6 شهور' : '6M'}
                                </button>
                                <button
                                  type="button"
                                  disabled={extendMutation.isPending}
                                  onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'ANNUAL', months: 12 })}
                                  className="btn-surface cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold"
                                  style={{ color: 'var(--semantic-success)' }}
                                >
                                  {lang === 'ar' ? 'سنة' : '1Y'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpiryMutation.mutate({
                                      lab,
                                      endsAtUtc: isSuspended || lab.isExpired
                                        ? new Date(Date.now() + 30 * 86_400_000).toISOString()
                                        : new Date(Date.now() - 60_000).toISOString(),
                                      status: isSuspended || lab.isExpired ? 1 : 2,
                                      isActive: true,
                                    })
                                  }
                                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold"
                                  style={{ color: isSuspended || lab.isExpired ? 'var(--semantic-success)' : 'var(--accent-coral-ink)' }}
                                >
                                  {isSuspended || lab.isExpired ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                                  {isSuspended || lab.isExpired ? (lang === 'ar' ? 'فك القفل' : 'Unlock') : lang === 'ar' ? 'قفل' : 'Lock'}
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

          {/* Mobile Responsive Cards (<md) */}
          <div className="space-y-2.5 md:hidden">
            {labs.map((lab) => (
              <SpotlightCard key={lab.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{lab.nameAr}</p>
                    <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {lab.subscriptionPlan} · {lab.governorate}
                    </p>
                  </div>
                  <span className="font-num shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: lab.isExpired ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)', color: lab.isExpired ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)' }}>
                    {lab.daysRemaining} {lang === 'ar' ? 'يوم' : 'd'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedTenantId(lab.id)}
                    className="btn-surface flex-1 cursor-pointer rounded-xl py-1.5 text-[11px] font-bold"
                    style={{ color: 'var(--brand-teal-ink)' }}
                  >
                    {lang === 'ar' ? 'فتح ملف 360°' : 'Open 360°'}
                  </button>
                  {canManageTenants && (
                    <button
                      type="button"
                      onClick={() => extendMutation.mutate({ id: lab.id, planCode: 'MONTHLY', months: 1 })}
                      className="btn-coral flex-1 cursor-pointer rounded-xl py-1.5 text-[11px] font-bold"
                    >
                      {lang === 'ar' ? '+ شهر (2,000)' : '+1 Month'}
                    </button>
                  )}
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 2: PAYMENT RECEIPTS APPROVAL QUEUE                            */}
      {/* ===================================================================== */}
      {section === 'receipts' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Receipt weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold">
                  {lang === 'ar' ? 'مراجعة إيصالات تحويل الاشتراكات' : 'Payment Receipt Approvals Queue'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'راجع صورة إيصال التحويل (InstaPay / فودافون كاش / بنك) واعتمد الباقة فوراً أو ارفض مع السبب'
                    : 'Verify lab transfer receipts and approve to instantly activate or stack packages'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st || 'all'}
                  type="button"
                  onClick={() => setReceiptStatusFilter(st)}
                  className="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition"
                  style={{
                    background: receiptStatusFilter === st ? 'var(--nav-active-bg)' : 'var(--bg-surface-1)',
                    color: receiptStatusFilter === st ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  {st === ''
                    ? lang === 'ar' ? 'الكل' : 'All'
                    : st === 'Pending'
                      ? lang === 'ar' ? 'قيد المراجعة' : 'Pending'
                      : st === 'Approved'
                        ? lang === 'ar' ? 'مقبول' : 'Approved'
                        : lang === 'ar' ? 'مرفوض' : 'Rejected'}
                </button>
              ))}
              {canExport && (
                <button
                  type="button"
                  onClick={() => void downloadAuthedFile('/api/v1/platform/reports/collections-excel', 'Denttag-Collections.xlsx')}
                  className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                  style={{ color: 'var(--semantic-success)' }}
                >
                  <FileXls weight="duotone" size={15} />
                  {lang === 'ar' ? 'تصدير Excel' : 'Excel'}
                </button>
              )}
            </div>
          </div>

          {receipts.length === 0 ? (
            <SpotlightCard interactive={false} className="p-8 text-center text-xs" >
              <p style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'لا توجد إيصالات تحويل مطابقة للفلتر الحالي.' : 'No payment receipts found.'}
              </p>
            </SpotlightCard>
          ) : (
            <div className="space-y-3">
              {receipts.map((r) => {
                const isPending = r.status === 'Pending'
                return (
                  <SpotlightCard
                    key={r.id}
                    interactive={false}
                    className="p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {r.hasReceiptImage ? (
                          <InlineReceiptThumbnail
                            receiptId={r.id}
                            fileName={r.receiptFileName}
                            lang={lang}
                            onZoom={() => void openReceiptPreview(r)}
                          />
                        ) : (
                          <div
                            className="flex h-24 w-28 shrink-0 flex-col items-center justify-center rounded-xl border border-dashed p-2 text-center"
                            style={{ backgroundColor: 'var(--bg-coral-tint)', borderColor: 'var(--accent-coral)', color: 'var(--accent-coral-ink)' }}
                          >
                            <WarningCircle weight="fill" size={20} />
                            <span className="mt-1 text-[9px] font-bold leading-tight">
                              {lang === 'ar' ? 'بدون صورة إيصال!' : 'No receipt image!'}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold">{r.labNameAr}</p>
                          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {r.planNameAr} ({r.durationDays} {lang === 'ar' ? 'يوم' : 'd'}) · {r.paymentMethod} ·{' '}
                            <span dir="ltr" className="font-mono-code font-bold">{r.transferReference}</span>
                          </p>
                          <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                            {lang === 'ar' ? `بواسطة: ${r.submittedByName}` : `By: ${r.submittedByName}`} · {fmtDate(r.createdAtUtc)}
                          </p>
                          <span
                            className="mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: r.hasReceiptImage ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                              color: r.hasReceiptImage ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                            }}
                          >
                            {r.hasReceiptImage
                              ? lang === 'ar' ? '✓ تم إرفاق صورة إيصال التحويل — جاهز للمراجعة' : '✓ Transfer Receipt Attached'
                              : lang === 'ar' ? '⚠ تحذير: لم يرفع العميل صورة إيصال — تحقق من التحويل قبل القبول!' : '⚠ Warning: No receipt uploaded!'}
                          </span>
                        </div>
                      </div>
                      <div className="text-end">
                        <p className="font-num text-base font-bold" style={{ color: 'var(--brand-teal-ink)' }}>
                          {fmtMoney(r.finalAmountEgp, lang)}
                        </p>
                        {r.discountAmountEgp > 0 && (
                          <p className="font-num text-[10px]" style={{ color: 'var(--semantic-success)' }}>
                            {lang === 'ar' ? `كود ${r.promoCode}: خصم ${fmtMoney(r.discountAmountEgp, lang)}` : `Promo ${r.promoCode}: -${fmtMoney(r.discountAmountEgp, lang)}`}
                          </p>
                        )}
                        <span
                          className="mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: isPending ? 'var(--semantic-warning-bg)' : r.status === 'Approved' ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                            color: isPending ? 'var(--semantic-warning)' : r.status === 'Approved' ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                          }}
                        >
                          {isPending ? (lang === 'ar' ? 'بانتظار التأكيد' : 'Pending') : r.status === 'Approved' ? (lang === 'ar' ? 'معتمد ومفعّل' : 'Approved') : lang === 'ar' ? 'مرفوض' : 'Rejected'}
                        </span>
                      </div>
                    </div>

                    {r.notes && (
                      <p className="rounded-xl border px-3 py-2 text-[11px]" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                        {r.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {r.hasReceiptImage && (
                        <button
                          type="button"
                          onClick={() => void openReceiptPreview(r)}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
                          style={{ color: 'var(--brand-teal-ink)' }}
                        >
                          <ImageIcon weight="duotone" size={15} />
                          {lang === 'ar' ? 'عرض صورة الإيصال' : 'View Receipt File'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedTenantId(r.tenantId)}
                        className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                      >
                        <Eye size={14} /> {lang === 'ar' ? 'ملف المعمل 360°' : 'Lab 360°'}
                      </button>

                      {isPending && (
                        <>
                          <input
                            value={receiptNoteDraft[r.id] ?? ''}
                            onChange={(e) => setReceiptNoteDraft((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            placeholder={lang === 'ar' ? 'ملاحظة المراجعة أو سبب الرفض...' : 'Review note or rejection reason...'}
                            className="min-w-[180px] flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                          />
                          <button
                            type="button"
                            disabled={reviewReceiptMutation.isPending}
                            onClick={() =>
                              reviewReceiptMutation.mutate({
                                id: r.id,
                                approve: true,
                                reviewNotes: receiptNoteDraft[r.id],
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white"
                            style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                          >
                            <CheckCircle weight="fill" size={14} />
                            {lang === 'ar' ? 'قبول وتفعيل الباقة' : 'Approve & Activate'}
                          </button>
                          <button
                            type="button"
                            disabled={reviewReceiptMutation.isPending}
                            onClick={() =>
                              reviewReceiptMutation.mutate({
                                id: r.id,
                                approve: false,
                                reviewNotes: receiptNoteDraft[r.id] || (lang === 'ar' ? 'لم يتم العثور على التحويل' : 'Transfer not confirmed'),
                              })
                            }
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                            style={{ color: 'var(--accent-coral-ink)' }}
                          >
                            <XCircle weight="duotone" size={14} />
                            {lang === 'ar' ? 'رفض' : 'Reject'}
                          </button>
                        </>
                      )}
                    </div>

                    {!isPending && r.reviewedByName && (
                      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? `تمت المراجعة بواسطة: ${r.reviewedByName}` : `Reviewed by: ${r.reviewedByName}`} · {fmtDate(r.reviewedAtUtc)}
                        {r.reviewNotes ? ` — ${r.reviewNotes}` : ''}
                      </p>
                    )}
                  </SpotlightCard>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 3: SUPPORT GRACE PERIOD QUEUE (HONORS MaxGraceApprovalDays!)  */}
      {/* ===================================================================== */}
      {section === 'grace' && (
        <SpotlightCard interactive={false} className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Headset weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h2 className="font-display text-base font-bold">
                  {lang === 'ar' ? 'طلبات المهلة الاستثنائية (1–7 أيام)' : 'Support Grace Period Queue (1–7 Days)'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'مهلة واحدة فقط في الدورة؛ بمجرد انتهائها يُغلق المعمل تلقائياً ولا تتاح مهلة أخرى.'
                    : 'One-time grace per billing cycle; auto-locks on expiry.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['', 'Pending', 'Approved', 'Rejected'] as const).map((st) => (
                <button
                  key={st || 'all'}
                  type="button"
                  onClick={() => setGraceStatusFilter(st)}
                  className="cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold transition"
                  style={{
                    background: graceStatusFilter === st ? 'var(--nav-active-bg)' : 'var(--bg-surface-2)',
                    color: graceStatusFilter === st ? 'var(--nav-active-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  {st === '' ? (lang === 'ar' ? 'الكل' : 'All') : st === 'Pending' ? (lang === 'ar' ? 'بانتظار القرار' : 'Pending') : st === 'Approved' ? (lang === 'ar' ? 'مقبول' : 'Approved') : lang === 'ar' ? 'مرفوض' : 'Rejected'}
                </button>
              ))}
              <span className="rounded-full px-3 py-1 text-[11px] font-bold" style={{ backgroundColor: isCeo ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)', color: isCeo ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)' }}>
                {isCeo
                  ? lang === 'ar' ? 'صلاحية CEO: استثناء مفتوح (+7 أيام)' : 'CEO: Unlimited Exception (>7d)'
                  : lang === 'ar' ? `صلاحيتك القصوى: حتى ${maxGraceDays} أيام` : `Cap: Max ${maxGraceDays}d`}
              </span>
            </div>
          </div>

          {graceRequests.filter((x) => !graceStatusFilter || x.status === graceStatusFilter).length === 0 ? (
            <p className="py-10 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              {lang === 'ar' ? 'لا توجد طلبات مهلة مطابقة حالياً.' : 'No matching grace period requests.'}
            </p>
          ) : (
            <div className="space-y-3">
              {graceRequests
                .filter((x) => !graceStatusFilter || x.status === graceStatusFilter)
                .map((g) => {
                const isPending = g.status === 'Pending'
                const clampedDefault = Math.min(g.requestedDays, maxGraceDays)
                const daysChoice = Math.max(1, Math.min(approvedDaysDraft[g.id] ?? clampedDefault, maxGraceDays))
                const needsEscalation = !isCeo && g.requestedDays > maxGraceDays
                return (
                  <div
                    key={g.id}
                    className="rounded-2xl border p-4 text-xs space-y-2.5"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: isPending ? 'var(--accent-coral)' : 'var(--border-hairline)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">{g.labNameAr}</p>
                        <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {g.requestedByName} · {fmtDate(g.createdAtUtc)}
                        </p>
                      </div>
                      <span
                        className="rounded-full px-3 py-1 text-[10px] font-bold"
                        style={{
                          backgroundColor: isPending ? 'var(--semantic-warning-bg)' : g.status === 'Approved' ? 'var(--semantic-success-bg)' : 'var(--bg-coral-tint)',
                          color: isPending ? 'var(--semantic-warning)' : g.status === 'Approved' ? 'var(--semantic-success)' : 'var(--accent-coral-ink)',
                        }}
                      >
                        {isPending
                          ? lang === 'ar' ? `معلّق — يطلب ${g.requestedDays} أيام` : `Pending (${g.requestedDays}d)`
                          : g.status === 'Approved'
                            ? lang === 'ar' ? `مقبول (${g.approvedDays} أيام)` : `Approved (${g.approvedDays}d)`
                            : lang === 'ar' ? 'مرفوض' : 'Rejected'}
                      </span>
                    </div>

                    <p className="rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}>
                      {g.reason}
                    </p>

                    {isPending && needsEscalation && (
                      <p className="text-[11px] font-semibold" style={{ color: 'var(--semantic-warning)' }}>
                        {lang === 'ar'
                          ? `تنبيه صلاحية: المعمل طلب ${g.requestedDays} أيام، وصلاحيتك حتى ${maxGraceDays} أيام فقط. يمكنك اعتماد حتى ${maxGraceDays} أيام أو تصعيد الطلب لصاحب المشروع (CEO).`
                          : `Cap notice: lab requested ${g.requestedDays}d; your role can approve up to ${maxGraceDays}d.`}
                      </p>
                    )}

                    {isPending && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isCeo ? (
                          <div className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1" style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--accent-coral)' }}>
                            <span className="text-[10px] font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                              {lang === 'ar' ? 'مدة المهلة (استثناء CEO حتى 365 يوم):' : 'Days (CEO up to 365):'}
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={daysChoice}
                              onChange={(e) => setApprovedDaysDraft((prev) => ({ ...prev, [g.id]: Math.max(1, Math.min(365, Number(e.target.value) || 1)) }))}
                              className="font-num w-16 rounded-lg border px-2 py-0.5 text-center text-xs font-bold outline-none"
                              style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                            />
                            <span className="text-[10px] font-bold">{lang === 'ar' ? 'يوم' : 'd'}</span>
                          </div>
                        ) : (
                          <select
                            value={daysChoice}
                            onChange={(e) => setApprovedDaysDraft((prev) => ({ ...prev, [g.id]: Number(e.target.value) }))}
                            className="rounded-xl border px-3 py-1.5 text-xs font-bold"
                            style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                          >
                            {Array.from({ length: Math.min(7, maxGraceDays) }, (_, idx) => idx + 1).map((d) => (
                              <option key={d} value={d}>
                                {lang === 'ar' ? `منح ${d} يوم` : `Grant ${d}d`}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          value={adminNoteDraft[g.id] ?? ''}
                          onChange={(e) => setAdminNoteDraft((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          placeholder={lang === 'ar' ? 'ملاحظة للعميل...' : 'Support note...'}
                          className="min-w-[160px] flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none"
                          style={{ backgroundColor: 'var(--bg-surface-solid)', borderColor: 'var(--border-hairline)' }}
                        />
                        <button
                          type="button"
                          disabled={reviewGraceMutation.isPending}
                          onClick={() =>
                            reviewGraceMutation.mutate({
                              id: g.id,
                              approve: true,
                              approvedDays: daysChoice,
                              adminNotes: adminNoteDraft[g.id],
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white"
                          style={{ backgroundColor: 'var(--brand-teal-solid)' }}
                        >
                          <CheckCircle weight="fill" size={14} />
                          {lang === 'ar' ? `قبول (${daysChoice} أيام)` : `Approve (${daysChoice}d)`}
                        </button>
                        <button
                          type="button"
                          disabled={reviewGraceMutation.isPending}
                          onClick={() =>
                            reviewGraceMutation.mutate({
                              id: g.id,
                              approve: false,
                              adminNotes: adminNoteDraft[g.id],
                            })
                          }
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                          style={{ color: 'var(--accent-coral-ink)' }}
                        >
                          <XCircle weight="duotone" size={14} />
                          {lang === 'ar' ? 'رفض' : 'Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* ===================================================================== */}
      {/* SECTION 4: PROMO CODES MANAGER                                        */}
      {/* ===================================================================== */}
      {section === 'promos' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-5 space-y-3">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold">
              <Tag weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? 'إنشاء كوبون خصم جديد' : 'Create New Promo Code'}
            </h3>
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الكود (إنجليزي بدون مسافات)' : 'Coupon Code'}</label>
                <input
                  dir="ltr"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="RAMADAN2026"
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'وصف العرض' : 'Description'}</label>
                <input
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  placeholder={lang === 'ar' ? 'خصم ترحيبي للمعامل الجديدة' : 'Welcome discount'}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'نوع الخصم' : 'Discount Type'}</label>
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(Number(e.target.value))}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value={0}>{lang === 'ar' ? 'مبلغ ثابت (ج.م)' : 'Fixed EGP'}</option>
                    <option value={1}>{lang === 'ar' ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'القيمة' : 'Value'}</label>
                  <input
                    type="number"
                    min={1}
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الباقة المسموحة' : 'Applicable Plan'}</label>
                  <select
                    value={promoPlan}
                    onChange={(e) => setPromoPlan(e.target.value)}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="">{lang === 'ar' ? 'كل الباقات' : 'All Paid Plans'}</option>
                    <option value="QUARTERLY">{lang === 'ar' ? '3 شهور (4,700)' : '3 Months'}</option>
                    <option value="SEMIANNUAL">{lang === 'ar' ? '6 شهور (9,000)' : '6 Months'}</option>
                    <option value="ANNUAL">{lang === 'ar' ? 'سنوي (18,750)' : 'Annual'}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'أقصى عدد استخدامات' : 'Max Redemptions'}</label>
                  <input
                    type="number"
                    min={1}
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value)}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'تاريخ الانتهاء (اختياري)' : 'Expiry Date (Optional)'}</label>
                <input
                  type="date"
                  value={promoExpires}
                  onChange={(e) => setPromoExpires(e.target.value)}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <button
                type="button"
                disabled={!promoCode.trim() || createPromoMutation.isPending}
                onClick={() => createPromoMutation.mutate()}
                className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
              >
                <Plus weight="bold" size={14} />
                {lang === 'ar' ? 'إنشاء الكوبون' : 'Create Promo Code'}
              </button>
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-7 space-y-3">
            <h3 className="font-display text-sm font-bold">
              {lang === 'ar' ? `كوبونات الخصم الحالية (${promos.length})` : `Active & Past Coupons (${promos.length})`}
            </h3>
            {promos.length === 0 ? (
              <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'لا توجد كوبونات بعد.' : 'No promo codes yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {promos.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span dir="ltr" className="font-mono-code rounded-lg px-2 py-0.5 text-xs font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                          {c.code}
                        </span>
                        <span className="font-num font-bold" style={{ color: 'var(--accent-coral-ink)' }}>
                          {c.discountType === 1 ? `${c.discountValue}%` : fmtMoney(c.discountValue, lang)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px]">{c.description}</p>
                      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {lang === 'ar' ? `الاستخدام: ${c.usedCount}${c.maxRedemptions ? ` / ${c.maxRedemptions}` : ''}` : `Used: ${c.usedCount}${c.maxRedemptions ? ` / ${c.maxRedemptions}` : ''}`}
                        {c.applicablePlanCode ? ` · ${c.applicablePlanCode}` : ''}
                        {c.expiresAtUtc ? ` · ${lang === 'ar' ? 'ينتهي:' : 'Exp:'} ${fmtDate(c.expiresAtUtc)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => togglePromoMutation.mutate({ id: c.id, isActive: !c.isActive })}
                        className="btn-surface cursor-pointer rounded-xl px-2.5 py-1 text-[11px] font-bold"
                        style={{ color: c.isActive ? 'var(--semantic-success)' : 'var(--ink-muted)' }}
                      >
                        {c.isActive ? (lang === 'ar' ? 'نشط' : 'Active') : lang === 'ar' ? 'موقوف' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePromoMutation.mutate(c.id)}
                        className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
                        style={{ color: 'var(--accent-coral-ink)' }}
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 5: BROADCAST ANNOUNCEMENTS TO LABS                            */}
      {/* ===================================================================== */}
      {section === 'broadcasts' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-5 space-y-3">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold">
              <Megaphone weight="duotone" size={18} style={{ color: 'var(--brand-teal-ink)' }} />
              {lang === 'ar' ? 'إرسال إشعار / بانر للمعامل' : 'Send Platform Broadcast'}
            </h3>
            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'عنوان الإشعار' : 'Title'}</label>
                <input
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  placeholder={lang === 'ar' ? 'تحديث مهم أو عرض خاص...' : 'Announcement title...'}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'نص الرسالة' : 'Message'}</label>
                <textarea
                  rows={3}
                  value={bMessage}
                  onChange={(e) => setBMessage(e.target.value)}
                  placeholder={lang === 'ar' ? 'اكتب الرسالة التي ستظهر للمعامل داخل السيستم...' : 'Message shown inside lab dashboards...'}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'النوع' : 'Severity'}</label>
                  <select
                    value={bSeverity}
                    onChange={(e) => setBSeverity(e.target.value as 'Info' | 'Success' | 'Warning')}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="Info">{lang === 'ar' ? 'معلومة (أزرق/تيل)' : 'Info'}</option>
                    <option value="Success">{lang === 'ar' ? 'نجاح / عرض (أخضر)' : 'Success'}</option>
                    <option value="Warning">{lang === 'ar' ? 'تحذير / صيانة (برتقالي)' : 'Warning'}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الفئة المستهدفة' : 'Target Audience'}</label>
                  <select
                    value={bTargetTenant}
                    onChange={(e) => setBTargetTenant(e.target.value)}
                    className={inputCls}
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <option value="">{lang === 'ar' ? 'كل المعامل' : 'All Laboratories'}</option>
                    {labs.map((l) => (
                      <option key={l.id} value={l.id}>{l.nameAr}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'يختفي تلقائياً في (اختياري)' : 'Auto-Expire Date (Optional)'}</label>
                <input
                  type="date"
                  value={bExpires}
                  onChange={(e) => setBExpires(e.target.value)}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                />
              </div>
              <button
                type="button"
                disabled={!bTitle.trim() || !bMessage.trim() || createBroadcastMutation.isPending}
                onClick={() => createBroadcastMutation.mutate()}
                className="btn-coral inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold disabled:opacity-50"
              >
                <Megaphone weight="bold" size={14} />
                {lang === 'ar' ? 'نشر الإشعار الآن' : 'Broadcast Now'}
              </button>
            </div>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="p-4 sm:p-5 lg:col-span-7 space-y-3">
            <h3 className="font-display text-sm font-bold">
              {lang === 'ar' ? `الإشعارات النشطة والسابقة (${broadcasts.length})` : `Broadcast History (${broadcasts.length})`}
            </h3>
            {broadcasts.length === 0 ? (
              <p className="py-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                {lang === 'ar' ? 'لم يتم إرسال أي إشعارات بعد.' : 'No announcements yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {broadcasts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-2 rounded-2xl border p-3.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold">{a.title}</span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[9px] font-bold"
                          style={{
                            backgroundColor: a.severity === 'Warning' ? 'var(--bg-coral-tint)' : a.severity === 'Success' ? 'var(--semantic-success-bg)' : 'var(--bg-teal-tint)',
                            color: a.severity === 'Warning' ? 'var(--accent-coral-ink)' : a.severity === 'Success' ? 'var(--semantic-success)' : 'var(--brand-teal-ink)',
                          }}
                        >
                          {a.targetLabNameAr || (lang === 'ar' ? 'كل المعامل' : 'All Labs')}
                        </span>
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>{a.message}</p>
                      <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {a.createdByName} · {fmtDate(a.createdAtUtc)}
                        {a.expiresAtUtc ? ` · ${lang === 'ar' ? 'ينتهي:' : 'Until:'} ${fmtDate(a.expiresAtUtc)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteBroadcastMutation.mutate(a.id)}
                      className="btn-surface flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl"
                      style={{ color: 'var(--accent-coral-ink)' }}
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SpotlightCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 6: PLATFORM INTERNAL STAFF & GRANULAR RBAC (NO SALES!)        */}
      {/* ===================================================================== */}
      {section === 'staff' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UsersThree weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold">
                  {lang === 'ar' ? 'فريق إدارة المنصة والصلاحيات التفصيلية' : 'Platform Admin Team & Granular RBAC'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'الأدوار الموحدة: صاحب المشروع (CEO) · أدمن المنصة الموحد (العمليات + التحصيل + المالية + الدعم) — مع تحكم دقيق بالصلاحيات وطرد الجلسات'
                    : 'Unified roles: CEO & Platform Admin (Operations + Finance + Billing + Support) with granular RBAC'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openCreateStaffModal}
              className="btn-coral inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold"
            >
              <Plus weight="bold" size={15} />
              {lang === 'ar' ? 'إضافة موظف إدارة جديد' : 'Add Platform Staff'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {staffList.map((m) => {
              const roleInfo = ROLE_LABELS[m.role]
              const isSelf = m.id === user?.userId
              return (
                <SpotlightCard key={m.id} interactive={false} className="p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold truncate">{m.fullName}</p>
                      <p dir="ltr" className="font-mono-code text-[11px] truncate" style={{ color: 'var(--ink-muted)' }}>
                        {m.email}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: m.role === 'PlatformAdmin' ? 'var(--bg-coral-tint)' : 'var(--bg-teal-tint)',
                          color: m.role === 'PlatformAdmin' ? 'var(--accent-coral-ink)' : 'var(--brand-teal-ink)',
                        }}
                      >
                        {roleInfo ? (lang === 'ar' ? roleInfo.ar : roleInfo.en) : m.role}
                      </span>
                      {!m.isActive && (
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-coral-tint)', color: 'var(--accent-coral-ink)' }}>
                          {lang === 'ar' ? 'موقوف' : 'Inactive'}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Active Permission Pills */}
                  <div className="flex flex-wrap gap-1">
                    {[
                      [m.permissions.canViewCeoAnalytics, lang === 'ar' ? 'لوحة الـ CEO' : 'CEO Analytics'],
                      [m.permissions.canViewFinance, lang === 'ar' ? 'النظام المالي' : 'Finance'],
                      [m.permissions.canApprovePayments, lang === 'ar' ? 'اعتماد الإيصالات' : 'Approve Receipts'],
                      [m.permissions.canManageSupportTickets, lang === 'ar' ? 'تذاكر الدعم الفني' : 'Support Tickets'],
                      [m.permissions.canManageTenants, lang === 'ar' ? 'إدارة المعامل' : 'Manage Labs'],
                      [m.permissions.canApproveGraceRequests, m.role === 'PlatformAdmin' ? (lang === 'ar' ? 'مهل مفتوحة (+7 أيام)' : 'Unlimited Grace') : lang === 'ar' ? `مهل حتى ${m.permissions.maxGraceApprovalDays} أيام` : `Grace ≤${m.permissions.maxGraceApprovalDays}d`],
                      [m.permissions.canManagePromoCodes, lang === 'ar' ? 'كوبونات الخصم' : 'Promos'],
                      [m.permissions.canSendBroadcasts, lang === 'ar' ? 'إشعارات المعامل' : 'Broadcasts'],
                      [m.permissions.canManagePlatformStaff, lang === 'ar' ? 'إدارة الفريق' : 'Staff RBAC'],
                      [m.permissions.canViewAuditLogs, lang === 'ar' ? 'سجل الرقابة' : 'Audit Log'],
                      [m.permissions.canExportReports, lang === 'ar' ? 'تصدير Excel' : 'Export Excel'],
                    ]
                      .filter(([enabled]) => Boolean(enabled))
                      .map(([, label]) => (
                        <span
                          key={String(label)}
                          className="rounded-lg border px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                        >
                          {String(label)}
                        </span>
                      ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
                    <button
                      type="button"
                      onClick={() => openEditStaffModal(m)}
                      className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold"
                      style={{ color: 'var(--brand-teal-ink)' }}
                    >
                      <PencilSimple size={13} /> {lang === 'ar' ? 'تعديل الصلاحيات' : 'Edit Permissions'}
                    </button>
                    {!isSelf && (
                      <>
                        <button
                          type="button"
                          disabled={revokeStaffMutation.isPending}
                          onClick={() => revokeStaffMutation.mutate({ id: m.id, deactivateAccount: false })}
                          className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
                          style={{ color: 'var(--semantic-warning)' }}
                        >
                          <SignOut size={13} /> {lang === 'ar' ? 'طرد الجلسات' : 'Revoke'}
                        </button>
                        {m.isActive && (
                          <button
                            type="button"
                            disabled={revokeStaffMutation.isPending}
                            onClick={() => revokeStaffMutation.mutate({ id: m.id, deactivateAccount: true })}
                            className="btn-surface inline-flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
                            style={{ color: 'var(--accent-coral-ink)' }}
                          >
                            <PauseCircle size={13} /> {lang === 'ar' ? 'طرد وإيقاف' : 'Kill & Deactivate'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </SpotlightCard>
              )
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION 7: IMMUTABLE PLATFORM AUDIT LOG                               */}
      {/* ===================================================================== */}
      {section === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldWarning weight="duotone" size={22} style={{ color: 'var(--brand-teal-ink)' }} />
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold">
                  {lang === 'ar' ? 'سجل الرقابة غير القابل للحذف (Immutable Audit Log)' : 'Immutable Platform Audit Log'}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {lang === 'ar'
                    ? 'يسجّل كل حركة حساسة داخل المنصة: من فعل ماذا ومتى — للعرض والرقابة فقط'
                    : 'Append-only governance log recording every sensitive admin & billing action'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAuditAlertsOnly((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition"
                style={{
                  background: auditAlertsOnly ? 'var(--accent-coral)' : 'var(--bg-surface-1)',
                  color: auditAlertsOnly ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                <ShieldCheck weight="duotone" size={15} />
                {lang === 'ar' ? 'التنبيهات الحساسة فقط' : 'High-Severity Alerts Only'}
              </button>
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
                style={{ backgroundColor: 'var(--bg-surface-1)', borderColor: 'var(--border-hairline)' }}
              >
                <MagnifyingGlass size={14} style={{ color: 'var(--ink-muted)' }} />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={lang === 'ar' ? 'بحث بالمنفّذ أو العملية...' : 'Filter actor or action...'}
                  className="bg-transparent text-xs outline-none"
                />
              </div>
            </div>
          </div>

          <SpotlightCard interactive={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'التاريخ' : 'Timestamp'}</th>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المنفّذ والدور' : 'Actor & Role'}</th>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'العملية' : 'Action'}</th>
                    <th className="px-4 py-3 text-start font-bold">{lang === 'ar' ? 'المعمل / التفاصيل' : 'Target / Details'}</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: log.isAlert ? 'var(--bg-coral-tint)' : undefined,
                      }}
                    >
                      <td className="font-num px-4 py-2.5 whitespace-nowrap text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {fmtDate(log.createdAtUtc)}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-bold">{log.actorName}</p>
                        <p className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>{log.actorRole}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className="font-mono-code rounded-lg px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: log.isAlert ? 'var(--accent-coral)' : 'var(--bg-teal-tint)',
                            color: log.isAlert ? '#FFFFFF' : 'var(--brand-teal-ink)',
                          }}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 max-w-[320px]">
                        {log.labNameAr && <p className="font-bold">{log.labNameAr}</p>}
                        <p dir="ltr" className="font-mono-code truncate text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {log.detailsJson}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CREATE / EDIT PLATFORM STAFF WITH GRANULAR CHECKBOXES          */}
      {/* ===================================================================== */}
      {staffModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm"
          onClick={() => setStaffModalOpen(false)}
        >
          <div
            className="bento-card w-full max-w-xl max-h-[92vh] overflow-y-auto p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="font-display text-base font-bold">
                {editingStaff
                  ? lang === 'ar' ? `تعديل صلاحيات: ${editingStaff.fullName}` : `Edit: ${editingStaff.fullName}`
                  : lang === 'ar' ? 'إضافة موظف لإدارة المنصة (بدون مبيعات)' : 'Add Platform Staff Member'}
              </h3>
              <button type="button" onClick={() => setStaffModalOpen(false)} className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl">
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الاسم بالكامل' : 'Full Name'}</label>
                <input value={sFullName} onChange={(e) => setSFullName(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'رقم الهاتف' : 'Phone'}</label>
                <input dir="ltr" value={sPhone} onChange={(e) => setSPhone(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              </div>
              {!editingStaff && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</label>
                    <input dir="ltr" type="email" value={sEmail} onChange={(e) => setSEmail(e.target.value)} className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'كلمة المرور' : 'Password'}</label>
                    <input dir="ltr" type="password" value={sPassword} onChange={(e) => setSPassword(e.target.value)} placeholder="••••••••••" className={inputCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
                  </div>
                </>
              )}
              <div>
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'الدور الوظيفي' : 'Platform Role'}</label>
                <select
                  value={sRole}
                  onChange={(e) => {
                    const nextRole = e.target.value
                    setSRole(nextRole)
                    if (DEFAULT_ROLE_PERMS[nextRole]) setSPerms(DEFAULT_ROLE_PERMS[nextRole])
                  }}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  <option value="PlatformOps">{lang === 'ar' ? 'أدمن المنصة الموحد (العمليات والتحصيل والدعم)' : 'Platform Admin (Unified)'}</option>
                  {isCeo && <option value="PlatformAdmin">{lang === 'ar' ? 'صاحب المشروع / CEO (صلاحية كاملة)' : 'Platform CEO (Full)'}</option>}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">
                  {lang === 'ar' ? `الحد الأقصى لمنح مهلة (${sPerms.maxGraceApprovalDays} أيام)` : `Max Grace Cap (${sPerms.maxGraceApprovalDays}d)`}
                </label>
                <select
                  value={sPerms.maxGraceApprovalDays}
                  onChange={(e) => setSPerms((prev) => ({ ...prev, maxGraceApprovalDays: Number(e.target.value) }))}
                  className={inputCls}
                  style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>{d} {lang === 'ar' ? 'يوم بحد أقصى' : 'day(s) max'}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Granular Permission Checkboxes */}
            <div className="rounded-2xl border p-3.5 space-y-2" style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
              <p className="text-[11px] font-bold">{lang === 'ar' ? 'الصلاحيات الدقيقة لهذا الموظف:' : 'Granular Access Checkboxes:'}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {(
                  [
                    ['canViewCeoAnalytics', lang === 'ar' ? 'عرض لوحة الـ CEO والأرباح (MRR)' : 'View CEO Revenue & MRR'],
                    ['canViewFinance', lang === 'ar' ? 'النظام المالي وحسابات التحصيل' : 'Platform Finance & Ledger'],
                    ['canApprovePayments', lang === 'ar' ? 'مراجعة وقبول إيصالات الدفع' : 'Approve Payment Receipts'],
                    ['canManageSupportTickets', lang === 'ar' ? 'استقبال والرد على تذاكر الدعم الفني' : 'Manage Support Tickets'],
                    ['canManageTenants', lang === 'ar' ? 'إدارة المعامل (تفعيل / إيقاف)' : 'Manage Laboratories'],
                    ['canApproveGraceRequests', lang === 'ar' ? 'مراجعة طلبات المهلة (1–7 أيام)' : 'Approve Grace Requests'],
                    ['canManagePromoCodes', lang === 'ar' ? 'إدارة كوبونات الخصم' : 'Manage Promo Codes'],
                    ['canSendBroadcasts', lang === 'ar' ? 'إرسال إشعارات للمعامل' : 'Send Broadcasts'],
                    ['canManagePlatformStaff', lang === 'ar' ? 'إدارة فريق المنصة والصلاحيات' : 'Manage Platform Team'],
                    ['canViewAuditLogs', lang === 'ar' ? 'عرض سجل الرقابة والأمان' : 'View Audit Logs'],
                    ['canExportReports', lang === 'ar' ? 'تصدير تقارير التحصيل Excel' : 'Export Excel Reports'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(sPerms[key])}
                      onChange={(e) => setSPerms((prev) => ({ ...prev, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {editingStaff && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input type="checkbox" checked={sActive} onChange={(e) => setSActive(e.target.checked)} />
                <span>{lang === 'ar' ? 'الحساب نشط ويُسمح له بالدخول' : 'Account is Active'}</span>
              </label>
            )}

            <button
              type="button"
              disabled={!sFullName.trim() || (!editingStaff && (!sEmail.trim() || sPassword.length < 8)) || saveStaffMutation.isPending}
              onClick={() => saveStaffMutation.mutate()}
              className="btn-coral w-full cursor-pointer rounded-2xl py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {lang === 'ar' ? 'حفظ بيانات وصلاحيات الموظف' : 'Save Platform Staff'}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: RECEIPT IMAGE / PDF PREVIEW                                    */}
      {/* ===================================================================== */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => {
            URL.revokeObjectURL(previewReceipt.url)
            setPreviewReceipt(null)
          }}
        >
          <div className="bento-card w-full max-w-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold truncate">{previewReceipt.title}</p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewReceipt.url)
                  setPreviewReceipt(null)
                }}
                className="btn-surface flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
              >
                <X size={15} />
              </button>
            </div>
            {previewReceipt.fileName.toLowerCase().endsWith('.pdf') ? (
              <iframe title={previewReceipt.title} src={previewReceipt.url} className="h-[65vh] w-full rounded-xl border" />
            ) : (
              <img src={previewReceipt.url} alt={previewReceipt.title} className="max-h-[70vh] w-full rounded-xl object-contain bg-black/5" />
            )}
          </div>
        </div>
      )}

      {/* TENANT 360° DRAWER */}
      <TenantProfile360Drawer
        tenantId={selectedTenantId}
        lang={lang}
        canManageTenants={canManageTenants}
        onClose={() => setSelectedTenantId(null)}
        onChanged={invalidatePlatform}
      />
    </div>
  )
}
