// Shapes of the endpoints the new-case intake screen reads and writes.

export interface DoctorClinicDto {
  id: string
  name: string
  governorate: string
  city: string
  address: string
  isDefault: boolean
}

export interface DoctorSummary {
  id: string
  code?: string | null
  fullNameAr: string
  phone: string
  defaultClinicName?: string | null
  defaultClinicAddress?: string | null
  clinics: DoctorClinicDto[]
}

export interface LabServiceDto {
  id: string
  category: string
  nameAr: string
  nameEn: string
  defaultPrice: number
  /** 0 per tooth, 1 per arch, 2 flat; missing means per tooth. */
  unitType?: number
  estimatedDays: number
  isMockupService: boolean
  isActive: boolean
  workflowTemplateId?: string | null
  workflowTemplateNameAr?: string | null
  workflowTemplateNameEn?: string | null
}

export interface DoctorPriceDto {
  labServiceId: string
  labDefaultPrice: number
  customPrice?: number | null
  effectivePrice: number
}

export interface CreatedCaseResponse {
  id: string
  caseNumber: string
  totalAmount?: number | null
}

export interface LabProductionStageDto {
  id: string
  code: string
  nameAr: string
  nameEn: string
  nameFr?: string | null
  colorHex: string
  sortOrder: number
  mappedLegacyStage: number
  isBuiltIn: boolean
  isActive: boolean
}

export interface StatusMessage {
  kind: 'ok' | 'err'
  text: string
}

export type ShadeSystem = 'classical' | '3d-master'

/** Optional print tab opened on click, so the browser does not block it as a popup. */
export interface PrintJob {
  kind: 'ticket' | 'receipt'
  tab: Window | null
}
