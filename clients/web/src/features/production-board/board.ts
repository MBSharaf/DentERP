import { CaseStatus, ProductionStage, STAGE_META } from '../../api/enums'

// Shapes and column rules of the production board.

export interface BoardCase {
  id: string
  caseNumber: string
  doctorNameAr: string
  doctorNameEn: string
  clinicName?: string | null
  patientName: string
  primaryCategory: string
  primaryServiceAr: string
  primaryServiceEn: string
  toothNumbersSummary: string
  totalUnits: number
  primaryShade: string
  status: number
  currentStage?: number | null
  currentStageId?: string | null
  currentStageCode?: string | null
  currentStageNameAr?: string | null
  currentStageNameEn?: string | null
  assignedTechnicianId?: string | null
  assignedTechnicianName?: string | null
  progressPercent: number
  isUrgent: boolean
  isRemake: boolean
  originalResponsibleTechnicianName?: string | null
  dueDateUtc: string
}

export interface BoardTechnician {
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

export interface LabStageDto {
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

export interface StageColumn {
  key: string
  code: string
  stage: number
  ar: string
  en: string
  fr?: string | null
  color: string
}

export type BoardMode = 'stages' | 'dispatch'

/** The pseudo-stage for finished cases waiting to be delivered. */
export const READY_CODE = 'ready'
/** The server ignores the stage number when moving to "ready"; the code decides. */
const READY_STAGE_NUMBER = 99
export const UNASSIGNED = 'unassigned'
const DEFAULT_COLUMN_COLOR = '#3A7578'

const DEFAULT_STAGE_COLUMNS: StageColumn[] = [
  { key: 'design', code: 'design', stage: ProductionStage.Design, ar: 'التصميم CAD', en: 'CAD Design', color: '#76ABAE' },
  { key: 'milling', code: 'milling', stage: ProductionStage.Milling, ar: 'التفريز CAM', en: 'CAM Milling', color: '#4E8C90' },
  { key: 'layering', code: 'layering', stage: ProductionStage.Layering, ar: 'الطبقات / البورسلين', en: 'Layering', color: '#3A7578' },
  { key: 'glazing', code: 'glazing', stage: ProductionStage.Glazing, ar: 'الجليز', en: 'Glazing', color: '#303841' },
  { key: 'qc', code: 'qc', stage: ProductionStage.QC, ar: 'الجودة QC', en: 'Quality QC', color: '#FF5722' },
]

const READY_COLUMN: StageColumn = { key: READY_CODE, code: READY_CODE, stage: READY_STAGE_NUMBER, ar: 'جاهز للتسليم', en: 'Ready', fr: 'Prêt', color: '#15803D' }

export const isReadyColumn = (col: StageColumn) => col.code === READY_CODE

/** The lab's own stages (or the built-in five) followed by the "ready" column. */
export function buildStageColumns(labStages: LabStageDto[] | undefined): StageColumn[] {
  const base =
    labStages && labStages.length > 0
      ? labStages.map((s) => ({
          key: s.code.toLowerCase(),
          code: s.code.toLowerCase(),
          stage: s.mappedLegacyStage,
          ar: s.nameAr,
          en: s.nameEn,
          fr: s.nameFr,
          color: s.colorHex || DEFAULT_COLUMN_COLOR,
        }))
      : DEFAULT_STAGE_COLUMNS
  return [...base, READY_COLUMN]
}

/** The column a case sits in: "ready" when finished, else its current stage. */
export function caseColumnCode(c: BoardCase): string {
  if (c.status === CaseStatus.ReadyForDelivery) return READY_CODE
  const code = c.currentStageCode?.trim()
  if (code) return code.toLowerCase()
  const legacy = c.currentStage ?? ProductionStage.Design
  return STAGE_META[legacy]?.code?.toLowerCase() ?? 'design'
}

/** The case as it will look once moved to the column, shown before the server answers. */
export function movedCase(c: BoardCase, col: StageColumn): BoardCase {
  if (isReadyColumn(col)) return { ...c, status: CaseStatus.ReadyForDelivery }
  return { ...c, currentStage: col.stage, currentStageCode: col.code, currentStageNameAr: col.ar, currentStageNameEn: col.en, status: CaseStatus.InProduction }
}
