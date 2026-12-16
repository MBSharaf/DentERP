import {
  type AppNotificationItem,
  type CeoDashboardData,
  type GraceRequestSummary,
  type NotificationsFeed,
  type CheckoutStatus,
  type PlatformAnnouncementItem,
  type PlatformAuditLogItem,
  type PlatformFinanceSummary,
  type PlatformGlobalSearchResult,
  type PlatformPermissions,
  type PlatformStaffItem,
  type PromoCodeItem,
  type PromoValidationResult,
  type StoredAuth,
  type SubscriptionPaymentRecord,
  type SubscriptionPlan,
  type SupportTicketDetail,
  type SupportTicketSummary,
  type TenantProfile360,
  type TenantSubscription,
  type UserPermissions,
} from './client'
import {
  CaseStatus,
  ExpenseCategory,
  InvoiceMode,
  InvoiceStatus,
  PaymentMethod,
  ProductionStage,
  PurchasePaymentStatus,
  StageStatus,
  StockMovementType,
} from './enums'

const PREVIEW_DB_KEY = 'denttag_preview_db_v1'

// Mirrors SubscriptionPlanCatalog.FlashSaleEndsAtUtc (midnight Cairo, 31 Dec 2026)
const DEMO_FLASH_SALE_END = '2026-12-31T22:00:00Z'
const AVAILABLE_PLANS: SubscriptionPlan[] = [
  { code: 'QUARTERLY', nameAr: 'باقة 3 شهور', nameEn: '3-Month Plan', durationDays: 120, months: 4, priceEgp: 4700, savingsEgp: 1550, basePriceEgp: 6250, discountPercent: 25, paidMonths: 3, freeMonths: 1, badgeAr: 'خصم 25% + شهر مجاناً', badgeEn: '25% off + 1 month free', offerEndsAtUtc: DEMO_FLASH_SALE_END },
  { code: 'SEMIANNUAL', nameAr: 'باقة 6 شهور', nameEn: '6-Month Plan', durationDays: 240, months: 8, priceEgp: 9000, savingsEgp: 3000, basePriceEgp: 12000, discountPercent: 25, paidMonths: 6, freeMonths: 2, badgeAr: 'خصم 25% + شهرين مجاناً', badgeEn: '25% off + 2 months free', offerEndsAtUtc: DEMO_FLASH_SALE_END },
  { code: 'ANNUAL', nameAr: 'الباقة السنوية', nameEn: 'Annual Plan', durationDays: 455, months: 15, priceEgp: 18750, savingsEgp: 6250, basePriceEgp: 25000, discountPercent: 25, paidMonths: 12, freeMonths: 3, badgeAr: 'الأكثر توفيراً · خصم 25% + 3 شهور مجاناً', badgeEn: 'Best value · 25% off + 3 months free', offerEndsAtUtc: DEMO_FLASH_SALE_END },
]

const FULL_LAB_PERMS: UserPermissions = {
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
}

const SUPERVISOR_PERMS: UserPermissions = {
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

const TECH_PERMS: UserPermissions = {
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

const CEO_PLATFORM_PERMS: PlatformPermissions = {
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
}

const OPS_PLATFORM_PERMS: PlatformPermissions = {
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
}

interface PreviewUser {
  id: string
  tenantId: string | null
  fullName: string
  email: string
  phone: string
  password: string
  role: string
  isActive: boolean
  canViewPrices: boolean
  specialtyLabel: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  permissions?: UserPermissions
  platformPermissions?: PlatformPermissions
  createdAtUtc: string
}

interface PreviewTenant {
  id: string
  slug: string
  nameAr: string
  nameEn: string
  taglineAr: string
  taglineEn: string
  governorate: string
  city: string
  address: string
  phonePrimary: string
  phoneSecondary: string
  whatsApp: string
  email: string
  website: string
  commercialRegister: string
  invoicePrefix: string
  casePrefix: string
  invoiceFooterAr: string
  invoiceFooterEn: string
  hasLogo: boolean
  hasStamp: boolean
  ownerFullName: string
  ownerEmail: string
  ownerPhone: string
  subscriptionPlanCode: string
  subscriptionPlan: string
  subscriptionPlanEn: string
  monthlyPriceEgp: number
  subscriptionStatus: number // 0=Trial, 1=Active, 2=Grace, 3=Expired, 4=Suspended
  isTrial: boolean
  isExpired: boolean
  isInGracePeriod: boolean
  graceDaysGranted: number
  graceUsedInCurrentCycle: boolean
  trialStartedAtUtc: string
  subscriptionEndsAtUtc: string
  lastRenewalReference?: string | null
  isActive: boolean
  isPhoneVerified: boolean
  isEmailVerified: boolean
  termsAcceptedAtUtc: string
  termsVersion: string
  createdAtUtc: string
  nextCaseSeq: number
  nextInvoiceSeq: number
  nextPurchaseSeq: number
  paymentInstructions: { method: string; details: string }[]
  customInvoiceFields: { key: string; labelAr: string; labelEn: string; value: string }[]
  displayOptions: {
    showPatientName: boolean
    showTeethFdi: boolean
    showShade: boolean
    showStamp: boolean
    showPaymentInstructions: boolean
    showQrCode: boolean
  }
}

interface PreviewService {
  id: string
  tenantId: string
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

interface PreviewClinic {
  id: string
  name: string
  governorate: string
  city: string
  address: string
  phone?: string | null
  isDefault: boolean
}

interface PreviewDoctor {
  id: string
  tenantId: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  whatsApp?: string | null
  openingBalance: number
  clinics: PreviewClinic[]
  customPrices: Record<string, number>
}

interface PreviewCaseStage {
  id: string
  stage: number
  sortOrder: number
  status: number
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  completedByUserName?: string | null
  notes: string
  completedAtUtc?: string | null
}

interface PreviewCaseAttachment {
  id: string
  originalFileName: string
  contentType: string
  extension: string
  sizeBytes: number
  uploadedByName: string
  uploadedAtUtc: string
  kind: 'stl' | 'image' | 'pdf' | 'other'
  dataBase64?: string
}

interface PreviewCase {
  id: string
  tenantId: string
  caseNumber: string
  doctorId: string
  clinicId?: string | null
  patientName: string
  pickupAddress: string
  dueDateUtc: string
  isUrgent: boolean
  isMockup: boolean
  notes: string
  shadeDiagramImageBase64?: string | null
  shadeDiagramNotesJson?: string | null
  status: number
  subtotal: number
  discountAmount: number
  totalAmount: number
  advanceDepositAmount: number
  invoiceId?: string | null
  invoiceNumber?: string | null
  parentCaseId?: string | null
  remakeReason?: string | null
  remakeFaultParty?: number
  originalResponsibleTechnicianId?: string | null
  originalResponsibleTechnicianName?: string | null
  originalStageAttributionJson?: string | null
  createdAtUtc: string
  items: {
    id: string
    labServiceId: string
    category: string
    serviceNameAr: string
    serviceNameEn: string
    toothNumbersCsv: string
    unitCount: number
    shade: string
    unitPrice: number
    lineTotal: number
  }[]
  stages: PreviewCaseStage[]
  attachments: PreviewCaseAttachment[]
  history: {
    id: string
    actorName: string
    action: string
    details?: string | null
    createdAtUtc: string
  }[]
}

interface PreviewInvoice {
  id: string
  tenantId: string
  invoiceNumber: string
  invoiceMode: number
  documentType: number
  doctorId: string
  issueDateUtc: string
  dueDateUtc: string
  status: number
  totalAmount: number
  paidAmount: number
  caseIds: string[]
  lineCount: number
  voidReason?: string | null
}

interface PreviewPayment {
  id: string
  tenantId: string
  receiptNumber: string
  doctorId: string
  paymentDateUtc: string
  method: number
  amount: number
  unallocatedAmount: number
  referenceNumber?: string | null
  isReversed: boolean
}

interface PreviewExpense {
  id: string
  tenantId: string
  category: number
  accountCode: string
  vendorName: string
  description: string
  amount: number
  paymentMethod: number
  expenseDateUtc: string
  isReversed?: boolean
  reversedAtUtc?: string | null
  reversalReason?: string | null
  reversedByName?: string | null
}

interface PreviewSupplier {
  id: string
  tenantId: string
  name: string
  phone?: string | null
  address?: string | null
  openingBalance: number
  totalPaid: number
}

interface PreviewInventoryItem {
  id: string
  tenantId: string
  name: string
  category: string
  unit: string
  supplierId: string
  supplierName: string
  unitCost: number
  quantityOnHand: number
  reorderLevel: number
  shadeOrSpec?: string | null
  batchNumber?: string | null
}

interface PreviewPurchase {
  id: string
  tenantId: string
  purchaseNumber: string
  supplierId: string
  supplierName: string
  purchaseDateUtc: string
  supplierInvoiceRef?: string | null
  totalAmount: number
  paidAmount: number
  paymentMethod: number
  notes?: string | null
  lines: { id: string; productName: string; unit: string; quantity: number; unitPrice: number; lineTotal: number }[]
}

interface PreviewStockMovement {
  id: string
  tenantId: string
  productName: string
  movementType: number
  quantityDelta: number
  unitCost: number
  reference?: string | null
  notes?: string | null
  actorName: string
  createdAtUtc: string
}

interface PreviewTechConfig {
  tenantId: string
  technicianUserId: string
  payModel: number
  baseMonthlySalary: number
  defaultRatePerUnit: number
  serviceRates: Record<string, number>
  remakePenaltyModel: number
  remakePenaltyValue: number
  notes?: string | null
}

interface PreviewTechSettlement {
  id: string
  tenantId: string
  technicianUserId: string
  technicianName: string
  periodStartUtc: string
  periodEndUtc: string
  totalCases: number
  totalUnits: number
  remakesCaused: number
  qualityRatePercent: number
  netPayoutAmount: number
  postedByName: string
  postedAtUtc: string
}

interface PreviewResetRequest {
  id: string
  tenantId: string | null
  userId: string
  userFullName: string
  userRole: string
  email: string
  requestedPhone: string
  status: string // Pending | CodeIssued | Completed
  code?: string | null
  failedAttempts: number
  issuedByName?: string | null
  expiresAtUtc: string
  createdAtUtc: string
}

interface PreviewDb {
  version: number
  tenants: PreviewTenant[]
  users: PreviewUser[]
  services: PreviewService[]
  doctors: PreviewDoctor[]
  cases: PreviewCase[]
  invoices: PreviewInvoice[]
  payments: PreviewPayment[]
  expenses: PreviewExpense[]
  suppliers: PreviewSupplier[]
  inventoryItems: PreviewInventoryItem[]
  purchases: PreviewPurchase[]
  movements: PreviewStockMovement[]
  techConfigs: PreviewTechConfig[]
  techSettlements: PreviewTechSettlement[]
  subscriptionPayments: (SubscriptionPaymentRecord & { tenantId: string })[]
  checkouts: (CheckoutStatus & { tenantId: string })[]
  graceRequests: GraceRequestSummary[]
  promoCodes: PromoCodeItem[]
  announcements: PlatformAnnouncementItem[]
  tickets: SupportTicketDetail[]
  notifications: (AppNotificationItem & { targetScope: 'platform' | string })[]
  auditLogs: PlatformAuditLogItem[]
  costCenters?: { id: string; tenantId: string; code: string; name: string; isActive: boolean }[]
  ledgerAccounts?: { tenantId: string; code: string; nameAr: string; nameEn: string; accountType: number }[]
  manualJournals?: PreviewJournal[]
  periodLocks?: Record<string, { lockedThrough: string | null; lockedAtUtc: string | null; lockedByName: string | null }>
  resetRequests: PreviewResetRequest[]
  /** Doctor portal state; optional so previews saved before the portal existed keep loading. */
  portalLinks?: PreviewPortalLink[]
  portalSettings?: Record<string, PreviewPortalSettings>
  portalMessages?: PreviewPortalMessage[]
  /** Treasury state; optional so previews saved before treasury existed keep loading. */
  treasury?: PreviewTreasury[]
}

interface PreviewTreasuryEntry {
  id: string
  dateUtc: string
  sourceType: string
  description: string
  /** Signed amount per treasury account (0 cash, 1 wallets, 2 bank). */
  amounts: Partial<Record<number, number>>
}

interface PreviewTreasury {
  tenantId: string
  entries: PreviewTreasuryEntry[]
  opening: { cash: number; wallets: number; bank: number; startDate: string | null }
  closes: { id: string; date: string; openingBalance: number; cashIn: number; cashOut: number; expectedBalance: number; countedBalance: number; difference: number; notes: string | null; closedByName: string; closedAtUtc: string }[]
}

interface PreviewPortalLink {
  id: string
  tenantId: string
  doctorId: string
  token: string
  expiresAtUtc: string
  createdAtUtc: string
  createdByName: string
  revoked: boolean
  accessCount: number
  lastAccessedAtUtc?: string | null
}

interface PreviewPortalSettings {
  showProductionTimeline: boolean
  showPatientInformation: boolean
  showDesigns: boolean
  allowFileDownloads: boolean
  allowComments: boolean
  allowModificationRequests: boolean
  allowDesignApproval: boolean
  showDeliveredCases: boolean
}

interface PreviewPortalMessage {
  id: string
  caseId: string
  senderType: number
  senderName: string
  body: string
  createdAtUtc: string
}

function isoOffsetDays(days: number, hour = 10): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + days)
  d.setUTCHours(hour, 0, 0, 0)
  return d.toISOString()
}

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

function buildInitialDb(): PreviewDb {

  const tenants: PreviewTenant[] = [
    {
      id: 'tenant-nile',
      slug: 'nile-digital-lab',
      nameAr: 'معمل النيل الرقمي للأسنان',
      nameEn: 'Nile Digital Dental Lab',
      taglineAr: 'دقة CAD/CAM وجودة سيراميك عالمية',
      taglineEn: 'Precision CAD/CAM & Aesthetic Ceramics',
      governorate: 'القاهرة',
      city: 'مدينة نصر',
      address: '14 شارع عباس العقاد، الدور الرابع، مدينة نصر',
      phonePrimary: '01012345678',
      phoneSecondary: '0222749011',
      whatsApp: '01012345678',
      email: 'info@nilelab.eg',
      website: 'https://nilelab.eg',
      commercialRegister: '98412',
      invoicePrefix: 'INV-NDL',
      casePrefix: 'NDL',
      invoiceFooterAr: 'شكراً لتعاملكم مع معمل النيل الرقمي — الضمان 5 سنوات على تركيبات الزيركون.',
      invoiceFooterEn: 'Thank you for partnering with Nile Digital Lab — 5-year Zirconia warranty.',
      hasLogo: true,
      hasStamp: true,
      ownerFullName: 'م. طارق الشناوي',
      ownerEmail: 'owner@nilelab.eg',
      ownerPhone: '01012345678',
      subscriptionPlanCode: 'MONTHLY',
      subscriptionPlan: 'الباقة الشهرية',
      subscriptionPlanEn: 'Monthly Plan',
      monthlyPriceEgp: 2000,
      subscriptionStatus: 1,
      isTrial: false,
      isExpired: false,
      isInGracePeriod: false,
      graceDaysGranted: 0,
      graceUsedInCurrentCycle: false,
      trialStartedAtUtc: isoOffsetDays(-52),
      subscriptionEndsAtUtc: isoOffsetDays(23),
      lastRenewalReference: 'IPN-9948217',
      isActive: true,
      isPhoneVerified: true,
      isEmailVerified: true,
      termsAcceptedAtUtc: isoOffsetDays(-52),
      termsVersion: '2026-12-v1',
      createdAtUtc: isoOffsetDays(-52),
      nextCaseSeq: 107,
      nextInvoiceSeq: 204,
      nextPurchaseSeq: 14,
      paymentInstructions: [
        { method: 'InstaPay', details: 'nilelab@instapay — م. طارق الشناوي' },
        { method: 'Vodafone Cash', details: '01012345678' },
      ],
      customInvoiceFields: [
        { key: 'warranty', labelAr: 'الضمان', labelEn: 'Warranty', value: '5 سنوات ضد الكسر' },
      ],
      displayOptions: {
        showPatientName: true,
        showTeethFdi: true,
        showShade: true,
        showStamp: true,
        showPaymentInstructions: true,
        showQrCode: true,
      },
    },
    {
      id: 'tenant-cairo',
      slug: 'cairo-precision-lab',
      nameAr: 'معمل القاهرة الدقيق',
      nameEn: 'Cairo Precision Dental Lab',
      taglineAr: 'خبرة 15 عاماً في التركيبات الثابتة والزراعة',
      taglineEn: '15 Years in Fixed Prosthodontics & Implants',
      governorate: 'الجيزة',
      city: 'الدقي',
      address: '28 شارع التحرير، برج الأطباء، الدقي',
      phonePrimary: '01122334455',
      phoneSecondary: '0233381200',
      whatsApp: '01122334455',
      email: 'contact@cairolab.eg',
      website: '',
      commercialRegister: '64201',
      invoicePrefix: 'INV-CPL',
      casePrefix: 'CPL',
      invoiceFooterAr: 'معمل القاهرة الدقيق — الدقي.',
      invoiceFooterEn: 'Cairo Precision Lab — Dokki.',
      hasLogo: true,
      hasStamp: false,
      ownerFullName: 'د. عمر عبد العزيز',
      ownerEmail: 'owner@cairolab.eg',
      ownerPhone: '01122334455',
      subscriptionPlanCode: 'TRIAL',
      subscriptionPlan: 'فترة تجريبية مجانية (شهر)',
      subscriptionPlanEn: '30-Day Free Trial',
      monthlyPriceEgp: 2000,
      subscriptionStatus: 0,
      isTrial: true,
      isExpired: false,
      isInGracePeriod: false,
      graceDaysGranted: 0,
      graceUsedInCurrentCycle: false,
      trialStartedAtUtc: isoOffsetDays(-26),
      subscriptionEndsAtUtc: isoOffsetDays(4),
      lastRenewalReference: null,
      isActive: true,
      isPhoneVerified: true,
      isEmailVerified: false,
      termsAcceptedAtUtc: isoOffsetDays(-26),
      termsVersion: '2026-12-v1',
      createdAtUtc: isoOffsetDays(-26),
      nextCaseSeq: 43,
      nextInvoiceSeq: 12,
      nextPurchaseSeq: 5,
      paymentInstructions: [{ method: 'InstaPay', details: 'cairolab@instapay' }],
      customInvoiceFields: [],
      displayOptions: {
        showPatientName: true,
        showTeethFdi: true,
        showShade: true,
        showStamp: false,
        showPaymentInstructions: true,
        showQrCode: true,
      },
    },
    {
      id: 'tenant-alex',
      slug: 'alex-cadcam-lab',
      nameAr: 'معمل الإسكندرية الرقمي CAD/CAM',
      nameEn: 'Alexandria Digital CAD/CAM Lab',
      taglineAr: 'أحدث تقنيات التصميم الرقمي بالإسكندرية',
      taglineEn: 'Digital Dental Craftsmanship in Alexandria',
      governorate: 'الإسكندرية',
      city: 'سموحة',
      address: 'شارع فوزي معاذ، برج السرايا، سموحة',
      phonePrimary: '01288990011',
      phoneSecondary: '',
      whatsApp: '01288990011',
      email: 'info@alexlab.eg',
      website: '',
      commercialRegister: '',
      invoicePrefix: 'INV-ALX',
      casePrefix: 'ALX',
      invoiceFooterAr: 'معمل الإسكندرية الرقمي.',
      invoiceFooterEn: 'Alexandria Digital Lab.',
      hasLogo: true,
      hasStamp: true,
      ownerFullName: 'م. حازم الجندي',
      ownerEmail: 'owner@alexlab.eg',
      ownerPhone: '01288990011',
      subscriptionPlanCode: 'SEMIANNUAL',
      subscriptionPlan: 'باقة 6 شهور',
      subscriptionPlanEn: '6-Month Plan',
      monthlyPriceEgp: 2000,
      subscriptionStatus: 1,
      isTrial: false,
      isExpired: false,
      isInGracePeriod: false,
      graceDaysGranted: 0,
      graceUsedInCurrentCycle: false,
      trialStartedAtUtc: isoOffsetDays(-85),
      subscriptionEndsAtUtc: isoOffsetDays(125),
      lastRenewalReference: 'BNK-2026-4410',
      isActive: true,
      isPhoneVerified: true,
      isEmailVerified: true,
      termsAcceptedAtUtc: isoOffsetDays(-85),
      termsVersion: '2026-12-v1',
      createdAtUtc: isoOffsetDays(-85),
      nextCaseSeq: 215,
      nextInvoiceSeq: 88,
      nextPurchaseSeq: 19,
      paymentInstructions: [],
      customInvoiceFields: [],
      displayOptions: {
        showPatientName: true,
        showTeethFdi: true,
        showShade: true,
        showStamp: true,
        showPaymentInstructions: true,
        showQrCode: true,
      },
    },
  ]

  const users: PreviewUser[] = [
    {
      id: 'user-ceo',
      tenantId: null,
      fullName: 'م. محمد شرف (صاحب المشروع)',
      email: 'admin@denttag.eg',
      phone: '01000000001',
      password: 'Admin@12345',
      role: 'PlatformAdmin',
      isActive: true,
      canViewPrices: true,
      specialtyLabel: 'Platform CEO',
      allowedStagesCsv: '',
      allowedCategoriesCsv: '',
      platformPermissions: { ...CEO_PLATFORM_PERMS },
      createdAtUtc: isoOffsetDays(-90),
    },
    {
      id: 'user-ops',
      tenantId: null,
      fullName: 'أ. سلمى حسام (أدمن المنصة)',
      email: 'ops@denttag.eg',
      phone: '01000000002',
      password: 'Admin@12345',
      role: 'PlatformOps',
      isActive: true,
      canViewPrices: true,
      specialtyLabel: 'Platform Operations, Billing & Support',
      allowedStagesCsv: '',
      allowedCategoriesCsv: '',
      platformPermissions: { ...OPS_PLATFORM_PERMS },
      createdAtUtc: isoOffsetDays(-60),
    },
    {
      id: 'user-nile-owner',
      tenantId: 'tenant-nile',
      fullName: 'م. طارق الشناوي',
      email: 'owner@nilelab.eg',
      phone: '01012345678',
      password: 'Denttag@123',
      role: 'LabOwner',
      isActive: true,
      canViewPrices: true,
      specialtyLabel: 'إدارة المعمل',
      allowedStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      allowedCategoriesCsv: '',
      permissions: { ...FULL_LAB_PERMS },
      createdAtUtc: isoOffsetDays(-52),
    },
    {
      id: 'user-nile-sup',
      tenantId: 'tenant-nile',
      fullName: 'أ. مصطفى الجمال',
      email: 'supervisor@nilelab.eg',
      phone: '01022334411',
      password: 'Denttag@123',
      role: 'Supervisor',
      isActive: true,
      canViewPrices: false,
      specialtyLabel: 'مسئول توزيع ومتابعة الإنتاج',
      allowedStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      allowedCategoriesCsv: '',
      permissions: { ...SUPERVISOR_PERMS },
      createdAtUtc: isoOffsetDays(-45),
    },
    {
      id: 'user-nile-tech1',
      tenantId: 'tenant-nile',
      fullName: 'م. كريم عادل',
      email: 'porcelain@nilelab.eg',
      phone: '01055667788',
      password: 'Denttag@123',
      role: 'Technician',
      isActive: true,
      canViewPrices: false,
      specialtyLabel: 'فني بورسلين وإيماكس وجليز',
      allowedStagesCsv: 'Layering,Glazing,QC',
      allowedCategoriesCsv: 'زيركون,إيماكس,بورسلين,فينير',
      permissions: { ...TECH_PERMS },
      createdAtUtc: isoOffsetDays(-44),
    },
    {
      id: 'user-nile-tech2',
      tenantId: 'tenant-nile',
      fullName: 'م. زياد محمود',
      email: 'cadcam@nilelab.eg',
      phone: '01099887766',
      password: 'Denttag@123',
      role: 'Technician',
      isActive: true,
      canViewPrices: false,
      specialtyLabel: 'فني تصميم Exocad وتفريز CAM',
      allowedStagesCsv: 'Design,Milling,QC',
      allowedCategoriesCsv: 'زيركون,إيماكس,زراعة,Mockup',
      permissions: { ...TECH_PERMS },
      createdAtUtc: isoOffsetDays(-40),
    },
    {
      id: 'user-nile-tech3',
      tenantId: 'tenant-nile',
      fullName: 'م. ياسمين نبيل',
      email: 'qc@nilelab.eg',
      phone: '01033445599',
      password: 'Denttag@123',
      role: 'Technician',
      isActive: true,
      canViewPrices: false,
      specialtyLabel: 'فني فحص جودة QC وفينير',
      allowedStagesCsv: 'Glazing,QC',
      allowedCategoriesCsv: 'زيركون,إيماكس,فينير',
      permissions: { ...TECH_PERMS },
      createdAtUtc: isoOffsetDays(-30),
    },
    {
      id: 'user-cairo-owner',
      tenantId: 'tenant-cairo',
      fullName: 'د. عمر عبد العزيز',
      email: 'owner@cairolab.eg',
      phone: '01122334455',
      password: 'Denttag@123',
      role: 'LabOwner',
      isActive: true,
      canViewPrices: true,
      specialtyLabel: 'صاحب المعمل',
      allowedStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      allowedCategoriesCsv: '',
      permissions: { ...FULL_LAB_PERMS },
      createdAtUtc: isoOffsetDays(-26),
    },
    {
      id: 'user-cairo-tech1',
      tenantId: 'tenant-cairo',
      fullName: 'م. أحمد صبحي',
      email: 'tech@cairolab.eg',
      phone: '01177889900',
      password: 'Denttag@123',
      role: 'Technician',
      isActive: true,
      canViewPrices: false,
      specialtyLabel: 'فني زيركون وتفريز',
      allowedStagesCsv: 'Design,Milling,Glazing',
      allowedCategoriesCsv: 'زيركون,إيماكس',
      permissions: { ...TECH_PERMS },
      createdAtUtc: isoOffsetDays(-20),
    },
  ]

  const services: PreviewService[] = [
    {
      id: 'svc-n1',
      tenantId: 'tenant-nile',
      category: 'زيركون',
      nameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
      nameEn: 'German 3D Multilayer Zirconia',
      unitType: 0,
      defaultPrice: 1200,
      estimatedDays: 3,
      defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'svc-n2',
      tenantId: 'tenant-nile',
      category: 'إيماكس',
      nameAr: 'عدسات فينير إيماكس بريس (E.max Veneer)',
      nameEn: 'IPS e.max Press Veneer',
      unitType: 0,
      defaultPrice: 1650,
      estimatedDays: 4,
      defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 'svc-n3',
      tenantId: 'tenant-nile',
      category: 'إيماكس',
      nameAr: 'كراون إيماكس كامل (E.max Crown)',
      nameEn: 'IPS e.max Full Crown',
      unitType: 0,
      defaultPrice: 1450,
      estimatedDays: 3,
      defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 3,
    },
    {
      id: 'svc-n4',
      tenantId: 'tenant-nile',
      category: 'زراعة',
      nameAr: 'زيركون على زراعة (Screw-Retained Implant)',
      nameEn: 'Screw-Retained Zirconia Implant Crown',
      unitType: 0,
      defaultPrice: 2100,
      estimatedDays: 5,
      defaultStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 4,
    },
    {
      id: 'svc-n5',
      tenantId: 'tenant-nile',
      category: 'بورسلين',
      nameAr: 'بورسلين على معدن ليزر (PFM Laser)',
      nameEn: 'Laser-Sintered PFM Crown',
      unitType: 0,
      defaultPrice: 650,
      estimatedDays: 3,
      defaultStagesCsv: 'Design,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 5,
    },
    {
      id: 'svc-n6',
      tenantId: 'tenant-nile',
      category: 'Mockup',
      nameAr: 'تصميم ابتسامة رقمي (Digital Smile Mockup)',
      nameEn: 'Digital Smile Design Mockup',
      unitType: 1,
      defaultPrice: 900,
      estimatedDays: 2,
      defaultStagesCsv: 'Design',
      isMockupService: true,
      isActive: true,
      sortOrder: 6,
    },
    // Cairo Lab Services
    {
      id: 'svc-c1',
      tenantId: 'tenant-cairo',
      category: 'زيركون',
      nameAr: 'زيركون فول أناتومي (Full Anatomy)',
      nameEn: 'Full Anatomy Zirconia',
      unitType: 0,
      defaultPrice: 1050,
      estimatedDays: 3,
      defaultStagesCsv: 'Design,Milling,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'svc-c2',
      tenantId: 'tenant-cairo',
      category: 'إيماكس',
      nameAr: 'فينير إيماكس تجميلي',
      nameEn: 'Aesthetic E.max Veneer',
      unitType: 0,
      defaultPrice: 1500,
      estimatedDays: 4,
      defaultStagesCsv: 'Design,Layering,Glazing,QC',
      isMockupService: false,
      isActive: true,
      sortOrder: 2,
    },
  ]

  const doctors: PreviewDoctor[] = [
    {
      id: 'doc-n1',
      tenantId: 'tenant-nile',
      code: 'DR-101',
      fullNameAr: 'د. أحمد الشريف',
      fullNameEn: 'Dr. Ahmed El-Sherif',
      phone: '01001122334',
      whatsApp: '01001122334',
      openingBalance: 1500,
      clinics: [
        {
          id: 'cl-n1a',
          name: 'عيادة الشريف لطب الأسنان — مدينة نصر',
          governorate: 'القاهرة',
          city: 'مدينة نصر',
          address: '45 شارع مكرم عبيد، برج النور',
          phone: '01001122334',
          isDefault: true,
        },
        {
          id: 'cl-n1b',
          name: 'فرع التجمع الخامس — ميديكال بارك',
          governorate: 'القاهرة',
          city: 'التجمع الخامس',
          address: 'ميديكال بارك بريميير، عيادة 304',
          phone: '01001122335',
          isDefault: false,
        },
      ],
      customPrices: { 'svc-n1': 1100, 'svc-n2': 1550 },
    },
    {
      id: 'doc-n2',
      tenantId: 'tenant-nile',
      code: 'DR-102',
      fullNameAr: 'د. نهى عبد الرحمن',
      fullNameEn: 'Dr. Noha Abdelrahman',
      phone: '01144556677',
      whatsApp: '01144556677',
      openingBalance: 0,
      clinics: [
        {
          id: 'cl-n2a',
          name: 'مركز سمايل كير التخصصي — مصر الجديدة',
          governorate: 'القاهرة',
          city: 'مصر الجديدة',
          address: '12 شارع الميرغني، روكسي',
          phone: '01144556677',
          isDefault: true,
        },
      ],
      customPrices: {},
    },
    {
      id: 'doc-n3',
      tenantId: 'tenant-nile',
      code: 'DR-103',
      fullNameAr: 'د. كريم المنشاوي',
      fullNameEn: 'Dr. Karim El-Menshawy',
      phone: '01233445566',
      whatsApp: '01233445566',
      openingBalance: 800,
      clinics: [
        {
          id: 'cl-n3a',
          name: 'عيادة المنشاوي — المعادي',
          governorate: 'القاهرة',
          city: 'المعادي',
          address: 'شارع 9 المعادي، أمام المترو',
          phone: '01233445566',
          isDefault: true,
        },
      ],
      customPrices: { 'svc-n3': 1350 },
    },
    {
      id: 'doc-n4',
      tenantId: 'tenant-nile',
      code: 'DR-104',
      fullNameAr: 'د. منى سليمان',
      fullNameEn: 'Dr. Mona Soliman',
      phone: '01066778899',
      whatsApp: '01066778899',
      openingBalance: 0,
      clinics: [
        {
          id: 'cl-n4a',
          name: 'عيادة بيرل دنتال — المهندسين',
          governorate: 'الجيزة',
          city: 'المهندسين',
          address: 'شارع جامعة الدول العربية، برج الصفا',
          phone: '01066778899',
          isDefault: true,
        },
      ],
      customPrices: {},
    },
    // Cairo Lab Doctor
    {
      id: 'doc-c1',
      tenantId: 'tenant-cairo',
      code: 'DR-201',
      fullNameAr: 'د. محمود زكريا',
      fullNameEn: 'Dr. Mahmoud Zakaria',
      phone: '01199001122',
      whatsApp: '01199001122',
      openingBalance: 0,
      clinics: [
        {
          id: 'cl-c1a',
          name: 'عيادة زكريا — الدقي',
          governorate: 'الجيزة',
          city: 'الدقي',
          address: 'ميدان المساحة، الدقي',
          phone: '01199001122',
          isDefault: true,
        },
      ],
      customPrices: {},
    },
  ]

  const cases: PreviewCase[] = [
    {
      id: 'case-n101',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00101',
      doctorId: 'doc-n1',
      clinicId: 'cl-n1a',
      patientName: 'أ. سارة محمد حسن',
      pickupAddress: '45 شارع مكرم عبيد، مدينة نصر',
      dueDateUtc: isoOffsetDays(1, 16),
      isUrgent: true,
      isMockup: false,
      notes: 'يرجى مطابقة شفافية الحافة القاطعة Incisal Translucency مع الأسنان المجاورة بدرجة BL2.',
      status: CaseStatus.InProduction,
      subtotal: 4400,
      discountAmount: 0,
      totalAmount: 4400,
      advanceDepositAmount: 1000,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-2),
      items: [
        {
          id: 'ci-n101-1',
          labServiceId: 'svc-n1',
          category: 'زيركون',
          serviceNameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
          serviceNameEn: 'German 3D Multilayer Zirconia',
          toothNumbersCsv: '11, 12, 21, 22',
          unitCount: 4,
          shade: 'BL2',
          unitPrice: 1100,
          lineTotal: 4400,
        },
      ],
      stages: [
        {
          id: 'st-n101-1',
          stage: ProductionStage.Design,
          sortOrder: 1,
          status: StageStatus.Completed,
          assignedTechnicianId: 'user-nile-tech2',
          assignedTechnicianName: 'م. زياد محمود',
          completedByUserName: 'م. زياد محمود',
          notes: 'تم تصميم الكونتور الأمامي على Exocad',
          completedAtUtc: isoOffsetDays(-1, 12),
        },
        {
          id: 'st-n101-2',
          stage: ProductionStage.Milling,
          sortOrder: 2,
          status: StageStatus.Completed,
          assignedTechnicianId: 'user-nile-tech2',
          assignedTechnicianName: 'م. زياد محمود',
          completedByUserName: 'م. زياد محمود',
          notes: 'تم التفريز والتلبيد بنجاح',
          completedAtUtc: isoOffsetDays(-1, 18),
        },
        {
          id: 'st-n101-3',
          stage: ProductionStage.Layering,
          sortOrder: 3,
          status: StageStatus.InProgress,
          assignedTechnicianId: 'user-nile-tech1',
          assignedTechnicianName: 'م. كريم عادل',
          notes: 'جاري بناء طبقات البورسلين الأمامية',
        },
        {
          id: 'st-n101-4',
          stage: ProductionStage.Glazing,
          sortOrder: 4,
          status: StageStatus.NotStarted,
          assignedTechnicianId: 'user-nile-tech1',
          assignedTechnicianName: 'م. كريم عادل',
          notes: '',
        },
        {
          id: 'st-n101-5',
          stage: ProductionStage.QC,
          sortOrder: 5,
          status: StageStatus.NotStarted,
          assignedTechnicianId: 'user-nile-tech3',
          assignedTechnicianName: 'م. ياسمين نبيل',
          notes: '',
        },
      ],
      attachments: [
        {
          id: 'att-stl-101',
          originalFileName: 'upper-zirconia-crown-11-22.stl',
          contentType: 'model/stl',
          extension: '.stl',
          sizeBytes: 34820,
          uploadedByName: 'م. زياد محمود',
          uploadedAtUtc: isoOffsetDays(-2, 14),
          kind: 'stl',
        },
        {
          id: 'att-img-101',
          originalFileName: 'shade-guide-BL2-photo.svg',
          contentType: 'image/svg+xml',
          extension: '.svg',
          sizeBytes: 4200,
          uploadedByName: 'م. طارق الشناوي',
          uploadedAtUtc: isoOffsetDays(-2, 11),
          kind: 'image',
        },
      ],
      history: [
        { id: 'h-1', actorName: 'م. طارق الشناوي', action: 'إنشاء الحالة', details: '4 وحدات زيركون ملتي لاير — مستعجل', createdAtUtc: isoOffsetDays(-2, 10) },
        { id: 'h-2', actorName: 'أ. مصطفى الجمال', action: 'تعيين فني', details: 'إسناد التصميم لـ م. زياد محمود والطبقات لـ م. كريم عادل', createdAtUtc: isoOffsetDays(-2, 11) },
        { id: 'h-3', actorName: 'م. زياد محمود', action: 'إتمام مرحلة', details: 'اكتمال التصميم CAD والتفريز CAM', createdAtUtc: isoOffsetDays(-1, 18) },
      ],
    },
    {
      id: 'case-n102',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00102',
      doctorId: 'doc-n2',
      clinicId: 'cl-n2a',
      patientName: 'أ. طارق حسام الدين',
      pickupAddress: '12 شارع الميرغني، مصر الجديدة',
      dueDateUtc: isoOffsetDays(3, 14),
      isUrgent: false,
      isMockup: false,
      notes: 'ابتسامة هوليود طبيعية 6 عدسات علوية بدون تحضير زائد.',
      status: CaseStatus.InProduction,
      subtotal: 9900,
      discountAmount: 400,
      totalAmount: 9500,
      advanceDepositAmount: 2500,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-1),
      items: [
        {
          id: 'ci-n102-1',
          labServiceId: 'svc-n2',
          category: 'إيماكس',
          serviceNameAr: 'عدسات فينير إيماكس بريس (E.max Veneer)',
          serviceNameEn: 'IPS e.max Press Veneer',
          toothNumbersCsv: '13, 12, 11, 21, 22, 23',
          unitCount: 6,
          shade: 'A1',
          unitPrice: 1650,
          lineTotal: 9900,
        },
      ],
      stages: [
        {
          id: 'st-n102-1',
          stage: ProductionStage.Design,
          sortOrder: 1,
          status: StageStatus.InProgress,
          assignedTechnicianId: 'user-nile-tech2',
          assignedTechnicianName: 'م. زياد محمود',
          notes: 'جاري مطابقة خط الابتسامة',
        },
        { id: 'st-n102-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.NotStarted, notes: '' },
        { id: 'st-n102-3', stage: ProductionStage.Layering, sortOrder: 3, status: StageStatus.NotStarted, notes: '' },
        { id: 'st-n102-4', stage: ProductionStage.Glazing, sortOrder: 4, status: StageStatus.NotStarted, notes: '' },
        { id: 'st-n102-5', stage: ProductionStage.QC, sortOrder: 5, status: StageStatus.NotStarted, notes: '' },
      ],
      attachments: [
        {
          id: 'att-stl-102',
          originalFileName: 'hollywood-veneers-scan.stl',
          contentType: 'model/stl',
          extension: '.stl',
          sizeBytes: 34820,
          uploadedByName: 'أ. مصطفى الجمال',
          uploadedAtUtc: isoOffsetDays(-1, 13),
          kind: 'stl',
        },
      ],
      history: [
        { id: 'h-102-1', actorName: 'أ. مصطفى الجمال', action: 'إنشاء الحالة', details: '6 عدسات فينير إيماكس', createdAtUtc: isoOffsetDays(-1, 10) },
      ],
    },
    {
      id: 'case-n103',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00103',
      doctorId: 'doc-n3',
      clinicId: 'cl-n3a',
      patientName: 'أ. ياسمين علاء',
      pickupAddress: 'شارع 9 المعادي',
      dueDateUtc: isoOffsetDays(0, 18),
      isUrgent: true,
      isMockup: false,
      notes: 'تسليم اليوم قبل الساعة 6 مساءً.',
      status: CaseStatus.InProduction,
      subtotal: 2700,
      discountAmount: 0,
      totalAmount: 2700,
      advanceDepositAmount: 0,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-3),
      items: [
        {
          id: 'ci-n103-1',
          labServiceId: 'svc-n3',
          category: 'إيماكس',
          serviceNameAr: 'كراون إيماكس كامل (E.max Crown)',
          serviceNameEn: 'IPS e.max Full Crown',
          toothNumbersCsv: '14, 15',
          unitCount: 2,
          shade: 'A2',
          unitPrice: 1350,
          lineTotal: 2700,
        },
      ],
      stages: [
        { id: 'st-n103-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-2, 12) },
        { id: 'st-n103-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-2, 16) },
        { id: 'st-n103-3', stage: ProductionStage.Layering, sortOrder: 3, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-1, 14) },
        { id: 'st-n103-4', stage: ProductionStage.Glazing, sortOrder: 4, status: StageStatus.InProgress, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', notes: 'تلميع نهائي' },
        { id: 'st-n103-5', stage: ProductionStage.QC, sortOrder: 5, status: StageStatus.NotStarted, assignedTechnicianId: 'user-nile-tech3', assignedTechnicianName: 'م. ياسمين نبيل', notes: '' },
      ],
      attachments: [],
      history: [{ id: 'h-103-1', actorName: 'م. طارق الشناوي', action: 'إنشاء الحالة', details: '2 كراون إيماكس', createdAtUtc: isoOffsetDays(-3) }],
    },
    {
      id: 'case-n104',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00104',
      doctorId: 'doc-n1',
      clinicId: 'cl-n1b',
      patientName: 'أ. محمد فتحي السيد',
      pickupAddress: 'ميديكال بارك، التجمع الخامس',
      dueDateUtc: isoOffsetDays(2, 15),
      isUrgent: false,
      isMockup: false,
      notes: 'تأكد من تورك المسمار Ti-Base ومطابقة الإطباق Occlusion.',
      status: CaseStatus.InProduction,
      subtotal: 6300,
      discountAmount: 0,
      totalAmount: 6300,
      advanceDepositAmount: 1500,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-4),
      items: [
        {
          id: 'ci-n104-1',
          labServiceId: 'svc-n4',
          category: 'زراعة',
          serviceNameAr: 'زيركون على زراعة (Screw-Retained Implant)',
          serviceNameEn: 'Screw-Retained Zirconia Implant Crown',
          toothNumbersCsv: '35, 36, 37',
          unitCount: 3,
          shade: 'A3',
          unitPrice: 2100,
          lineTotal: 6300,
        },
      ],
      stages: [
        { id: 'st-n104-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-3) },
        { id: 'st-n104-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-2) },
        { id: 'st-n104-3', stage: ProductionStage.Layering, sortOrder: 3, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-1) },
        { id: 'st-n104-4', stage: ProductionStage.Glazing, sortOrder: 4, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-1, 17) },
        { id: 'st-n104-5', stage: ProductionStage.QC, sortOrder: 5, status: StageStatus.InProgress, assignedTechnicianId: 'user-nile-tech3', assignedTechnicianName: 'م. ياسمين نبيل', notes: 'فحص الإطباق والكونتاكت' },
      ],
      attachments: [],
      history: [{ id: 'h-104-1', actorName: 'م. طارق الشناوي', action: 'إنشاء الحالة', details: '3 وحدات زراعة زيركون', createdAtUtc: isoOffsetDays(-4) }],
    },
    {
      id: 'case-n105',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00105',
      doctorId: 'doc-n4',
      clinicId: 'cl-n4a',
      patientName: 'أ. هبة الله خالد',
      pickupAddress: 'شارع جامعة الدول العربية، المهندسين',
      dueDateUtc: isoOffsetDays(1, 14),
      isUrgent: true,
      isMockup: false,
      notes: 'إعادة تصنيع (Remake) لتعديل درجة اللون من A2 إلى A1 حسب ملاحظة الطبيب.',
      status: CaseStatus.Remake,
      subtotal: 0,
      discountAmount: 0,
      totalAmount: 0,
      advanceDepositAmount: 0,
      invoiceId: null,
      invoiceNumber: null,
      parentCaseId: 'case-n099',
      remakeReason: 'درجة اللون أغمق نصف درجة عن السن المجاور — مطلوب تفتيح A1',
      remakeFaultParty: 1,
      originalResponsibleTechnicianId: 'user-nile-tech1',
      originalResponsibleTechnicianName: 'م. كريم عادل',
      originalStageAttributionJson: JSON.stringify([
        { stage: 'Layering', technicianName: 'م. كريم عادل', completedAtUtc: isoOffsetDays(-6) },
        { stage: 'Glazing', technicianName: 'م. كريم عادل', completedAtUtc: isoOffsetDays(-5) },
      ]),
      createdAtUtc: isoOffsetDays(-1),
      items: [
        {
          id: 'ci-n105-1',
          labServiceId: 'svc-n1',
          category: 'زيركون',
          serviceNameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
          serviceNameEn: 'German 3D Multilayer Zirconia',
          toothNumbersCsv: '21, 22',
          unitCount: 2,
          shade: 'A1',
          unitPrice: 0,
          lineTotal: 0,
        },
      ],
      stages: [
        { id: 'st-n105-1', stage: ProductionStage.Layering, sortOrder: 1, status: StageStatus.InProgress, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', notes: 'إعادة ضبط اللون A1' },
        { id: 'st-n105-2', stage: ProductionStage.Glazing, sortOrder: 2, status: StageStatus.NotStarted, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', notes: '' },
        { id: 'st-n105-3', stage: ProductionStage.QC, sortOrder: 3, status: StageStatus.NotStarted, assignedTechnicianId: 'user-nile-tech3', assignedTechnicianName: 'م. ياسمين نبيل', notes: '' },
      ],
      attachments: [],
      history: [{ id: 'h-105-1', actorName: 'م. طارق الشناوي', action: 'إنشاء حالة إعادة (Remake)', details: 'خطأ معمل — منسوبة لـ م. كريم عادل', createdAtUtc: isoOffsetDays(-1) }],
    },
    {
      id: 'case-n106',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00106',
      doctorId: 'doc-n2',
      clinicId: 'cl-n2a',
      patientName: 'أ. شريف كمال منصور',
      pickupAddress: '12 شارع الميرغني، مصر الجديدة',
      dueDateUtc: isoOffsetDays(0, 12),
      isUrgent: false,
      isMockup: false,
      notes: 'جاهزة للتسليم والفوترة الفورية.',
      status: CaseStatus.ReadyForDelivery,
      subtotal: 2400,
      discountAmount: 0,
      totalAmount: 2400,
      advanceDepositAmount: 0,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-4),
      items: [
        {
          id: 'ci-n106-1',
          labServiceId: 'svc-n1',
          category: 'زيركون',
          serviceNameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
          serviceNameEn: 'German 3D Multilayer Zirconia',
          toothNumbersCsv: '24, 25',
          unitCount: 2,
          shade: 'A2',
          unitPrice: 1200,
          lineTotal: 2400,
        },
      ],
      stages: [
        { id: 'st-n106-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-3) },
        { id: 'st-n106-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-2) },
        { id: 'st-n106-3', stage: ProductionStage.Layering, sortOrder: 3, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-1) },
        { id: 'st-n106-4', stage: ProductionStage.Glazing, sortOrder: 4, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-1, 15) },
        { id: 'st-n106-5', stage: ProductionStage.QC, sortOrder: 5, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech3', assignedTechnicianName: 'م. ياسمين نبيل', completedByUserName: 'م. ياسمين نبيل', notes: 'ممتازة ومطابقة', completedAtUtc: isoOffsetDays(0, 9) },
      ],
      attachments: [],
      history: [{ id: 'h-106-1', actorName: 'م. ياسمين نبيل', action: 'اجتياز الجودة QC', details: 'جاهزة للتسليم', createdAtUtc: isoOffsetDays(0, 9) }],
    },
    {
      id: 'case-n098',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00098',
      doctorId: 'doc-n1',
      clinicId: 'cl-n1a',
      patientName: 'أ. وليد سامي',
      pickupAddress: '45 شارع مكرم عبيد، مدينة نصر',
      dueDateUtc: isoOffsetDays(-7),
      isUrgent: false,
      isMockup: false,
      notes: 'تم التسليم والفوترة بالكامل.',
      status: CaseStatus.Delivered,
      subtotal: 6600,
      discountAmount: 0,
      totalAmount: 6600,
      advanceDepositAmount: 0,
      invoiceId: 'inv-n201',
      invoiceNumber: 'INV-NDL-2026-00201',
      createdAtUtc: isoOffsetDays(-11),
      items: [
        {
          id: 'ci-n098-1',
          labServiceId: 'svc-n1',
          category: 'زيركون',
          serviceNameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
          serviceNameEn: 'German 3D Multilayer Zirconia',
          toothNumbersCsv: '11, 12, 13, 21, 22, 23',
          unitCount: 6,
          shade: 'A1',
          unitPrice: 1100,
          lineTotal: 6600,
        },
      ],
      stages: [
        { id: 'st-n098-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-10) },
        { id: 'st-n098-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-9) },
        { id: 'st-n098-3', stage: ProductionStage.Layering, sortOrder: 3, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-8) },
        { id: 'st-n098-4', stage: ProductionStage.Glazing, sortOrder: 4, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-8, 16) },
        { id: 'st-n098-5', stage: ProductionStage.QC, sortOrder: 5, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech3', assignedTechnicianName: 'م. ياسمين نبيل', completedByUserName: 'م. ياسمين نبيل', notes: '', completedAtUtc: isoOffsetDays(-7, 10) },
      ],
      attachments: [],
      history: [{ id: 'h-098-1', actorName: 'م. طارق الشناوي', action: 'تم التسليم للعيادة', details: 'استلمت العيادة الحالة بنجاح', createdAtUtc: isoOffsetDays(-7, 14) }],
    },
    {
      id: 'case-n099',
      tenantId: 'tenant-nile',
      caseNumber: 'NDL-2026-00099',
      doctorId: 'doc-n4',
      clinicId: 'cl-n4a',
      patientName: 'أ. هبة الله خالد',
      pickupAddress: 'شارع جامعة الدول العربية، المهندسين',
      dueDateUtc: isoOffsetDays(-5),
      isUrgent: false,
      isMockup: false,
      notes: 'الحالة الأصلية قبل الإعادة.',
      status: CaseStatus.Delivered,
      subtotal: 4800,
      discountAmount: 0,
      totalAmount: 4800,
      advanceDepositAmount: 0,
      invoiceId: 'inv-n202',
      invoiceNumber: 'INV-NDL-2026-00202',
      createdAtUtc: isoOffsetDays(-9),
      items: [
        {
          id: 'ci-n099-1',
          labServiceId: 'svc-n1',
          category: 'زيركون',
          serviceNameAr: 'زيركون ملتي لاير ألماني (3D Multilayer)',
          serviceNameEn: 'German 3D Multilayer Zirconia',
          toothNumbersCsv: '11, 12, 21, 22',
          unitCount: 4,
          shade: 'A2',
          unitPrice: 1200,
          lineTotal: 4800,
        },
      ],
      stages: [
        { id: 'st-n099-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech2', assignedTechnicianName: 'م. زياد محمود', completedByUserName: 'م. زياد محمود', notes: '', completedAtUtc: isoOffsetDays(-8) },
        { id: 'st-n099-2', stage: ProductionStage.Layering, sortOrder: 2, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-6) },
        { id: 'st-n099-3', stage: ProductionStage.Glazing, sortOrder: 3, status: StageStatus.Completed, assignedTechnicianId: 'user-nile-tech1', assignedTechnicianName: 'م. كريم عادل', completedByUserName: 'م. كريم عادل', notes: '', completedAtUtc: isoOffsetDays(-5) },
      ],
      attachments: [],
      history: [],
    },
    // Cairo Lab Cases (strictly isolated!)
    {
      id: 'case-c41',
      tenantId: 'tenant-cairo',
      caseNumber: 'CPL-2026-00041',
      doctorId: 'doc-c1',
      clinicId: 'cl-c1a',
      patientName: 'أ. إيهاب منير',
      pickupAddress: 'ميدان المساحة، الدقي',
      dueDateUtc: isoOffsetDays(2),
      isUrgent: false,
      isMockup: false,
      notes: 'كراون زيركون خلفي معمل القاهرة الدقيق.',
      status: CaseStatus.InProduction,
      subtotal: 3150,
      discountAmount: 0,
      totalAmount: 3150,
      advanceDepositAmount: 500,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: isoOffsetDays(-1),
      items: [
        {
          id: 'ci-c41-1',
          labServiceId: 'svc-c1',
          category: 'زيركون',
          serviceNameAr: 'زيركون فول أناتومي (Full Anatomy)',
          serviceNameEn: 'Full Anatomy Zirconia',
          toothNumbersCsv: '46, 47, 45',
          unitCount: 3,
          shade: 'A3',
          unitPrice: 1050,
          lineTotal: 3150,
        },
      ],
      stages: [
        { id: 'st-c41-1', stage: ProductionStage.Design, sortOrder: 1, status: StageStatus.Completed, assignedTechnicianId: 'user-cairo-tech1', assignedTechnicianName: 'م. أحمد صبحي', completedByUserName: 'م. أحمد صبحي', notes: '', completedAtUtc: isoOffsetDays(-1, 16) },
        { id: 'st-c41-2', stage: ProductionStage.Milling, sortOrder: 2, status: StageStatus.InProgress, assignedTechnicianId: 'user-cairo-tech1', assignedTechnicianName: 'م. أحمد صبحي', notes: '' },
        { id: 'st-c41-3', stage: ProductionStage.Glazing, sortOrder: 3, status: StageStatus.NotStarted, notes: '' },
      ],
      attachments: [
        {
          id: 'att-stl-c41',
          originalFileName: 'lower-molar-bridge.stl',
          contentType: 'model/stl',
          extension: '.stl',
          sizeBytes: 34820,
          uploadedByName: 'د. عمر عبد العزيز',
          uploadedAtUtc: isoOffsetDays(-1, 11),
          kind: 'stl',
        },
      ],
      history: [],
    },
  ]

  const invoices: PreviewInvoice[] = [
    {
      id: 'inv-n201',
      tenantId: 'tenant-nile',
      invoiceNumber: 'INV-NDL-2026-00201',
      invoiceMode: InvoiceMode.Consolidated,
      documentType: 0,
      doctorId: 'doc-n1',
      issueDateUtc: isoOffsetDays(-7),
      dueDateUtc: isoOffsetDays(7),
      status: InvoiceStatus.PartiallyPaid,
      totalAmount: 14800,
      paidAmount: 9500,
      caseIds: ['case-n098'],
      lineCount: 3,
    },
    {
      id: 'inv-n202',
      tenantId: 'tenant-nile',
      invoiceNumber: 'INV-NDL-2026-00202',
      invoiceMode: InvoiceMode.SingleCase,
      documentType: 0,
      doctorId: 'doc-n4',
      issueDateUtc: isoOffsetDays(-5),
      dueDateUtc: isoOffsetDays(10),
      status: InvoiceStatus.Paid,
      totalAmount: 4800,
      paidAmount: 4800,
      caseIds: ['case-n099'],
      lineCount: 1,
    },
    {
      id: 'inv-n203',
      tenantId: 'tenant-nile',
      invoiceNumber: 'INV-NDL-2026-00203',
      invoiceMode: InvoiceMode.Consolidated,
      documentType: 0,
      doctorId: 'doc-n3',
      issueDateUtc: isoOffsetDays(-14),
      dueDateUtc: isoOffsetDays(-1),
      status: InvoiceStatus.Issued,
      totalAmount: 7200,
      paidAmount: 0,
      caseIds: [],
      lineCount: 2,
    },
  ]

  const payments: PreviewPayment[] = [
    {
      id: 'pay-n1',
      tenantId: 'tenant-nile',
      receiptNumber: 'RCP-NDL-0081',
      doctorId: 'doc-n1',
      paymentDateUtc: isoOffsetDays(-4),
      method: PaymentMethod.InstaPay,
      amount: 9500,
      unallocatedAmount: 0,
      referenceNumber: 'IPN-771204',
      isReversed: false,
    },
    {
      id: 'pay-n2',
      tenantId: 'tenant-nile',
      receiptNumber: 'RCP-NDL-0082',
      doctorId: 'doc-n4',
      paymentDateUtc: isoOffsetDays(-3),
      method: PaymentMethod.Cash,
      amount: 4800,
      unallocatedAmount: 0,
      referenceNumber: 'CASH-202',
      isReversed: false,
    },
  ]

  const expenses: PreviewExpense[] = [
    {
      id: 'exp-n1',
      tenantId: 'tenant-nile',
      category: ExpenseCategory.Materials,
      accountCode: '5100',
      vendorName: 'شركة إيفوكلار مصر للخامات',
      description: 'شراء 3 أقراص زيركون 3D Multilayer ألماني + بلوكات إيماكس',
      amount: 8400,
      paymentMethod: PaymentMethod.BankTransfer,
      expenseDateUtc: isoOffsetDays(-8),
    },
    {
      id: 'exp-n2',
      tenantId: 'tenant-nile',
      category: ExpenseCategory.Rent,
      accountCode: '5300',
      vendorName: 'إيجار مقر مدينة نصر',
      description: 'إيجار شهر ديسمبر 2026',
      amount: 6500,
      paymentMethod: PaymentMethod.InstaPay,
      expenseDateUtc: isoOffsetDays(-2),
    },
    {
      id: 'exp-n3',
      tenantId: 'tenant-nile',
      category: ExpenseCategory.Utilities,
      accountCode: '5400',
      vendorName: 'شركة الكهرباء والمرافق',
      description: 'فاتورة كهرباء أفران التلبيد والبورسلين',
      amount: 1850,
      paymentMethod: PaymentMethod.Cash,
      expenseDateUtc: isoOffsetDays(-5),
    },
  ]

  const suppliers: PreviewSupplier[] = [
    {
      id: 'sup-n1',
      tenantId: 'tenant-nile',
      name: 'شركة إيفوكلار مصر للخامات',
      phone: '01022003344',
      address: 'القاهرة — وسط البلد',
      openingBalance: 0,
      totalPaid: 14000,
    },
    {
      id: 'sup-n2',
      tenantId: 'tenant-nile',
      name: 'ميديكال كاد كام للتوريدات',
      phone: '01155007788',
      address: 'الجيزة — المهندسين',
      openingBalance: 0,
      totalPaid: 4500,
    },
  ]

  const inventoryItems: PreviewInventoryItem[] = [
    {
      id: 'inv-item-1',
      tenantId: 'tenant-nile',
      name: 'قرص زيركون 3D Multilayer 98mm',
      category: 'خامات زيركون',
      unit: 'قرص',
      supplierId: 'sup-n1',
      supplierName: 'شركة إيفوكلار مصر للخامات',
      unitCost: 2400,
      quantityOnHand: 5,
      reorderLevel: 3,
      shadeOrSpec: 'A2 / 14mm',
      batchNumber: 'ZIR-26A',
    },
    {
      id: 'inv-item-2',
      tenantId: 'tenant-nile',
      name: 'بلوكات IPS e.max Press HT',
      category: 'خامات إيماكس',
      unit: 'علبة (5 قطع)',
      supplierId: 'sup-n1',
      supplierName: 'شركة إيفوكلار مصر للخامات',
      unitCost: 3100,
      quantityOnHand: 2,
      reorderLevel: 3,
      shadeOrSpec: 'HT A1',
      batchNumber: 'EMX-91B',
    },
    {
      id: 'inv-item-3',
      tenantId: 'tenant-nile',
      name: 'بودرة بورسلين Vita VM9 Dentin',
      category: 'بورسلين وجليز',
      unit: 'عبوة 50جم',
      supplierId: 'sup-n1',
      supplierName: 'شركة إيفوكلار مصر للخامات',
      unitCost: 950,
      quantityOnHand: 6,
      reorderLevel: 2,
      shadeOrSpec: 'BL2 / A1',
      batchNumber: 'VM9-44C',
    },
    {
      id: 'inv-item-4',
      tenantId: 'tenant-nile',
      name: 'ريزن طباعة 3D موديلات (Model Resin)',
      category: 'طباعة 3D',
      unit: 'لتر',
      supplierId: 'sup-n2',
      supplierName: 'ميديكال كاد كام للتوريدات',
      unitCost: 1350,
      quantityOnHand: 1,
      reorderLevel: 2,
      shadeOrSpec: 'Beige 405nm',
      batchNumber: 'RSN-108',
    },
  ]

  const purchases: PreviewPurchase[] = [
    {
      id: 'pur-n1',
      tenantId: 'tenant-nile',
      purchaseNumber: 'PO-NDL-0012',
      supplierId: 'sup-n1',
      supplierName: 'شركة إيفوكلار مصر للخامات',
      purchaseDateUtc: isoOffsetDays(-8),
      supplierInvoiceRef: 'IVC-8812',
      totalAmount: 18200,
      paidAmount: 14000,
      paymentMethod: PaymentMethod.BankTransfer,
      notes: 'توريد شهري — المتبقي يسدد بعد 15 يوم',
      lines: [
        { id: 'pl-1', productName: 'قرص زيركون 3D Multilayer 98mm', unit: 'قرص', quantity: 5, unitPrice: 2400, lineTotal: 12000 },
        { id: 'pl-2', productName: 'بلوكات IPS e.max Press HT', unit: 'علبة (5 قطع)', quantity: 2, unitPrice: 3100, lineTotal: 6200 },
      ],
    },
    {
      id: 'pur-n2',
      tenantId: 'tenant-nile',
      purchaseNumber: 'PO-NDL-0013',
      supplierId: 'sup-n2',
      supplierName: 'ميديكال كاد كام للتوريدات',
      purchaseDateUtc: isoOffsetDays(-4),
      supplierInvoiceRef: 'MCC-310',
      totalAmount: 5400,
      paidAmount: 4500,
      paymentMethod: PaymentMethod.InstaPay,
      notes: 'ريزن طباعة ومستلزمات CAD',
      lines: [
        { id: 'pl-3', productName: 'ريزن طباعة 3D موديلات (Model Resin)', unit: 'لتر', quantity: 4, unitPrice: 1350, lineTotal: 5400 },
      ],
    },
  ]

  const movements: PreviewStockMovement[] = [
    {
      id: 'mov-1',
      tenantId: 'tenant-nile',
      productName: 'قرص زيركون 3D Multilayer 98mm',
      movementType: StockMovementType.PurchaseIn,
      quantityDelta: 5,
      unitCost: 2400,
      reference: 'PO-NDL-0012',
      notes: 'توريد فاتورة إيفوكلار',
      actorName: 'م. طارق الشناوي',
      createdAtUtc: isoOffsetDays(-8),
    },
    {
      id: 'mov-2',
      tenantId: 'tenant-nile',
      productName: 'ريزن طباعة 3D موديلات (Model Resin)',
      movementType: StockMovementType.LabConsumptionOut,
      quantityDelta: -3,
      unitCost: 1350,
      reference: 'NDL-2026-00101',
      notes: 'صرف لطباعة موديلات الحالات المستعجلة',
      actorName: 'م. زياد محمود',
      createdAtUtc: isoOffsetDays(-2),
    },
  ]

  const techConfigs: PreviewTechConfig[] = [
    {
      tenantId: 'tenant-nile',
      technicianUserId: 'user-nile-tech1',
      payModel: 2, // Base + Per Unit
      baseMonthlySalary: 4500,
      defaultRatePerUnit: 85,
      serviceRates: { 'svc-n1': 90, 'svc-n2': 120, 'svc-n3': 100 },
      remakePenaltyModel: 2, // Fixed per remake
      remakePenaltyValue: 150,
      notes: 'فني بورسلين رئيسي — حافز جودة إضافي فوق 95%',
    },
    {
      tenantId: 'tenant-nile',
      technicianUserId: 'user-nile-tech2',
      payModel: 1, // Per Service Rate
      baseMonthlySalary: 0,
      defaultRatePerUnit: 75,
      serviceRates: { 'svc-n1': 70, 'svc-n2': 95, 'svc-n4': 140 },
      remakePenaltyModel: 1,
      remakePenaltyValue: 0,
      notes: 'مسئول Exocad وتفريز الـ 5-Axis',
    },
    {
      tenantId: 'tenant-nile',
      technicianUserId: 'user-nile-tech3',
      payModel: 2,
      baseMonthlySalary: 4000,
      defaultRatePerUnit: 40,
      serviceRates: {},
      remakePenaltyModel: 0,
      remakePenaltyValue: 0,
      notes: 'فحص جودة QC نهائي',
    },
  ]

  const subscriptionPayments: (SubscriptionPaymentRecord & { tenantId: string })[] = [
    {
      id: 'sp-1',
      tenantId: 'tenant-nile',
      planCode: 'MONTHLY',
      planNameAr: 'الباقة الشهرية',
      durationDays: 30,
      amountEgp: 2000,
      paymentMethod: 'InstaPay',
      referenceNumber: 'IPN-9948217',
      wasEarlyRenewal: false,
      periodStartsAtUtc: isoOffsetDays(-7),
      periodEndsAtUtc: isoOffsetDays(23),
      paidByName: 'م. طارق الشناوي',
      paidAtUtc: isoOffsetDays(-7),
    },
    {
      id: 'sp-2',
      tenantId: 'tenant-alex',
      planCode: 'SEMIANNUAL',
      planNameAr: 'باقة 6 شهور',
      durationDays: 180,
      amountEgp: 9500,
      paymentMethod: 'Wallet',
      referenceNumber: 'VC-2026-4410',
      wasEarlyRenewal: false,
      periodStartsAtUtc: isoOffsetDays(-55),
      periodEndsAtUtc: isoOffsetDays(125),
      paidByName: 'م. حازم الجندي',
      paidAtUtc: isoOffsetDays(-55),
    },
  ]

  const checkouts: (CheckoutStatus & { tenantId: string })[] = [
    {
      checkoutId: 'chk-paid-1',
      tenantId: 'tenant-nile',
      status: 'Paid',
      planCode: 'MONTHLY',
      planNameAr: 'الباقة الشهرية',
      amountEgp: 2000,
      paymentMethod: 'InstaPay',
      transferReference: 'IPN-9948217',
      createdAtUtc: isoOffsetDays(-7, 10),
      paidAtUtc: isoOffsetDays(-7, 10),
      reviewedAtUtc: isoOffsetDays(-7, 12),
      subscriptionEndsAtUtc: isoOffsetDays(23),
    },
    {
      checkoutId: 'chk-pending-1',
      tenantId: 'tenant-cairo',
      status: 'Pending',
      planCode: 'QUARTERLY',
      planNameAr: 'باقة 3 شهور',
      amountEgp: 4700,
      paymentMethod: 'Wallet',
      transferReference: 'VC-771204',
      senderPhone: '01011112222',
      createdAtUtc: isoOffsetDays(0, 9),
    },
  ]

  const graceRequests: GraceRequestSummary[] = [
    {
      id: 'gr-1',
      tenantId: 'tenant-cairo',
      labNameAr: 'معمل القاهرة الدقيق',
      requestedByName: 'د. عمر عبد العزيز',
      requestedDays: 10,
      reason: 'ننتظر إنهاء التحويل البنكي لحساب الشركة مطلع الأسبوع القادم، نرجو مهلة 10 أيام استثنائية.',
      status: 'Pending',
      approvedDays: null,
      adminNotes: null,
      reviewedByName: null,
      reviewedAtUtc: null,
      createdAtUtc: isoOffsetDays(0, 7),
    },
  ]

  const promoCodes: PromoCodeItem[] = [
    {
      id: 'promo-1',
      code: 'LAUNCH500',
      description: 'خصم ترحيبي 500 ج.م لأول 20 معمل أسنان في الإطلاق',
      discountType: 0,
      discountValue: 500,
      applicablePlanCode: null,
      maxRedemptions: 20,
      usedCount: 3,
      expiresAtUtc: isoOffsetDays(60),
      isActive: true,
      createdByName: 'م. محمد شرف (صاحب المشروع)',
      createdAtUtc: isoOffsetDays(-30),
    },
    {
      id: 'promo-2',
      code: 'ANNUAL15',
      description: 'خصم 15% إضافي على الباقة السنوية للمعامل الكبرى',
      discountType: 1,
      discountValue: 15,
      applicablePlanCode: 'ANNUAL',
      maxRedemptions: 10,
      usedCount: 1,
      expiresAtUtc: isoOffsetDays(90),
      isActive: true,
      createdByName: 'م. محمد شرف (صاحب المشروع)',
      createdAtUtc: isoOffsetDays(-15),
    },
  ]

  const announcements: PlatformAnnouncementItem[] = []

  const tickets: SupportTicketDetail[] = [
    {
      id: 'tkt-1',
      ticketNumber: 'SUP-2026-0014',
      tenantId: 'tenant-nile',
      labNameAr: 'معمل النيل الرقمي للأسنان',
      createdByName: 'م. طارق الشناوي',
      createdByPhone: '01012345678',
      category: 'Technical',
      priority: 1,
      subject: 'إعداد طابعة الباركود الحرارية مقاس 50×30 مم',
      description: 'السلام عليكم، اشترينا طابعة ستيكر حراري Xprinter لعلب الحالات ونحتاج التأكد من ضبط الهوامش عند طباعة ستيكر الحالة.',
      status: 1,
      assignedToName: 'أ. سلمى حسام (أدمن المنصة)',
      hasAttachment: true,
      attachmentFileName: 'xprinter-label-sample.svg',
      createdAtUtc: isoOffsetDays(-1, 9),
      updatedAtUtc: isoOffsetDays(0, 8),
      replies: [
        {
          id: 'rep-1',
          authorName: 'أ. سلمى حسام (أدمن المنصة)',
          authorRole: 'PlatformOps',
          isFromPlatform: true,
          message: 'أهلاً م. طارق! من داخل أي حالة اضغط زر «ستيكر باركود» واختر مقاس 50×30 مم — التصميم جاهز تلقائياً بدون هوامش لطابعات Xprinter الحرارية.',
          createdAtUtc: isoOffsetDays(0, 8),
        },
      ],
    },
    {
      id: 'tkt-2',
      ticketNumber: 'SUP-2026-0015',
      tenantId: 'tenant-cairo',
      labNameAr: 'معمل القاهرة الدقيق',
      createdByName: 'د. عمر عبد العزيز',
      createdByPhone: '01122334455',
      category: 'Billing',
      priority: 2,
      subject: 'استفسار عن تفعيل باقة 6 شهور بكود الخصم',
      description: 'قمنا برفع إيصال إنستاباي لباقة 6 شهور مع كود LAUNCH500، برجاء مراجعة الإيصال وتفعيل الاشتراك.',
      status: 0,
      assignedToName: null,
      hasAttachment: false,
      createdAtUtc: isoOffsetDays(0, 8),
      updatedAtUtc: isoOffsetDays(0, 8),
      replies: [],
    },
  ]

  const notifications: (AppNotificationItem & { targetScope: 'platform' | string })[] = [
    {
      id: 'notif-p1',
      targetScope: 'platform',
      category: 'Payment',
      severity: 'Warning',
      titleAr: 'دفعة جديدة للمراجعة — معمل القاهرة الدقيق',
      bodyAr: '«معمل القاهرة الدقيق» بيقول إنه حوّل 4,700 ج.م (محفظة) لباقة 3 شهور. رقم العملية: VC-771204.',
      actionRoute: 'platform-finance',
      entityId: 'chk-pending-1',
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 8),
    },
    {
      id: 'notif-p2',
      targetScope: 'platform',
      category: 'Grace',
      severity: 'Info',
      titleAr: 'طلب مهلة استثنائية (10 أيام)',
      bodyAr: 'طلب «معمل القاهرة الدقيق» مهلة 10 أيام — يحتاج موافقة صاحب المشروع (CEO) لتجاوزه 7 أيام.',
      actionRoute: 'admin-grace',
      entityId: 'gr-1',
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 7),
    },
    {
      id: 'notif-p3',
      targetScope: 'platform',
      category: 'Support',
      severity: 'Warning',
      titleAr: 'تذكرة دعم فني جديدة SUP-2026-0015',
      bodyAr: 'معمل القاهرة الدقيق فتح تذكرة بخصوص تفعيل باقة 6 شهور.',
      actionRoute: 'admin-tickets',
      entityId: 'tkt-2',
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 8),
    },
    {
      id: 'notif-n1',
      targetScope: 'tenant-nile',
      category: 'Case',
      severity: 'Warning',
      titleAr: 'حالة مستعجلة قريبة من التسليم',
      bodyAr: 'الحالة NDL-2026-00101 (د. أحمد الشريف — 4 وحدات زيركون) موعد تسليمها غداً.',
      actionRoute: 'cases',
      entityId: 'case-n101',
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 9),
    },
    {
      id: 'notif-n2',
      targetScope: 'tenant-nile',
      category: 'Inventory',
      severity: 'Warning',
      titleAr: 'تنبيه نقص خامات في المخزن',
      bodyAr: 'صنف «بلوكات IPS e.max Press HT» و«ريزن طباعة 3D» وصلا لحد إعادة الطلب.',
      actionRoute: 'inventory',
      entityId: null,
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 8),
    },
    {
      id: 'notif-n3',
      targetScope: 'tenant-nile',
      category: 'Support',
      severity: 'Success',
      titleAr: 'رد جديد من الدعم الفني على SUP-2026-0014',
      bodyAr: 'رد فريق دعم دنت تاج بخصوص إعداد طابعة الباركود الحرارية.',
      actionRoute: 'lab-support',
      entityId: 'tkt-1',
      isRead: false,
      createdAtUtc: isoOffsetDays(0, 8),
    },
  ]

  const auditLogs: PlatformAuditLogItem[] = [
    {
      id: 'aud-1',
      tenantId: 'tenant-nile',
      labNameAr: 'معمل النيل الرقمي للأسنان',
      actorName: 'م. طارق الشناوي',
      actorRole: 'LabOwner',
      action: 'CREATE_CASE',
      entityType: 'LabCase',
      entityId: 'NDL-2026-00101',
      detailsJson: '{"units":4,"shade":"BL2","urgent":true}',
      isAlert: false,
      createdAtUtc: isoOffsetDays(-2, 10),
    },
    {
      id: 'aud-2',
      tenantId: 'tenant-nile',
      labNameAr: 'معمل النيل الرقمي للأسنان',
      actorName: 'أ. سلمى حسام (أدمن المنصة)',
      actorRole: 'PlatformOps',
      action: 'SubscriptionPaid',
      entityType: 'SubscriptionCheckout',
      entityId: 'chk-paid-1',
      detailsJson: '{"amountEgp":2000,"plan":"MONTHLY"}',
      isAlert: false,
      createdAtUtc: isoOffsetDays(-7, 11),
    },
  ]

  const resetRequests: PreviewResetRequest[] = [
    {
      id: 'rst-1',
      tenantId: 'tenant-nile',
      userId: 'user-nile-tech2',
      userFullName: 'م. زياد محمود',
      userRole: 'Technician',
      email: 'cadcam@nilelab.eg',
      requestedPhone: '01099887766',
      status: 'Pending',
      code: null,
      failedAttempts: 0,
      issuedByName: null,
      expiresAtUtc: isoOffsetDays(1),
      createdAtUtc: isoOffsetDays(0, 9),
    },
  ]

  return {
    version: 4,
    tenants,
    users,
    services,
    doctors,
    cases,
    invoices,
    payments,
    expenses,
    suppliers,
    inventoryItems,
    purchases,
    movements,
    techConfigs,
    techSettlements: [],
    subscriptionPayments,
    checkouts,
    graceRequests,
    promoCodes,
    announcements,
    tickets,
    notifications,
    auditLogs,
    resetRequests,
  }
}

function loadDb(): PreviewDb {
  try {
    const raw = localStorage.getItem(PREVIEW_DB_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as PreviewDb
      if (parsed && parsed.version === 4 && Array.isArray(parsed.tenants) && Array.isArray(parsed.users)) {
        return parsed
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const fresh = buildInitialDb()
  saveDb(fresh)
  return fresh
}

function saveDb(db: PreviewDb): void {
  try {
    localStorage.setItem(PREVIEW_DB_KEY, JSON.stringify(db))
  } catch {
    // quota fallback ignored
  }
}

export function resetDemoPreviewDb(): void {
  localStorage.removeItem(PREVIEW_DB_KEY)
  const fresh = buildInitialDb()
  saveDb(fresh)
}

interface PreviewJournal {
  id: string
  tenantId: string
  entryNumber: string
  entryDateUtc: string
  /** 'Manual' and 'ManualReversal' are stored; the rest are derived from invoices, payments and expenses. */
  sourceType: string
  description: string
  reversesEntryId: string | null
  lines: { accountCode: string; debit: number; credit: number; doctorId: string | null; costCenterId: string | null; memo: string | null }[]
}

/** The standard chart of accounts, as the server seeds it. */
/** Treasury ledger codes by treasury account (cash, wallets, bank). */
const TREASURY_CODES = ['1101', '1102', '1103'] as const
const PREVIEW_CHEQUE_PENDING = 1
const PREVIEW_CHEQUE_DUE_DAYS = 18
const PREVIEW_MS_PER_DAY = 86_400_000

/** Sample fixed assets shown in the preview (read-only). */
const PREVIEW_FIXED_ASSETS = [
  { id: 'fa-furnace', name: 'فرن زيركون', category: 'معدات', purchaseDate: '2026-01-10', cost: 180000, salvageValue: 20000, usefulLifeMonths: 60 },
  { id: 'fa-scanner', name: 'سكانر موديلات', category: 'أجهزة رقمية', purchaseDate: '2026-04-01', cost: 95000, salvageValue: 5000, usefulLifeMonths: 36 },
]

const PREVIEW_ACCOUNTS: { code: string; nameAr: string; nameEn: string; accountType: number }[] = [
  { code: '1101', nameAr: 'الخزنة (كاش)', nameEn: 'Cash drawer', accountType: 0 },
  { code: '1102', nameAr: 'إنستا باي والمحافظ', nameEn: 'InstaPay & wallets', accountType: 0 },
  { code: '1103', nameAr: 'البنك', nameEn: 'Bank', accountType: 0 },
  { code: '1200', nameAr: 'ذمم الأطباء', nameEn: 'Doctors receivables', accountType: 0 },
  { code: '2100', nameAr: 'الموردين', nameEn: 'Suppliers payable', accountType: 1 },
  { code: '3100', nameAr: 'أرصدة أول المدة', nameEn: 'Opening balance equity', accountType: 2 },
  { code: '4100', nameAr: 'إيرادات التركيبات', nameEn: 'Prosthetics revenue', accountType: 3 },
  { code: '5100', nameAr: 'خامات', nameEn: 'Materials', accountType: 4 },
  { code: '5200', nameAr: 'أجور الفنيين', nameEn: 'Technician wages', accountType: 4 },
  { code: '5300', nameAr: 'مصروفات تشغيل', nameEn: 'Operating expenses', accountType: 4 },
]

function jsonRes(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

/** Treasury account a payment method lands in: cash, wallets (InstaPay, Vodafone Cash) or bank. */
function treasuryOfMethod(method: number): number {
  if (method === 0) return 0
  if (method === 1 || method === 3) return 1
  return 2
}

function previewTreasury(db: PreviewDb, tenantId: string): PreviewTreasury {
  db.treasury ??= []
  let t = db.treasury.find((x) => x.tenantId === tenantId)
  if (!t) {
    t = { tenantId, entries: [], opening: { cash: 0, wallets: 0, bank: 0, startDate: null }, closes: [] }
    db.treasury.push(t)
  }
  return t
}

/** Every treasury movement: payments and expenses from the preview data plus transfers, opening balances and count differences. */
function treasuryMovements(db: PreviewDb, tenantId: string) {
  const t = previewTreasury(db, tenantId)
  const rows: { journalEntryId: string; entryNumber: string; dateUtc: string; sourceType: string; description: string; account: number; in: number; out: number }[] = []
  for (const p of db.payments.filter((x) => x.tenantId === tenantId && !x.isReversed))
    rows.push({ journalEntryId: p.id, entryNumber: p.receiptNumber, dateUtc: p.paymentDateUtc, sourceType: 'Payment', description: p.receiptNumber, account: treasuryOfMethod(p.method), in: p.amount, out: 0 })
  for (const e of db.expenses.filter((x) => x.tenantId === tenantId))
    rows.push({ journalEntryId: e.id, entryNumber: e.id.slice(-6).toUpperCase(), dateUtc: e.expenseDateUtc, sourceType: 'Expense', description: e.description, account: treasuryOfMethod(e.paymentMethod), in: 0, out: e.amount })
  for (const e of db.expenses.filter((x) => x.tenantId === tenantId && x.isReversed && x.reversedAtUtc))
    rows.push({ journalEntryId: `${e.id}-rev`, entryNumber: e.id.slice(-6).toUpperCase(), dateUtc: e.reversedAtUtc ?? e.expenseDateUtc, sourceType: 'ExpenseReversal', description: e.description, account: treasuryOfMethod(e.paymentMethod), in: e.amount, out: 0 })
  for (const e of t.entries)
    for (const [acc, amt] of Object.entries(e.amounts))
      if (amt) rows.push({ journalEntryId: e.id, entryNumber: e.id.slice(-6).toUpperCase(), dateUtc: e.dateUtc, sourceType: e.sourceType, description: e.description, account: Number(acc), in: amt > 0 ? amt : 0, out: amt < 0 ? -amt : 0 })
  return rows.sort((a, b) => b.dateUtc.localeCompare(a.dateUtc))
}

function treasuryBalance(db: PreviewDb, tenantId: string, account: number, beforeUtc?: string): number {
  return treasuryMovements(db, tenantId)
    .filter((m) => m.account === account && (!beforeUtc || m.dateUtc < beforeUtc))
    .reduce((sum, m) => sum + m.in - m.out, 0)
}

/** UTC bounds of a lab-local (Cairo, approximated as UTC+2) calendar day. */
function cairoDayBounds(day: string): [string, string] {
  const start = new Date(`${day}T00:00:00+02:00`)
  return [start.toISOString(), new Date(start.getTime() + 86_400_000).toISOString()]
}

function cairoToday(): string {
  return new Date(Date.now() + 2 * 3_600_000).toISOString().slice(0, 10)
}

function cashDay(db: PreviewDb, tenantId: string, day: string) {
  const [start, end] = cairoDayBounds(day)
  const movements = treasuryMovements(db, tenantId)
    .filter((m) => m.account === 0 && m.dateUtc >= start && m.dateUtc < end && m.sourceType !== 'CashOverShort')
    .reverse()
  const openingBalance = treasuryBalance(db, tenantId, 0, start)
  const cashIn = movements.reduce((s, m) => s + m.in, 0)
  const cashOut = movements.reduce((s, m) => s + m.out, 0)
  const close = previewTreasury(db, tenantId).closes.find((c) => c.date === day) ?? null
  return { date: day, openingBalance, cashIn, cashOut, expectedBalance: openingBalance + cashIn - cashOut, movements, close }
}

function errRes(detail: string, status = 400): Response {
  return jsonRes({ detail, title: detail, status }, status)
}

/** Generates a real anatomical 3D Molar Dental Crown ASCII STL mesh for Three.js STLLoader! */
function generateDentalCrownAsciiStl(): string {
  const segs = 28
  const rings = 12
  const pts: [number, number, number][][] = []

  for (let r = 0; r <= rings; r++) {
    const t = r / rings // 0 = cervical base, 1 = occlusal top
    const ring: [number, number, number][] = []
    for (let s = 0; s < segs; s++) {
      const theta = (s / segs) * Math.PI * 2
      // Rounded square molar profile (buccal-lingual & mesial-distal)
      const superFactor = Math.pow(Math.pow(Math.abs(Math.cos(theta)), 3.2) + Math.pow(Math.abs(Math.sin(theta)), 3.2), -1 / 3.2)
      const bulge = 1 + 0.16 * Math.sin(t * Math.PI) - 0.14 * Math.pow(t, 2.2)
      const radius = 4.6 * superFactor * bulge
      const x = radius * Math.cos(theta)
      const z = radius * 0.92 * Math.sin(theta)
      let y = t * 7.4
      // 4 anatomical molar cusps + central fossa on the top half
      if (t > 0.55) {
        const cuspBlend = (t - 0.55) / 0.45
        const cuspWave = 0.5 + 0.5 * Math.cos(4 * (theta - Math.PI / 4))
        const groove = Math.sin(theta * 2) * 0.15
        y += cuspBlend * (0.95 * cuspWave - 0.25 + groove)
      }
      ring.push([x, y, z])
    }
    pts.push(ring)
  }

  const lines: string[] = ['solid Denttag_Zirconia_Crown']
  const addTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    lines.push(`facet normal ${nx.toFixed(4)} ${ny.toFixed(4)} ${nz.toFixed(4)}`)
    lines.push('  outer loop')
    lines.push(`    vertex ${a[0].toFixed(3)} ${a[1].toFixed(3)} ${a[2].toFixed(3)}`)
    lines.push(`    vertex ${b[0].toFixed(3)} ${b[1].toFixed(3)} ${b[2].toFixed(3)}`)
    lines.push(`    vertex ${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)}`)
    lines.push('  endloop')
    lines.push('endfacet')
  }

  // Outer crown walls
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const sn = (s + 1) % segs
      addTri(pts[r][s], pts[r][sn], pts[r + 1][sn])
      addTri(pts[r][s], pts[r + 1][sn], pts[r + 1][s])
    }
  }

  // Occlusal central fossa cap (concave dental pit!)
  const topCenter: [number, number, number] = [0, 6.75, 0]
  const topRing = pts[rings]
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs
    addTri(topRing[s], topRing[sn], topCenter)
  }

  // Cervical margin base cap
  const baseCenter: [number, number, number] = [0, 0.35, 0]
  const baseRing = pts[0]
  for (let s = 0; s < segs; s++) {
    const sn = (s + 1) % segs
    addTri(baseRing[sn], baseRing[s], baseCenter)
  }

  lines.push('endsolid Denttag_Zirconia_Crown')
  return lines.join('\n')
}

/** Builds a clean valid %PDF-1.4 document with ASCII summary lines so any browser/OS PDF viewer opens it cleanly. */
function buildMinimalPdfResponse(fileName: string, heading: string, bodyLines: string[]): Response {
  const esc = (s: string) =>
    s
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .trim() || '-'

  const contentOps: string[] = [
    'BT',
    '/F1 18 Tf',
    '50 770 Td',
    `(${esc(heading)}) Tj`,
    '/F1 10 Tf',
    '0 -22 Td',
    '(Denttag Interactive Preview Document) Tj',
    '0 -16 Td',
    '(------------------------------------------------------------------------) Tj',
  ]
  for (const line of bodyLines.slice(0, 32)) {
    contentOps.push('0 -18 Td')
    contentOps.push(`(${esc(line)}) Tj`)
  }
  contentOps.push('ET')
  const stream = contentOps.join('\n')

  const objs = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
    `5 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\n`,
  ]

  let pdf = '%PDF-1.4\n'
  const offsets: number[] = [0]
  for (const obj of objs) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefPos = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`

  return new Response(new Blob([pdf], { type: 'application/pdf' }), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName}"`,
    },
  })
}

function buildCsvExcelResponse(fileName: string, headers: string[], rows: (string | number | null | undefined)[][]): Response {
  const esc = (val: string | number | null | undefined) => {
    const s = String(val ?? '')
    return `"${s.replace(/"/g, '""')}"`
  }
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n')
  const safeName = fileName.replace(/\.xlsx$/i, '.csv')
  return new Response(new Blob([csv], { type: 'text/csv; charset=utf-8' }), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}"`,
    },
  })
}

function buildLabAssetSvg(kind: 'logo' | 'stamp', labNameEn: string): Response {
  const svg =
    kind === 'logo'
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="44" fill="#303841"/><circle cx="120" cy="96" r="46" fill="#76ABAE" fill-opacity="0.22"/><path d="M90 76 C90 56 150 56 150 76 C150 105 140 132 132 152 C128 162 124 134 120 134 C116 134 112 162 108 152 C100 132 90 105 90 76 Z" fill="#76ABAE" stroke="#FFFFFF" stroke-width="4"/><text x="120" y="198" text-anchor="middle" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="#FFFFFF">${labNameEn.slice(0, 22)}</text></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" fill="none" stroke="#1E3A8A" stroke-width="5" stroke-dasharray="8 4"/><circle cx="110" cy="110" r="78" fill="none" stroke="#1E3A8A" stroke-width="2"/><text x="110" y="102" text-anchor="middle" font-family="system-ui,sans-serif" font-size="16" font-weight="900" fill="#1E3A8A">APPROVED</text><text x="110" y="126" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="#1E3A8A">${labNameEn.slice(0, 18)}</text></svg>`
  return new Response(new Blob([svg], { type: 'image/svg+xml' }), {
    status: 200,
    headers: { 'Content-Type': 'image/svg+xml' },
  })
}

function daysBetweenNow(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000))
}

function buildTenantSubscription(db: PreviewDb, tenant: PreviewTenant): TenantSubscription {
  const secRem = Math.max(0, Math.floor((new Date(tenant.subscriptionEndsAtUtc).getTime() - Date.now()) / 1000))
  const daysRem = Math.ceil(secRem / 86400)
  const latestGrace = db.graceRequests
    .filter((g) => g.tenantId === tenant.id)
    .sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc))[0] ?? null
  const paymentHistory = db.subscriptionPayments
    .filter((p) => p.tenantId === tenant.id)
    .sort((a, b) => b.paidAtUtc.localeCompare(a.paidAtUtc))

  return {
    planCode: tenant.subscriptionPlanCode,
    planName: tenant.subscriptionPlan,
    planNameEn: tenant.subscriptionPlanEn,
    currentPlanPriceEgp: AVAILABLE_PLANS.find((p) => p.code === tenant.subscriptionPlanCode)?.priceEgp ?? tenant.monthlyPriceEgp,
    monthlyPriceEgp: tenant.monthlyPriceEgp,
    currencyCode: 'EGP',
    status: tenant.isExpired ? 'Expired' : tenant.isInGracePeriod ? 'GracePeriod' : tenant.isTrial ? 'Trial' : 'Active',
    isTrial: tenant.isTrial,
    isExpired: tenant.isExpired || secRem <= 0,
    isInGracePeriod: tenant.isInGracePeriod,
    graceDaysGranted: tenant.graceDaysGranted,
    graceUsedInCurrentCycle: tenant.graceUsedInCurrentCycle,
    canRequestGracePeriod: !tenant.graceUsedInCurrentCycle && (!latestGrace || latestGrace.status !== 'Pending'),
    showExpiryWarning: daysRem <= 7,
    startedAtUtc: tenant.trialStartedAtUtc,
    endsAtUtc: tenant.subscriptionEndsAtUtc,
    queuedPlanStartsAtUtc: null,
    daysRemaining: daysRem,
    totalSecondsRemaining: secRem,
    lastRenewalReference: tenant.lastRenewalReference ?? null,
    latestGraceRequest: latestGrace,
    availablePlans: AVAILABLE_PLANS,
    paymentHistory,
  }
}

function buildAuthUser(db: PreviewDb, user: PreviewUser): StoredAuth['user'] {
  const tenant = user.tenantId ? db.tenants.find((t) => t.id === user.tenantId) ?? null : null
  return {
    userId: user.id,
    tenantId: user.tenantId,
    labNameAr: tenant?.nameAr ?? null,
    labNameEn: tenant?.nameEn ?? null,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    canViewPrices: user.canViewPrices,
    hasFinancePin: false,
    preferredLang: 'ar',
    preferredTheme: 'light',
    specialtyLabel: user.specialtyLabel,
    allowedStagesCsv: user.allowedStagesCsv,
    allowedCategoriesCsv: user.allowedCategoriesCsv,
    permissions: user.permissions,
    subscription: tenant ? buildTenantSubscription(db, tenant) : null,
    platformPermissions: user.platformPermissions ?? null,
  }
}

function buildAuthResponse(db: PreviewDb, user: PreviewUser): StoredAuth {
  return {
    accessToken: `preview-jwt::${user.id}`,
    refreshToken: `preview-refresh::${user.id}`,
    accessTokenExpiresAtUtc: isoOffsetDays(7),
    user: buildAuthUser(db, user),
  }
}

function resolveCurrentUser(db: PreviewDb, init?: RequestInit): PreviewUser | null {
  const headers = new Headers(init?.headers)
  const authHeader = headers.get('Authorization') ?? ''
  const match = /preview-jwt::([^\s]+)/.exec(authHeader)
  if (match?.[1]) {
    return db.users.find((u) => u.id === match[1]) ?? null
  }
  try {
    const raw = localStorage.getItem('denttag_auth_v1')
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAuth
      const uidMatch = /preview-jwt::([^\s]+)/.exec(parsed.accessToken ?? '')
      if (uidMatch?.[1]) return db.users.find((u) => u.id === uidMatch[1]) ?? null
    }
  } catch {
    // ignore
  }
  return null
}

function summarizeCase(db: PreviewDb, c: PreviewCase, canViewPrices: boolean) {
  const doc = db.doctors.find((d) => d.id === c.doctorId)
  const clinic = doc?.clinics.find((cl) => cl.id === c.clinicId) ?? doc?.clinics[0]
  const firstItem = c.items[0]
  const totalUnits = c.items.reduce((s, i) => s + i.unitCount, 0)
  const completedStages = c.stages.filter((s) => s.status === StageStatus.Completed || s.status === StageStatus.Skipped).length
  const activeStage =
    c.stages.find((s) => s.status === StageStatus.InProgress) ??
    c.stages.find((s) => s.status === StageStatus.NotStarted) ??
    c.stages[c.stages.length - 1]
  const progressPercent =
    c.status === CaseStatus.ReadyForDelivery || c.status === CaseStatus.Delivered || c.status === CaseStatus.Completed
      ? 100
      : c.stages.length > 0
        ? Math.round((completedStages / c.stages.length) * 100)
        : 0

  return {
    id: c.id,
    caseNumber: c.caseNumber,
    doctorId: c.doctorId,
    doctorNameAr: doc?.fullNameAr ?? 'دكتور غير معروف',
    doctorNameEn: doc?.fullNameEn ?? 'Unknown Doctor',
    clinicName: clinic?.name ?? null,
    patientName: c.patientName,
    primaryCategory: firstItem?.category ?? 'زيركون',
    primaryServiceAr: firstItem?.serviceNameAr ?? 'تركيبة أسنان',
    primaryServiceEn: firstItem?.serviceNameEn ?? 'Dental Restoration',
    toothNumbersSummary: c.items.map((i) => i.toothNumbersCsv).join(' · '),
    totalUnits,
    primaryShade: firstItem?.shade ?? 'A2',
    status: c.status,
    currentStage: activeStage?.stage ?? null,
    currentStageId: activeStage?.id ?? null,
    assignedTechnicianId: activeStage?.assignedTechnicianId ?? null,
    assignedTechnicianName: activeStage?.assignedTechnicianName ?? null,
    progressPercent,
    isUrgent: c.isUrgent,
    isMockup: c.isMockup,
    isRemake: Boolean(c.parentCaseId) || c.status === CaseStatus.Remake,
    originalResponsibleTechnicianName: c.originalResponsibleTechnicianName ?? null,
    dueDateUtc: c.dueDateUtc,
    createdAtUtc: c.createdAtUtc,
    totalAmount: canViewPrices ? c.totalAmount : null,
    invoiceId: c.invoiceId ?? null,
    invoiceNumber: c.invoiceNumber ?? null,
    attachmentCount: c.attachments.length,
  }
}

function detailCase(db: PreviewDb, c: PreviewCase, canViewPrices: boolean) {
  const doc = db.doctors.find((d) => d.id === c.doctorId)
  const clinic = doc?.clinics.find((cl) => cl.id === c.clinicId) ?? doc?.clinics[0]
  return {
    id: c.id,
    caseNumber: c.caseNumber,
    doctorId: c.doctorId,
    doctorNameAr: doc?.fullNameAr ?? '',
    doctorNameEn: doc?.fullNameEn ?? '',
    doctorPhone: doc?.phone ?? '',
    clinicId: c.clinicId ?? null,
    clinicName: clinic?.name ?? null,
    patientName: c.patientName,
    pickupAddress: c.pickupAddress,
    dueDateUtc: c.dueDateUtc,
    isUrgent: c.isUrgent,
    isMockup: c.isMockup,
    notes: c.notes,
    shadeDiagramImageBase64: c.shadeDiagramImageBase64 ?? null,
    shadeDiagramNotesJson: c.shadeDiagramNotesJson ?? null,
    status: c.status,
    subtotal: canViewPrices ? c.subtotal : null,
    discountAmount: canViewPrices ? c.discountAmount : null,
    totalAmount: canViewPrices ? c.totalAmount : null,
    advanceDepositAmount: canViewPrices ? c.advanceDepositAmount : null,
    invoiceId: c.invoiceId ?? null,
    invoiceNumber: c.invoiceNumber ?? null,
    parentCaseId: c.parentCaseId ?? null,
    remakeReason: c.remakeReason ?? null,
    originalResponsibleTechnicianId: c.originalResponsibleTechnicianId ?? null,
    originalResponsibleTechnicianName: c.originalResponsibleTechnicianName ?? null,
    originalStageAttributionJson: c.originalStageAttributionJson ?? null,
    createdAtUtc: c.createdAtUtc,
    items: c.items.map((it) => ({
      id: it.id,
      serviceNameAr: it.serviceNameAr,
      serviceNameEn: it.serviceNameEn,
      toothNumbersCsv: it.toothNumbersCsv,
      unitCount: it.unitCount,
      shade: it.shade,
      unitPrice: canViewPrices ? it.unitPrice : null,
      lineTotal: canViewPrices ? it.lineTotal : null,
    })),
    stages: c.stages,
    attachments: c.attachments.map(({ dataBase64: _b, kind: _k, ...rest }) => rest),
    history: c.history,
  }
}

function doctorBalance(db: PreviewDb, doc: PreviewDoctor): number {
  const invTotal = db.invoices
    .filter((i) => i.tenantId === doc.tenantId && i.doctorId === doc.id && i.status !== InvoiceStatus.Voided)
    .reduce((s, i) => s + (i.totalAmount - i.paidAmount), 0)
  return doc.openingBalance + invTotal
}

function recomputeCaseStatus(c: PreviewCase): void {
  if (c.status === CaseStatus.Delivered || c.status === CaseStatus.Completed || c.status === CaseStatus.Cancelled) return
  const allDone = c.stages.length > 0 && c.stages.every((s) => s.status === StageStatus.Completed || s.status === StageStatus.Skipped)
  if (allDone) {
    c.status = CaseStatus.ReadyForDelivery
  } else if (c.status !== CaseStatus.Remake) {
    c.status = CaseStatus.InProduction
  }
}

function getJsonBody<T = Record<string, unknown>>(init?: RequestInit): T {
  if (!init?.body || typeof init.body !== 'string') return {} as T
  try {
    return JSON.parse(init.body) as T
  } catch {
    return {} as T
  }
}

function pushAudit(db: PreviewDb, user: PreviewUser | null, action: string, entityType: string, entityId: string, details: Record<string, unknown>, isAlert = false) {
  const tenant = user?.tenantId ? db.tenants.find((t) => t.id === user.tenantId) : null
  db.auditLogs.unshift({
    id: uid('aud'),
    tenantId: user?.tenantId ?? null,
    labNameAr: tenant?.nameAr ?? null,
    actorName: user?.fullName ?? 'System',
    actorRole: user?.role ?? 'System',
    action,
    entityType,
    entityId,
    detailsJson: JSON.stringify(details),
    isAlert,
    createdAtUtc: new Date().toISOString(),
  })
}

interface PreviewContactMessage {
  id: string
  fullName: string
  email: string | null
  phone: string | null
  labName: string | null
  subject: string | null
  message: string
  isRead: boolean
  readAtUtc: string | null
  createdAtUtc: string
}

/** Contact-form messages live only for the browser session in the preview. */
const previewContactMessages: PreviewContactMessage[] = []

const DEFAULT_PORTAL_SETTINGS: PreviewPortalSettings = {
  showProductionTimeline: true,
  showPatientInformation: true,
  showDesigns: true,
  allowFileDownloads: true,
  allowComments: true,
  allowModificationRequests: true,
  allowDesignApproval: true,
  showDeliveredCases: true,
}

const PORTAL_STAGE_NAMES: Record<number, [string, string]> = {
  [ProductionStage.Design]: ['التصميم', 'Design'],
  [ProductionStage.Milling]: ['التفريز', 'Milling'],
  [ProductionStage.Layering]: ['الطبقات', 'Layering'],
  [ProductionStage.Glazing]: ['الجليز', 'Glazing'],
  [ProductionStage.QC]: ['مراجعة الجودة', 'Quality check'],
}

/** Doctor id carried by a preview portal token (`preview-portal::<doctorId>`), or null. */
function resolvePortalDoctor(db: PreviewDb, init?: RequestInit): PreviewDoctor | null {
  const header = new Headers(init?.headers).get('Authorization') ?? ''
  const match = /preview-portal::([^\s]+)/.exec(header)
  return match?.[1] ? (db.doctors.find((d) => d.id === match[1]) ?? null) : null
}

function portalSettingsFor(db: PreviewDb, doctorId: string): PreviewPortalSettings {
  return { ...DEFAULT_PORTAL_SETTINGS, ...(db.portalSettings?.[doctorId] ?? {}) }
}

function activePortalLink(db: PreviewDb, doctorId: string): PreviewPortalLink | undefined {
  const now = Date.now()
  return (db.portalLinks ?? []).find((l) => l.doctorId === doctorId && !l.revoked && Date.parse(l.expiresAtUtc) > now)
}

function portalLinkDto(doctorId: string, link: PreviewPortalLink | undefined) {
  return {
    id: link?.id ?? null,
    linkId: link?.id ?? null,
    doctorId,
    hasActiveLink: Boolean(link),
    token: link?.token ?? null,
    expiresAtUtc: link?.expiresAtUtc ?? null,
    isRevoked: false,
    lastAccessedAtUtc: link?.lastAccessedAtUtc ?? null,
    accessCount: link?.accessCount ?? 0,
    createdAtUtc: link?.createdAtUtc ?? null,
    createdByName: link?.createdByName ?? null,
  }
}

function portalCaseProgress(c: PreviewCase): number {
  if (c.status === CaseStatus.ReadyForDelivery || c.status === CaseStatus.Delivered || c.status === CaseStatus.Completed) return 100
  if (c.stages.length === 0) return 0
  const done = c.stages.filter((st) => st.status === StageStatus.Completed || st.status === StageStatus.Skipped).length
  return Math.round((done / c.stages.length) * 100)
}

function portalCaseSummary(c: PreviewCase) {
  const active = c.stages.find((st) => st.status === StageStatus.InProgress) ?? c.stages.find((st) => st.status === StageStatus.NotStarted)
  const names = active ? PORTAL_STAGE_NAMES[active.stage] : undefined
  const first = c.items[0]
  return {
    id: c.id,
    caseNumber: c.caseNumber,
    patientName: c.patientName,
    status: c.status,
    receivedAtUtc: c.createdAtUtc,
    dueDateUtc: c.dueDateUtc,
    pendingDesigns: 0,
    latestDesignStatus: null,
    serviceNameAr: first?.serviceNameAr ?? null,
    serviceNameEn: first?.serviceNameEn ?? null,
    toothNumbersCsv: c.items.map((i) => i.toothNumbersCsv).join(', '),
    shade: first?.shade ?? null,
    material: first?.category ?? null,
    currentStageNameAr: names?.[0] ?? null,
    currentStageNameEn: names?.[1] ?? null,
    isUrgent: c.isUrgent,
    isOverdue: isPortalCaseOverdue(c),
    progressPercent: portalCaseProgress(c),
    unreadMessagesCount: 0,
  }
}

function isPortalCaseOverdue(c: PreviewCase): boolean {
  const open = c.status !== CaseStatus.Delivered && c.status !== CaseStatus.Completed && c.status !== CaseStatus.Cancelled
  return open && Date.parse(c.dueDateUtc) < Date.now()
}

/**
 * Doctor portal routes for the in-browser preview: the lab side (portal link, settings, login access)
 * and the doctor side (link exchange, dashboard, cases, messages). Returns null when the path is not a portal route.
 */
function handlePortalRoutes(db: PreviewDb, me: PreviewUser | null, method: string, pathname: string, qs: URLSearchParams, init: RequestInit): Response | null {
  // ---- Lab side ----
  const linkMatch = /^\/api\/v1\/doctors\/([^/]+)\/portal-link$/.exec(pathname)
  if (linkMatch) {
    if (!me) return errRes('Unauthorized', 401)
    const doctor = db.doctors.find((d) => d.id === linkMatch[1] && d.tenantId === me.tenantId)
    if (!doctor) return errRes('الدكتور غير موجود.', 404)
    db.portalLinks ??= []
    if (method === 'GET') return jsonRes(portalLinkDto(doctor.id, activePortalLink(db, doctor.id)))
    if (method === 'POST') {
      const body = getJsonBody<{ expiresInDays?: number }>(init)
      const days = Math.min(Math.max(Number(body.expiresInDays) || 30, 1), 365)
      for (const l of db.portalLinks) if (l.doctorId === doctor.id) l.revoked = true
      const link: PreviewPortalLink = {
        id: uid('plink'),
        tenantId: me.tenantId,
        doctorId: doctor.id,
        token: uid('portal').replace(/-/g, ''),
        expiresAtUtc: isoOffsetDays(days),
        createdAtUtc: new Date().toISOString(),
        createdByName: me.fullName,
        revoked: false,
        accessCount: 0,
      }
      db.portalLinks.push(link)
      saveDb(db)
      return jsonRes(portalLinkDto(doctor.id, link))
    }
    if (method === 'DELETE') {
      for (const l of db.portalLinks) if (l.doctorId === doctor.id) l.revoked = true
      saveDb(db)
      return new Response(null, { status: 204 })
    }
  }

  if (pathname === '/api/v1/lab/portal-settings') {
    if (!me) return errRes('Unauthorized', 401)
    const doctorId = qs.get('doctorId') ?? '__lab__'
    if (method === 'GET') return jsonRes(portalSettingsFor(db, doctorId))
    if (method === 'PUT') {
      db.portalSettings ??= {}
      db.portalSettings[doctorId] = { ...DEFAULT_PORTAL_SETTINGS, ...getJsonBody<Partial<PreviewPortalSettings>>(init) }
      saveDb(db)
      return jsonRes(db.portalSettings[doctorId])
    }
  }

  const accessMatch = /^\/api\/v1\/doctors\/([^/]+)\/portal-access$/.exec(pathname)
  if (accessMatch) {
    if (!me) return errRes('Unauthorized', 401)
    const doctor = db.doctors.find((d) => d.id === accessMatch[1] && d.tenantId === me.tenantId)
    if (!doctor) return errRes('الدكتور غير موجود.', 404)
    // The preview has no doctor user accounts: the portal link is the way to try the portal here.
    if (method === 'GET') return jsonRes({ enabled: false, phone: doctor.phone, userId: null, mustChangePassword: false })
    return errRes('تسجيل دخول الدكتور بالموبايل متاح في النسخة الحقيقية فقط. استخدم رابط البوابة لتجربة البوابة في المعاينة.', 400)
  }

  // ---- Doctor side ----
  if (pathname === '/api/v1/portal/link/exchange' && method === 'POST') {
    const { token } = getJsonBody<{ token?: string }>(init)
    const link = (db.portalLinks ?? []).find((l) => l.token === token)
    if (!link || link.revoked || Date.parse(link.expiresAtUtc) <= Date.now()) {
      return errRes('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من المعمل.', 404)
    }
    const doctor = db.doctors.find((d) => d.id === link.doctorId)
    const tenant = db.tenants.find((t) => t.id === link.tenantId)
    if (!doctor || !tenant) return errRes('الرابط غير صالح.', 404)
    link.accessCount += 1
    link.lastAccessedAtUtc = new Date().toISOString()
    saveDb(db)
    return jsonRes({
      accessToken: `preview-portal::${doctor.id}`,
      expiresAtUtc: isoOffsetDays(1),
      doctorId: doctor.id,
      doctorNameAr: doctor.fullNameAr,
      doctorNameEn: doctor.fullNameEn,
      labNameAr: tenant.nameAr,
      labNameEn: tenant.nameEn,
      hasLabLogo: false,
      settings: portalSettingsFor(db, doctor.id),
    })
  }

  if (!pathname.startsWith('/api/v1/portal/')) return null
  const doctor = resolvePortalDoctor(db, init)
  if (!doctor) return errRes('Unauthorized', 401)
  const settings = portalSettingsFor(db, doctor.id)
  const myCases = db.cases
    .filter((c) => c.doctorId === doctor.id && c.tenantId === doctor.tenantId)
    .filter((c) => settings.showDeliveredCases || (c.status !== CaseStatus.Delivered && c.status !== CaseStatus.Completed))

  if (pathname === '/api/v1/portal/dashboard') {
    const tenant = db.tenants.find((t) => t.id === doctor.tenantId)
    const count = (pred: (c: PreviewCase) => boolean) => myCases.filter(pred).length
    return jsonRes({
      labNameAr: tenant?.nameAr ?? '',
      labNameEn: tenant?.nameEn ?? '',
      labPhone: tenant?.phonePrimary ?? null,
      labWhatsApp: tenant?.whatsApp ?? null,
      hasLabLogo: false,
      doctorId: doctor.id,
      doctorNameAr: doctor.fullNameAr,
      doctorNameEn: doctor.fullNameEn,
      doctorPhone: doctor.phone,
      clinicName: doctor.clinics[0]?.name ?? null,
      totalCases: myCases.length,
      newCases: count((c) => c.status === CaseStatus.Received),
      inProductionCases: count((c) => c.status === CaseStatus.InProduction),
      overdueCases: count(isPortalCaseOverdue),
      waitingApprovalCases: 0,
      readyForDeliveryCases: count((c) => c.status === CaseStatus.ReadyForDelivery),
      deliveredCases: count((c) => c.status === CaseStatus.Delivered || c.status === CaseStatus.Completed),
      unreadMessagesCount: 0,
      settings,
    })
  }

  if (pathname === '/api/v1/portal/cases' && method === 'GET') {
    const bucket = qs.get('bucket')
    const q = (qs.get('q') ?? '').trim().toLowerCase()
    const service = (qs.get('service') ?? '').trim().toLowerCase()
    const page = Math.max(Number(qs.get('page')) || 1, 1)
    const pageSize = Math.min(Math.max(Number(qs.get('pageSize')) || 12, 1), 100)
    const bucketPredicates: Record<string, (c: PreviewCase) => boolean> = {
      new: (c) => c.status === CaseStatus.Received,
      in_production: (c) => c.status === CaseStatus.InProduction,
      waiting_approval: () => false,
      overdue: isPortalCaseOverdue,
      ready: (c) => c.status === CaseStatus.ReadyForDelivery,
      delivered: (c) => c.status === CaseStatus.Delivered || c.status === CaseStatus.Completed,
    }
    const filtered = myCases
      .filter((c) => !bucket || !bucketPredicates[bucket] || bucketPredicates[bucket](c))
      .filter((c) => !q || c.caseNumber.toLowerCase().includes(q) || c.patientName.toLowerCase().includes(q))
      .filter((c) => !service || c.items.some((i) => `${i.serviceNameAr} ${i.serviceNameEn}`.toLowerCase().includes(service)))
      .sort((a, b) => b.createdAtUtc.localeCompare(a.createdAtUtc))
    const items = filtered.slice((page - 1) * pageSize, page * pageSize).map((c) => {
      const dto = portalCaseSummary(c)
      if (!settings.showPatientInformation) dto.patientName = '—'
      return dto
    })
    return jsonRes({ items, totalCount: filtered.length, page, pageSize })
  }

  const caseMatch = /^\/api\/v1\/portal\/cases\/([^/]+)(\/messages|\/designs)?$/.exec(pathname)
  if (caseMatch) {
    const c = myCases.find((x) => x.id === caseMatch[1])
    if (!c) return errRes('الحالة غير موجودة.', 404)
    db.portalMessages ??= []
    if (caseMatch[2] === '/designs') return jsonRes([])
    if (caseMatch[2] === '/messages' && method === 'POST') {
      if (!settings.allowComments) return errRes('المراسلة غير مفعلة لهذا الدكتور.', 403)
      const body = init.body instanceof FormData ? String(init.body.get('body') ?? '') : getJsonBody<{ body?: string }>(init).body ?? ''
      if (!body.trim()) return errRes('اكتب رسالة أولاً.', 400)
      db.portalMessages.push({ id: uid('pmsg'), caseId: c.id, senderType: 1, senderName: doctor.fullNameAr, body: body.trim(), createdAtUtc: new Date().toISOString() })
      saveDb(db)
      return jsonRes({ ok: true }, 201)
    }
    if (method === 'GET' && !caseMatch[2]) {
      return jsonRes({
        id: c.id,
        caseNumber: c.caseNumber,
        patientDisplay: settings.showPatientInformation ? c.patientName : '—',
        status: c.status,
        createdAtUtc: c.createdAtUtc,
        dueDateUtc: c.dueDateUtc,
        isUrgent: c.isUrgent,
        isOverdue: isPortalCaseOverdue(c),
        notes: c.notes,
        progressPercent: portalCaseProgress(c),
        settings,
        items: c.items.map((i) => ({ id: i.id, serviceNameAr: i.serviceNameAr, serviceNameEn: i.serviceNameEn, toothNumbersCsv: i.toothNumbersCsv, unitCount: i.unitCount, shade: i.shade, material: i.category })),
        timeline: settings.showProductionTimeline
          ? c.stages.map((st) => ({
              id: st.id,
              sortOrder: st.sortOrder,
              stageCode: String(st.stage),
              stageNameAr: PORTAL_STAGE_NAMES[st.stage]?.[0] ?? '',
              stageNameEn: PORTAL_STAGE_NAMES[st.stage]?.[1] ?? '',
              departmentName: null,
              status: st.status,
              startedAtUtc: null,
              completedAtUtc: st.completedAtUtc ?? null,
            }))
          : [],
        attachments: [],
        history: c.history.map((h) => ({ id: h.id, action: h.action, details: h.details ?? null, createdAtUtc: h.createdAtUtc })),
        messages: db.portalMessages.filter((m) => m.caseId === c.id).map((m) => ({ ...m, hasAttachment: false, attachmentFileName: null })),
      })
    }
  }

  if (pathname === '/api/v1/portal/lab-logo') return errRes('No logo', 404)
  return errRes(`Preview endpoint not mapped: ${method} ${pathname}`, 404)
}

export async function handleDemoPreviewFetch(rawPath: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase()
  const urlObj = new URL(rawPath.startsWith('http') ? rawPath : `https://preview.local${rawPath.startsWith('/') ? '' : '/'}${rawPath}`)
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/'
  const qs = urlObj.searchParams
  const db = loadDb()
  const me = resolveCurrentUser(db, init)
  const tenantId = me?.tenantId ?? 'tenant-nile'
  const canViewPrices = Boolean(me?.canViewPrices || me?.permissions?.canViewPrices || me?.role === 'LabOwner' || me?.role === 'LabManager' || me?.role === 'Accountant')

  // -------------------- HEALTH & SYSTEM --------------------
  if (pathname === '/health') return jsonRes({ status: 'Healthy' })
  if (pathname === '/api/v1/system/info') {
    return jsonRes({ databaseStatus: 'Interactive Preview (In-Browser)', version: '1.5.0-preview' })
  }

  // -------------------- AUTH --------------------
  if (pathname === '/api/v1/auth/login' && method === 'POST') {
    const body = getJsonBody<{ email?: string; password?: string }>(init)
    const email = (body.email ?? '').trim().toLowerCase()
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.isActive)
    if (!user) return errRes('البريد الإلكتروني أو كلمة المرور غير صحيحة.', 401)
    if (body.password && body.password !== user.password && body.password !== 'Denttag@123' && body.password !== 'Admin@12345') {
      return errRes('كلمة المرور غير صحيحة (في المعاينة استخدم Denttag@123 أو Admin@12345).', 401)
    }
    return jsonRes(buildAuthResponse(db, user))
  }

  if (pathname === '/api/v1/auth/register-lab' && method === 'POST') {
    const body = getJsonBody<{
      labNameAr: string
      labNameEn?: string
      governorate?: string
      city?: string
      phonePrimary: string
      ownerFullName: string
      ownerEmail: string
      password: string
      acceptTerms?: boolean
    }>(init)
    if (!body.acceptTerms) return errRes('يجب الموافقة على الشروط وسياسة الخصوصية أولاً.', 400)
    const cleanPhone = (body.phonePrimary || '').replace(/\D/g, '')
    if (db.tenants.some((t) => t.phonePrimary.replace(/\D/g, '') === cleanPhone)) {
      return errRes('رقم الموبايل مسجل بالفعل لمعمل آخر (الفترة التجريبية مرة واحدة لكل رقم مصري).', 409)
    }
    if (db.users.some((u) => u.email.toLowerCase() === (body.ownerEmail || '').trim().toLowerCase())) {
      return errRes('البريد الإلكتروني مستخدم بالفعل.', 409)
    }
    const newTid = uid('tenant')
    const newTenant: PreviewTenant = {
      ...db.tenants[0],
      id: newTid,
      slug: `lab-${Date.now().toString(36)}`,
      nameAr: body.labNameAr.trim(),
      nameEn: (body.labNameEn || body.labNameAr).trim(),
      governorate: body.governorate || 'القاهرة',
      city: body.city || 'القاهرة',
      address: `${body.city || ''}، ${body.governorate || 'مصر'}`,
      phonePrimary: body.phonePrimary.trim(),
      whatsApp: body.phonePrimary.trim(),
      email: body.ownerEmail.trim(),
      ownerFullName: body.ownerFullName.trim(),
      ownerEmail: body.ownerEmail.trim(),
      ownerPhone: body.phonePrimary.trim(),
      subscriptionPlanCode: 'TRIAL',
      subscriptionPlan: 'فترة تجريبية مجانية (شهر)',
      subscriptionPlanEn: '30-Day Free Trial',
      subscriptionStatus: 0,
      isTrial: true,
      isExpired: false,
      isInGracePeriod: false,
      graceDaysGranted: 0,
      graceUsedInCurrentCycle: false,
      trialStartedAtUtc: new Date().toISOString(),
      subscriptionEndsAtUtc: isoOffsetDays(30),
      createdAtUtc: new Date().toISOString(),
      casePrefix: 'LAB',
      invoicePrefix: 'INV',
      nextCaseSeq: 1,
      nextInvoiceSeq: 1,
      nextPurchaseSeq: 1,
    }
    const newUser: PreviewUser = {
      id: uid('usr'),
      tenantId: newTid,
      fullName: body.ownerFullName.trim(),
      email: body.ownerEmail.trim().toLowerCase(),
      phone: body.phonePrimary.trim(),
      password: body.password || 'Denttag@123',
      role: 'LabOwner',
      isActive: true,
      canViewPrices: true,
      specialtyLabel: 'صاحب المعمل',
      allowedStagesCsv: 'Design,Milling,Layering,Glazing,QC',
      allowedCategoriesCsv: '',
      permissions: { ...FULL_LAB_PERMS },
      createdAtUtc: new Date().toISOString(),
    }
    db.tenants.unshift(newTenant)
    db.users.push(newUser)
    // Seed 2 starter services so the new lab can immediately create cases!
    db.services.push(
      { ...db.services[0], id: uid('svc'), tenantId: newTid },
      { ...db.services[1], id: uid('svc'), tenantId: newTid },
    )
    saveDb(db)
    return jsonRes(buildAuthResponse(db, newUser), 201)
  }

  if (pathname === '/api/v1/auth/me' && method === 'GET') {
    if (!me) return errRes('Unauthorized', 401)
    return jsonRes(buildAuthUser(db, me))
  }

  // Preview: the owner runs a single lab; opening branches needs the real backend.
  if (pathname === '/api/v1/auth/labs' && method === 'GET') {
    const tenant = me?.tenantId ? db.tenants.find((t) => t.id === me.tenantId) : undefined
    const items = tenant
      ? [{ tenantId: tenant.id, nameAr: tenant.nameAr, nameEn: tenant.nameEn, governorate: tenant.governorate, city: tenant.city ?? '', isCurrent: true, isHome: true, approvalStatus: 0, subscriptionStatus: 0, subscriptionEndsAtUtc: new Date(Date.now() + 2592000000).toISOString(), openCases: db.cases.filter((c) => c.tenantId === tenant.id).length, monthInvoiced: 0, receivables: 0 }]
      : []
    return jsonRes({ items, page: 1, pageSize: Math.max(1, items.length), totalCount: items.length, totalPages: 1 })
  }
  if (pathname.startsWith('/api/v1/auth/labs') && method === 'POST')
    return jsonRes({ title: 'Not available in the preview.', code: 'preview_only' }, 400)

  if (pathname === '/api/v1/auth/refresh' && method === 'POST') {
    const body = getJsonBody<{ refreshToken?: string }>(init)
    const m = /preview-refresh::([^\s]+)/.exec(body.refreshToken ?? '')
    const u = m?.[1] ? db.users.find((x) => x.id === m[1]) : me
    if (!u) return errRes('Invalid refresh token', 401)
    return jsonRes(buildAuthResponse(db, u))
  }

  if (pathname === '/api/v1/auth/logout' && method === 'POST') {
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/auth/verify-password' && method === 'POST') {
    if (!me) return errRes('غير مصرح — يرجى تسجيل الدخول أولاً.', 401)
    const body = getJsonBody<{ password?: string }>(init)
    if (!body.password || body.password !== me.password) {
      pushAudit(db, me, 'FinancePrivacyUnlockFailed', 'AppUser', me.id, { valid: false }, true)
      saveDb(db)
      return errRes('كلمة المرور غير صحيحة — الأرقام المالية ما زالت مخفية.', 401)
    }
    pushAudit(db, me, 'FinancePrivacyUnlocked', 'AppUser', me.id, { valid: true }, false)
    saveDb(db)
    return jsonRes({ valid: true })
  }

  if (pathname === '/api/v1/auth/forgot-password' && method === 'POST') {
    const body = getJsonBody<{ email?: string; phone?: string }>(init)
    const target = db.users.find((u) => u.email.toLowerCase() === (body.email ?? '').trim().toLowerCase())
    if (target) {
      db.resetRequests.unshift({
        id: uid('rst'),
        tenantId: target.tenantId,
        userId: target.id,
        userFullName: target.fullName,
        userRole: target.role,
        email: target.email,
        requestedPhone: body.phone || target.phone,
        status: 'Pending',
        code: null,
        failedAttempts: 0,
        issuedByName: null,
        expiresAtUtc: isoOffsetDays(1),
        createdAtUtc: new Date().toISOString(),
      })
      saveDb(db)
    }
    return jsonRes({
      message:
        'تم تسجيل طلب استعادة كلمة المرور بنجاح ✓ تواصل مع مدير المعمل أو صاحب المنصة للحصول على كود الأمان المكون من 6 أرقام (في المعاينة يمكنك إصداره من حساب صاحب المعمل أو الـ CEO).',
    })
  }

  if (pathname === '/api/v1/auth/reset-password' && method === 'POST') {
    const body = getJsonBody<{ email?: string; code?: string; newPassword?: string }>(init)
    const req = db.resetRequests.find(
      (r) => r.email.toLowerCase() === (body.email ?? '').trim().toLowerCase() && r.status === 'CodeIssued' && r.code === body.code,
    )
    if (!req) return errRes('كود الاستعادة غير صحيح أو لم يتم إصداره بعد.', 400)
    const target = db.users.find((u) => u.id === req.userId)
    if (target && body.newPassword) target.password = body.newPassword
    req.status = 'Completed'
    saveDb(db)
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/auth/reset-requests' && method === 'GET') {
    const list =
      me?.role === 'PlatformAdmin'
        ? db.resetRequests
        : db.resetRequests.filter((r) => r.tenantId === tenantId)
    return jsonRes(list)
  }

  const issueResetMatch = /^\/api\/v1\/auth\/reset-requests\/([^/]+)\/issue-code$/.exec(pathname)
  if (issueResetMatch && method === 'POST') {
    const req = db.resetRequests.find((r) => r.id === issueResetMatch[1])
    if (!req) return errRes('الطلب غير موجود', 404)
    const code = String(Math.floor(100000 + Math.random() * 900000))
    req.code = code
    req.status = 'CodeIssued'
    req.issuedByName = me?.fullName ?? 'Admin'
    req.expiresAtUtc = new Date(Date.now() + 30 * 60_000).toISOString()
    saveDb(db)
    return jsonRes({
      requestId: req.id,
      email: req.email,
      userFullName: req.userFullName,
      oneTimeCode: code,
      expiresAtUtc: req.expiresAtUtc,
      instructionsAr: 'أرسل هذا الكود للمستخدم (صالح لمدة 30 دقيقة لاستخدام واحد فقط).',
    })
  }

  // -------------------- NOTIFICATIONS --------------------
  if (pathname === '/api/v1/notifications' && method === 'GET') {
    const scope = me && ['PlatformAdmin', 'PlatformOps', 'PlatformBilling', 'PlatformSupport'].includes(me.role) ? 'platform' : tenantId
    const items = db.notifications.filter((n) => n.targetScope === scope).slice(0, 30)
    const feed: NotificationsFeed = {
      unreadCount: items.filter((n) => !n.isRead).length,
      items,
    }
    return jsonRes(feed)
  }

  const notifReadMatch = /^\/api\/v1\/notifications\/([^/]+)\/read$/.exec(pathname)
  if (notifReadMatch && method === 'PATCH') {
    const item = db.notifications.find((n) => n.id === notifReadMatch[1])
    if (item) {
      item.isRead = true
      saveDb(db)
    }
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/notifications/read-all' && method === 'POST') {
    const scope = me && ['PlatformAdmin', 'PlatformOps', 'PlatformBilling', 'PlatformSupport'].includes(me.role) ? 'platform' : tenantId
    db.notifications.filter((n) => n.targetScope === scope).forEach((n) => { n.isRead = true })
    saveDb(db)
    return jsonRes({ ok: true })
  }

  // -------------------- LAB ANNOUNCEMENTS --------------------
  if (pathname === '/api/v1/lab/announcements/active' && method === 'GET') {
    return jsonRes(db.announcements.filter((a) => a.isActive && (!a.targetTenantId || a.targetTenantId === tenantId)))
  }

  // -------------------- EXECUTIVE DASHBOARD --------------------
  if (pathname === '/api/v1/dashboard/executive' && method === 'GET') {
    const period = qs.get('period') || 'monthly'
    const tCases = db.cases.filter((c) => c.tenantId === tenantId)
    const tDocs = db.doctors.filter((d) => d.tenantId === tenantId)
    const tInvs = db.invoices.filter((i) => i.tenantId === tenantId && i.status !== InvoiceStatus.Voided)
    const tPays = db.payments.filter((p) => p.tenantId === tenantId && !p.isReversed)
    const tExps = db.expenses.filter((e) => e.tenantId === tenantId && !e.isReversed)
    const tItems = db.inventoryItems.filter((i) => i.tenantId === tenantId)
    const tPurchases = db.purchases.filter((p) => p.tenantId === tenantId)

    const monthlyRevenue = tInvs.reduce((s, i) => s + i.totalAmount, 0) + tCases.filter((c) => !c.invoiceId).reduce((s, c) => s + c.totalAmount, 0)
    const monthlyCollected = tPays.reduce((s, p) => s + p.amount, 0)
    const monthlyExpenses = tExps.reduce((s, e) => s + e.amount, 0)
    const totalReceivables = tDocs.reduce((s, d) => s + doctorBalance(db, d), 0)
    const totalSupplierPayables = tPurchases.reduce((s, p) => s + Math.max(0, p.totalAmount - p.paidAmount), 0)
    const totalUnitsThisMonth = tCases.reduce((s, c) => s + c.items.reduce((a, b) => a + b.unitCount, 0), 0)

    const series =
      period === 'weekly'
        ? [
            { labelAr: 'السبت', labelEn: 'Sat', invoiced: 4200, collected: 3500, expenses: 1200, profit: 2300 },
            { labelAr: 'الأحد', labelEn: 'Sun', invoiced: 6800, collected: 5100, expenses: 1850, profit: 3250 },
            { labelAr: 'الإثنين', labelEn: 'Mon', invoiced: 5400, collected: 4800, expenses: 950, profit: 3850 },
            { labelAr: 'الثلاثاء', labelEn: 'Tue', invoiced: 9200, collected: 7400, expenses: 2400, profit: 5000 },
            { labelAr: 'الأربعاء', labelEn: 'Wed', invoiced: 7600, collected: 6200, expenses: 1500, profit: 4700 },
            { labelAr: 'الخميس', labelEn: 'Thu', invoiced: 8500, collected: 6900, expenses: 1100, profit: 5800 },
          ]
        : period === 'yearly'
          ? [
              { labelAr: 'Q1', labelEn: 'Q1', invoiced: 98000, collected: 88000, expenses: 38000, profit: 50000 },
              { labelAr: 'Q2', labelEn: 'Q2', invoiced: 118000, collected: 106000, expenses: 44000, profit: 62000 },
              { labelAr: 'Q3', labelEn: 'Q3', invoiced: 134000, collected: 121000, expenses: 48000, profit: 73000 },
              { labelAr: 'Q4', labelEn: 'Q4', invoiced: Math.max(145000, monthlyRevenue * 3), collected: 132000, expenses: 51000, profit: 81000 },
            ]
          : [
              { labelAr: 'يوليو', labelEn: 'Jul', invoiced: 31200, collected: 28000, expenses: 13400, profit: 14600 },
              { labelAr: 'أغسطس', labelEn: 'Aug', invoiced: 35800, collected: 31900, expenses: 14200, profit: 17700 },
              { labelAr: 'سبتمبر', labelEn: 'Sep', invoiced: 39400, collected: 35600, expenses: 15100, profit: 20500 },
              { labelAr: 'أكتوبر', labelEn: 'Oct', invoiced: 42100, collected: 38400, expenses: 16200, profit: 22200 },
              { labelAr: 'نوفمبر', labelEn: 'Nov', invoiced: 45800, collected: 41200, expenses: 16900, profit: 24300 },
              { labelAr: 'ديسمبر', labelEn: 'Dec', invoiced: Math.max(48500, monthlyRevenue), collected: Math.max(36800, monthlyCollected), expenses: monthlyExpenses, profit: Math.max(20000, monthlyRevenue - monthlyExpenses) },
            ]

    const mixMap = new Map<string, { nameAr: string; nameEn: string; units: number; revenue: number }>()
    for (const c of tCases) {
      for (const it of c.items) {
        const cur = mixMap.get(it.category) ?? { nameAr: it.category, nameEn: it.category, units: 0, revenue: 0 }
        cur.units += it.unitCount
        cur.revenue += it.lineTotal
        mixMap.set(it.category, cur)
      }
    }

    const activeCases = tCases.filter((c) => c.status !== CaseStatus.Delivered && c.status !== CaseStatus.Completed && c.status !== CaseStatus.Cancelled)
    const stageCounts = [
      { stage: 'Design', count: activeCases.filter((c) => summarizeCase(db, c, true).currentStage === ProductionStage.Design).length },
      { stage: 'Milling', count: activeCases.filter((c) => summarizeCase(db, c, true).currentStage === ProductionStage.Milling).length },
      { stage: 'Layering', count: activeCases.filter((c) => summarizeCase(db, c, true).currentStage === ProductionStage.Layering).length },
      { stage: 'Glazing', count: activeCases.filter((c) => summarizeCase(db, c, true).currentStage === ProductionStage.Glazing).length },
      { stage: 'QC', count: activeCases.filter((c) => summarizeCase(db, c, true).currentStage === ProductionStage.QC).length },
    ]

    const urgentFeed = activeCases.slice(0, 6).map((c) => {
      const s = summarizeCase(db, c, canViewPrices)
      const stageName = s.currentStage === 1 ? 'Design' : s.currentStage === 2 ? 'Milling' : s.currentStage === 3 ? 'Layering' : s.currentStage === 4 ? 'Glazing' : 'QC'
      return {
        id: c.id,
        caseNumber: c.caseNumber,
        patientName: c.patientName,
        doctorNameAr: s.doctorNameAr,
        doctorNameEn: s.doctorNameEn,
        serviceAr: s.primaryServiceAr,
        serviceEn: s.primaryServiceEn,
        units: s.totalUnits,
        currentStage: stageName,
        progressPercent: s.progressPercent,
        dueDateUtc: c.dueDateUtc,
        isUrgent: c.isUrgent,
        isOverdue: new Date(c.dueDateUtc).getTime() < Date.now(),
      }
    })

    const topDoctors = tDocs.map((d) => ({
      doctorId: d.id,
      nameAr: d.fullNameAr,
      nameEn: d.fullNameEn,
      clinicCity: d.clinics[0]?.city ?? null,
      activeCases: tCases.filter((c) => c.doctorId === d.id && c.status < CaseStatus.Delivered).length,
      uninvoicedCases: tCases.filter((c) => c.doctorId === d.id && !c.invoiceId && c.totalAmount > 0).length,
      balanceDue: doctorBalance(db, d),
    }))

    return jsonRes({
      monthlyRevenue: Math.max(monthlyRevenue, 48500),
      previousMonthRevenue: 41200,
      monthlyCollected: Math.max(monthlyCollected, 36800),
      monthlyExpenses,
      netProfitThisMonth: Math.max(monthlyRevenue, 48500) - monthlyExpenses,
      totalReceivables,
      totalSupplierPayables,
      totalMaterialsSpendThisMonth: tPurchases.reduce((s, p) => s + p.totalAmount, 0),
      lowStockItemsCount: tItems.filter((i) => i.quantityOnHand <= i.reorderLevel).length,
      activeCasesCount: activeCases.length,
      dueTodayOrOverdueCount: activeCases.filter((c) => new Date(c.dueDateUtc).getTime() <= Date.now() + 86400_000).length,
      urgentCasesCount: activeCases.filter((c) => c.isUrgent).length,
      completedThisMonthCount: tCases.filter((c) => c.status === CaseStatus.Delivered || c.status === CaseStatus.ReadyForDelivery).length,
      totalDoctorsCount: tDocs.length,
      totalUnitsThisMonth,
      revenueSeries: series,
      restorationMix: Array.from(mixMap.values()).sort((a, b) => b.units - a.units),
      pipeline: stageCounts,
      urgentFeed,
      topDoctors,
    })
  }

  // -------------------- LAB PROFILE, SERVICES, STAFF, AUDIT --------------------
  if (pathname === '/api/v1/lab/profile') {
    const t = db.tenants.find((x) => x.id === tenantId) ?? db.tenants[0]
    if (method === 'GET') return jsonRes(t)
    if (method === 'PUT' || method === 'PATCH') {
      const body = getJsonBody<Partial<PreviewTenant>>(init)
      Object.assign(t, body)
      saveDb(db)
      return jsonRes(t)
    }
  }

  const labAssetMatch = /^\/api\/v1\/lab\/profile\/(logo|stamp)$/.exec(pathname)
  if (labAssetMatch) {
    const t = db.tenants.find((x) => x.id === tenantId) ?? db.tenants[0]
    const kind = labAssetMatch[1] as 'logo' | 'stamp'
    if (method === 'GET') {
      if ((kind === 'logo' && !t.hasLogo) || (kind === 'stamp' && !t.hasStamp)) return errRes('Not found', 404)
      return buildLabAssetSvg(kind, t.nameEn)
    }
    if (method === 'POST') {
      if (kind === 'logo') t.hasLogo = true
      else t.hasStamp = true
      saveDb(db)
      return jsonRes({ ok: true })
    }
    if (method === 'DELETE') {
      if (kind === 'logo') t.hasLogo = false
      else t.hasStamp = false
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  if (pathname === '/api/v1/lab/services') {
    if (method === 'GET') {
      const includeInactive = qs.get('includeInactive') === 'true'
      return jsonRes(db.services.filter((s) => s.tenantId === tenantId && (includeInactive || s.isActive)))
    }
    if (method === 'POST') {
      const body = getJsonBody<Partial<PreviewService>>(init)
      const created: PreviewService = {
        id: uid('svc'),
        tenantId,
        category: body.category || 'زيركون',
        nameAr: body.nameAr || 'تركيبة جديدة',
        nameEn: body.nameEn || body.nameAr || 'New Restoration',
        unitType: Number(body.unitType ?? 0),
        defaultPrice: Number(body.defaultPrice ?? 1000),
        estimatedDays: Number(body.estimatedDays ?? 3),
        defaultStagesCsv: body.defaultStagesCsv || 'Design,Milling,Layering,Glazing,QC',
        isMockupService: Boolean(body.isMockupService),
        isActive: body.isActive ?? true,
        sortOrder: db.services.length + 1,
      }
      db.services.push(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  const svcIdMatch = /^\/api\/v1\/lab\/services\/([^/]+)$/.exec(pathname)
  if (svcIdMatch) {
    const idx = db.services.findIndex((s) => s.id === svcIdMatch[1] && s.tenantId === tenantId)
    if (idx === -1) return errRes('الخدمة غير موجودة', 404)
    if (method === 'PUT' || method === 'PATCH') {
      Object.assign(db.services[idx], getJsonBody(init))
      saveDb(db)
      return jsonRes(db.services[idx])
    }
    if (method === 'DELETE') {
      db.services.splice(idx, 1)
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  if (pathname === '/api/v1/lab/staff/technicians' && method === 'GET') {
    const tCases = db.cases.filter((c) => c.tenantId === tenantId)
    const techs = db.users
      .filter((u) => u.tenantId === tenantId && u.isActive && ['Technician', 'Supervisor', 'LabManager', 'LabOwner'].includes(u.role))
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        specialtyLabel: u.specialtyLabel || 'فني معمل',
        allowedStagesCsv: u.allowedStagesCsv,
        allowedCategoriesCsv: u.allowedCategoriesCsv,
        activeAssignedStagesCount: tCases.reduce(
          (acc, c) => acc + c.stages.filter((s) => s.assignedTechnicianId === u.id && s.status !== StageStatus.Completed && s.status !== StageStatus.Skipped).length,
          0,
        ),
        completedStagesCount: tCases.reduce((acc, c) => acc + c.stages.filter((s) => s.assignedTechnicianId === u.id && s.status === StageStatus.Completed).length, 0),
        remakesAttributedCount: tCases.filter((c) => c.originalResponsibleTechnicianId === u.id).length,
      }))
    return jsonRes(techs)
  }

  if (pathname === '/api/v1/lab/staff') {
    if (method === 'GET') {
      const items = db.users
        .filter((u) => u.tenantId === tenantId)
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          role: u.role,
          canViewPrices: u.canViewPrices,
          isActive: u.isActive,
          specialtyLabel: u.specialtyLabel,
          allowedStagesCsv: u.allowedStagesCsv,
          allowedCategoriesCsv: u.allowedCategoriesCsv,
          permissions: u.permissions ?? TECH_PERMS,
        }))
      return jsonRes({ items, totalCount: items.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<Partial<PreviewUser> & { password?: string }>(init)
      const created: PreviewUser = {
        id: uid('usr'),
        tenantId,
        fullName: body.fullName || 'موظف جديد',
        email: (body.email || `staff-${Date.now()}@nilelab.eg`).toLowerCase(),
        phone: body.phone || '01000000000',
        password: body.password || 'Denttag@123',
        role: body.role || 'Technician',
        isActive: true,
        canViewPrices: Boolean(body.canViewPrices ?? body.permissions?.canViewPrices),
        specialtyLabel: body.specialtyLabel || '',
        allowedStagesCsv: body.allowedStagesCsv || '',
        allowedCategoriesCsv: body.allowedCategoriesCsv || '',
        permissions: body.permissions ?? TECH_PERMS,
        createdAtUtc: new Date().toISOString(),
      }
      db.users.push(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  const staffIdMatch = /^\/api\/v1\/lab\/staff\/([^/]+)$/.exec(pathname)
  if (staffIdMatch && (method === 'PUT' || method === 'PATCH')) {
    const u = db.users.find((x) => x.id === staffIdMatch[1] && x.tenantId === tenantId)
    if (!u) return errRes('الموظف غير موجود', 404)
    const body = getJsonBody<Partial<PreviewUser>>(init)
    Object.assign(u, body)
    saveDb(db)
    return jsonRes(u)
  }

  if (pathname === '/api/v1/lab/audit-logs' && method === 'GET') {
    const types = (qs.get('entityTypes') ?? '').split(',').filter(Boolean)
    const items = db.auditLogs
      .filter((a) => a.tenantId === tenantId)
      .filter((a) => types.length === 0 || types.includes(a.entityType))
    return jsonRes({ items, totalCount: items.length, page: 1, pageSize: items.length, totalPages: 1 })
  }

  // -------------------- DOCTORS & CLINICS --------------------
  if (pathname === '/api/v1/doctors') {
    if (method === 'GET') {
      const search = (qs.get('search') ?? '').trim().toLowerCase()
      const docs = db.doctors
        .filter((d) => d.tenantId === tenantId)
        .filter((d) => !search || d.fullNameAr.toLowerCase().includes(search) || d.fullNameEn.toLowerCase().includes(search) || d.phone.includes(search) || d.code.toLowerCase().includes(search))
        .map((d) => {
          const dCases = db.cases.filter((c) => c.tenantId === tenantId && c.doctorId === d.id)
          const def = d.clinics.find((c) => c.isDefault) ?? d.clinics[0]
          return {
            id: d.id,
            code: d.code,
            fullNameAr: d.fullNameAr,
            fullNameEn: d.fullNameEn,
            phone: d.phone,
            defaultClinicName: def?.name ?? null,
            defaultClinicAddress: def?.address ?? null,
            clinics: d.clinics,
            totalCasesCount: dCases.length,
            activeCasesCount: dCases.filter((c) => c.status < CaseStatus.Delivered).length,
            uninvoicedCasesCount: dCases.filter((c) => !c.invoiceId && c.totalAmount > 0).length,
            balanceDue: doctorBalance(db, d),
          }
        })
      return jsonRes({ items: docs, totalCount: docs.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<{
        fullNameAr: string
        fullNameEn?: string
        phone?: string
        whatsApp?: string
        clinicName?: string
        governorate?: string
        city?: string
        address?: string
      }>(init)
      const count = db.doctors.filter((d) => d.tenantId === tenantId).length + 1
      const doc: PreviewDoctor = {
        id: uid('doc'),
        tenantId,
        code: `DR-${100 + count}`,
        fullNameAr: body.fullNameAr.trim(),
        fullNameEn: (body.fullNameEn || body.fullNameAr).trim(),
        phone: body.phone || '01000000000',
        whatsApp: body.whatsApp || body.phone || '',
        openingBalance: 0,
        clinics: body.clinicName
          ? [
              {
                id: uid('cl'),
                name: body.clinicName,
                governorate: body.governorate || 'القاهرة',
                city: body.city || '',
                address: body.address || '',
                phone: body.phone || null,
                isDefault: true,
              },
            ]
          : [],
        customPrices: {},
      }
      db.doctors.unshift(doc)
      saveDb(db)
      return jsonRes({ ...doc, priceList: [] }, 201)
    }
  }

  const docExportMatch = /^\/api\/v1\/doctors\/([^/]+)\/cases\/export-excel$/.exec(pathname)
  if (docExportMatch && method === 'GET') {
    const doc = db.doctors.find((d) => d.id === docExportMatch[1])
    const rows = db.cases
      .filter((c) => c.doctorId === docExportMatch[1])
      .map((c) => [c.caseNumber, c.patientName, c.items[0]?.serviceNameAr, c.items[0]?.toothNumbersCsv, c.items[0]?.shade, c.totalAmount, c.dueDateUtc.slice(0, 10)])
    return buildCsvExcelResponse(`${doc?.code || 'doctor'}_cases.csv`, ['Case #', 'Patient', 'Service', 'Teeth FDI', 'Shade', 'Total EGP', 'Due Date'], rows)
  }

  const docPricesMatch = /^\/api\/v1\/doctors\/([^/]+)\/prices$/.exec(pathname)
  if (docPricesMatch) {
    const doc = db.doctors.find((d) => d.id === docPricesMatch[1] && d.tenantId === tenantId)
    if (!doc) return errRes('الطبيب غير موجود', 404)
    const tServices = db.services.filter((s) => s.tenantId === tenantId)
    if (method === 'GET') {
      return jsonRes(
        tServices.map((s) => ({
          labServiceId: s.id,
          serviceNameAr: s.nameAr,
          serviceNameEn: s.nameEn,
          labDefaultPrice: s.defaultPrice,
          customPrice: doc.customPrices[s.id] ?? null,
          effectivePrice: doc.customPrices[s.id] ?? s.defaultPrice,
        })),
      )
    }
    if (method === 'PUT' || method === 'POST') {
      const body = getJsonBody<{ prices?: { labServiceId: string; customPrice: number | null }[]; items?: { labServiceId: string; customPrice: number | null }[] }>(init)
      const list = body.prices ?? body.items ?? []
      for (const p of list) {
        if (p.customPrice === null || p.customPrice === undefined || Number.isNaN(Number(p.customPrice))) {
          delete doc.customPrices[p.labServiceId]
        } else {
          doc.customPrices[p.labServiceId] = Number(p.customPrice)
        }
      }
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  const docClinicsMatch = /^\/api\/v1\/doctors\/([^/]+)\/clinics(?:\/([^/]+))?$/.exec(pathname)
  if (docClinicsMatch) {
    const doc = db.doctors.find((d) => d.id === docClinicsMatch[1] && d.tenantId === tenantId)
    if (!doc) return errRes('الطبيب غير موجود', 404)
    if (method === 'POST') {
      const body = getJsonBody<Partial<PreviewClinic>>(init)
      const cl: PreviewClinic = {
        id: uid('cl'),
        name: body.name || 'عيادة جديدة',
        governorate: body.governorate || 'القاهرة',
        city: body.city || '',
        address: body.address || '',
        phone: body.phone || null,
        isDefault: doc.clinics.length === 0,
      }
      doc.clinics.push(cl)
      saveDb(db)
      return jsonRes(cl, 201)
    }
    if (method === 'DELETE' && docClinicsMatch[2]) {
      doc.clinics = doc.clinics.filter((c) => c.id !== docClinicsMatch[2])
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  const docStatementMatch = /^\/api\/v1\/doctors\/([^/]+)\/statement$/.exec(pathname)
  if (docStatementMatch && method === 'GET') {
    const doc = db.doctors.find((d) => d.id === docStatementMatch[1] && d.tenantId === tenantId)
    if (!doc) return errRes('الطبيب غير موجود', 404)
    const invs = db.invoices.filter((i) => i.doctorId === doc.id && i.status !== InvoiceStatus.Voided)
    const pays = db.payments.filter((p) => p.doctorId === doc.id && !p.isReversed)
    let running = doc.openingBalance
    const rawEntries: { dateUtc: string; reference: string; type: string; description: string; debit: number; credit: number }[] = [
      ...invs.map((i) => ({ dateUtc: i.issueDateUtc, reference: i.invoiceNumber, type: 'Invoice', description: `فاتورة معمل (${i.lineCount} بنود)`, debit: i.totalAmount, credit: 0 })),
      ...pays.map((p) => ({ dateUtc: p.paymentDateUtc, reference: p.receiptNumber, type: 'Payment', description: `سداد دفعة ${p.referenceNumber ? `(${p.referenceNumber})` : ''}`, debit: 0, credit: p.amount })),
    ].sort((a, b) => a.dateUtc.localeCompare(b.dateUtc))
    const entries = rawEntries.map((e) => {
      running = running + e.debit - e.credit
      return { ...e, runningBalance: running }
    })
    return jsonRes({
      openingBalance: doc.openingBalance,
      totalInvoiced: invs.reduce((s, i) => s + i.totalAmount, 0),
      totalPaid: pays.reduce((s, p) => s + p.amount, 0),
      closingBalance: running,
      entries,
    })
  }

  const docDetailMatch = /^\/api\/v1\/doctors\/([^/]+)$/.exec(pathname)
  if (docDetailMatch && method === 'GET') {
    const doc = db.doctors.find((d) => d.id === docDetailMatch[1] && d.tenantId === tenantId)
    if (!doc) return errRes('الطبيب غير موجود', 404)
    const tServices = db.services.filter((s) => s.tenantId === tenantId)
    return jsonRes({
      ...doc,
      priceList: tServices.map((s) => ({
        labServiceId: s.id,
        serviceNameAr: s.nameAr,
        serviceNameEn: s.nameEn,
        labDefaultPrice: s.defaultPrice,
        customPrice: doc.customPrices[s.id] ?? null,
        effectivePrice: doc.customPrices[s.id] ?? s.defaultPrice,
      })),
    })
  }

  // -------------------- CASES --------------------
  if (pathname === '/api/v1/cases/lab-stages') {
    const storeKey = `labStages_${tenantId}`
    const anyDb = db as unknown as Record<string, unknown>
    if (!Array.isArray(anyDb[storeKey])) {
      anyDb[storeKey] = [
        { id: 'st-design', code: 'design', nameAr: 'التصميم CAD', nameEn: 'CAD Design', nameFr: 'Conception CAO', colorHex: '#76ABAE', sortOrder: 1, mappedLegacyStage: 1, isBuiltIn: true, isActive: true },
        { id: 'st-milling', code: 'milling', nameAr: 'التفريز CAM', nameEn: 'CAM Milling', nameFr: 'Usinage FAO', colorHex: '#4E8C90', sortOrder: 2, mappedLegacyStage: 2, isBuiltIn: true, isActive: true },
        { id: 'st-layering', code: 'layering', nameAr: 'الطبقات / البورسلين', nameEn: 'Layering / Porcelain', nameFr: 'Stratification', colorHex: '#3A7578', sortOrder: 3, mappedLegacyStage: 3, isBuiltIn: true, isActive: true },
        { id: 'st-glazing', code: 'glazing', nameAr: 'الجليز', nameEn: 'Glazing', nameFr: 'Glaçage', colorHex: '#303841', sortOrder: 4, mappedLegacyStage: 4, isBuiltIn: true, isActive: true },
        { id: 'st-qc', code: 'qc', nameAr: 'الجودة QC', nameEn: 'Quality QC', nameFr: 'Contrôle Qualité', colorHex: '#FF5722', sortOrder: 5, mappedLegacyStage: 5, isBuiltIn: true, isActive: true },
      ]
    }
    const list = anyDb[storeKey] as Array<Record<string, unknown>>
    if (method === 'GET') return jsonRes(list)
    if (method === 'POST') {
      const b = getJsonBody<{ nameAr?: string; nameEn?: string; colorHex?: string }>(init)
      const nameAr = String(b.nameAr ?? '').trim()
      if (!nameAr) return errRes('اسم المرحلة مطلوب', 400)
      const nameEn = String(b.nameEn ?? '').trim() || nameAr
      const id = uid('st')
      const created = {
        id,
        code: `stage-${id.slice(-6)}`,
        nameAr,
        nameEn,
        nameFr: nameEn,
        colorHex: String(b.colorHex ?? '#3A7578'),
        sortOrder: list.length + 1,
        mappedLegacyStage: 5,
        isBuiltIn: false,
        isActive: true,
      }
      list.push(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }
  const labStageDelMatch = /^\/api\/v1\/cases\/lab-stages\/([^/]+)$/.exec(pathname)
  if (labStageDelMatch && method === 'DELETE') {
    const storeKey = `labStages_${tenantId}`
    const anyDb = db as unknown as Record<string, unknown>
    if (Array.isArray(anyDb[storeKey])) {
      anyDb[storeKey] = (anyDb[storeKey] as Array<{ id: string }>).filter((s) => s.id !== labStageDelMatch[1])
      saveDb(db)
    }
    return new Response(null, { status: 204 })
  }

  if (pathname === '/api/v1/cases/search' && method === 'GET') {
    const q = (qs.get('q') ?? '').trim().toLowerCase()
    const matchCases = db.cases
      .filter((c) => c.tenantId === tenantId && (c.caseNumber.toLowerCase().includes(q) || c.patientName.toLowerCase().includes(q)))
      .slice(0, 6)
      .map((c) => ({ id: c.id, title: `${c.caseNumber} — ${c.patientName}`, subtitle: c.items[0]?.serviceNameAr ?? '', kind: 'case', badge: c.items[0]?.shade }))
    const matchDocs = db.doctors
      .filter((d) => d.tenantId === tenantId && (d.fullNameAr.toLowerCase().includes(q) || d.phone.includes(q)))
      .slice(0, 5)
      .map((d) => ({ id: d.id, title: d.fullNameAr, subtitle: d.phone, kind: 'doctor', badge: d.code }))
    const matchInvs = db.invoices
      .filter((i) => i.tenantId === tenantId && i.invoiceNumber.toLowerCase().includes(q))
      .slice(0, 5)
      .map((i) => ({ id: i.id, title: i.invoiceNumber, subtitle: `${i.totalAmount} EGP`, kind: 'invoice' }))
    const matchMats = db.inventoryItems
      .filter((i) => i.tenantId === tenantId && i.name.toLowerCase().includes(q))
      .slice(0, 4)
      .map((i) => ({ id: i.id, title: i.name, subtitle: `${i.quantityOnHand} ${i.unit}`, kind: 'material' }))
    return jsonRes({ cases: matchCases, doctors: matchDocs, invoices: matchInvs, materials: matchMats, suppliers: [], tickets: [] })
  }

  const caseByNumMatch = /^\/api\/v1\/cases\/by-number\/(.+)$/.exec(pathname)
  if (caseByNumMatch && method === 'GET') {
    const num = decodeURIComponent(caseByNumMatch[1]).trim().toLowerCase()
    const found = db.cases.find(
      (c) => c.tenantId === tenantId && (c.caseNumber.toLowerCase() === num || c.caseNumber.toLowerCase().includes(num) || c.id.toLowerCase() === num),
    )
    if (!found) return errRes('لم يتم العثور على حالة بهذا الرقم أو الباركود — جرب NDL-2026-00101', 404)
    return jsonRes(detailCase(db, found, canViewPrices))
  }

  if (pathname === '/api/v1/cases') {
    if (method === 'GET') {
      const search = (qs.get('q') ?? qs.get('search') ?? '').trim().toLowerCase()
      const statusParam = qs.get('status')
      const doctorFilter = qs.get('doctorId')
      const onlyAssigned = me?.role === 'Technician' || Boolean(me?.permissions?.onlyAssignedCases)

      const list = db.cases
        .filter((c) => c.tenantId === tenantId)
        .filter((c) => !onlyAssigned || c.stages.some((s) => s.assignedTechnicianId === me?.id) || c.originalResponsibleTechnicianId === me?.id)
        .filter((c) => !doctorFilter || c.doctorId === doctorFilter)
        .filter((c) => statusParam === null || statusParam === '' || c.status === Number(statusParam))
        .filter((c) => {
          if (!search) return true
          const doc = db.doctors.find((d) => d.id === c.doctorId)
          return (
            c.caseNumber.toLowerCase().includes(search) ||
            c.patientName.toLowerCase().includes(search) ||
            (doc?.fullNameAr.toLowerCase().includes(search) ?? false)
          )
        })
        .map((c) => summarizeCase(db, c, canViewPrices))
      return jsonRes({ items: list, totalCount: list.length })
    }

    if (method === 'POST') {
      const body = getJsonBody<{
        doctorId: string
        clinicId?: string | null
        patientName: string
        pickupAddress?: string
        dueDateUtc?: string
        isUrgent?: boolean
        isMockup?: boolean
        notes?: string
        discountAmount?: number
        advanceDepositAmount?: number
        items: { labServiceId: string; toothNumbersCsv: string; shade?: string }[]
        stages?: number[]
        shadeDiagramImageBase64?: string | null
        shadeDiagramNotesJson?: string | null
        initialTechnicianId?: string | null
      }>(init)
      const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
      const doc = db.doctors.find((d) => d.id === body.doctorId)
      const seq = tenant.nextCaseSeq++
      const caseNumber = `${tenant.casePrefix}-2026-${String(seq).padStart(5, '0')}`
      const initTech = body.initialTechnicianId ? db.users.find((u) => u.id === body.initialTechnicianId) : null

      const builtItems = (body.items || []).map((it) => {
        const svc = db.services.find((s) => s.id === it.labServiceId) ?? db.services.find((s) => s.tenantId === tenantId)!
        const teethCount = Math.max(1, it.toothNumbersCsv.split(',').map((x) => x.trim()).filter(Boolean).length)
        const price = doc?.customPrices[svc.id] ?? svc.defaultPrice
        return {
          id: uid('ci'),
          labServiceId: svc.id,
          category: svc.category,
          serviceNameAr: svc.nameAr,
          serviceNameEn: svc.nameEn,
          toothNumbersCsv: it.toothNumbersCsv,
          unitCount: teethCount,
          shade: it.shade || 'A2',
          unitPrice: price,
          lineTotal: price * teethCount,
        }
      })

      const subtotal = builtItems.reduce((s, i) => s + i.lineTotal, 0)
      const discount = Number(body.discountAmount ?? 0)
      const stageCodes = body.stages && body.stages.length > 0 ? body.stages : [ProductionStage.Design, ProductionStage.Milling, ProductionStage.Glazing, ProductionStage.QC]

      const newCase: PreviewCase = {
        id: uid('case'),
        tenantId,
        caseNumber,
        doctorId: body.doctorId,
        clinicId: body.clinicId ?? doc?.clinics[0]?.id ?? null,
        patientName: body.patientName,
        pickupAddress: body.pickupAddress || doc?.clinics[0]?.address || '',
        dueDateUtc: body.dueDateUtc || isoOffsetDays(3),
        isUrgent: Boolean(body.isUrgent),
        isMockup: Boolean(body.isMockup),
        notes: body.notes || '',
        shadeDiagramImageBase64: body.shadeDiagramImageBase64 ?? null,
        shadeDiagramNotesJson: body.shadeDiagramNotesJson ?? null,
        status: CaseStatus.InProduction,
        subtotal,
        discountAmount: discount,
        totalAmount: Math.max(0, subtotal - discount),
        advanceDepositAmount: Number(body.advanceDepositAmount ?? 0),
        invoiceId: null,
        invoiceNumber: null,
        createdAtUtc: new Date().toISOString(),
        items: builtItems,
        stages: stageCodes.map((st, idx) => ({
          id: uid('st'),
          stage: st,
          sortOrder: idx + 1,
          status: idx === 0 ? StageStatus.InProgress : StageStatus.NotStarted,
          assignedTechnicianId: idx === 0 && initTech ? initTech.id : null,
          assignedTechnicianName: idx === 0 && initTech ? initTech.fullName : null,
          notes: '',
        })),
        attachments: [],
        history: [
          {
            id: uid('h'),
            actorName: me?.fullName ?? 'المعمل',
            action: 'إنشاء الحالة',
            details: initTech ? `تم التعيين المباشر للفني ${initTech.fullName}` : 'حالة جديدة',
            createdAtUtc: new Date().toISOString(),
          },
        ],
      }
      db.cases.unshift(newCase)
      pushAudit(db, me, 'CREATE_CASE', 'LabCase', caseNumber, { patient: newCase.patientName, total: newCase.totalAmount })
      saveDb(db)
      return jsonRes(detailCase(db, newCase, canViewPrices), 201)
    }
  }

  const caseMoveMatch = /^\/api\/v1\/cases\/([^/]+)\/move-stage$/.exec(pathname)
  if (caseMoveMatch && method === 'PATCH') {
    const c = db.cases.find((x) => x.id === caseMoveMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('الحالة غير موجودة', 404)
    const { targetStage } = getJsonBody<{ targetStage: number }>(init)
    if (targetStage === 99) {
      c.stages.forEach((s) => { s.status = StageStatus.Completed; s.completedAtUtc = s.completedAtUtc || new Date().toISOString() })
      c.status = CaseStatus.ReadyForDelivery
    } else {
      let targetIdx = c.stages.findIndex((s) => s.stage === targetStage)
      if (targetIdx === -1) {
        c.stages.push({ id: uid('st'), stage: targetStage, sortOrder: c.stages.length + 1, status: StageStatus.InProgress, notes: '' })
        targetIdx = c.stages.length - 1
      }
      c.stages.forEach((s, idx) => {
        if (idx < targetIdx) { s.status = StageStatus.Completed; s.completedAtUtc = s.completedAtUtc || new Date().toISOString() }
        else if (idx === targetIdx) { s.status = StageStatus.InProgress; s.completedAtUtc = null }
        else { s.status = StageStatus.NotStarted; s.completedAtUtc = null }
      })
      if (c.status !== CaseStatus.Remake) c.status = CaseStatus.InProduction
    }
    c.history.unshift({ id: uid('h'), actorName: me?.fullName ?? 'المشرف', action: 'نقل مرحلة (Drag & Drop)', details: `المرحلة المستهدفة: ${targetStage}`, createdAtUtc: new Date().toISOString() })
    saveDb(db)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  const caseStageAssignMatch = /^\/api\/v1\/cases\/([^/]+)\/stages\/([^/]+)\/assign$/.exec(pathname)
  if (caseStageAssignMatch && (method === 'PATCH' || method === 'PUT' || method === 'POST')) {
    const c = db.cases.find((x) => x.id === caseStageAssignMatch[1] && x.tenantId === tenantId)
    const st = c?.stages.find((s) => s.id === caseStageAssignMatch[2])
    if (!c || !st) return errRes('المرحلة غير موجودة', 404)
    const body = getJsonBody<{ technicianId?: string | null; technicianUserId?: string | null }>(init)
    const targetTechId = body.technicianId !== undefined ? body.technicianId : body.technicianUserId
    const tech = targetTechId ? db.users.find((u) => u.id === targetTechId) : null
    st.assignedTechnicianId = tech?.id ?? null
    st.assignedTechnicianName = tech?.fullName ?? null
    if (st.status === StageStatus.NotStarted && tech) st.status = StageStatus.InProgress
    c.history.unshift({ id: uid('h'), actorName: me?.fullName ?? 'المشرف', action: 'تعيين فني', details: tech ? tech.fullName : 'إلغاء التعيين', createdAtUtc: new Date().toISOString() })
    saveDb(db)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  const caseStageUpdateMatch = /^\/api\/v1\/cases\/([^/]+)\/stages\/([^/]+)$/.exec(pathname)
  if (caseStageUpdateMatch && (method === 'PATCH' || method === 'PUT')) {
    const c = db.cases.find((x) => x.id === caseStageUpdateMatch[1] && x.tenantId === tenantId)
    const st = c?.stages.find((s) => s.id === caseStageUpdateMatch[2])
    if (!c || !st) return errRes('المرحلة غير موجودة', 404)
    const body = getJsonBody<{ status: number; notes?: string }>(init)
    st.status = Number(body.status)
    if (body.notes !== undefined) st.notes = body.notes
    if (st.status === StageStatus.Completed) {
      st.completedAtUtc = new Date().toISOString()
      st.completedByUserName = me?.fullName ?? 'فني المعمل'
      const next = c.stages.find((s) => s.sortOrder > st.sortOrder && s.status === StageStatus.NotStarted)
      if (next) next.status = StageStatus.InProgress
    }
    recomputeCaseStatus(c)
    c.history.unshift({ id: uid('h'), actorName: me?.fullName ?? 'الفني', action: 'تحديث حالة مرحلة', details: st.notes || `Status=${st.status}`, createdAtUtc: new Date().toISOString() })
    saveDb(db)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  const caseDeliveryMatch = /^\/api\/v1\/cases\/([^/]+)\/delivery$/.exec(pathname)
  if (caseDeliveryMatch && (method === 'POST' || method === 'PATCH')) {
    const c = db.cases.find((x) => x.id === caseDeliveryMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('الحالة غير موجودة', 404)
    c.status = CaseStatus.Delivered
    c.stages.forEach((s) => { if (s.status !== StageStatus.Completed) s.status = StageStatus.Completed })
    c.history.unshift({ id: uid('h'), actorName: me?.fullName ?? 'المعمل', action: 'تسليم الحالة للعيادة', details: 'تم التسليم بنجاح ✓', createdAtUtc: new Date().toISOString() })
    saveDb(db)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  const caseShadeMatch = /^\/api\/v1\/cases\/([^/]+)\/shade-diagram$/.exec(pathname)
  if (caseShadeMatch && (method === 'PATCH' || method === 'PUT')) {
    const c = db.cases.find((x) => x.id === caseShadeMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('الحالة غير موجودة', 404)
    const body = getJsonBody<{ shadeDiagramImageBase64?: string | null; shadeDiagramNotesJson?: string | null; notes?: string | null }>(init)
    c.shadeDiagramImageBase64 = body.shadeDiagramImageBase64 || null
    c.shadeDiagramNotesJson = body.shadeDiagramNotesJson || null
    if (body.notes !== undefined && body.notes !== null) c.notes = body.notes.trim()
    c.history.unshift({ id: uid('h'), actorName: me?.fullName ?? 'المعمل', action: 'تحديث مخطط السنة والملاحظات', details: c.notes || 'تم حفظ مخطط اللون', createdAtUtc: new Date().toISOString() })
    saveDb(db)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  const caseRemakeMatch = /^\/api\/v1\/cases\/([^/]+)\/remake$/.exec(pathname)
  if (caseRemakeMatch && method === 'POST') {
    const orig = db.cases.find((x) => x.id === caseRemakeMatch[1] && x.tenantId === tenantId)
    if (!orig) return errRes('الحالة الأصلية غير موجودة', 404)
    const body = getJsonBody<{ reason?: string; faultParty?: number; isFreeRemake?: boolean; responsibleTechnicianId?: string | null }>(init)
    const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
    const seq = tenant.nextCaseSeq++
    const respTechId = body.responsibleTechnicianId || orig.stages.find((s) => s.assignedTechnicianId)?.assignedTechnicianId || null
    const respTech = respTechId ? db.users.find((u) => u.id === respTechId) : null
    const remake: PreviewCase = {
      ...orig,
      id: uid('case'),
      caseNumber: `${tenant.casePrefix}-RMK-${String(seq).padStart(4, '0')}`,
      parentCaseId: orig.id,
      remakeReason: body.reason || 'إعادة تصنيع لتحسين التطابق',
      remakeFaultParty: Number(body.faultParty ?? 1),
      originalResponsibleTechnicianId: respTech?.id ?? null,
      originalResponsibleTechnicianName: respTech?.fullName ?? null,
      status: CaseStatus.Remake,
      isUrgent: true,
      dueDateUtc: isoOffsetDays(2),
      totalAmount: body.isFreeRemake !== false ? 0 : orig.totalAmount,
      subtotal: body.isFreeRemake !== false ? 0 : orig.subtotal,
      invoiceId: null,
      invoiceNumber: null,
      createdAtUtc: new Date().toISOString(),
      stages: orig.stages.map((s, idx) => ({
        ...s,
        id: uid('st'),
        status: idx === 0 ? StageStatus.InProgress : StageStatus.NotStarted,
        completedAtUtc: null,
      })),
      attachments: [],
      history: [{ id: uid('h'), actorName: me?.fullName ?? 'المعمل', action: 'إنشاء إعادة تصنيع (Remake)', details: body.reason || '', createdAtUtc: new Date().toISOString() }],
    }
    db.cases.unshift(remake)
    saveDb(db)
    return jsonRes(detailCase(db, remake, canViewPrices), 201)
  }

  const caseJobTicketMatch = /^\/api\/v1\/cases\/([^/]+)\/job-ticket\.pdf$/.exec(pathname)
  if (caseJobTicketMatch && method === 'GET') {
    const c = db.cases.find((x) => x.id === caseJobTicketMatch[1])
    const doc = db.doctors.find((d) => d.id === c?.doctorId)
    return buildMinimalPdfResponse(`${c?.caseNumber || 'ticket'}-A6.pdf`, `JOB TICKET: ${c?.caseNumber || ''}`, [
      `Lab: ${db.tenants.find((t) => t.id === c?.tenantId)?.nameEn || 'Denttag Lab'}`,
      `Doctor: ${doc?.fullNameEn || ''}`,
      `Patient: ${c?.patientName || ''}`,
      `Service: ${c?.items[0]?.serviceNameEn || ''} | Units: ${c?.items[0]?.unitCount || 1}`,
      `FDI Teeth: ${c?.items[0]?.toothNumbersCsv || ''} | Shade: ${c?.items[0]?.shade || ''}`,
      `Due Date: ${c?.dueDateUtc.slice(0, 10) || ''} | Urgent: ${c?.isUrgent ? 'YES' : 'NO'}`,
    ])
  }

  const caseAttDownloadMatch = /^\/api\/v1\/cases\/([^/]+)\/attachments\/([^/]+)\/download$/.exec(pathname)
  if (caseAttDownloadMatch && method === 'GET') {
    const c = db.cases.find((x) => x.id === caseAttDownloadMatch[1])
    const att = c?.attachments.find((a) => a.id === caseAttDownloadMatch[2])
    if (!att) return errRes('المرفق غير موجود', 404)
    if (att.dataBase64) {
      const bin = atob(att.dataBase64)
      const arr = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
      return new Response(new Blob([arr], { type: att.contentType }), {
        status: 200,
        headers: { 'Content-Type': att.contentType, 'Content-Disposition': `attachment; filename="${att.originalFileName}"` },
      })
    }
    if (att.kind === 'stl' || att.extension.toLowerCase() === '.stl') {
      const stl = generateDentalCrownAsciiStl()
      return new Response(new Blob([stl], { type: 'model/stl' }), {
        status: 200,
        headers: { 'Content-Type': 'model/stl', 'Content-Disposition': `attachment; filename="${att.originalFileName}"` },
      })
    }
    const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320"><rect width="520" height="320" rx="18" fill="#303841"/><text x="260" y="135" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#9FD0D3">Clinical Shade Reference — VITA ${c?.items[0]?.shade || 'BL2'}</text><rect x="190" y="160" width="140" height="60" rx="12" fill="#F6F1E4" stroke="#76ABAE" stroke-width="3"/><text x="260" y="198" text-anchor="middle" font-family="monospace" font-size="18" font-weight="800" fill="#303841">${c?.items[0]?.shade || 'BL2'}</text></svg>`
    return new Response(new Blob([sampleSvg], { type: 'image/svg+xml' }), { status: 200, headers: { 'Content-Type': 'image/svg+xml' } })
  }

  const caseAttMatch = /^\/api\/v1\/cases\/([^/]+)\/attachments(?:\/([^/]+))?$/.exec(pathname)
  if (caseAttMatch) {
    const c = db.cases.find((x) => x.id === caseAttMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('الحالة غير موجودة', 404)
    if (method === 'POST' && init.body instanceof FormData) {
      const file = init.body.get('file') as File | null
      if (!file) return errRes('لم يتم اختيار ملف', 400)
      const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : ''
      let dataBase64: string | undefined
      if (file.size <= 1_200_000) {
        const buf = await file.arrayBuffer()
        const bytes = new Uint8Array(buf)
        let bin = ''
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
        dataBase64 = btoa(bin)
      }
      const created: PreviewCaseAttachment = {
        id: uid('att'),
        originalFileName: file.name,
        contentType: file.type || (ext === '.stl' ? 'model/stl' : 'application/octet-stream'),
        extension: ext,
        sizeBytes: file.size,
        uploadedByName: me?.fullName ?? 'المعمل',
        uploadedAtUtc: new Date().toISOString(),
        kind: ext === '.stl' || ext === '.obj' || ext === '.ply' ? 'stl' : file.type.startsWith('image/') ? 'image' : 'other',
        dataBase64,
      }
      c.attachments.unshift(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
    if (method === 'DELETE' && caseAttMatch[2]) {
      c.attachments = c.attachments.filter((a) => a.id !== caseAttMatch[2])
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  const caseDetailMatch = /^\/api\/v1\/cases\/([^/]+)$/.exec(pathname)
  if (caseDetailMatch && method === 'GET') {
    const c = db.cases.find((x) => x.id === caseDetailMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('الحالة غير موجودة', 404)
    return jsonRes(detailCase(db, c, canViewPrices))
  }

  // -------------------- INVOICES, PAYMENTS, EXPENSES, ACCOUNTING --------------------
  if (pathname === '/api/v1/invoices/export-excel' && method === 'GET') {
    const rows = db.invoices
      .filter((i) => i.tenantId === tenantId)
      .map((i) => {
        const doc = db.doctors.find((d) => d.id === i.doctorId)
        return [i.invoiceNumber, doc?.fullNameAr ?? '', i.issueDateUtc.slice(0, 10), i.totalAmount, i.paidAmount, i.totalAmount - i.paidAmount]
      })
    return buildCsvExcelResponse('Denttag-Invoices.csv', ['Invoice #', 'Doctor', 'Date', 'Total EGP', 'Paid EGP', 'Balance Due'], rows)
  }

  if (pathname === '/api/v1/invoices' && method === 'GET') {
    const q = (qs.get('q') ?? '').trim().toLowerCase()
    const doctorFilter = qs.get('doctorId')
    const list = db.invoices
      .filter((i) => i.tenantId === tenantId)
      .filter((i) => !doctorFilter || i.doctorId === doctorFilter)
      .map((i) => {
        const doc = db.doctors.find((d) => d.id === i.doctorId)
        return {
          id: i.id,
          invoiceNumber: i.invoiceNumber,
          invoiceMode: i.invoiceMode,
          documentType: i.documentType,
          doctorId: i.doctorId,
          doctorNameAr: doc?.fullNameAr ?? '',
          doctorNameEn: doc?.fullNameEn ?? '',
          issueDateUtc: i.issueDateUtc,
          dueDateUtc: i.dueDateUtc,
          status: i.status,
          totalAmount: i.totalAmount,
          paidAmount: i.paidAmount,
          balanceDue: Math.max(0, i.totalAmount - i.paidAmount),
          lineCount: i.lineCount,
        }
      })
      .filter((i) => !q || i.invoiceNumber.toLowerCase().includes(q) || i.doctorNameAr.toLowerCase().includes(q))
    return jsonRes({ items: list, totalCount: list.length })
  }

  if ((pathname === '/api/v1/invoices/single-case' || pathname === '/api/v1/invoices/consolidated') && method === 'POST') {
    const body = getJsonBody<{ caseId?: string; doctorId?: string; caseIds?: string[] }>(init)
    const ids = pathname.endsWith('single-case') ? (body.caseId ? [body.caseId] : []) : body.caseIds ?? []
    const targetCases = db.cases.filter((c) => c.tenantId === tenantId && ids.includes(c.id))
    if (targetCases.length === 0) return errRes('لا توجد حالات محددة للفوترة', 400)
    if (targetCases.some((c) => c.invoiceId)) return errRes('إحدى الحالات مفوترة بالفعل!', 409)
    const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
    const seq = tenant.nextInvoiceSeq++
    const invNum = `${tenant.invoicePrefix}-2026-${String(seq).padStart(5, '0')}`
    const total = targetCases.reduce((s, c) => s + c.totalAmount, 0)
    const inv: PreviewInvoice = {
      id: uid('inv'),
      tenantId,
      invoiceNumber: invNum,
      invoiceMode: pathname.endsWith('consolidated') ? InvoiceMode.Consolidated : InvoiceMode.SingleCase,
      documentType: 0,
      doctorId: body.doctorId || targetCases[0].doctorId,
      issueDateUtc: new Date().toISOString(),
      dueDateUtc: isoOffsetDays(14),
      status: InvoiceStatus.Issued,
      totalAmount: total,
      paidAmount: 0,
      caseIds: targetCases.map((c) => c.id),
      lineCount: targetCases.length,
    }
    targetCases.forEach((c) => {
      c.invoiceId = inv.id
      c.invoiceNumber = inv.invoiceNumber
    })
    db.invoices.unshift(inv)
    saveDb(db)
    return jsonRes(inv, 201)
  }

  const invVoidMatch = /^\/api\/v1\/invoices\/([^/]+)\/void$/.exec(pathname)
  if (invVoidMatch && method === 'POST') {
    const inv = db.invoices.find((i) => i.id === invVoidMatch[1] && i.tenantId === tenantId)
    if (!inv) return errRes('الفاتورة غير موجودة', 404)
    inv.status = InvoiceStatus.Voided
    db.cases.filter((c) => c.invoiceId === inv.id).forEach((c) => { c.invoiceId = null; c.invoiceNumber = null })
    saveDb(db)
    return jsonRes({ ok: true })
  }

  const invPdfMatch = /^\/api\/v1\/invoices\/([^/]+)\/pdf$/.exec(pathname)
  if (invPdfMatch && method === 'GET') {
    const inv = db.invoices.find((i) => i.id === invPdfMatch[1])
    const doc = db.doctors.find((d) => d.id === inv?.doctorId)
    return buildMinimalPdfResponse(`${inv?.invoiceNumber || 'invoice'}.pdf`, `INVOICE: ${inv?.invoiceNumber || ''}`, [
      `Lab: ${db.tenants.find((t) => t.id === inv?.tenantId)?.nameEn || 'Denttag Lab'}`,
      `Doctor: ${doc?.fullNameEn || ''}`,
      `Issue Date: ${inv?.issueDateUtc.slice(0, 10) || ''} | Due Date: ${inv?.dueDateUtc.slice(0, 10) || ''}`,
      `Lines: ${inv?.lineCount || 1}`,
      `Total Amount: ${inv?.totalAmount ?? 0} EGP`,
      `Paid Amount: ${inv?.paidAmount ?? 0} EGP`,
      `Balance Due: ${Math.max(0, (inv?.totalAmount ?? 0) - (inv?.paidAmount ?? 0))} EGP`,
    ])
  }

  if (pathname.startsWith('/api/v1/treasury')) {
    const t = previewTreasury(db, tenantId)
    const names = [['الخزنة (كاش)', 'Cash drawer', '1101'], ['إنستا باي والمحافظ', 'InstaPay & wallets', '1102'], ['البنك', 'Bank', '1103']]
    if (pathname === '/api/v1/treasury' && method === 'GET') {
      const accounts = names.map(([ar, en, code], i) => ({ account: i, code, nameAr: ar, nameEn: en, balance: treasuryBalance(db, tenantId, i) }))
      const last = [...t.closes].sort((a, b) => b.date.localeCompare(a.date))[0]
      return jsonRes({ accounts, total: accounts.reduce((s, a) => s + a.balance, 0), today: cairoToday(), todayClosed: last?.date === cairoToday(), lastClosedDate: last?.date ?? null })
    }
    if (pathname === '/api/v1/treasury/movements' && method === 'GET') {
      const account = qs.get('account')
      const all = treasuryMovements(db, tenantId).filter((m) => account === null || m.account === Number(account))
      const page = Math.max(1, Number(qs.get('page') ?? 1))
      const pageSize = Math.min(100, Math.max(1, Number(qs.get('pageSize') ?? 20)))
      return jsonRes({ items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: all.length, totalPages: Math.ceil(all.length / pageSize) })
    }
    if (pathname === '/api/v1/treasury/transfers' && method === 'POST') {
      const body = getJsonBody<{ from: number; to: number; amount: number; notes?: string | null }>(init)
      if (body.from === body.to) return errRes('Choose two different accounts to transfer between.')
      if (!(body.amount > 0)) return errRes('The transfer amount must be more than zero.')
      if (treasuryBalance(db, tenantId, body.from) < body.amount) return errRes('The source account does not hold enough money.')
      const entry = { id: uid('tr'), dateUtc: new Date().toISOString(), sourceType: 'TreasuryTransfer', description: body.notes ?? 'Transfer', amounts: { [body.from]: -body.amount, [body.to]: body.amount } }
      t.entries.push(entry)
      saveDb(db)
      return jsonRes({ journalEntryId: entry.id, entryNumber: entry.id, dateUtc: entry.dateUtc, sourceType: entry.sourceType, description: entry.description, account: body.to, in: body.amount, out: 0 }, 201)
    }
    if (pathname === '/api/v1/treasury/opening-balances') {
      if (method === 'PUT') {
        const body = getJsonBody<{ cash: number; wallets: number; bank: number; startDate?: string | null; doctors?: { doctorId: string; balance: number }[] }>(init)
        const amounts = { 0: body.cash - t.opening.cash, 1: body.wallets - t.opening.wallets, 2: body.bank - t.opening.bank }
        const startDate = body.startDate ?? cairoToday()
        t.entries.push({ id: uid('ob'), dateUtc: cairoDayBounds(startDate)[0], sourceType: 'OpeningBalance', description: 'Opening balances', amounts })
        t.opening = { cash: body.cash, wallets: body.wallets, bank: body.bank, startDate }
        for (const d of body.doctors ?? []) {
          const doc = db.doctors.find((x) => x.id === d.doctorId) as (PreviewDoctor & { openingBalance?: number }) | undefined
          if (doc) doc.openingBalance = d.balance
        }
        saveDb(db)
      }
      const first = treasuryMovements(db, tenantId).filter((m) => m.sourceType !== 'OpeningBalance').at(-1)
      return jsonRes({ ...t.opening, suggestedStartDate: first ? first.dateUtc.slice(0, 10) : cairoToday() })
    }
    if (pathname === '/api/v1/treasury/cash-day' && method === 'GET') {
      return jsonRes(cashDay(db, tenantId, qs.get('date') ?? cairoToday()))
    }
    if (pathname === '/api/v1/treasury/cash-closes') {
      if (method === 'POST') {
        const body = getJsonBody<{ date: string; countedBalance: number; notes?: string | null }>(init)
        if (body.date > cairoToday()) return errRes('A day can only be closed once it has started.')
        if (t.closes.some((c) => c.date === body.date)) return errRes('This day is already closed.', 409)
        const day = cashDay(db, tenantId, body.date)
        const difference = Math.round((body.countedBalance - day.expectedBalance) * 100) / 100
        const [, end] = cairoDayBounds(body.date)
        if (difference !== 0)
          t.entries.push({ id: uid('cos'), dateUtc: new Date(Math.min(Date.now(), new Date(end).getTime() - 1000)).toISOString(), sourceType: 'CashOverShort', description: 'Cash count difference', amounts: { 0: difference } })
        const close = { id: uid('cc'), date: body.date, openingBalance: day.openingBalance, cashIn: day.cashIn, cashOut: day.cashOut, expectedBalance: day.expectedBalance, countedBalance: body.countedBalance, difference, notes: body.notes ?? null, closedByName: me?.fullName ?? 'Demo', closedAtUtc: new Date().toISOString() }
        t.closes.push(close)
        saveDb(db)
        return jsonRes(close, 201)
      }
      const items = [...t.closes].sort((a, b) => b.date.localeCompare(a.date))
      return jsonRes({ items: items.slice(0, 20), page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })
    }
  }

  if (pathname === '/api/v1/payments') {
    if (method === 'GET') {
      const items = db.payments
        .filter((p) => p.tenantId === tenantId)
        .map((p) => {
          const doc = db.doctors.find((d) => d.id === p.doctorId)
          return { ...p, doctorNameAr: doc?.fullNameAr ?? '', doctorNameEn: doc?.fullNameEn ?? '' }
        })
      return jsonRes({ items, totalCount: items.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<{ doctorId: string; amount: number; method: number; referenceNumber?: string | null; manualAllocations?: { invoiceId: string; amount: number }[] }>(init)
      const amt = Number(body.amount)
      if (!amt || amt <= 0) return errRes('المبلغ يجب أن يكون أكبر من صفر', 400)
      const pay: PreviewPayment = {
        id: uid('pay'),
        tenantId,
        receiptNumber: `RCP-${Date.now().toString().slice(-4)}`,
        doctorId: body.doctorId,
        paymentDateUtc: new Date().toISOString(),
        method: Number(body.method ?? 0),
        amount: amt,
        unallocatedAmount: 0,
        referenceNumber: body.referenceNumber || null,
        isReversed: false,
      }
      let remaining = amt
      const targets = body.manualAllocations?.length
        ? body.manualAllocations.map((a) => db.invoices.find((i) => i.id === a.invoiceId)).filter(Boolean) as PreviewInvoice[]
        : db.invoices.filter((i) => i.tenantId === tenantId && i.doctorId === body.doctorId && i.status !== InvoiceStatus.Voided && i.paidAmount < i.totalAmount)
      for (const inv of targets) {
        if (remaining <= 0) break
        const due = inv.totalAmount - inv.paidAmount
        const apply = Math.min(due, remaining)
        inv.paidAmount += apply
        remaining -= apply
        inv.status = inv.paidAmount >= inv.totalAmount ? InvoiceStatus.Paid : InvoiceStatus.PartiallyPaid
      }
      pay.unallocatedAmount = remaining
      db.payments.unshift(pay)
      saveDb(db)
      return jsonRes(pay, 201)
    }
  }

  const payRevMatch = /^\/api\/v1\/payments\/([^/]+)\/reverse$/.exec(pathname)
  if (payRevMatch && method === 'POST') {
    const p = db.payments.find((x) => x.id === payRevMatch[1] && x.tenantId === tenantId)
    if (p) { p.isReversed = true; saveDb(db) }
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/expenses') {
    if (method === 'GET') {
      const items = db.expenses.filter((e) => e.tenantId === tenantId)
      return jsonRes({ items, totalCount: items.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<Partial<PreviewExpense>>(init)
      const created: PreviewExpense = {
        id: uid('exp'),
        tenantId,
        category: Number(body.category ?? 0),
        accountCode: Number(body.category) === 0 ? '5100' : Number(body.category) === 1 ? '5200' : '5300',
        vendorName: body.vendorName || 'مورد',
        description: body.description || '',
        amount: Number(body.amount ?? 0),
        paymentMethod: Number(body.paymentMethod ?? 0),
        expenseDateUtc: new Date().toISOString(),
      }
      db.expenses.unshift(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  // Expenses are reversed, not deleted: /expenses/{id}/reverse, or the older DELETE /expenses/{id}.
  const expRevMatch = /^\/api\/v1\/expenses\/([^/]+)(\/reverse)?$/.exec(pathname)
  if (expRevMatch && ((expRevMatch[2] && method === 'POST') || (!expRevMatch[2] && method === 'DELETE'))) {
    const exp = db.expenses.find((e) => e.id === expRevMatch[1] && e.tenantId === tenantId)
    if (!exp) return jsonRes({ title: 'Not found' }, 404)
    if (exp.isReversed) return jsonRes({ title: 'This expense is already reversed.' }, 409)
    const body = expRevMatch[2] ? getJsonBody<{ reason?: string | null }>(init) : {}
    exp.isReversed = true
    exp.reversedAtUtc = new Date().toISOString()
    exp.reversalReason = body.reason?.trim() || null
    exp.reversedByName = 'م. كريم منصور'
    saveDb(db)
    return expRevMatch[2] ? jsonRes(exp) : new Response(null, { status: 204 })
  }

  // -------------------- GENERAL LEDGER (preview: manual entries only) --------------------
  const allAccounts = () => [
    ...PREVIEW_ACCOUNTS.map((a) => ({ ...a, id: a.code, isSystemAccount: true, isActive: true })),
    ...(db.ledgerAccounts ?? []).filter((a) => a.tenantId === tenantId).map((a) => ({ ...a, id: a.code, isSystemAccount: false, isActive: true })),
  ].sort((a, b) => a.code.localeCompare(b.code))
  const centersOf = () => (db.costCenters ??= []).filter((c) => c.tenantId === tenantId)
  const journalsOf = () => (db.manualJournals ??= []).filter((j) => j.tenantId === tenantId)
  // The automatic entries the server posts for invoices, payments and expenses, derived on the fly.
  const line = (accountCode: string, debit: number, credit: number, doctorId: string | null = null) => ({ accountCode, debit, credit, doctorId, costCenterId: null, memo: null })
  const autoJournals = (): PreviewJournal[] => [
    ...db.invoices
      .filter((i) => i.tenantId === tenantId && i.status !== InvoiceStatus.Voided)
      .map((i) => ({ id: `auto-${i.id}`, tenantId, entryNumber: `AUTO-${i.invoiceNumber}`, entryDateUtc: i.issueDateUtc, sourceType: 'Invoice', description: i.invoiceNumber, reversesEntryId: null, lines: [line('1200', i.totalAmount, 0, i.doctorId), line('4100', 0, i.totalAmount)] })),
    ...db.payments
      .filter((p) => p.tenantId === tenantId && !p.isReversed)
      .map((p) => ({ id: `auto-${p.id}`, tenantId, entryNumber: `AUTO-${p.receiptNumber}`, entryDateUtc: p.paymentDateUtc, sourceType: 'Payment', description: p.receiptNumber, reversesEntryId: null, lines: [line(TREASURY_CODES[treasuryOfMethod(p.method)], p.amount, 0), line('1200', 0, p.amount, p.doctorId)] })),
    ...db.expenses
      .filter((e) => e.tenantId === tenantId && !e.isReversed)
      .map((e) => ({ id: `auto-${e.id}`, tenantId, entryNumber: `AUTO-${e.id.slice(-6).toUpperCase()}`, entryDateUtc: e.expenseDateUtc, sourceType: 'Expense', description: `${e.vendorName} — ${e.description}`, reversesEntryId: null, lines: [line(e.accountCode, e.amount, 0), line(TREASURY_CODES[treasuryOfMethod(e.paymentMethod)], 0, e.amount)] })),
  ]
  const allJournals = () => [...journalsOf(), ...autoJournals()]
  const journalDto = (j: PreviewJournal) => {
    const accounts = allAccounts()
    return {
      ...j,
      sourceId: j.reversesEntryId,
      total: j.lines.reduce((s, l) => s + l.debit, 0),
      isManual: j.sourceType === 'Manual',
      reversedByEntryId: journalsOf().find((r) => r.reversesEntryId === j.id)?.id ?? null,
      lines: j.lines.map((l) => {
        const a = accounts.find((x) => x.code === l.accountCode)
        const doc = l.doctorId ? db.doctors.find((d) => d.id === l.doctorId) : undefined
        return { ...l, accountNameAr: a?.nameAr ?? '', accountNameEn: a?.nameEn ?? '', doctorName: doc?.fullNameAr ?? null, costCenterName: centersOf().find((c) => c.id === l.costCenterId)?.name ?? null }
      }),
    }
  }
  const postJournal = (j: Omit<PreviewJournal, 'id' | 'tenantId' | 'entryNumber'>) => {
    const seq = journalsOf().length + 1
    const entry: PreviewJournal = { ...j, id: uid('je'), tenantId, entryNumber: `JE-${j.entryDateUtc.slice(0, 4)}-${String(seq).padStart(6, '0')}` }
    db.manualJournals!.push(entry)
    saveDb(db)
    return entry
  }

  if (pathname === '/api/v1/accounting/accounts') {
    if (method === 'POST') {
      const body = getJsonBody<{ code: string; nameAr: string; nameEn?: string | null; accountType: number }>(init)
      if (allAccounts().some((a) => a.code === body.code)) return jsonRes({ title: `Account ${body.code} already exists.`, code: 'account_exists' }, 409)
      if (body.code[0] !== String(body.accountType + 1)) return jsonRes({ title: 'The code does not match the type.', code: 'account_code_type_mismatch' }, 400)
      ;(db.ledgerAccounts ??= []).push({ tenantId, code: body.code, nameAr: body.nameAr, nameEn: body.nameEn || body.nameAr, accountType: body.accountType })
      saveDb(db)
      return jsonRes(allAccounts().find((a) => a.code === body.code), 201)
    }
    return jsonRes(allAccounts())
  }

  if (pathname === '/api/v1/accounting/cost-centers/report' && method === 'GET') {
    const sum = (id: string | null, type: number) =>
      journalsOf().flatMap((j) => j.lines).filter((l) => l.costCenterId === id && allAccounts().find((a) => a.code === l.accountCode)?.accountType === type)
    const row = (id: string | null, code: string, name: string) => {
      const revenue = sum(id, 3).reduce((s, l) => s + l.credit - l.debit, 0)
      const expenses = sum(id, 4).reduce((s, l) => s + l.debit - l.credit, 0)
      return { costCenterId: id, code, name, revenue, expenses, net: revenue - expenses }
    }
    return jsonRes({ from: qs.get('from') ?? cairoToday(), to: qs.get('to') ?? cairoToday(), rows: [...centersOf().map((c) => row(c.id, c.code, c.name)), row(null, '', '')] })
  }

  // Matches /accounting/cost-centers and /accounting/cost-centers/{id}.
  const ccMatch = pathname.match(/^\/api\/v1\/accounting\/cost-centers(?:\/([^/]+))?$/)
  if (ccMatch) {
    if (method === 'GET') return jsonRes(centersOf())
    const body = getJsonBody<{ code: string; name: string; isActive?: boolean }>(init)
    if (method === 'POST') {
      if (centersOf().some((c) => c.code === body.code)) return jsonRes({ title: `Cost center ${body.code} already exists.`, code: 'cost_center_exists' }, 409)
      const c = { id: uid('cc'), tenantId, code: body.code, name: body.name, isActive: body.isActive ?? true }
      db.costCenters!.push(c)
      saveDb(db)
      return jsonRes(c, 201)
    }
    const c = centersOf().find((x) => x.id === ccMatch[1])
    if (!c) return jsonRes({ title: 'Not found' }, 404)
    Object.assign(c, { code: body.code, name: body.name, isActive: body.isActive ?? true })
    saveDb(db)
    return jsonRes(c)
  }

  // Matches /accounting/ledger/{code}.
  const ledgerMatch = pathname.match(/^\/api\/v1\/accounting\/ledger\/([^/]+)$/)
  if (ledgerMatch && method === 'GET') {
    const code = decodeURIComponent(ledgerMatch[1])
    const account = allAccounts().find((a) => a.code === code)
    if (!account) return jsonRes({ title: 'Not found' }, 404)
    let balance = 0
    const items = allJournals()
      .sort((a, b) => a.entryDateUtc.localeCompare(b.entryDateUtc))
      .flatMap((j) => j.lines.filter((l) => l.accountCode === code).map((l) => ({ j, l })))
      .map(({ j, l }) => {
        balance += l.debit - l.credit
        return { journalEntryId: j.id, entryNumber: j.entryNumber, entryDateUtc: j.entryDateUtc, sourceType: j.sourceType, description: j.description, memo: l.memo, debit: l.debit, credit: l.credit, balance, doctorName: null, costCenterName: centersOf().find((c) => c.id === l.costCenterId)?.name ?? null }
      })
    const totalDebit = items.reduce((s, i) => s + i.debit, 0)
    const totalCredit = items.reduce((s, i) => s + i.credit, 0)
    return jsonRes({ account, openingBalance: 0, totalDebit, totalCredit, closingBalance: totalDebit - totalCredit, lines: { items, page: 1, pageSize: items.length, totalCount: items.length, totalPages: 1 } })
  }

  // Matches /accounting/journals/{id}/reverse.
  const jrnRevMatch = pathname.match(/^\/api\/v1\/accounting\/journals\/([^/]+)\/reverse$/)
  if (jrnRevMatch && method === 'POST') {
    const original = journalsOf().find((j) => j.id === jrnRevMatch[1])
    if (!original) return jsonRes({ title: 'Not found' }, 404)
    if (journalsOf().some((j) => j.reversesEntryId === original.id)) return jsonRes({ title: 'This entry is already reversed.', code: 'already_reversed' }, 409)
    const reason = getJsonBody<{ reason?: string | null }>(init).reason
    const rev = postJournal({
      entryDateUtc: new Date().toISOString(),
      sourceType: 'ManualReversal',
      description: `Reversal of ${original.entryNumber}${reason ? `: ${reason}` : ''}`,
      reversesEntryId: original.id,
      lines: original.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    })
    return jsonRes(journalDto(rev))
  }

  // Matches /accounting/journals and /accounting/journals/{id}.
  const jrnMatch = pathname.match(/^\/api\/v1\/accounting\/journals(?:\/([^/]+))?$/)
  if (jrnMatch) {
    if (method === 'POST') {
      const body = getJsonBody<{ date?: string; description: string; lines: PreviewJournal['lines'] }>(init)
      const debit = body.lines.reduce((s, l) => s + l.debit, 0)
      const credit = body.lines.reduce((s, l) => s + l.credit, 0)
      if (Math.abs(debit - credit) > 0.001) return jsonRes({ title: 'Debits must equal credits.' }, 422)
      const date = body.date ?? cairoToday()
      const entry = postJournal({ entryDateUtc: date === cairoToday() ? new Date().toISOString() : `${date}T10:00:00Z`, sourceType: 'Manual', description: body.description, reversesEntryId: null, lines: body.lines })
      return jsonRes(journalDto(entry), 201)
    }
    if (jrnMatch[1]) {
      const j = allJournals().find((x) => x.id === jrnMatch[1])
      return j ? jsonRes(journalDto(j)) : jsonRes({ title: 'Not found' }, 404)
    }
    const source = qs.get('sourceType')
    const search = qs.get('search')?.trim()
    const items = allJournals()
      .filter((j) => !source || j.sourceType === source)
      .filter((j) => !search || j.entryNumber.includes(search) || j.description.includes(search))
      .sort((a, b) => b.entryDateUtc.localeCompare(a.entryDateUtc))
      .map(journalDto)
    return jsonRes({ items, page: 1, pageSize: items.length, totalCount: items.length, totalPages: 1 })
  }

  // -------------------- CHEQUES, FIXED ASSETS, STATEMENTS (preview: read-only) --------------------
  if (pathname === '/api/v1/payments/cheques' && method === 'GET') {
    const doc = db.doctors.find((d) => d.tenantId === tenantId)
    const due = new Date(Date.now() + PREVIEW_CHEQUE_DUE_DAYS * PREVIEW_MS_PER_DAY).toISOString().slice(0, 10)
    const items = doc
      ? [{ id: 'chq-preview', receiptNumber: 'RCPT-2026-00042', doctorNameAr: doc.fullNameAr, doctorNameEn: doc.fullNameEn, amount: 12500, referenceNumber: '004417', chequeDueDate: due, chequeBankName: 'البنك الأهلي المصري', chequeStatus: PREVIEW_CHEQUE_PENDING, isReversed: false }]
      : []
    return jsonRes({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })
  }
  if (pathname === '/api/v1/fixed-assets' && method === 'GET') {
    const today = cairoToday()
    const items = PREVIEW_FIXED_ASSETS.map((a) => {
      const monthly = Math.round(((a.cost - a.salvageValue) / a.usefulLifeMonths) * 100) / 100
      const [ty, tm] = today.split('-').map(Number)
      const [py, pm] = a.purchaseDate.split('-').map(Number)
      const months = Math.min(a.usefulLifeMonths, Math.max(0, (ty - py) * 12 + (tm - pm)))
      const accumulated = Math.round(monthly * months * 100) / 100
      return { ...a, monthlyDepreciation: monthly, accumulatedDepreciation: accumulated, bookValue: a.cost - accumulated, depreciatedThrough: today, isFullyDepreciated: months >= a.usefulLifeMonths, isDisposed: false, disposedOn: null, disposalProceeds: null }
    })
    return jsonRes({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: 1 })
  }
  if (pathname === '/api/v1/accounting/year-close' && method === 'GET') return jsonRes([])
  if (pathname === '/api/v1/accounting/balance-sheet' && method === 'GET') {
    const cash = db.payments.filter((p) => p.tenantId === tenantId && !p.isReversed).reduce((s, p) => s + p.amount, 0)
    const exp = db.expenses.filter((e) => e.tenantId === tenantId && !e.isReversed).reduce((s, e) => s + e.amount, 0)
    const rev = Math.max(26800, db.invoices.filter((i) => i.tenantId === tenantId && i.status !== InvoiceStatus.Voided).reduce((s, i) => s + i.totalAmount, 0))
    const assets = [
      { code: '1101', nameAr: 'الخزنة (كاش)', nameEn: 'Cash drawer', amount: cash + 25000 - exp },
      { code: '1200', nameAr: 'ذمم الدكاترة', nameEn: 'Doctors receivables', amount: Math.max(0, rev - cash) },
    ]
    const equity = [{ code: '3100', nameAr: 'أرصدة أول المدة (رأس المال)', nameEn: 'Opening balance equity', amount: 25000 }]
    const totalAssets = assets.reduce((s, l) => s + l.amount, 0)
    const earnings = totalAssets - 25000
    return jsonRes({ asOf: qs.get('asOf') ?? cairoToday(), assets, liabilities: [], equity, totalAssets, totalLiabilities: 0, totalEquity: 25000, currentEarnings: earnings, isBalanced: true })
  }
  // Matches the write endpoints of fixed assets, cheques and the year close.
  if (/^\/api\/v1\/(fixed-assets|payments\/[^/]+\/cheque|accounting\/year-close)/.test(pathname) && method === 'POST')
    return jsonRes({ title: 'Not available in the preview.', code: 'preview_only' }, 400)

  if (pathname === '/api/v1/accounting/period-lock') {
    const lock = (db.periodLocks ??= {})
    if (method === 'PUT') {
      const body = getJsonBody<{ lockedThrough?: string | null }>(init)
      if (body.lockedThrough && body.lockedThrough >= cairoToday())
        return jsonRes({ title: 'Only days that have ended can be locked.', code: 'future_date' }, 400)
      lock[tenantId] = body.lockedThrough
        ? { lockedThrough: body.lockedThrough, lockedAtUtc: new Date().toISOString(), lockedByName: 'م. كريم منصور' }
        : { lockedThrough: null, lockedAtUtc: null, lockedByName: null }
      saveDb(db)
    }
    return jsonRes(lock[tenantId] ?? { lockedThrough: null, lockedAtUtc: null, lockedByName: null })
  }

  if (pathname === '/api/v1/accounting/pnl' && method === 'GET') {
    const invs = db.invoices.filter((i) => i.tenantId === tenantId && i.status !== InvoiceStatus.Voided)
    const pays = db.payments.filter((p) => p.tenantId === tenantId && !p.isReversed)
    const exps = db.expenses.filter((e) => e.tenantId === tenantId && !e.isReversed)
    const grossRevenue = Math.max(26800, invs.reduce((s, i) => s + i.totalAmount, 0))
    const salesDiscounts = db.cases.filter((c) => c.tenantId === tenantId).reduce((s, c) => s + c.discountAmount, 0)
    const netRevenue = grossRevenue - salesDiscounts
    const materialsExpense = exps.filter((e) => e.category === ExpenseCategory.Materials).reduce((s, e) => s + e.amount, 0)
    const technicianWages = exps.filter((e) => e.category === ExpenseCategory.Salaries).reduce((s, e) => s + e.amount, 0)
    const operatingExpenses = exps.filter((e) => e.category !== ExpenseCategory.Materials && e.category !== ExpenseCategory.Salaries).reduce((s, e) => s + e.amount, 0)
    const totalExpenses = materialsExpense + technicianWages + operatingExpenses
    return jsonRes({
      grossRevenue,
      salesDiscounts,
      netRevenue,
      collectedCash: pays.reduce((s, p) => s + p.amount, 0),
      materialsExpense,
      technicianWages,
      operatingExpenses,
      totalExpenses,
      netProfit: netRevenue - totalExpenses,
    })
  }

  if (pathname === '/api/v1/accounting/aging-receivables' && method === 'GET') {
    const doctorsList = db.doctors
      .filter((d) => d.tenantId === tenantId)
      .map((d) => {
        const bal = doctorBalance(db, d)
        return {
          doctorId: d.id,
          doctorNameAr: d.fullNameAr,
          doctorNameEn: d.fullNameEn,
          current: Math.round(bal * 0.65),
          days1To30: Math.round(bal * 0.35),
          days31To60: 0,
          days61To90: 0,
          over90Days: 0,
          totalBalance: bal,
        }
      })
      .filter((d) => d.totalBalance > 0)
    return jsonRes({
      totalReceivables: doctorsList.reduce((s, d) => s + d.totalBalance, 0),
      doctors: doctorsList,
    })
  }

  if (pathname === '/api/v1/accounting/trial-balance' && method === 'GET') {
    const rev = Math.max(26800, db.invoices.filter((i) => i.tenantId === tenantId && i.status !== InvoiceStatus.Voided).reduce((s, i) => s + i.totalAmount, 0))
    const cash = db.payments.filter((p) => p.tenantId === tenantId && !p.isReversed).reduce((s, p) => s + p.amount, 0)
    const ar = Math.max(0, rev - cash)
    const exp = db.expenses.filter((e) => e.tenantId === tenantId && !e.isReversed).reduce((s, e) => s + e.amount, 0)
    const lines = [
      { code: '1100', nameAr: 'النقدية والبنوك (كاش وإنستاباي)', nameEn: 'Cash & Banks', totalDebit: cash + 25000, totalCredit: exp, netBalance: cash + 25000 - exp },
      { code: '1200', nameAr: 'ذمم الأطباء والعيادات (مدينون)', nameEn: 'Doctors Receivables', totalDebit: rev, totalCredit: cash, netBalance: ar },
      { code: '3100', nameAr: 'رأس المال والأرباح المرحلة', nameEn: 'Owner Equity', totalDebit: 0, totalCredit: 25000, netBalance: -25000 },
      { code: '4100', nameAr: 'إيرادات تركيبات الأسنان', nameEn: 'Lab Prosthetics Revenue', totalDebit: 0, totalCredit: rev, netBalance: -rev },
      { code: '5100', nameAr: 'مصروفات الخامات والتشغيل', nameEn: 'Materials & Operating Expenses', totalDebit: exp, totalCredit: 0, netBalance: exp },
    ]
    const sumDebit = lines.reduce((s, l) => s + l.totalDebit, 0)
    const sumCredit = lines.reduce((s, l) => s + l.totalCredit, 0)
    return jsonRes({ sumDebit, sumCredit, isBalanced: Math.abs(sumDebit - sumCredit) < 0.01, lines })
  }

  if (pathname === '/api/v1/accounting/export-excel' && method === 'GET') {
    const rows = db.expenses.filter((e) => e.tenantId === tenantId).map((e) => [e.expenseDateUtc.slice(0, 10), e.accountCode, e.vendorName, e.description, e.amount])
    return buildCsvExcelResponse('Denttag-Accounting.csv', ['Date', 'Account', 'Vendor', 'Description', 'Amount EGP'], rows)
  }

  // -------------------- INVENTORY / WAREHOUSE --------------------
  if (pathname === '/api/v1/inventory/overview' && method === 'GET') {
    const items = db.inventoryItems.filter((i) => i.tenantId === tenantId)
    const sups = db.suppliers.filter((s) => s.tenantId === tenantId)
    const purs = db.purchases.filter((p) => p.tenantId === tenantId)
    return jsonRes({
      totalProducts: items.length,
      lowStockCount: items.filter((i) => i.quantityOnHand <= i.reorderLevel).length,
      totalStockValue: items.reduce((s, i) => s + i.quantityOnHand * i.unitCost, 0),
      totalMaterialsPurchasedThisMonth: purs.reduce((s, p) => s + p.totalAmount, 0),
      totalSupplierPayables: purs.reduce((s, p) => s + Math.max(0, p.totalAmount - p.paidAmount), 0),
      suppliersCount: sups.length,
    })
  }

  if (pathname === '/api/v1/inventory/suppliers' && method === 'GET') {
    const sups = db.suppliers
      .filter((s) => s.tenantId === tenantId)
      .map((s) => {
        const sPurs = db.purchases.filter((p) => p.supplierId === s.id)
        const totalPurchased = sPurs.reduce((a, p) => a + p.totalAmount, 0)
        const totalPaid = sPurs.reduce((a, p) => a + p.paidAmount, 0)
        return {
          ...s,
          totalPurchased,
          totalPaid,
          balanceOwed: Math.max(0, s.openingBalance + totalPurchased - totalPaid),
          itemsCount: db.inventoryItems.filter((i) => i.supplierId === s.id).length,
        }
      })
    return jsonRes(sups)
  }

  if (pathname === '/api/v1/inventory/items' && method === 'GET') {
    const items = db.inventoryItems
      .filter((i) => i.tenantId === tenantId)
      .map((i) => ({ ...i, stockValue: i.quantityOnHand * i.unitCost, isLowStock: i.quantityOnHand <= i.reorderLevel }))
    return jsonRes({ items, totalCount: items.length })
  }

  const invItemDel = /^\/api\/v1\/inventory\/items\/([^/]+)$/.exec(pathname)
  if (invItemDel && method === 'DELETE') {
    db.inventoryItems = db.inventoryItems.filter((i) => i.id !== invItemDel[1])
    saveDb(db)
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/inventory/purchases') {
    if (method === 'GET') {
      const items = db.purchases
        .filter((p) => p.tenantId === tenantId)
        .map((p) => ({
          ...p,
          balanceDue: Math.max(0, p.totalAmount - p.paidAmount),
          paymentStatus: p.paidAmount >= p.totalAmount ? PurchasePaymentStatus.Paid : p.paidAmount > 0 ? PurchasePaymentStatus.PartiallyPaid : PurchasePaymentStatus.Unpaid,
        }))
      return jsonRes({ items, totalCount: items.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<{
        supplierName: string
        supplierPhone?: string
        supplierInvoiceRef?: string
        paidNow?: number
        paymentMethod?: number
        notes?: string
        lines: { productName: string; category?: string; unit?: string; quantity: number; unitPrice: number; shadeOrSpec?: string; batchNumber?: string }[]
      }>(init)
      let sup = db.suppliers.find((s) => s.tenantId === tenantId && s.name === body.supplierName.trim())
      if (!sup) {
        sup = { id: uid('sup'), tenantId, name: body.supplierName.trim(), phone: body.supplierPhone || null, address: '', openingBalance: 0, totalPaid: 0 }
        db.suppliers.unshift(sup)
      }
      const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
      const poNum = `PO-${tenant.casePrefix}-${String(tenant.nextPurchaseSeq++).padStart(4, '0')}`
      const builtLines = (body.lines || []).map((l) => ({
        id: uid('pl'),
        productName: l.productName,
        unit: l.unit || 'قطعة',
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        lineTotal: Number(l.quantity) * Number(l.unitPrice),
      }))
      const totalAmount = builtLines.reduce((s, l) => s + l.lineTotal, 0)
      const paidAmount = Math.min(totalAmount, Math.max(0, Number(body.paidNow ?? 0)))
      const po: PreviewPurchase = {
        id: uid('pur'),
        tenantId,
        purchaseNumber: poNum,
        supplierId: sup.id,
        supplierName: sup.name,
        purchaseDateUtc: new Date().toISOString(),
        supplierInvoiceRef: body.supplierInvoiceRef || null,
        totalAmount,
        paidAmount,
        paymentMethod: Number(body.paymentMethod ?? 0),
        notes: body.notes || null,
        lines: builtLines,
      }
      db.purchases.unshift(po)
      for (const l of body.lines || []) {
        const existing = db.inventoryItems.find((i) => i.tenantId === tenantId && i.name === l.productName)
        if (existing) {
          existing.quantityOnHand += Number(l.quantity)
          existing.unitCost = Number(l.unitPrice)
        } else {
          db.inventoryItems.unshift({
            id: uid('item'),
            tenantId,
            name: l.productName,
            category: l.category || 'خامات معمل',
            unit: l.unit || 'قطعة',
            supplierId: sup.id,
            supplierName: sup.name,
            unitCost: Number(l.unitPrice),
            quantityOnHand: Number(l.quantity),
            reorderLevel: 2,
            shadeOrSpec: l.shadeOrSpec || null,
            batchNumber: l.batchNumber || null,
          })
        }
        db.movements.unshift({
          id: uid('mov'),
          tenantId,
          productName: l.productName,
          movementType: StockMovementType.PurchaseIn,
          quantityDelta: Number(l.quantity),
          unitCost: Number(l.unitPrice),
          reference: poNum,
          notes: body.notes || 'توريد خامات',
          actorName: me?.fullName ?? 'المعمل',
          createdAtUtc: new Date().toISOString(),
        })
      }
      db.expenses.unshift({
        id: uid('exp'),
        tenantId,
        category: ExpenseCategory.Materials,
        accountCode: '5100',
        vendorName: sup.name,
        description: `فاتورة مشتريات خامات ${poNum}`,
        amount: totalAmount,
        paymentMethod: Number(body.paymentMethod ?? 0),
        expenseDateUtc: new Date().toISOString(),
      })
      saveDb(db)
      return jsonRes(po, 201)
    }
  }

  if (pathname === '/api/v1/inventory/supplier-payments' && method === 'POST') {
    const body = getJsonBody<{ supplierId: string; amount: number }>(init)
    let rem = Number(body.amount)
    for (const po of db.purchases.filter((p) => p.supplierId === body.supplierId && p.paidAmount < p.totalAmount)) {
      if (rem <= 0) break
      const due = po.totalAmount - po.paidAmount
      const apply = Math.min(due, rem)
      po.paidAmount += apply
      rem -= apply
    }
    saveDb(db)
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/inventory/movements') {
    if (method === 'GET') {
      const items = db.movements.filter((m) => m.tenantId === tenantId)
      return jsonRes({ items, totalCount: items.length })
    }
    if (method === 'POST') {
      const body = getJsonBody<{ inventoryItemId: string; quantityDelta: number; notes?: string }>(init)
      const item = db.inventoryItems.find((i) => i.id === body.inventoryItemId && i.tenantId === tenantId)
      if (!item) return errRes('الصنف غير موجود', 404)
      const delta = Number(body.quantityDelta)
      item.quantityOnHand = Math.max(0, item.quantityOnHand + delta)
      db.movements.unshift({
        id: uid('mov'),
        tenantId,
        productName: item.name,
        movementType: delta < 0 ? StockMovementType.LabConsumptionOut : StockMovementType.Adjustment,
        quantityDelta: delta,
        unitCost: item.unitCost,
        reference: 'LAB-USE',
        notes: body.notes || 'صرف خامة للإنتاج',
        actorName: me?.fullName ?? 'المعمل',
        createdAtUtc: new Date().toISOString(),
      })
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  if (pathname === '/api/v1/inventory/export-excel' && method === 'GET') {
    const rows = db.inventoryItems.filter((i) => i.tenantId === tenantId).map((i) => [i.name, i.category, i.supplierName, i.quantityOnHand, i.unit, i.unitCost, i.quantityOnHand * i.unitCost])
    return buildCsvExcelResponse('Denttag-Warehouse.csv', ['Product', 'Category', 'Supplier', 'Qty', 'Unit', 'Unit Cost', 'Stock Value'], rows)
  }

  // -------------------- TECHNICIAN COMMISSIONS & QUALITY SCORE --------------------
  if (pathname === '/api/v1/lab/technician-commissions/configs' && method === 'GET') {
    const techs = db.users.filter((u) => u.tenantId === tenantId && u.role === 'Technician')
    return jsonRes(
      techs.map((t) => {
        const cfg = db.techConfigs.find((c) => c.technicianUserId === t.id)
        return {
          technicianUserId: t.id,
          technicianName: t.fullName,
          specialtyLabel: t.specialtyLabel,
          payModel: cfg?.payModel ?? 0,
          baseMonthlySalary: cfg?.baseMonthlySalary ?? 0,
          defaultRatePerUnit: cfg?.defaultRatePerUnit ?? 50,
          serviceRates: cfg?.serviceRates ?? {},
          remakePenaltyModel: cfg?.remakePenaltyModel ?? 0,
          remakePenaltyValue: cfg?.remakePenaltyValue ?? 0,
          notes: cfg?.notes ?? '',
        }
      }),
    )
  }

  const techCfgMatch = /^\/api\/v1\/lab\/technician-commissions\/configs\/([^/]+)$/.exec(pathname)
  if (techCfgMatch && (method === 'PUT' || method === 'POST')) {
    const body = getJsonBody<Partial<PreviewTechConfig>>(init)
    const idx = db.techConfigs.findIndex((c) => c.technicianUserId === techCfgMatch[1])
    const next: PreviewTechConfig = {
      tenantId,
      technicianUserId: techCfgMatch[1],
      payModel: Number(body.payModel ?? 0),
      baseMonthlySalary: Number(body.baseMonthlySalary ?? 0),
      defaultRatePerUnit: Number(body.defaultRatePerUnit ?? 50),
      serviceRates: body.serviceRates ?? {},
      remakePenaltyModel: Number(body.remakePenaltyModel ?? 0),
      remakePenaltyValue: Number(body.remakePenaltyValue ?? 0),
      notes: body.notes ?? '',
    }
    if (idx === -1) db.techConfigs.push(next)
    else db.techConfigs[idx] = next
    saveDb(db)
    return jsonRes(next)
  }

  const buildCommissionReport = () => {
    const fromUtc = qs.get('fromUtc') || `${new Date().toISOString().slice(0, 8)}01T00:00:00Z`
    const toUtc = qs.get('toUtc') || new Date().toISOString()
    const techs = db.users.filter((u) => u.tenantId === tenantId && u.role === 'Technician')
    const tCases = db.cases.filter((c) => c.tenantId === tenantId)

    const rows = techs.map((t) => {
      const cfg = db.techConfigs.find((c) => c.technicianUserId === t.id) ?? {
        payModel: 0,
        baseMonthlySalary: 0,
        defaultRatePerUnit: 50,
        serviceRates: {} as Record<string, number>,
        remakePenaltyModel: 0,
        remakePenaltyValue: 0,
      }
      const completedCaseIds = new Set<string>()
      let completedStagesCount = 0
      const breakdownMap = new Map<string, { labServiceId: string; serviceNameAr: string; casesCount: number; unitsCount: number; ratePerUnit: number; commissionAmount: number }>()

      for (const c of tCases) {
        const myDone = c.stages.filter((s) => s.assignedTechnicianId === t.id && s.status === StageStatus.Completed)
        if (myDone.length > 0) {
          completedStagesCount += myDone.length
          if (!completedCaseIds.has(c.id)) {
            completedCaseIds.add(c.id)
            for (const it of c.items) {
              const rate = cfg.payModel === 1 ? (cfg.serviceRates[it.labServiceId] ?? cfg.defaultRatePerUnit) : cfg.payModel === 3 ? 0 : cfg.defaultRatePerUnit
              const cur = breakdownMap.get(it.labServiceId) ?? {
                labServiceId: it.labServiceId,
                serviceNameAr: it.serviceNameAr,
                casesCount: 0,
                unitsCount: 0,
                ratePerUnit: rate,
                commissionAmount: 0,
              }
              cur.casesCount += 1
              cur.unitsCount += it.unitCount
              cur.commissionAmount += it.unitCount * rate
              breakdownMap.set(it.labServiceId, cur)
            }
          }
        }
      }

      const breakdown = Array.from(breakdownMap.values())
      const totalUnits = breakdown.reduce((s, b) => s + b.unitsCount, 0)
      const remakesCaused = tCases.filter((c) => c.originalResponsibleTechnicianId === t.id).length
      const completedCases = completedCaseIds.size
      const qualityRate = completedCases + remakesCaused > 0 ? Math.round((completedCases / (completedCases + remakesCaused)) * 1000) / 10 : 100
      const unitCommission = breakdown.reduce((s, b) => s + b.commissionAmount, 0)
      const gross = cfg.payModel === 3 ? cfg.baseMonthlySalary : cfg.payModel === 2 ? cfg.baseMonthlySalary + unitCommission : unitCommission
      const deduction = cfg.remakePenaltyModel === 2 ? remakesCaused * cfg.remakePenaltyValue : cfg.remakePenaltyModel === 1 ? remakesCaused * cfg.defaultRatePerUnit : 0
      const net = Math.max(0, gross - deduction)
      const existing = db.techSettlements.find((s) => s.tenantId === tenantId && s.technicianUserId === t.id && s.periodStartUtc.slice(0, 10) === fromUtc.slice(0, 10))

      return {
        technicianUserId: t.id,
        technicianName: t.fullName,
        specialtyLabel: t.specialtyLabel,
        payModel: cfg.payModel,
        baseMonthlySalary: cfg.baseMonthlySalary,
        defaultRatePerUnit: cfg.defaultRatePerUnit,
        remakePenaltyModel: cfg.remakePenaltyModel,
        remakePenaltyValue: cfg.remakePenaltyValue,
        completedStagesCount,
        completedCasesCount: completedCases,
        totalUnitsProduced: totalUnits,
        remakesCausedCount: remakesCaused,
        qualityRatePercent: qualityRate,
        grossCommissionAmount: gross,
        remakeDeductionAmount: deduction,
        netPayoutAmount: net,
        isSettledForPeriod: Boolean(existing),
        existingSettlementId: existing?.id ?? null,
        serviceBreakdown: breakdown,
      }
    })

    const totalCasesCompleted = rows.reduce((s, r) => s + r.completedCasesCount, 0)
    const totalRemakesCaused = rows.reduce((s, r) => s + r.remakesCausedCount, 0)
    const top = [...rows].sort((a, b) => b.totalUnitsProduced - a.totalUnitsProduced)[0]

    return {
      periodStartUtc: fromUtc,
      periodEndUtc: toUtc,
      totalTechnicians: rows.length,
      totalCasesCompleted,
      totalUnitsProduced: rows.reduce((s, r) => s + r.totalUnitsProduced, 0),
      totalRemakesCaused,
      overallQualityRatePercent: totalCasesCompleted + totalRemakesCaused > 0 ? Math.round((totalCasesCompleted / (totalCasesCompleted + totalRemakesCaused)) * 1000) / 10 : 100,
      totalNetPayoutEgp: rows.reduce((s, r) => s + r.netPayoutAmount, 0),
      topTechnicianName: top?.technicianName ?? null,
      rows,
      recentSettlements: db.techSettlements.filter((s) => s.tenantId === tenantId),
    }
  }

  if (pathname === '/api/v1/lab/technician-commissions/report' && method === 'GET') {
    return jsonRes(buildCommissionReport())
  }

  if (pathname === '/api/v1/lab/technician-commissions/post-expense' && method === 'POST') {
    const body = getJsonBody<{ technicianUserId: string; fromUtc: string; toUtc: string }>(init)
    const report = buildCommissionReport()
    const row = report.rows.find((r) => r.technicianUserId === body.technicianUserId)
    if (!row) return errRes('الفني غير موجود', 404)
    if (row.isSettledForPeriod) return errRes('تم صرف وترحيل عمولة هذا الفني لنفس الفترة مسبقاً!', 409)
    const settlement: PreviewTechSettlement = {
      id: uid('set'),
      tenantId,
      technicianUserId: row.technicianUserId,
      technicianName: row.technicianName,
      periodStartUtc: body.fromUtc,
      periodEndUtc: body.toUtc,
      totalCases: row.completedCasesCount,
      totalUnits: row.totalUnitsProduced,
      remakesCaused: row.remakesCausedCount,
      qualityRatePercent: row.qualityRatePercent,
      netPayoutAmount: row.netPayoutAmount,
      postedByName: me?.fullName ?? 'صاحب المعمل',
      postedAtUtc: new Date().toISOString(),
    }
    db.techSettlements.unshift(settlement)
    db.expenses.unshift({
      id: uid('exp'),
      tenantId,
      category: ExpenseCategory.Salaries,
      accountCode: '5200',
      vendorName: row.technicianName,
      description: `رواتب وعمولات فني (${row.totalUnitsProduced} وحدة — جودة ${row.qualityRatePercent}%)`,
      amount: row.netPayoutAmount,
      paymentMethod: PaymentMethod.Cash,
      expenseDateUtc: new Date().toISOString(),
    })
    saveDb(db)
    return jsonRes(settlement, 201)
  }

  if (pathname === '/api/v1/lab/technician-commissions/export-excel' && method === 'GET') {
    const rep = buildCommissionReport()
    const rows = rep.rows.map((r) => [r.technicianName, r.specialtyLabel, r.completedCasesCount, r.totalUnitsProduced, r.remakesCausedCount, `${r.qualityRatePercent}%`, r.grossCommissionAmount, r.remakeDeductionAmount, r.netPayoutAmount])
    return buildCsvExcelResponse('Denttag-Technician-Commissions.csv', ['Technician', 'Specialty', 'Cases', 'Units', 'Remakes', 'Quality %', 'Gross EGP', 'Remake Deduction', 'Net Payout EGP'], rows)
  }

  // -------------------- LAB SUBSCRIPTION & WALLET PAYMENTS --------------------

  if (pathname === '/api/v1/lab/subscription/validate-promo' && method === 'GET') {
    const code = (qs.get('code') ?? '').trim().toUpperCase()
    const planCode = qs.get('planCode') || 'QUARTERLY'
    const plan = AVAILABLE_PLANS.find((p) => p.code === planCode) ?? AVAILABLE_PLANS[0]
    const promo = db.promoCodes.find((p) => p.code.toUpperCase() === code && p.isActive)
    if (!promo) {
      return jsonRes({ isValid: false, errorAr: 'كود الخصم غير موجود أو منتهي (جرب LAUNCH500 أو ANNUAL15).', originalPriceEgp: plan.priceEgp, discountAmountEgp: 0, finalPriceEgp: plan.priceEgp } satisfies PromoValidationResult)
    }
    if (promo.applicablePlanCode && promo.applicablePlanCode !== planCode) {
      return jsonRes({ isValid: false, errorAr: `هذا الكود صالح فقط لباقة ${promo.applicablePlanCode}.`, originalPriceEgp: plan.priceEgp, discountAmountEgp: 0, finalPriceEgp: plan.priceEgp } satisfies PromoValidationResult)
    }
    const discount = promo.discountType === 1 ? Math.round((plan.priceEgp * promo.discountValue) / 100) : promo.discountValue
    return jsonRes({
      isValid: true,
      code: promo.code,
      originalPriceEgp: plan.priceEgp,
      discountAmountEgp: discount,
      finalPriceEgp: Math.max(0, plan.priceEgp - discount),
    } satisfies PromoValidationResult)
  }

  // The preview only records the report: a plan activates when the platform team confirms the transfer.
  if (pathname === '/api/v1/lab/subscription/payments' && method === 'POST') {
    const body = getJsonBody<{ planCode?: string; method?: string; transferReference?: string; senderPhone?: string | null }>(init)
    if (db.checkouts.some((c) => c.tenantId === tenantId && c.status === 'Pending')) {
      return errRes('عندك دفعة لسه بنراجعها. استنى تأكيدها قبل ما تبعت دفعة تانية.')
    }
    const plan = AVAILABLE_PLANS.find((p) => p.code === body.planCode) ?? AVAILABLE_PLANS[0]
    const record: CheckoutStatus & { tenantId: string } = {
      checkoutId: uid('chk'),
      tenantId,
      status: 'Pending',
      planCode: plan.code,
      planNameAr: plan.nameAr,
      amountEgp: plan.priceEgp,
      paymentMethod: body.method === 'Wallet' ? 'Wallet' : 'InstaPay',
      transferReference: (body.transferReference ?? '').trim(),
      senderPhone: body.senderPhone ?? null,
      createdAtUtc: new Date().toISOString(),
    }
    db.checkouts.unshift(record)
    const { tenantId: _owner, ...dto } = record
    return jsonRes(dto)
  }

  if (pathname === '/api/v1/lab/subscription/payments' && method === 'GET') {
    const mine = db.checkouts.filter((c) => c.tenantId === tenantId).map(({ tenantId: _owner, ...c }) => c)
    const pageSize = Number(qs.get('pageSize') ?? '20')
    return jsonRes({ items: mine.slice(0, pageSize), page: 1, pageSize, totalCount: mine.length, totalPages: 1 })
  }

  if (pathname === '/api/v1/admin/subscription-payments' && method === 'GET') {
    const pending = db.checkouts.filter((c) => c.status === 'Pending')
    const items = pending.map((c) => ({
      ...c,
      labNameAr: db.tenants.find((t) => t.id === c.tenantId)?.nameAr ?? '',
      originalPriceEgp: c.amountEgp,
      discountEgp: 0,
      createdByName: db.tenants.find((t) => t.id === c.tenantId)?.ownerFullName ?? '',
    }))
    return jsonRes({ items, page: 1, pageSize: items.length, totalCount: items.length, totalPages: 1 })
  }

  const reviewMatch = /^\/api\/v1\/admin\/subscription-payments\/([^/]+)\/(approve|reject)$/.exec(pathname)
  if (reviewMatch && method === 'POST') {
    const c = db.checkouts.find((x) => x.checkoutId === reviewMatch[1])
    if (!c) return errRes('الدفعة غير موجودة', 404)
    if (reviewMatch[2] === 'approve') {
      c.status = 'Paid'
      c.paidAtUtc = new Date().toISOString()
    } else {
      c.status = 'Failed'
      c.failureReason = getJsonBody<{ reason?: string }>(init).reason ?? ''
    }
    c.reviewedAtUtc = new Date().toISOString()
    return jsonRes(c)
  }

  const checkoutMatch = /^\/api\/v1\/lab\/subscription\/payments\/([^/]+)$/.exec(pathname)
  if (checkoutMatch && method === 'GET') {
    const c = db.checkouts.find((x) => x.checkoutId === checkoutMatch[1] && x.tenantId === tenantId)
    if (!c) return errRes('عملية الدفع غير موجودة', 404)
    const { tenantId: _owner, ...dto } = c
    return jsonRes(dto)
  }

  if (pathname === '/api/v1/lab/subscription/grace-request' && method === 'POST') {
    const body = getJsonBody<{ requestedDays?: number; reason?: string }>(init)
    const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
    const req: GraceRequestSummary = {
      id: uid('gr'),
      tenantId,
      labNameAr: tenant.nameAr,
      requestedByName: me?.fullName ?? tenant.ownerFullName,
      requestedDays: Number(body.requestedDays ?? 3),
      reason: body.reason || 'طلب مهلة مؤقتة',
      status: 'Pending',
      createdAtUtc: new Date().toISOString(),
    }
    db.graceRequests.unshift(req)
    saveDb(db)
    return jsonRes(buildTenantSubscription(db, tenant), 201)
  }

  // -------------------- SUPPORT TICKETS (LAB + PLATFORM) --------------------
  if (pathname === '/api/v1/lab/support-tickets' || pathname === '/api/v1/platform/tickets') {
    const isPlatform = pathname.startsWith('/api/v1/platform')
    if (method === 'GET') {
      const statusF = qs.get('status')
      const q = (qs.get('search') ?? '').trim().toLowerCase()
      const items: SupportTicketSummary[] = db.tickets
        .filter((t) => isPlatform || t.tenantId === tenantId)
        .filter((t) => statusF === null || statusF === '' || t.status === Number(statusF))
        .filter((t) => !q || t.subject.toLowerCase().includes(q) || t.labNameAr.toLowerCase().includes(q) || t.ticketNumber.toLowerCase().includes(q))
        .map(({ replies, description: _d, attachmentFileName: _f, resolvedAtUtc: _r, ...sum }) => ({ ...sum, repliesCount: replies.length }))
      return jsonRes(items)
    }
    if (method === 'POST' && !isPlatform) {
      const fd = init.body instanceof FormData ? init.body : null
      const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0]
      const file = fd?.get('attachment') as File | null
      const created: SupportTicketDetail = {
        id: uid('tkt'),
        ticketNumber: `SUP-2026-${String(db.tickets.length + 16).padStart(4, '0')}`,
        tenantId,
        labNameAr: String(fd?.get('labNameOverride') || tenant.nameAr),
        createdByName: me?.fullName ?? tenant.ownerFullName,
        createdByPhone: me?.phone ?? tenant.phonePrimary,
        category: String(fd?.get('category') || 'Technical'),
        priority: Number(fd?.get('priority') ?? 1),
        subject: String(fd?.get('subject') || 'طلب دعم فني'),
        description: String(fd?.get('description') || ''),
        status: 0,
        assignedToName: null,
        hasAttachment: Boolean(file),
        attachmentFileName: file?.name ?? null,
        createdAtUtc: new Date().toISOString(),
        updatedAtUtc: new Date().toISOString(),
        replies: [],
      }
      db.tickets.unshift(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  const tktSubMatch = /^\/api\/v1\/(?:lab\/support-tickets|platform\/tickets)\/([^/]+)(?:\/(reply|status|attachment))?$/.exec(pathname)
  if (tktSubMatch) {
    const tkt = db.tickets.find((t) => t.id === tktSubMatch[1])
    if (!tkt) return errRes('التذكرة غير موجودة', 404)
    const action = tktSubMatch[2]
    if (!action && method === 'GET') return jsonRes(tkt)
    if (action === 'reply' && method === 'POST') {
      const body = getJsonBody<{ message: string; newStatus?: number | null }>(init)
      const isPlatformAuthor = Boolean(me && ['PlatformAdmin', 'PlatformOps', 'PlatformSupport', 'PlatformBilling'].includes(me.role))
      tkt.replies.push({
        id: uid('rep'),
        authorName: me?.fullName ?? 'الدعم الفني',
        authorRole: me?.role ?? 'PlatformOps',
        isFromPlatform: isPlatformAuthor,
        message: body.message,
        createdAtUtc: new Date().toISOString(),
      })
      if (body.newStatus !== null && body.newStatus !== undefined) tkt.status = Number(body.newStatus)
      tkt.updatedAtUtc = new Date().toISOString()
      saveDb(db)
      return jsonRes(tkt)
    }
    if (action === 'status' && method === 'PATCH') {
      const { status } = getJsonBody<{ status: number }>(init)
      tkt.status = Number(status)
      tkt.updatedAtUtc = new Date().toISOString()
      if (tkt.status === 2) tkt.resolvedAtUtc = new Date().toISOString()
      saveDb(db)
      return jsonRes(tkt)
    }
    if (action === 'attachment' && method === 'GET') {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="280" viewBox="0 0 480 280"><rect width="480" height="280" rx="16" fill="#303841"/><text x="240" y="128" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="#9FD0D3">${tkt.ticketNumber}</text><text x="240" y="162" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#FFFFFF">${tkt.attachmentFileName || 'Ticket Attachment'}</text></svg>`
      return new Response(new Blob([svg], { type: 'image/svg+xml' }), { status: 200, headers: { 'Content-Type': 'image/svg+xml' } })
    }
  }

  // -------------------- PLATFORM CONTROL CENTER (CEO + ADMIN) --------------------
  if (pathname === '/api/v1/platform/ceo-dashboard' && method === 'GET') {
    const paidLabs = db.tenants.filter((t) => !t.isTrial && !t.isExpired)
    const trialLabs = db.tenants.filter((t) => t.isTrial && !t.isExpired)
    const cashAll = db.subscriptionPayments.reduce((s, p) => s + p.amountEgp, 0)
    const ceo: CeoDashboardData = {
      mrrEgp: paidLabs.reduce((s, t) => s + t.monthlyPriceEgp, 0) + 6000,
      cashCollectedThisMonthEgp: cashAll,
      cashCollectedTotalEgp: cashAll + 28000,
      pendingGraceRequestsCount: db.graceRequests.filter((g) => g.status === 'Pending').length,
      totalLabsCount: db.tenants.length,
      activePaidLabsCount: paidLabs.length,
      activeTrialLabsCount: trialLabs.length,
      inGracePeriodCount: db.tenants.filter((t) => t.isInGracePeriod).length,
      expiredOrSuspendedCount: db.tenants.filter((t) => t.isExpired || !t.isActive).length,
      trialToPaidConversionPct: 66.7,
      churnRatePct: 0,
      totalCasesPlatform: db.cases.length + 142,
      casesThisMonthPlatform: db.cases.length + 38,
      totalInvoicesPlatform: db.invoices.length + 64,
      totalStorageBytes: 184_500_000,
      platformStaffCount: db.users.filter((u) => !u.tenantId).length,
      activePromoCodesCount: db.promoCodes.filter((p) => p.isActive).length,
      planBreakdown: [
        { planCode: 'MONTHLY', planNameAr: 'الباقة الشهرية', labsCount: db.tenants.filter((t) => t.subscriptionPlanCode === 'MONTHLY').length, revenueEgp: 12000 },
        { planCode: 'SEMIANNUAL', planNameAr: 'باقة 6 شهور', labsCount: db.tenants.filter((t) => t.subscriptionPlanCode === 'SEMIANNUAL').length, revenueEgp: 19500 },
        { planCode: 'TRIAL', planNameAr: 'تجريبي مجاني', labsCount: trialLabs.length, revenueEgp: 0 },
      ],
      monthlySeries: [
        { labelAr: 'أغسطس', labelEn: 'Aug', cashCollectedEgp: 6000, newLabsCount: 1, paymentsCount: 3 },
        { labelAr: 'سبتمبر', labelEn: 'Sep', cashCollectedEgp: 8000, newLabsCount: 1, paymentsCount: 4 },
        { labelAr: 'أكتوبر', labelEn: 'Oct', cashCollectedEgp: 12000, newLabsCount: 2, paymentsCount: 5 },
        { labelAr: 'نوفمبر', labelEn: 'Nov', cashCollectedEgp: 15500, newLabsCount: 1, paymentsCount: 6 },
        { labelAr: 'ديسمبر', labelEn: 'Dec', cashCollectedEgp: cashAll + 11500, newLabsCount: 2, paymentsCount: 7 },
      ],
      atRiskLabs: db.tenants
        .filter((t) => daysBetweenNow(t.subscriptionEndsAtUtc) <= 7 || t.isInGracePeriod)
        .map((t) => ({
          tenantId: t.id,
          labNameAr: t.nameAr,
          phonePrimary: t.phonePrimary,
          governorate: t.governorate,
          riskType: t.isTrial ? 'TRIAL_ENDING' : 'EXPIRING_SOON',
          riskReasonAr: `متبقي ${daysBetweenNow(t.subscriptionEndsAtUtc)} أيام على انتهاء الفترة الحالية`,
          daysRemaining: daysBetweenNow(t.subscriptionEndsAtUtc),
          casesCount: db.cases.filter((c) => c.tenantId === t.id).length,
          subscriptionEndsAtUtc: t.subscriptionEndsAtUtc,
        })),
      securityAlerts: db.auditLogs
        .filter((a) => a.isAlert)
        .slice(0, 5)
        .map((a) => ({
          id: a.id,
          severity: 'Warning',
          titleAr: a.action,
          detailsAr: a.labNameAr ? `${a.labNameAr} — ${a.detailsJson}` : a.detailsJson,
          actorName: a.actorName,
          actorRole: a.actorRole,
          createdAtUtc: a.createdAtUtc,
        })),
    }
    return jsonRes(ceo)
  }

  if (pathname === '/api/v1/platform/finance' && method === 'GET') {
    const cashAll = db.subscriptionPayments.reduce((s, p) => s + p.amountEgp, 0)
    const byMethod = (m: string) => db.subscriptionPayments.filter((p) => p.paymentMethod === m)
    const fin: PlatformFinanceSummary = {
      mrrEgp: db.tenants.filter((t) => !t.isTrial).reduce((s, t) => s + t.monthlyPriceEgp, 0) + 6000,
      cashCollectedThisMonthEgp: cashAll,
      cashCollectedQuarterEgp: cashAll + 18000,
      cashCollectedAllTimeEgp: cashAll + 28000,
      totalPromoDiscountsGivenEgp: 500,
      confirmedPaymentsCount: db.subscriptionPayments.length,
      methodBreakdown: [
        ...['InstaPay', 'Wallet'].map((m) => ({ method: m, count: byMethod(m).length, totalEgp: byMethod(m).reduce((s, p) => s + p.amountEgp, 0) })),
      ],
      planBreakdown: [
        { planCode: 'MONTHLY', planNameAr: 'الباقة الشهرية', labsCount: 1, revenueEgp: 2000 },
        { planCode: 'SEMIANNUAL', planNameAr: 'باقة 6 شهور', labsCount: 1, revenueEgp: 9500 },
      ],
      monthlySeries: [
        { labelAr: 'أكتوبر', labelEn: 'Oct', cashCollectedEgp: 12000, newLabsCount: 2, paymentsCount: 5 },
        { labelAr: 'نوفمبر', labelEn: 'Nov', cashCollectedEgp: 15500, newLabsCount: 1, paymentsCount: 6 },
        { labelAr: 'ديسمبر', labelEn: 'Dec', cashCollectedEgp: cashAll, newLabsCount: 2, paymentsCount: db.subscriptionPayments.length },
      ],
      ledger: db.subscriptionPayments.map((p) => ({
        ...p,
        labNameAr: db.tenants.find((t) => t.id === p.tenantId)?.nameAr ?? '',
      })),
    }
    return jsonRes(fin)
  }

  if (pathname === '/api/v1/platform/reports/collections-excel' && method === 'GET') {
    const rows = db.subscriptionPayments.map((p) => [p.paidAtUtc.slice(0, 10), db.tenants.find((t) => t.id === p.tenantId)?.nameAr ?? '', p.planNameAr, p.paymentMethod, p.referenceNumber, p.amountEgp])
    return buildCsvExcelResponse('Denttag-Platform-Collections.csv', ['Date', 'Lab', 'Plan', 'Method', 'Reference', 'Amount EGP'], rows)
  }

  if (pathname === '/api/v1/platform/search' && method === 'GET') {
    const q = (qs.get('q') ?? '').trim().toLowerCase()
    const res: PlatformGlobalSearchResult = {
      labs: db.tenants.filter((t) => t.nameAr.toLowerCase().includes(q) || t.phonePrimary.includes(q)).map((t) => ({ id: t.id, title: t.nameAr, subtitle: `${t.governorate} · ${t.ownerFullName}`, kind: 'lab', badge: t.subscriptionPlanCode })),
      payments: db.subscriptionPayments.filter((p) => (db.tenants.find((t) => t.id === p.tenantId)?.nameAr ?? '').toLowerCase().includes(q) || p.referenceNumber.toLowerCase().includes(q)).map((p) => ({ id: p.id, title: `${db.tenants.find((t) => t.id === p.tenantId)?.nameAr ?? ''} — ${p.amountEgp} ج.م`, subtitle: p.referenceNumber, kind: 'payment', badge: p.paymentMethod })),
      tickets: db.tickets.filter((t) => t.subject.toLowerCase().includes(q) || t.ticketNumber.toLowerCase().includes(q)).map((t) => ({ id: t.id, title: `${t.ticketNumber}: ${t.subject}`, subtitle: t.labNameAr, kind: 'ticket' })),
      staff: db.users.filter((u) => !u.tenantId && u.fullName.toLowerCase().includes(q)).map((u) => ({ id: u.id, title: u.fullName, subtitle: u.email, kind: 'staff', badge: u.role })),
    }
    return jsonRes(res)
  }

  if (pathname === '/api/v1/admin/tenants' && method === 'GET') {
    const q = (qs.get('search') ?? '').trim().toLowerCase()
    const items = db.tenants
      .filter((t) => !q || t.nameAr.toLowerCase().includes(q) || t.nameEn.toLowerCase().includes(q) || t.phonePrimary.includes(q))
      .map((t) => ({
        id: t.id,
        slug: t.slug,
        nameAr: t.nameAr,
        nameEn: t.nameEn,
        governorate: t.governorate,
        phonePrimary: t.phonePrimary,
        subscriptionPlanCode: t.subscriptionPlanCode,
        subscriptionPlan: t.subscriptionPlan,
        monthlyPriceEgp: t.monthlyPriceEgp,
        subscriptionStatus: t.subscriptionStatus,
        trialStartedAtUtc: t.trialStartedAtUtc,
        subscriptionEndsAtUtc: t.subscriptionEndsAtUtc,
        isExpired: t.isExpired,
        isInGracePeriod: t.isInGracePeriod,
        graceUsedInCurrentCycle: t.graceUsedInCurrentCycle,
        daysRemaining: daysBetweenNow(t.subscriptionEndsAtUtc),
        lastRenewalReference: t.lastRenewalReference ?? null,
        isActive: t.isActive,
        createdAtUtc: t.createdAtUtc,
      }))
    return jsonRes({ items, totalCount: items.length })
  }

  const tenant360Match = /^\/api\/v1\/platform\/tenants\/([^/]+)\/profile-360$/.exec(pathname)
  if (tenant360Match && method === 'GET') {
    const t = db.tenants.find((x) => x.id === tenant360Match[1])
    if (!t) return errRes('المعمل غير موجود', 404)
    const p360: TenantProfile360 = {
      id: t.id,
      slug: t.slug,
      nameAr: t.nameAr,
      nameEn: t.nameEn,
      governorate: t.governorate,
      city: t.city,
      address: t.address,
      phonePrimary: t.phonePrimary,
      email: t.email,
      ownerFullName: t.ownerFullName,
      ownerEmail: t.ownerEmail,
      ownerPhone: t.ownerPhone,
      subscriptionPlanCode: t.subscriptionPlanCode,
      subscriptionPlan: t.subscriptionPlan,
      status: t.isExpired ? 'Expired' : t.isTrial ? 'Trial' : 'Active',
      monthlyPriceEgp: t.monthlyPriceEgp,
      isExpired: t.isExpired,
      isInGracePeriod: t.isInGracePeriod,
      graceUsedInCurrentCycle: t.graceUsedInCurrentCycle,
      daysRemaining: daysBetweenNow(t.subscriptionEndsAtUtc),
      trialStartedAtUtc: t.trialStartedAtUtc,
      subscriptionEndsAtUtc: t.subscriptionEndsAtUtc,
      queuedPlanStartsAtUtc: null,
      lastRenewalReference: t.lastRenewalReference ?? null,
      isActive: t.isActive,
      createdAtUtc: t.createdAtUtc,
      doctorsCount: db.doctors.filter((d) => d.tenantId === t.id).length,
      staffCount: db.users.filter((u) => u.tenantId === t.id).length,
      totalCasesCount: db.cases.filter((c) => c.tenantId === t.id).length,
      activeCasesCount: db.cases.filter((c) => c.tenantId === t.id && c.status < CaseStatus.Delivered).length,
      totalInvoicesCount: db.invoices.filter((i) => i.tenantId === t.id).length,
      storageBytesUsed: 42_600_000,
      lastActivityUtc: new Date().toISOString(),
      payments: db.subscriptionPayments.filter((p) => p.tenantId === t.id),
      checkouts: db.checkouts.filter((c) => c.tenantId === t.id).map(({ tenantId: _owner, ...c }) => c),
      graceRequests: db.graceRequests.filter((g) => g.tenantId === t.id),
      isPhoneVerified: t.isPhoneVerified,
      isEmailVerified: t.isEmailVerified,
      termsAcceptedAtUtc: t.termsAcceptedAtUtc,
      termsVersion: t.termsVersion,
    }
    return jsonRes(p360)
  }

  const verifyContactMatch = /^\/api\/v1\/platform\/tenants\/([^/]+)\/verify-contact$/.exec(pathname)
  if (verifyContactMatch && method === 'POST') {
    const t = db.tenants.find((x) => x.id === verifyContactMatch[1])
    if (!t) return errRes('المعمل غير موجود', 404)
    const body = getJsonBody<{ isPhoneVerified?: boolean; isEmailVerified?: boolean }>(init)
    if (body.isPhoneVerified !== undefined) t.isPhoneVerified = body.isPhoneVerified
    if (body.isEmailVerified !== undefined) t.isEmailVerified = body.isEmailVerified
    saveDb(db)
    return jsonRes({ ok: true })
  }

  const adminTenantExt = /^\/api\/v1\/admin\/tenants\/([^/]+)\/(extend|subscription)$/.exec(pathname)
  if (adminTenantExt && (method === 'POST' || method === 'PATCH')) {
    const t = db.tenants.find((x) => x.id === adminTenantExt[1])
    if (!t) return errRes('المعمل غير موجود', 404)
    const body = getJsonBody<{ days?: number; isActive?: boolean; status?: number; subscriptionEndsAtUtc?: string }>(init)
    if (adminTenantExt[2] === 'extend') {
      const addDays = Number(body.days ?? 30)
      const baseMs = Math.max(Date.now(), new Date(t.subscriptionEndsAtUtc).getTime())
      t.subscriptionEndsAtUtc = new Date(baseMs + addDays * 86_400_000).toISOString()
      t.isExpired = false
      t.isTrial = false
      t.subscriptionStatus = 1
    } else {
      if (body.isActive !== undefined) t.isActive = body.isActive
      if (body.subscriptionEndsAtUtc) t.subscriptionEndsAtUtc = body.subscriptionEndsAtUtc
    }
    saveDb(db)
    return jsonRes(t)
  }

  if (pathname === '/api/v1/admin/grace-requests' && method === 'GET') {
    return jsonRes(db.graceRequests)
  }

  const graceRevMatch = /^\/api\/v1\/admin\/grace-requests\/([^/]+)\/review$/.exec(pathname)
  if (graceRevMatch && method === 'POST') {
    const g = db.graceRequests.find((x) => x.id === graceRevMatch[1])
    if (!g) return errRes('الطلب غير موجود', 404)
    const body = getJsonBody<{ approve: boolean; approvedDays?: number; adminNotes?: string }>(init)
    const maxDays = me?.role === 'PlatformAdmin' ? 365 : 7
    const days = Math.min(maxDays, Math.max(1, Number(body.approvedDays ?? g.requestedDays)))
    if (body.approve && Number(body.approvedDays ?? 0) > maxDays) {
      return errRes(`أقصى مهلة مسموحة لحسابك هي ${maxDays} أيام — الاستثناءات الأطول لصاحب المشروع (CEO) فقط.`, 403)
    }
    g.status = body.approve ? 'Approved' : 'Rejected'
    g.approvedDays = body.approve ? days : null
    g.adminNotes = body.adminNotes || null
    g.reviewedByName = me?.fullName ?? 'إدارة المنصة'
    g.reviewedAtUtc = new Date().toISOString()
    if (body.approve) {
      const t = db.tenants.find((x) => x.id === g.tenantId)
      if (t) {
        const baseMs = Math.max(Date.now(), new Date(t.subscriptionEndsAtUtc).getTime())
        t.subscriptionEndsAtUtc = new Date(baseMs + days * 86_400_000).toISOString()
        t.isInGracePeriod = true
        t.graceDaysGranted = days
        t.graceUsedInCurrentCycle = true
        t.isExpired = false
      }
    }
    saveDb(db)
    return jsonRes(g)
  }

  if (pathname === '/api/v1/platform/promo-codes') {
    if (method === 'GET') return jsonRes(db.promoCodes)
    if (method === 'POST') {
      const body = getJsonBody<Partial<PromoCodeItem>>(init)
      const created: PromoCodeItem = {
        id: uid('promo'),
        code: (body.code || 'PROMO').toUpperCase(),
        description: body.description || '',
        discountType: Number(body.discountType ?? 0),
        discountValue: Number(body.discountValue ?? 100),
        applicablePlanCode: body.applicablePlanCode || null,
        maxRedemptions: body.maxRedemptions ?? null,
        usedCount: 0,
        expiresAtUtc: body.expiresAtUtc || null,
        isActive: true,
        createdByName: me?.fullName ?? 'CEO',
        createdAtUtc: new Date().toISOString(),
      }
      db.promoCodes.unshift(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  const promoIdMatch = /^\/api\/v1\/platform\/promo-codes\/([^/]+)$/.exec(pathname)
  if (promoIdMatch) {
    const p = db.promoCodes.find((x) => x.id === promoIdMatch[1])
    if (!p) return errRes('الكود غير موجود', 404)
    if (method === 'PATCH' || method === 'PUT') {
      Object.assign(p, getJsonBody(init))
      saveDb(db)
      return jsonRes(p)
    }
    if (method === 'DELETE') {
      db.promoCodes = db.promoCodes.filter((x) => x.id !== promoIdMatch[1])
      saveDb(db)
      return jsonRes({ ok: true })
    }
  }

  if (pathname === '/api/v1/platform/announcements') {
    if (method === 'GET') return jsonRes(db.announcements)
    if (method === 'POST') {
      const body = getJsonBody<Partial<PlatformAnnouncementItem>>(init)
      const created: PlatformAnnouncementItem = {
        id: uid('ann'),
        title: body.title || 'إعلان جديد',
        message: body.message || '',
        severity: body.severity || 'Info',
        targetTenantId: body.targetTenantId || null,
        targetLabNameAr: body.targetTenantId ? db.tenants.find((t) => t.id === body.targetTenantId)?.nameAr ?? null : null,
        isActive: true,
        expiresAtUtc: body.expiresAtUtc || null,
        createdByName: me?.fullName ?? 'CEO',
        createdAtUtc: new Date().toISOString(),
      }
      db.announcements.unshift(created)
      saveDb(db)
      return jsonRes(created, 201)
    }
  }

  const annIdMatch = /^\/api\/v1\/platform\/announcements\/([^/]+)$/.exec(pathname)
  if (annIdMatch && method === 'DELETE') {
    db.announcements = db.announcements.filter((a) => a.id !== annIdMatch[1])
    saveDb(db)
    return jsonRes({ ok: true })
  }

  if (pathname === '/api/v1/platform/staff') {
    if (method === 'GET') {
      const list: PlatformStaffItem[] = db.users
        .filter((u) => !u.tenantId)
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          role: u.role,
          isActive: u.isActive,
          permissions: u.platformPermissions ?? OPS_PLATFORM_PERMS,
          createdAtUtc: u.createdAtUtc,
        }))
      return jsonRes(list)
    }
    if (method === 'POST') {
      const body = getJsonBody<Partial<PlatformStaffItem> & { password?: string }>(init)
      const created: PreviewUser = {
        id: uid('pusr'),
        tenantId: null,
        fullName: body.fullName || 'أدمن منصة',
        email: (body.email || `admin-${Date.now()}@denttag.eg`).toLowerCase(),
        phone: body.phone || '01000000000',
        password: body.password || 'Admin@12345',
        role: body.role || 'PlatformOps',
        isActive: body.isActive ?? true,
        canViewPrices: true,
        specialtyLabel: 'Platform Admin',
        allowedStagesCsv: '',
        allowedCategoriesCsv: '',
        platformPermissions: body.permissions ?? OPS_PLATFORM_PERMS,
        createdAtUtc: new Date().toISOString(),
      }
      db.users.push(created)
      saveDb(db)
      return jsonRes({ ...created, permissions: created.platformPermissions }, 201)
    }
  }

  const pStaffRevoke = /^\/api\/v1\/platform\/staff\/([^/]+)\/revoke-sessions$/.exec(pathname)
  if (pStaffRevoke && method === 'POST') return jsonRes({ ok: true })

  const pStaffId = /^\/api\/v1\/platform\/staff\/([^/]+)$/.exec(pathname)
  if (pStaffId && (method === 'PUT' || method === 'PATCH')) {
    const u = db.users.find((x) => x.id === pStaffId[1] && !x.tenantId)
    if (!u) return errRes('الموظف غير موجود', 404)
    const body = getJsonBody<Partial<PlatformStaffItem>>(init)
    if (body.fullName !== undefined) u.fullName = body.fullName
    if (body.phone !== undefined) u.phone = body.phone
    if (body.role !== undefined) u.role = body.role
    if (body.isActive !== undefined) u.isActive = body.isActive
    if (body.permissions !== undefined) u.platformPermissions = body.permissions
    saveDb(db)
    return jsonRes({ ...u, permissions: u.platformPermissions })
  }

  if (pathname === '/api/v1/platform/audit-logs' && method === 'GET') {
    const q = (qs.get('search') ?? '').trim().toLowerCase()
    const alertsOnly = qs.get('alertsOnly') === 'true'
    const items = db.auditLogs
      .filter((a) => !alertsOnly || a.isAlert)
      .filter((a) => !q || a.action.toLowerCase().includes(q) || a.actorName.toLowerCase().includes(q) || (a.labNameAr?.toLowerCase().includes(q) ?? false))
    return jsonRes({ items, totalCount: items.length })
  }

  // -------------------- PUBLIC CONTACT FORM --------------------
  if (pathname === '/api/v1/public/contact' && method === 'POST') {
    const body = getJsonBody<{ fullName?: string; email?: string; phone?: string; labName?: string; subject?: string; message?: string; website?: string }>(init)
    if (body.website) return new Response(null, { status: 202 })
    if (!body.fullName?.trim()) return errRes('Please enter your name.', 400)
    previewContactMessages.unshift({
      id: `contact-${Date.now()}`,
      fullName: body.fullName.trim(),
      email: body.email ?? null,
      phone: body.phone ?? null,
      labName: body.labName ?? null,
      subject: body.subject ?? null,
      message: (body.message ?? '').trim(),
      isRead: false,
      readAtUtc: null,
      createdAtUtc: new Date().toISOString(),
    })
    return new Response(null, { status: 202 })
  }

  if (pathname === '/api/v1/platform/contact-messages' && method === 'GET') {
    const items = previewContactMessages.filter((m) => qs.get('unreadOnly') !== 'true' || !m.isRead)
    return jsonRes({ items, page: 1, pageSize: items.length, totalCount: items.length, totalPages: 1 })
  }

  if (pathname.startsWith('/api/v1/platform/contact-messages/') && pathname.endsWith('/read') && method === 'PATCH') {
    const msg = previewContactMessages.find((m) => pathname.includes(m.id))
    if (msg && !msg.isRead) {
      msg.isRead = true
      msg.readAtUtc = new Date().toISOString()
    }
    return new Response(null, { status: 204 })
  }

  if (pathname === '/api/v1/platform/system-health' && method === 'GET') {
    return jsonRes({
      environmentName: 'Interactive Preview (GitHub Pages)',
      databaseHealthy: true,
      databasePingMs: 2,
      diskFreeGb: 184.6,
      diskTotalGb: 250.0,
      storageUsedMb: 176.2,
      totalLabs: db.tenants.length,
      totalUsers: db.users.length,
      totalCases: db.cases.length,
      unhandledErrorsLast24h: 0,
      unhandledErrorsLast7d: 0,
      lastBackupAtUtc: isoOffsetDays(0, 3),
      lastBackupFileName: 'DenttagDb_2026-12-03_0300.bak.gz',
      lastBackupSizeBytes: 14_820_400,
      securityStatusSummaryAr:
        'حالة الأمان 100% — وضع المعاينة التفاعلية يعمل محلياً داخل المتصفح بدون أي اتصال بسيرفر الإنتاج الحقيقي. نسخة الإنتاج المحمية بـ Rate Limiting + Security Headers + Strict Multi-Tenant Isolation جاهزة بالكامل.',
      recentErrors: [],
    })
  }

  // The real API returns doctors and clinic branches as two formatted sheets; the preview returns the doctors as CSV.
  if (pathname === '/api/v1/doctors/export-excel' && method === 'GET') {
    const rows = db.doctors
      .filter((d) => d.tenantId === tenantId)
      .map((d) => [d.code, d.fullNameAr, d.phone, (d.clinics ?? []).map((c) => c.name).join(' | '), db.cases.filter((c) => c.doctorId === d.id).length])
    return buildCsvExcelResponse('denttag-doctors.xlsx', ['الكود', 'الاسم', 'التليفون', 'الفروع', 'عدد الحالات'], rows)
  }

  // The real API returns a formatted multi-sheet workbook; the in-browser preview returns the cases sheet as CSV.
  if (pathname === '/api/v1/data-transfer/lab-workbook' && method === 'GET') {
    if (me?.role !== 'LabOwner') return errRes('تحميل بيانات المعمل الكاملة متاح لصاحب المعمل فقط.', 403)
    const rows = db.cases
      .filter((c) => c.tenantId === tenantId)
      .map((c) => {
        const doc = db.doctors.find((d) => d.id === c.doctorId)
        return [c.caseNumber, c.createdAtUtc.slice(0, 10), c.dueDateUtc.slice(0, 10), doc?.fullNameAr, c.patientName, c.items.reduce((n, i) => n + i.unitCount, 0), c.totalAmount, c.invoiceNumber]
      })
    return buildCsvExcelResponse('denttag-lab.xlsx', ['رقم الحالة', 'تاريخ الاستلام', 'موعد التسليم', 'الدكتور', 'المريض', 'الوحدات', 'الإجمالي', 'رقم الفاتورة'], rows)
  }

  const portalResponse = handlePortalRoutes(db, me, method, pathname, qs, init)
  if (portalResponse) return portalResponse

  // Fallback for any unmapped GET/mutation in preview
  return errRes(`Preview endpoint not mapped: ${method} ${pathname}`, 404)
}
