import type { Lang } from '../i18n/translations'

export function pickLang<T>(lang: Lang, ar: T, en: T, fr?: T): T {
  if (lang === 'ar') return ar
  if (lang === 'fr') return fr ?? en
  return en
}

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
  Paused: 5,
  OnHold: 6,
  WaitingApproval: 7,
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
  SupplierFault: 3,
  PatientRelated: 4,
  CommercialDecision: 5,
  Other: 6,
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

export const ROLE_LABELS: Record<string, { ar: string; en: string; fr: string }> = {
  PlatformAdmin: { ar: 'صاحب المشروع (CEO)', en: 'Platform CEO', fr: 'PDG Plateforme' },
  PlatformOps: { ar: 'أدمن المنصة (Admin)', en: 'Platform Admin', fr: 'Admin Plateforme' },
  PlatformBilling: { ar: 'أدمن المنصة (تحصيل ومالية)', en: 'Platform Admin (Billing)', fr: 'Admin Facturation' },
  PlatformSupport: { ar: 'أدمن المنصة (دعم فني)', en: 'Platform Admin (Support)', fr: 'Admin Support' },
  LabOwner: { ar: 'صاحب المعمل', en: 'Lab Owner', fr: 'Propriétaire du Labo' },
  LabManager: { ar: 'مدير المعمل', en: 'Lab Manager', fr: 'Directeur du Labo' },
  Supervisor: { ar: 'مسئول توزيع الحالات', en: 'Dispatch Supervisor', fr: 'Superviseur Production' },
  Receptionist: { ar: 'استقبال وإدخال حالات', en: 'Receptionist', fr: 'Réceptionniste' },
  Technician: { ar: 'فني معمل', en: 'Lab Technician', fr: 'Prothésiste' },
  Accountant: { ar: 'محاسب', en: 'Accountant', fr: 'Comptable' },
  Courier: { ar: 'مندوب', en: 'Courier', fr: 'Coursier' },
  DataEntry: { ar: 'إدخال بيانات', en: 'Data Entry', fr: 'Opérateur de Saisie' },
  Milling: { ar: 'مسئول الخرط (Milling)', en: 'Milling Operator', fr: 'Opérateur Usinage FAO' },
}

export const CASE_STATUS_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  0: { ar: 'مُستلمة', en: 'Received', fr: 'Reçue', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-secondary)' },
  1: { ar: 'قيد التصنيع', en: 'In Production', fr: 'En fabrication', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'جاهزة للتسليم', en: 'Ready', fr: 'Prête', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  3: { ar: 'تم التسليم', en: 'Delivered', fr: 'Livrée', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  4: { ar: 'مكتملة', en: 'Completed', fr: 'Terminée', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  5: { ar: 'معلّقة', en: 'On Hold', fr: 'En attente', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  6: { ar: 'إعادة تصنيع', en: 'Remake', fr: 'Refabrication', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  7: { ar: 'ملغاة', en: 'Cancelled', fr: 'Annulée', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
}

export const STAGE_META: Record<number, { ar: string; en: string; fr: string; code: string }> = {
  1: { ar: 'التصميم CAD', en: 'CAD Design', fr: 'Conception CAO', code: 'Design' },
  2: { ar: 'التفريز CAM', en: 'CAM Milling', fr: 'Usinage FAO', code: 'Milling' },
  3: { ar: 'الطبقات / البورسلين', en: 'Layering / Porcelain', fr: 'Stratification', code: 'Layering' },
  4: { ar: 'الجليز', en: 'Glazing', fr: 'Glaçage', code: 'Glazing' },
  5: { ar: 'الجودة QC', en: 'Quality QC', fr: 'Contrôle Qualité', code: 'QC' },
}

export const STAGE_STATUS_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  0: { ar: 'لم تبدأ', en: 'Not Started', fr: 'Non démarrée', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
  1: { ar: 'جاري العمل', en: 'In Progress', fr: 'En cours', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'مكتملة', en: 'Completed', fr: 'Terminée', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  3: { ar: 'تحتاج تعديل', en: 'Revision', fr: 'Révision', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  4: { ar: 'تم التخطي', en: 'Skipped', fr: 'Ignorée', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-subtle)' },
  5: { ar: 'متوقفة مؤقتاً', en: 'Paused', fr: 'En pause', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  6: { ar: 'معلّقة', en: 'On Hold', fr: 'Suspendue', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  7: { ar: 'بانتظار الموافقة', en: 'Awaiting Approval', fr: 'En attente validation', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
}

export const INVOICE_STATUS_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  0: { ar: 'مسودة', en: 'Draft', fr: 'Brouillon', bg: 'var(--bg-surface-subtle)', fg: 'var(--ink-muted)' },
  1: { ar: 'صادرة', en: 'Issued', fr: 'Émise', bg: 'var(--bg-teal-tint)', fg: 'var(--brand-teal-ink)' },
  2: { ar: 'مدفوعة جزئياً', en: 'Partial', fr: 'Partielle', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  3: { ar: 'مدفوعة بالكامل', en: 'Paid', fr: 'Payée', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
  4: { ar: 'ملغاة', en: 'Voided', fr: 'Annulée', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
}

export const PURCHASE_STATUS_META: Record<number, { ar: string; en: string; fr: string; bg: string; fg: string }> = {
  0: { ar: 'آجل (دين علينا)', en: 'Unpaid (On Credit)', fr: 'Impayée', bg: 'var(--bg-coral-tint)', fg: 'var(--accent-coral-ink)' },
  1: { ar: 'مسددة جزئياً', en: 'Partial Paid', fr: 'Partiellement payée', bg: 'var(--semantic-warning-bg)', fg: 'var(--semantic-warning)' },
  2: { ar: 'مدفوعة بالكامل', en: 'Paid in Full', fr: 'Payée', bg: 'var(--semantic-success-bg)', fg: 'var(--semantic-success)' },
}

export const PAYMENT_METHOD_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  0: { ar: 'نقدي (كاش)', en: 'Cash', fr: 'Espèces' },
  1: { ar: 'إنستاباي (InstaPay)', en: 'InstaPay', fr: 'InstaPay' },
  2: { ar: 'تحويل بنكي', en: 'Bank Transfer', fr: 'Virement bancaire' },
  3: { ar: 'فودافون كاش', en: 'Vodafone Cash', fr: 'Vodafone Cash' },
  4: { ar: 'شيك', en: 'Cheque', fr: 'Chèque' },
}

export const EXPENSE_CATEGORY_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  0: { ar: 'خامات (زيركون / إيماكس)', en: 'Lab Materials', fr: 'Matériaux labo' },
  1: { ar: 'رواتب وعمولات فنيين', en: 'Technician Wages', fr: 'Salaires prothésistes' },
  2: { ar: 'إيجار المعمل', en: 'Rent', fr: 'Loyer' },
  3: { ar: 'كهرباء ومرافق', en: 'Utilities', fr: 'Services publics' },
  4: { ar: 'صيانة أجهزة CAD/CAM', en: 'Equipment Maintenance', fr: 'Maintenance CAO/FAO' },
  5: { ar: 'شحن وتوصيل', en: 'Delivery & Shipping', fr: 'Livraison' },
  6: { ar: 'مصروفات أخرى', en: 'Other Expenses', fr: 'Autres dépenses' },
}

export const IMPRESSION_LABELS: { value: number; ar: string; en: string; fr: string }[] = [
  { value: 0, ar: 'مسح فموي رقمي (Intraoral Scan)', en: 'Intraoral Digital Scan', fr: 'Empreinte optique numérique' },
  { value: 1, ar: 'موديل جبس', en: 'Gypsum Cast', fr: 'Modèle en plâtre' },
  { value: 2, ar: 'فكين مع تسجيل العضة', en: 'Dual Arch + Bite Registration', fr: 'Double arcade + occlusion' },
  { value: 3, ar: 'طبعة سيليكون', en: 'Silicone Impression', fr: 'Empreinte silicone' },
]

export const REMAKE_FAULT_LABELS: Record<number, { ar: string; en: string; fr: string }> = {
  0: { ar: 'غير محدد', en: 'None', fr: 'Non précisé' },
  1: { ar: 'خطأ معمل', en: 'Lab Fault', fr: 'Erreur laboratoire' },
  2: { ar: 'خطأ عيادة', en: 'Clinic Fault', fr: 'Erreur clinique' },
  3: { ar: 'خطأ مورد خارجي', en: 'Supplier Fault', fr: 'Erreur fournisseur' },
  4: { ar: 'طلب / سبب المريض', en: 'Patient Related', fr: 'Lié au patient' },
  5: { ar: 'قرار تجاري', en: 'Commercial Decision', fr: 'Décision commerciale' },
  6: { ar: 'أخرى', en: 'Other', fr: 'Autre' },
}

export const OUTSOURCING_STATUS_META: Record<number, { ar: string; en: string; fr: string; cls: string }> = {
  0: { ar: 'مسودة', en: 'Draft', fr: 'Brouillon', cls: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
  1: { ar: 'جاهز للإرسال', en: 'Prepared', fr: 'Préparé', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  2: { ar: 'تم الإرسال للمورد', en: 'Sent to Supplier', fr: 'Envoyé au fournisseur', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
  3: { ar: 'تم تأكيد المورد', en: 'Supplier Acknowledged', fr: 'Confirmé fournisseur', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  4: { ar: 'قيد التنفيذ الخارجي', en: 'In Progress', fr: 'En cours', cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' },
  5: { ar: 'استلام جزئي', en: 'Partially Received', fr: 'Partiellement reçu', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  6: { ar: 'تم الاستلام بالكامل', en: 'Received', fr: 'Reçu', cls: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300' },
  7: { ar: 'قيد فحص الجودة', en: 'Under QC Inspection', fr: 'En contrôle qualité', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300' },
  8: { ar: 'معتمد من الجودة', en: 'Quality Approved', fr: 'Qualité approuvée', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  9: { ar: 'مرفوض من الجودة', en: 'Quality Rejected', fr: 'Qualité rejetée', cls: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  10: { ar: 'مرتجع لإعادة التنفيذ', en: 'Returned for Rework', fr: 'Retourné pour reprise', cls: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
  11: { ar: 'مكتمل', en: 'Completed', fr: 'Terminé', cls: 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300' },
  12: { ar: 'ملغي', en: 'Cancelled', fr: 'Annulé', cls: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300' },
}

export interface VitaShadeOption {
  code: string
  swatch: string
  system: 'classical' | '3d-master'
  group?: string
}

export const VITA_CLASSICAL_SHADES: VitaShadeOption[] = [
  { code: 'A1', swatch: '#F6F1E4', system: 'classical', group: 'A' },
  { code: 'A2', swatch: '#EFE6CE', system: 'classical', group: 'A' },
  { code: 'A3', swatch: '#E6D6B3', system: 'classical', group: 'A' },
  { code: 'A3.5', swatch: '#DEC89C', system: 'classical', group: 'A' },
  { code: 'A4', swatch: '#D2B482', system: 'classical', group: 'A' },
  { code: 'B1', swatch: '#F5F3E8', system: 'classical', group: 'B' },
  { code: 'B2', swatch: '#ECE6CF', system: 'classical', group: 'B' },
  { code: 'B3', swatch: '#E1D2AC', system: 'classical', group: 'B' },
  { code: 'B4', swatch: '#D6C294', system: 'classical', group: 'B' },
  { code: 'C1', swatch: '#E7E4D8', system: 'classical', group: 'C' },
  { code: 'C2', swatch: '#DCD6C0', system: 'classical', group: 'C' },
  { code: 'C3', swatch: '#CFC6AC', system: 'classical', group: 'C' },
  { code: 'C4', swatch: '#BFB394', system: 'classical', group: 'C' },
  { code: 'D2', swatch: '#E4DFCE', system: 'classical', group: 'D' },
  { code: 'D3', swatch: '#D9CFB8', system: 'classical', group: 'D' },
  { code: 'D4', swatch: '#CFC2A3', system: 'classical', group: 'D' },
  { code: 'BL1', swatch: '#FFFFFF', system: 'classical', group: 'BL' },
  { code: 'BL2', swatch: '#FBFBF7', system: 'classical', group: 'BL' },
  { code: 'BL3', swatch: '#F6F4EA', system: 'classical', group: 'BL' },
  { code: 'BL4', swatch: '#F1ECD9', system: 'classical', group: 'BL' },
]

export const VITA_3D_MASTER_SHADES: VitaShadeOption[] = [
  { code: '0M1', swatch: '#FDFDFB', system: '3d-master', group: '0' },
  { code: '0M2', swatch: '#FAF9F4', system: '3d-master', group: '0' },
  { code: '0M3', swatch: '#F5F2E9', system: '3d-master', group: '0' },
  { code: '1M1', swatch: '#F4F0E2', system: '3d-master', group: '1' },
  { code: '1M2', swatch: '#EFE7D0', system: '3d-master', group: '1' },
  { code: '2L1.5', swatch: '#EBE2C7', system: '3d-master', group: '2' },
  { code: '2L2.5', swatch: '#E5D8B3', system: '3d-master', group: '2' },
  { code: '2M1', swatch: '#ECE6D6', system: '3d-master', group: '2' },
  { code: '2M2', swatch: '#E8DCB9', system: '3d-master', group: '2' },
  { code: '2M3', swatch: '#E1CF9E', system: '3d-master', group: '2' },
  { code: '2R1.5', swatch: '#EBDFC6', system: '3d-master', group: '2' },
  { code: '2R2.5', swatch: '#E4D2AD', system: '3d-master', group: '2' },
  { code: '3L1.5', swatch: '#DFD2B0', system: '3d-master', group: '3' },
  { code: '3L2.5', swatch: '#D7C599', system: '3d-master', group: '3' },
  { code: '3M1', swatch: '#E2D9C2', system: '3d-master', group: '3' },
  { code: '3M2', swatch: '#DCCBA4', system: '3d-master', group: '3' },
  { code: '3M3', swatch: '#D4BE89', system: '3d-master', group: '3' },
  { code: '3R1.5', swatch: '#DFCEAC', system: '3d-master', group: '3' },
  { code: '3R2.5', swatch: '#D6BF93', system: '3d-master', group: '3' },
  { code: '4L1.5', swatch: '#D1C099', system: '3d-master', group: '4' },
  { code: '4L2.5', swatch: '#C7B080', system: '3d-master', group: '4' },
  { code: '4M1', swatch: '#D5C9AE', system: '3d-master', group: '4' },
  { code: '4M2', swatch: '#CCB88E', system: '3d-master', group: '4' },
  { code: '4M3', swatch: '#C2A875', system: '3d-master', group: '4' },
  { code: '4R1.5', swatch: '#D0BA94', system: '3d-master', group: '4' },
  { code: '4R2.5', swatch: '#C6A979', system: '3d-master', group: '4' },
  { code: '5M1', swatch: '#C4B493', system: '3d-master', group: '5' },
  { code: '5M2', swatch: '#B8A074', system: '3d-master', group: '5' },
  { code: '5M3', swatch: '#AC8E5B', system: '3d-master', group: '5' },
]

export const VITA_SHADES: VitaShadeOption[] = [...VITA_CLASSICAL_SHADES, ...VITA_3D_MASTER_SHADES]

export function isVita3dMasterShade(code: string | null | undefined): boolean {
  if (!code) return false
  return VITA_3D_MASTER_SHADES.some((s) => s.code.toUpperCase() === code.trim().toUpperCase())
}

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
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US'
  return `${rounded.toLocaleString(locale, { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'ج.م' : 'EGP'}`
}

/** Denttag package prices are public: never masked by the lab's finance lock. */
export function fmtPrice(n: number, lang: Lang): string {
  const locale = lang === 'fr' ? 'fr-FR' : 'en-US'
  return `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} ${lang === 'ar' ? 'ج.م' : 'EGP'}`
}

/** Labs work on Cairo time; dates show the lab's calendar day, not the UTC one (the server's LabClock agrees). */
const LAB_TIME_ZONE = 'Africa/Cairo'

export function fmtDate(iso: string | null | undefined, lang?: Lang): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  if (lang === 'fr') return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: LAB_TIME_ZONE })
  // en-CA formats as YYYY-MM-DD.
  return d.toLocaleDateString('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: LAB_TIME_ZONE })
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}
