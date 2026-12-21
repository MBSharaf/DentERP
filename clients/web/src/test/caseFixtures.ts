import { CaseStatus } from '../api/enums'

/** A case as the list endpoints return it, in production at the design stage. */
export function makeCaseSummary(id: string, patch: Record<string, unknown> = {}) {
  return {
    id,
    caseNumber: `C-${id}`,
    doctorNameAr: 'د. أحمد',
    doctorNameEn: 'Dr. Ahmed',
    clinicName: 'Maadi',
    patientName: `Patient ${id}`,
    primaryCategory: 'Fixed',
    primaryServiceAr: 'زركون',
    primaryServiceEn: 'Zirconia',
    toothNumbersSummary: '11, 21',
    totalUnits: 2,
    primaryShade: 'A2',
    status: CaseStatus.InProduction,
    currentStage: 1,
    currentStageId: `stage-${id}`,
    currentStageCode: 'design',
    currentStageNameAr: 'تصميم',
    currentStageNameEn: 'Design',
    assignedTechnicianId: null,
    assignedTechnicianName: null,
    progressPercent: 20,
    isUrgent: false,
    isRemake: false,
    dueDateUtc: '2030-01-10T12:00:00Z',
    createdAtUtc: '2030-01-01T12:00:00Z',
    ...patch,
  }
}

export const LAB_STAGES = [
  { id: 's1', code: 'design', nameAr: 'تصميم', nameEn: 'Design', nameFr: 'Design', colorHex: '#76ABAE', sortOrder: 1, mappedLegacyStage: 1, isBuiltIn: true, isActive: true },
  { id: 's2', code: 'milling', nameAr: 'تفريز', nameEn: 'Milling', nameFr: 'Usinage', colorHex: '#4E8C90', sortOrder: 2, mappedLegacyStage: 2, isBuiltIn: true, isActive: true },
]

export const TECHNICIANS = [
  { id: 'tech-1', fullName: 'Karim', role: 'Technician', specialtyLabel: 'CAD', allowedStagesCsv: '', allowedCategoriesCsv: '', activeAssignedStagesCount: 0, completedStagesCount: 0, remakesAttributedCount: 0 },
]
