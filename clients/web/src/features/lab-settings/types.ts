import type { UserPermissions } from '../../api/client'

// Shapes of the lab settings endpoints: profile and invoice branding, restoration catalog, staff.

export interface CustomInvoiceField {
  key: string
  labelAr: string
  labelEn: string
  value: string
}

export interface PaymentInstruction {
  method: string
  details: string
}

export interface InvoiceDisplayOptions {
  showPatientName: boolean
  showTeethFdi: boolean
  showShade: boolean
  showStamp: boolean
  showPaymentInstructions: boolean
  showQrCode: boolean
}

export interface LabProfileDto {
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
  commercialRegister?: string | null
  invoicePrefix: string
  casePrefix: string
  invoiceFooterAr?: string | null
  invoiceFooterEn?: string | null
  paymentInstructions: PaymentInstruction[]
  customInvoiceFields: CustomInvoiceField[]
  displayOptions: InvoiceDisplayOptions
}

export interface LabServiceDto {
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

export interface StaffMemberDto {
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

export interface ResetRequestDto {
  id: string
  userFullName: string
  userRole: string
  email: string
  requestedPhone: string
  status: string
  createdAtUtc: string
}

export interface IssuedResetCode {
  email: string
  userFullName: string
  oneTimeCode: string
  instructionsAr: string
}

export type SettingsTab = 'profile' | 'catalog' | 'staff' | 'audit'
export type BrandAsset = 'logo' | 'stamp'
