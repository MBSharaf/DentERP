import {
  Buildings,
  ClockCounterClockwise,
  FloppyDisk,
  ImageSquare,
  ListBullets,
  Plus,
  Stamp,
  Trash,
  UsersThree,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { authedFetch, authedJson, fetchAuthedBlobUrl } from '../api/client'
import { fmtDate, fmtMoney } from '../api/enums'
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
  etaActivityCode?: string | null
  etaBranchCode: string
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
  etaItemCode: string
  isActive: boolean
}

interface StaffMemberDto {
  id: string
  fullName: string
  email: string
  phone: string
  role: string
  canViewPrices: boolean
  isActive: boolean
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

export function LabProfileView({ lang }: { lang: Lang }) {
  const queryClient = useQueryClient()
  const { refreshMe } = useAuth()
  const [tab, setTab] = useState<'profile' | 'catalog' | 'staff' | 'audit'>('profile')
  const [draft, setDraft] = useState<LabProfileDto | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [stampUrl, setStampUrl] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  // New Service form
  const [svcNameAr, setSvcNameAr] = useState('')
  const [svcNameEn, setSvcNameEn] = useState('')
  const [svcCat, setSvcCat] = useState('Zirconia')
  const [svcPrice, setSvcPrice] = useState('')

  // New Staff form
  const [stName, setStName] = useState('')
  const [stEmail, setStEmail] = useState('')
  const [stPhone, setStPhone] = useState('')
  const [stPass, setStPass] = useState('')
  const [stRole, setStRole] = useState('Technician')
  const [stPrices, setStPrices] = useState(false)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(null), 3200)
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
    queryFn: () => authedJson<{ items: StaffMemberDto[] }>('/api/v1/lab/staff?pageSize=50'),
    enabled: tab === 'staff',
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

  const addServiceMutation = useMutation({
    mutationFn: () =>
      authedJson('/api/v1/lab/services', {
        method: 'POST',
        body: JSON.stringify({
          category: svcCat,
          nameAr: svcNameAr.trim(),
          nameEn: svcNameEn.trim() || svcNameAr.trim(),
          unitType: 0,
          defaultPrice: Number(svcPrice),
          estimatedDays: 3,
          defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
          isMockupService: false,
          isActive: true,
        }),
      }),
    onSuccess: () => {
      setSvcNameAr('')
      setSvcNameEn('')
      setSvcPrice('')
      void queryClient.invalidateQueries({ queryKey: ['lab-services-all'] })
      void queryClient.invalidateQueries({ queryKey: ['lab-services'] })
      showToast(lang === 'ar' ? 'تم إضافة الخدمة للكتالوج.' : 'Service added to catalog.')
    },
  })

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
          canViewPrices: stPrices,
        }),
      }),
    onSuccess: () => {
      setStName('')
      setStEmail('')
      setStPhone('')
      setStPass('')
      void queryClient.invalidateQueries({ queryKey: ['lab-staff'] })
      showToast(lang === 'ar' ? 'تم إنشاء حساب الموظف بنجاح.' : 'Staff member added.')
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Error'),
  })

  const fieldCls = 'w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[var(--brand-teal)]'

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
            ['catalog', ListBullets, lang === 'ar' ? 'كتالوج التركيبات والأسعار' : 'Services Catalog'],
            ['staff', UsersThree, lang === 'ar' ? 'الموظفين والصلاحيات' : 'Staff & Roles'],
            ['audit', ClockCounterClockwise, lang === 'ar' ? 'سجل الرقابة (Audit Log)' : 'Audit Log'],
          ] as const
        ).map(([key, Icon, label]) => (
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
                <label className="mb-1 block text-[11px] font-semibold">{lang === 'ar' ? 'رقم التسجيل الضريبي' : 'Tax Reg Number'}</label>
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

            {/* Dynamic Payment Instructions (Add / Edit / Delete) */}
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

            {/* Dynamic Custom Invoice Fields (Add / Edit / Delete) */}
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

          {/* Right: Live Side-by-Side Branded Invoice Paper Preview */}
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

      {/* Tab 2: Service Catalog */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              <input value={svcCat} onChange={(e) => setSvcCat(e.target.value)} placeholder="Category (Zirconia)" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input value={svcNameAr} onChange={(e) => setSvcNameAr(e.target.value)} placeholder={lang === 'ar' ? 'اسم التركيبة بالعربي' : 'Arabic Name'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={svcNameEn} onChange={(e) => setSvcNameEn(e.target.value)} placeholder="English Name" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input type="number" value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder={lang === 'ar' ? 'السعر (ج.م)' : 'Price (EGP)'} className={`font-num ${fieldCls}`} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <button type="button" disabled={!svcNameAr.trim() || !Number(svcPrice)} onClick={() => addServiceMutation.mutate()} className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50">
                {lang === 'ar' ? '+ إضافة خدمة' : '+ Add Service'}
              </button>
            </div>
          </SpotlightCard>
          <SpotlightCard interactive={false} className="overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الفئة' : 'Category'}</th>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'اسم التركيبة' : 'Service'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'السعر الافتراضي' : 'Default Rate'}</th>
                  <th className="px-4 py-2.5 text-end">{lang === 'ar' ? 'أيام التنفيذ' : 'Days'}</th>
                </tr>
              </thead>
              <tbody>
                {(servicesQuery.data ?? []).map((s) => (
                  <tr key={s.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-semibold">{s.category}</td>
                    <td className="px-4 py-2.5">{lang === 'ar' ? s.nameAr : s.nameEn}</td>
                    <td className="px-4 py-2.5 text-end font-num font-bold">{fmtMoney(s.defaultPrice, lang)}</td>
                    <td className="px-4 py-2.5 text-end font-num">{s.estimatedDays}d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SpotlightCard>
        </div>
      )}

      {/* Tab 3: Staff & Roles */}
      {tab === 'staff' && (
        <div className="space-y-4">
          <SpotlightCard interactive={false} className="p-4 space-y-2.5">
            <p className="text-xs font-bold">{lang === 'ar' ? 'إضافة موظف / فني / محاسب للمعمل' : 'Add Lab Staff Member'}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-6">
              <input value={stName} onChange={(e) => setStName(e.target.value)} placeholder={lang === 'ar' ? 'الاسم الكامل' : 'Full Name'} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={stEmail} onChange={(e) => setStEmail(e.target.value)} placeholder="Email" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input dir="ltr" value={stPhone} onChange={(e) => setStPhone(e.target.value)} placeholder="Phone" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <input type="password" dir="ltr" value={stPass} onChange={(e) => setStPass(e.target.value)} placeholder="Password (Aa1...)" className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }} />
              <select value={stRole} onChange={(e) => setStRole(e.target.value)} className={fieldCls} style={{ backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-hairline)' }}>
                <option value="LabManager">LabManager</option>
                <option value="Accountant">Accountant</option>
                <option value="Technician">Technician</option>
                <option value="Courier">Courier</option>
              </select>
              <button type="button" disabled={!stName.trim() || !stEmail.trim() || !stPass} onClick={() => addStaffMutation.mutate()} className="btn-coral cursor-pointer rounded-xl py-2 text-xs font-bold disabled:opacity-50">
                {lang === 'ar' ? '+ إضافة موظف' : '+ Add Staff'}
              </button>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
              <input type="checkbox" checked={stPrices} onChange={(e) => setStPrices(e.target.checked)} className="accent-[#3A7578]" />
              {lang === 'ar' ? 'السماح بعرض الأسعار والتكاليف (مغلق افتراضياً للفنيين)' : 'Allow viewing case prices (hidden by default for Technicians)'}
            </label>
          </SpotlightCard>

          <SpotlightCard interactive={false} className="overflow-hidden">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'البريد' : 'Email'}</th>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'الدور' : 'Role'}</th>
                  <th className="px-4 py-2.5 text-start">{lang === 'ar' ? 'عرض الأسعار' : 'Prices'}</th>
                </tr>
              </thead>
              <tbody>
                {(staffQuery.data?.items ?? []).map((u) => (
                  <tr key={u.id} className="border-b" style={{ borderColor: 'var(--border-hairline)' }}>
                    <td className="px-4 py-2.5 font-bold">{u.fullName}</td>
                    <td className="px-4 py-2.5 font-mono-code">{u.email}</td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-teal-tint)', color: 'var(--brand-teal-ink)' }}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{u.canViewPrices ? '✓' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
    </div>
  )
}
