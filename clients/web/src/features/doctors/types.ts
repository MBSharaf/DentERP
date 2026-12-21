// Shapes of the doctor endpoints as the doctors screen reads them.

export interface DoctorClinicDto {
  id: string
  name: string
  governorate: string
  city: string
  address: string
  phone?: string | null
  isDefault: boolean
}

export interface DoctorSummaryDto {
  id: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  defaultClinicName?: string | null
  defaultClinicAddress?: string | null
  clinics?: DoctorClinicDto[]
  totalCasesCount: number
  activeCasesCount: number
  uninvoicedCasesCount: number
  balanceDue: number
}

export interface DoctorPriceRow {
  labServiceId: string
  serviceNameAr: string
  serviceNameEn: string
  labDefaultPrice: number
  customPrice?: number | null
  effectivePrice: number
}

export interface DoctorDetailDto {
  id: string
  code: string
  fullNameAr: string
  fullNameEn: string
  phone: string
  whatsApp?: string | null
  openingBalance: number
  clinics: DoctorClinicDto[]
  priceList: DoctorPriceRow[]
}

export interface DoctorCaseDto {
  id: string
  caseNumber: string
  patientName: string
  clinicName?: string | null
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  dueDateUtc: string
  totalAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
}

export interface DoctorInvoiceDto {
  id: string
  invoiceNumber: string
  invoiceMode: number
  issueDateUtc: string
  dueDateUtc: string
  status: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  lineCount: number
}

export interface StatementEntry {
  dateUtc: string
  reference: string
  type: string
  description: string
  debit: number
  credit: number
  runningBalance: number
}

export interface DoctorStatementDto {
  openingBalance: number
  totalInvoiced: number
  totalPaid: number
  closingBalance: number
  entries: StatementEntry[]
}

export type DoctorTab = 'cases' | 'invoices' | 'clinics' | 'prices' | 'statement'

export interface IssuedInvoice {
  id: string
  invoiceNumber: string
}
