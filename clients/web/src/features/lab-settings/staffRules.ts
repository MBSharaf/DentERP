import type { UserPermissions } from '../../api/client'

/** The built-in production stages a service or a technician can be limited to. */
export const STAGE_OPTIONS = [
  { code: 'Design', ar: 'التصميم CAD', en: 'CAD Design' },
  { code: 'Milling', ar: 'التفريز CAM', en: 'CAM Milling' },
  { code: 'Layering', ar: 'الطبقات / البورسلين', en: 'Layering / Porcelain' },
  { code: 'Glazing', ar: 'الجليز', en: 'Glazing' },
  { code: 'QC', ar: 'الجودة QC', en: 'Quality QC' },
] as const

export const ALL_STAGES_CSV = STAGE_OPTIONS.map((s) => s.code).join(',')
export const CATEGORY_PRESETS = ['زيركون', 'إيماكس', 'بورسلين', 'فينير', 'زراعة', 'متحرك', 'مؤقت', 'Mockup']
export const MIN_PASSWORD_LENGTH = 8

/** Roles a lab owner can give; the owner role itself is never assigned from here. */
export const STAFF_ROLE_OPTIONS = [
  { value: 'Technician', ar: 'فني معمل (Technician)', en: 'Technician' },
  { value: 'Supervisor', ar: 'مسئول توزيع الحالات (Supervisor)', en: 'Dispatch Supervisor' },
  { value: 'LabManager', ar: 'مدير المعمل (LabManager)', en: 'Lab Manager' },
  { value: 'Accountant', ar: 'محاسب (Accountant)', en: 'Accountant' },
  { value: 'Receptionist', ar: 'استقبال (Receptionist)', en: 'Receptionist' },
  { value: 'DataEntry', ar: 'إدخال بيانات (Data Entry)', en: 'Data Entry' },
  { value: 'Milling', ar: 'مسئول الخرط (Milling)', en: 'Milling Operator' },
] as const

export const PERMISSION_LABELS: { key: keyof UserPermissions; ar: string; en: string }[] = [
  { key: 'onlyAssignedCases', ar: 'يرى حالاته المعيّنة له فقط', en: 'Only Assigned Cases' },
  { key: 'canViewAllCases', ar: 'عرض كل حالات المعمل', en: 'View All Lab Cases' },
  { key: 'canCreateCases', ar: 'تسجيل حالات جديدة', en: 'Create New Cases' },
  { key: 'canEditCases', ar: 'تعديل تفاصيل الحالات', en: 'Edit Case Details' },
  { key: 'canDeleteCases', ar: 'حذف الحالات', en: 'Delete Cases' },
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

const NONE: UserPermissions = {
  canViewAllCases: false,
  canCreateCases: false,
  canAssignTechnicians: false,
  canManageCatalog: false,
  canManageDoctors: false,
  canManageInvoices: false,
  canManageInventory: false,
  canViewFinance: false,
  canViewPrices: false,
  onlyAssignedCases: false,
}

const FULL: UserPermissions = {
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
  canEditCases: true,
  canDeleteCases: true,
}

/** Starting permissions for each role; the owner can still tick or untick any of them. */
const ROLE_DEFAULTS: Record<string, UserPermissions> = {
  LabOwner: FULL,
  LabManager: FULL,
  Supervisor: { ...NONE, canViewAllCases: true, canCreateCases: true, canAssignTechnicians: true, canManageDoctors: true },
  Accountant: { ...NONE, canViewAllCases: true, canManageDoctors: true, canManageInvoices: true, canManageInventory: true, canViewFinance: true, canViewPrices: true },
  Receptionist: { ...NONE, canViewAllCases: true, canCreateCases: true, canManageDoctors: true },
  DataEntry: { ...NONE, canViewAllCases: true, canCreateCases: true, canManageDoctors: true },
  Milling: { ...NONE, canViewAllCases: true, canManageBlocks: true, canLinkCaseBlocks: true, canEditCases: false, canDeleteCases: false },
  Technician: { ...NONE, onlyAssignedCases: true },
}

export function defaultPermissionsForRole(role: string): UserPermissions {
  return { ...(ROLE_DEFAULTS[role] ?? ROLE_DEFAULTS.Technician) }
}

/** Adds the code to a comma-separated list, or removes it when already there. */
export function toggleCsv(csv: string, code: string): string {
  const parts = csv
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  return (parts.includes(code) ? parts.filter((x) => x !== code) : [...parts, code]).join(',')
}

export const csvHas = (csv: string, code: string) =>
  csv
    .split(',')
    .map((x) => x.trim())
    .includes(code)
