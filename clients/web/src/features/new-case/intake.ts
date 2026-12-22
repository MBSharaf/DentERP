import { AttachmentCategory, ProductionStage } from '../../api/enums'
import { unitsFor, type CaseLine } from '../../components/odontogram/caseLines'
import type { DoctorClinicDto, DoctorPriceDto, DoctorSummary, LabProductionStageDto, LabServiceDto } from './types'

type FallbackStage = Omit<LabProductionStageDto, 'sortOrder' | 'isBuiltIn' | 'isActive'>

const FALLBACK_STAGE_SEEDS: FallbackStage[] = [
  { id: 'builtin-design', code: 'design', nameAr: 'التصميم CAD', nameEn: 'CAD Design', nameFr: 'Conception CAO', colorHex: '#76ABAE', mappedLegacyStage: ProductionStage.Design },
  { id: 'builtin-milling', code: 'milling', nameAr: 'التفريز CAM', nameEn: 'CAM Milling', nameFr: 'Usinage FAO', colorHex: '#4E8C90', mappedLegacyStage: ProductionStage.Milling },
  { id: 'builtin-layering', code: 'layering', nameAr: 'الطبقات / البورسلين', nameEn: 'Layering / Porcelain', nameFr: 'Stratification', colorHex: '#3A7578', mappedLegacyStage: ProductionStage.Layering },
  { id: 'builtin-glazing', code: 'glazing', nameAr: 'الجليز', nameEn: 'Glazing', nameFr: 'Glaçage', colorHex: '#303841', mappedLegacyStage: ProductionStage.Glazing },
  { id: 'builtin-qc', code: 'qc', nameAr: 'الجودة QC', nameEn: 'Quality QC', nameFr: 'Contrôle Qualité', colorHex: '#FF5722', mappedLegacyStage: ProductionStage.QC },
]

/** Shown until the lab's own stages arrive (or when the lab has none). */
export const DEFAULT_FALLBACK_STAGES: LabProductionStageDto[] = FALLBACK_STAGE_SEEDS.map((seed, index) => ({
  ...seed,
  sortOrder: index + 1,
  isBuiltIn: true,
  isActive: true,
}))

export const DEFAULT_STAGE_CODES = DEFAULT_FALLBACK_STAGES.map((s) => s.code)
export const DESIGN_STAGE_CODE = 'design'
export const STAGE_COLOR_PRESETS = ['#3A7578', '#76ABAE', '#303841', '#FF5722', '#15803D', '#B45309', '#4F46E5', '#7E22CE']
export const DEFAULT_STAGE_COLOR = STAGE_COLOR_PRESETS[0]
export const DEFAULT_CITY = 'القاهرة'
export const DEFAULT_SERVICE_CATEGORY = 'تركيبات ثابتة'

const SCAN_EXTENSIONS = ['.stl', '.ply', '.obj', '.dcm']

/** The doctor's default branch, or their first one. */
export function defaultBranchOf(doctor: DoctorSummary | undefined): DoctorClinicDto | undefined {
  return doctor?.clinics?.find((c) => c.isDefault) ?? doctor?.clinics?.[0]
}

/** Matches code, name, phone, and every branch's name, address and city. */
export function filterDoctors(doctors: DoctorSummary[], search: string): DoctorSummary[] {
  const q = search.trim().toLowerCase()
  if (!q) return doctors
  const has = (value: string | null | undefined) => (value ?? '').toLowerCase().includes(q)
  return doctors.filter(
    (d) =>
      has(d.code) ||
      has(d.fullNameAr) ||
      has(d.phone) ||
      has(d.defaultClinicName) ||
      has(d.defaultClinicAddress) ||
      (d.clinics ?? []).some((c) => has(c.name) || has(c.address) || has(c.city)),
  )
}

/** Scans go to intraoral scans, PDFs to prescriptions, everything else to clinical photos. */
export function attachmentCategoryFor(fileName: string): number {
  const lower = fileName.toLowerCase()
  if (SCAN_EXTENSIONS.some((ext) => lower.endsWith(ext))) return AttachmentCategory.IntraoralScan
  if (lower.endsWith('.pdf')) return AttachmentCategory.RxPrescription
  return AttachmentCategory.ClinicalPhoto
}

export interface CaseTotals {
  subtotal: number
  total: number
  remaining: number
}

export interface PricedLine {
  serviceId: string
  service: LabServiceDto | undefined
  units: number
  unitPrice: number
  /** The doctor has their own rate for this type. */
  isCustomRate: boolean
}

/** Prices each line by its own restoration type; the doctor's rate wins over the lab's list price. */
export function priceLines(lines: CaseLine[], services: LabServiceDto[], doctorPrices: DoctorPriceDto[] = []): PricedLine[] {
  return lines.map((line) => {
    const service = services.find((s) => s.id === line.labServiceId)
    const rate = doctorPrices.find((p) => p.labServiceId === line.labServiceId)
    return {
      serviceId: line.labServiceId,
      service,
      units: unitsFor(service?.unitType, line),
      unitPrice: rate?.effectivePrice ?? service?.defaultPrice ?? 0,
      isCustomRate: Boolean(rate?.customPrice),
    }
  })
}

export function computeCaseTotals(priced: Pick<PricedLine, 'units' | 'unitPrice'>[], discount: number, deposit: number): CaseTotals {
  const subtotal = priced.reduce((sum, line) => sum + line.units * line.unitPrice, 0)
  const total = Math.max(0, subtotal - discount)
  return { subtotal, total, remaining: Math.max(0, total - deposit) }
}
