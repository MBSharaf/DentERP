import type { DynamicCaseStage } from '../../components/DynamicCaseStagesPanel'

// Shapes of the case endpoints as the cases screen reads them.

export interface CaseSummaryDto {
  id: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  clinicName?: string | null
  patientName: string
  primaryCategory?: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  currentStageId?: string | null
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  progressPercent: number
  isUrgent: boolean
  isMockup: boolean
  isRemake?: boolean
  originalResponsibleTechnicianName?: string | null
  dueDateUtc: string
  createdAtUtc: string
  totalAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  attachmentCount: number
  doctorCode?: string | null
  hasTryIn?: boolean
  tryInStatus?: number
  tryInSentAtUtc?: string | null
  tryInReturnedAtUtc?: string | null
}

export interface CaseDetailDto {
  id: string
  caseNumber: string
  doctorId: string
  doctorNameAr: string
  doctorNameEn: string
  doctorPhone: string
  clinicId?: string | null
  clinicName?: string | null
  patientName: string
  impressionMode?: number
  pickupAddress: string
  dueDateUtc: string
  isUrgent: boolean
  isMockup: boolean
  notes: string
  shadeDiagramImageBase64?: string | null
  shadeDiagramNotesJson?: string | null
  status: number
  subtotal?: number | null
  discountAmount?: number | null
  totalAmount?: number | null
  advanceDepositAmount?: number | null
  invoiceId?: string | null
  invoiceNumber?: string | null
  parentCaseId?: string | null
  remakeReason?: string | null
  originalResponsibleTechnicianId?: string | null
  originalResponsibleTechnicianName?: string | null
  originalStageAttributionJson?: string | null
  createdAtUtc: string
  items: {
    id: string
    labServiceId?: string
    serviceNameAr: string
    serviceNameEn: string
    toothNumbersCsv: string
    unitCount: number
    shade: string
    shadeNotes?: string | null
    unitPrice?: number | null
    lineTotal?: number | null
    odontogramJson?: string | null
  }[]
  stages: DynamicCaseStage[]
  workflowTemplateId?: string | null
  workflowTemplateName?: string | null
  currentDepartmentId?: string | null
  currentDepartmentName?: string | null
  isOnHold?: boolean
  holdReason?: string | null
  doctorCode?: string | null
  clinicGovernorate?: string | null
  clinicCity?: string | null
  parentCaseNumber?: string | null
  clinicAddress?: string | null
  doctorWhatsApp?: string | null
  hasTryIn?: boolean
  tryInStatus?: number
  tryInSentAtUtc?: string | null
  tryInReturnedAtUtc?: string | null
  tryInCount?: number
  tryInNotes?: string | null
  tryInLogs?: {
    id: string
    attemptNumber: number
    sentAtUtc: string
    returnedAtUtc?: string | null
    approvedAfterTryIn: boolean
    sentByName: string
    returnedByName?: string | null
    doctorFeedback?: string | null
    notes?: string | null
  }[]
  attachments: {
    id: string
    originalFileName: string
    contentType: string
    extension: string
    sizeBytes: number
    uploadedByName: string
    uploadedAtUtc: string
  }[]
  history: {
    id: string
    actorName: string
    action: string
    details?: string | null
    createdAtUtc: string
  }[]
}

export interface TechnicianSummaryDto {
  id: string
  fullName: string
  role: string
  specialtyLabel: string
  allowedStagesCsv: string
  allowedCategoriesCsv: string
  activeAssignedStagesCount: number
  completedStagesCount: number
  remakesAttributedCount: number
}

export interface StageAttributionEntry {
  Stage?: string
  stage?: string
  TechnicianName?: string
  technicianName?: string
  CompletedAtUtc?: string
  completedAtUtc?: string
}

/** The stage-by-stage technician record a remake keeps from its original case (old and new key casing). */
export function parseAttribution(json?: string | null): StageAttributionEntry[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
