import { buildCaseLines, withoutOwnServices } from '../../../components/odontogram/caseLines'
import { computeCaseTotals, priceLines } from '../intake'
import type { DoctorPriceDto, LabServiceDto } from '../types'
import type { CaseDraft } from './useCaseDraft'

/** What the case will be saved and charged as: its main type, its lines, and their prices. */
export function useCaseQuote(draft: CaseDraft, services: LabServiceDto[], doctorPrices: DoctorPriceDto[] | undefined) {
  const mockupService = draft.isMockup ? services.find((s) => s.isMockupService) : undefined
  const activeService = mockupService ?? services.find((s) => s.id === draft.serviceId) ?? services[0]
  const serviceId = activeService?.id ?? ''

  const lines = buildCaseLines(draft.isMockup ? withoutOwnServices(draft.chart) : draft.chart, { serviceId, shade: draft.shade })
  const priced = priceLines(lines, services, doctorPrices)
  // Before any tooth is picked, show the rate of the chosen type.
  const [rate] = priceLines([{ labServiceId: serviceId, toothNumbersCsv: '', shade: draft.shade, shadeNotes: null, odontogramJson: null }], services, doctorPrices)

  return {
    activeService,
    lines,
    priced: priced.length > 0 ? priced : [{ ...rate, units: 0 }],
    totals: computeCaseTotals(priced, draft.discount, draft.deposit),
  }
}
