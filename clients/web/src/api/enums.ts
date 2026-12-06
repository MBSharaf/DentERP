import type { Lang } from '../i18n/translations'

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024 // 50 MB strict maximum

export const CaseStatus = {
  Received: 0,
  InProduction: 1,
  ReadyForDelivery: 2,
  Delivered: 3,
  Completed: 4,
  OnHold: 5,
  Remake: 6,
  Cancelled: 7,
} as const

export const ProductionStage = {
  Design: 1,
  Milling: 2,
  Layering: 3,
  Glazing: 4,
  QC: 5,
} as const

export const StageStatus = {
  NotStarted: 0,
  InProgress: 1,
  Completed: 2,
  RevisionRequired: 3,
  Skipped: 4,
} as const

export const ImpressionMode = {
  IntraoralDigitalScan: 0,
  GypsumCast: 1,
  DualArchWithBite: 2,
  SiliconeImpression: 3,
} as const

export const DeliveryMethod = {
  LabCourier: 0,
  Pickup: 1,
} as const

export const RemakeFaultParty = {
  None: 0,
  LabFault: 1,
  ClinicFault: 2,
} as const

export const AttachmentCategory = {
  IntraoralScan: 0,
  ClinicalPhoto: 1,
  RxPrescription: 2,
  DesignPreview: 3,
  DeliveryProof: 4,
  Other: 5,
} as const

export const InvoiceMode = {
  SingleCase: 0,
  Consolidated: 1,
} as const

export const InvoiceDocumentType = {
  Invoice: 0,
  CreditNote: 1,
  DebitNote: 2,
} as const

export const InvoiceStatus = {
  Draft: 0,
  Issued: 1,
  PartiallyPaid: 2,
  Paid: 3,
  Voided: 4,
} as const

export const PaymentMethod = {
  Cash: 0,
  InstaPay: 1,
  BankTransfer: 2,
  VodafoneCash: 3,
  Cheque: 4,
} as const

export const ExpenseCategory = {
  Materials: 0,
  Salaries: 1,
  Rent: 2,
  Utilities: 3,
  Maintenance: 4,
  Courier: 5,
  Other: 6,
} as const

export const PurchasePaymentStatus = {
  Unpaid: 0,
  PartiallyPaid: 1,
  Paid: 2,
} as const

export const StockMovementType = {
  PurchaseIn: 0,
  LabConsumptionOut: 1,
  Adjustment: 2,
} as const

export const PLATFORM_ROLES = [
  'PlatformAdmin',
  'PlatformOps',
  'PlatformBilling',
  'PlatformSupport',
] as const

export function isPlatformRole(role?: string | null): boolean {
  return Boolean(role && (PLATFORM_ROLES as readonly string[]).includes(role))
}

export const ROLE_LABELS: Record<string, { ar: string; en: string }> = {
  PlatformAdmin: { ar: 'صاحب المشروع (CEO)', en: 'Platform CEO' },
  PlatformOps: { ar: 'أدمن المنصة (Admin)', en: 'Platform Admin' },
  PlatformBilling: { ar: 'أدمن المنصة (تحصيل ومالية)', en: 'Platform Admin (Billing)' },
  PlatformSupport: { ar: 'أدمن المنصة (دعم فني)', en: 'Platform Admin (Support)' },
  LabOwner: { ar: 'صاحب المعمل', en: 'Lab Owner' },
  LabManager: { ar: 'مدير المعمل', en: 'Lab Manager' },
  Supervisor: { ar: 'مسئول توزيع الحالات', en: 'Dispatch Supervisor' },
  Receptionist: { ar: 'استقبال وإدخال حالات', en: 'Receptionist' },
  Technician: { ar: 'فني معمل', en: 'Lab Technician' },
  Accountant: { ar: 'محاسب', en: 'Accountant' },
  Courier: { ar: 'مندوب', en: 'Courier' },
  DataEntry: { ar: 'إدخال بيانات', en: 'Data Entry' },
  Milling: { ar: 'مسئول الخرط (Milling)', en: 'Milling Operator' },
}

export const CASE_STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  0: { ar: 'مُستلمة', en: 'Received', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-secondary)' },
  1: { ar: 'قيد التصنيع', en: 'In Production', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'جاهزة للتسليم', en: 'Ready', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  3: { ar: 'تم التسليم', en: 'Delivered', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  4: { ar: 'مكتملة', en: 'Completed', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  5: { ar: 'معلّقة', en: 'On Hold', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  6: { ar: 'إعادة تصنيع', en: 'Remake', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  7: { ar: 'ملغاة', en: 'Cancelled', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
}

export const STAGE_META: Record<number, { ar: string; en: string; code: string }> = {
  1: { ar: 'التصميم CAD', en: 'CAD Design', code: 'Design' },
  2: { ar: 'التفريز CAM', en: 'CAM Milling', code: 'Milling' },
  3: { ar: 'الطبقات / البورسلين', en: 'Layering / Porcelain', code: 'Layering' },
  4: { ar: 'الجليز', en: 'Glazing', code: 'Glazing' },
  5: { ar: 'الجودة QC', en: 'Quality QC', code: 'QC' },
}

export const STAGE_STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  0: { ar: 'لم تبدأ', en: 'Not Started', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
  1: { ar: 'جاري العمل', en: 'In Progress', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'مكتملة', en: 'Completed', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  3: { ar: 'تحتاج تعديل', en: 'Revision', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  4: { ar: 'تم التخطي', en: 'Skipped', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-subtle)' },
}

export const INVOICE_STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  0: { ar: 'مسودة', en: 'Draft', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
  1: { ar: 'صادرة', en: 'Issued', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'مدفوعة جزئياً', en: 'Partial', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  3: { ar: 'مدفوعة بالكامل', en: 'Paid', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  4: { ar: 'ملغاة', en: 'Voided', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
}

export const PURCHASE_STATUS_META: Record<number, { ar: string; en: string; bg: string; fg: string }> = {
  0: { ar: 'آجل (دين علينا)', en: 'Unpaid (On Credit)', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  1: { ar: 'مسددة جزئياً', en: 'Partial Paid', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  2: { ar: 'مدفوعة بالكامل', en: 'Paid in Full', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
}

export const PAYMENT_METHOD_LABELS: Record<number, { ar: string; en: string }> = {
  0: { ar: 'نقدي (كاش)', en: 'Cash' },
  1: { ar: 'إنستاباي (InstaPay)', en: 'InstaPay' },
  2: { ar: 'تحويل بنكي', en: 'Bank Transfer' },
  3: { ar: 'فودافون كاش', en: 'Vodafone Cash' },
  4: { ar: 'شيك', en: 'Cheque' },
}

export const EXPENSE_CATEGORY_LABELS: Record<number, { ar: string; en: string }> = {
  0: { ar: 'خامات (زيركون / إيماكس)', en: 'Lab Materials' },
  1: { ar: 'رواتب وعمولات فنيين', en: 'Technician Wages' },
  2: { ar: 'إيجار المعمل', en: 'Rent' },
  3: { ar: 'كهرباء ومرافق', en: 'Utilities' },
  4: { ar: 'صيانة أجهزة CAD/CAM', en: 'Equipment Maintenance' },
  5: { ar: 'شحن وتوصيل', en: 'Delivery & Shipping' },
  6: { ar: 'مصروفات أخرى', en: 'Other Expenses' },
}

export const IMPRESSION_LABELS: { value: number; ar: string; en: string }[] = [
  { value: 0, ar: 'مسح فموي رقمي (Intraoral Scan)', en: 'Intraoral Digital Scan' },
  { value: 1, ar: 'موديل جبس', en: 'Gypsum Cast' },
  { value: 2, ar: 'فكين مع تسجيل العضة', en: 'Dual Arch + Bite Registration' },
  { value: 3, ar: 'طبعة سيليكون', en: 'Silicone Impression' },
]

export const VITA_SHADES = [
  { code: 'A1', swatch: '#F6F1E4' },
  { code: 'A2', swatch: '#EFE6CE' },
  { code: 'A3', swatch: '#E6D6B3' },
  { code: 'A3.5', swatch: '#DEC89C' },
  { code: 'A4', swatch: '#D2B482' },
  { code: 'B1', swatch: '#F5F3E8' },
  { code: 'B2', swatch: '#ECE6CF' },
  { code: 'B3', swatch: '#E1D2AC' },
  { code: 'C1', swatch: '#E7E4D8' },
  { code: 'C2', swatch: '#DCD6C0' },
  { code: 'D2', swatch: '#E4DFCE' },
  { code: 'BL1', swatch: '#FFFFFF' },
  { code: 'BL2', swatch: '#FBFBF7' },
  { code: 'BL3', swatch: '#F6F4EA' },
  { code: 'BL4', swatch: '#F1ECD9' },
]

let globalFinanceMasked = false

export function setGlobalFinanceMasked(masked: boolean): void {
  globalFinanceMasked = masked
}

export function isGlobalFinanceMasked(): boolean {
  return globalFinanceMasked
}

export function fmtMoney(n: number | null | undefined, lang: Lang): string {
  if (globalFinanceMasked) return '••••••'
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  const rounded = Math.round(n * 100) / 100
  return `${rounded.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'ج.م' : 'EGP'}`
}

/** Dent ERP package prices are public: never masked by the lab's finance lock. */
export function fmtPrice(n: number, lang: Lang): string {
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'ج.م' : 'EGP'}`
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().slice(0, 10)
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
