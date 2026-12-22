import { describe, expect, it } from 'vitest'
import { AttachmentCategory } from '../../api/enums'
import { attachmentCategoryFor, computeCaseTotals, defaultBranchOf, filterDoctors, priceLines } from './intake'
import type { DoctorSummary } from './types'

const branch = (id: string, isDefault: boolean, city = 'Cairo') => ({ id, name: `Branch ${id}`, governorate: 'Cairo', city, address: `Street ${id}`, isDefault })

const doctors: DoctorSummary[] = [
  { id: 'a', code: 'DR-0001', fullNameAr: 'Ahmed', phone: '0100', clinics: [branch('a1', false), branch('a2', true, 'Giza')] },
  { id: 'b', code: null, fullNameAr: 'Mona', phone: '0122', defaultClinicName: 'Smile', clinics: [] },
]

describe('new case intake rules', () => {
  it('prefers the default branch, else the first one', () => {
    expect(defaultBranchOf(doctors[0])?.id).toBe('a2')
    expect(defaultBranchOf({ ...doctors[0], clinics: [branch('x', false)] })?.id).toBe('x')
    expect(defaultBranchOf(doctors[1])).toBeUndefined()
  })

  it('finds doctors by code, phone, clinic name and branch city, ignoring case', () => {
    expect(filterDoctors(doctors, '  ').map((d) => d.id)).toEqual(['a', 'b'])
    expect(filterDoctors(doctors, 'dr-0001').map((d) => d.id)).toEqual(['a'])
    expect(filterDoctors(doctors, '0122').map((d) => d.id)).toEqual(['b'])
    expect(filterDoctors(doctors, 'smile').map((d) => d.id)).toEqual(['b'])
    expect(filterDoctors(doctors, 'giza').map((d) => d.id)).toEqual(['a'])
  })

  it('files scans, prescriptions and photos under the right category', () => {
    expect(attachmentCategoryFor('Upper.STL')).toBe(AttachmentCategory.IntraoralScan)
    expect(attachmentCategoryFor('rx.pdf')).toBe(AttachmentCategory.RxPrescription)
    expect(attachmentCategoryFor('smile.jpg')).toBe(AttachmentCategory.ClinicalPhoto)
  })

  it('subtracts the discount, then the deposit', () => {
    const unitPrice = 1200
    const units = 2
    const discount = 400
    const deposit = 500
    const subtotal = unitPrice * units
    expect(computeCaseTotals([{ unitPrice, units }], discount, deposit)).toEqual({ subtotal, total: subtotal - discount, remaining: subtotal - discount - deposit })
  })

  it('prices each restoration type by its own rate and unit', () => {
    const service = (id: string, defaultPrice: number, unitType: number) =>
      ({ id, category: 'x', nameAr: id, nameEn: id, defaultPrice, unitType, estimatedDays: 1, isMockupService: false, isActive: true })
    const line = (labServiceId: string, toothNumbersCsv: string) => ({ labServiceId, toothNumbersCsv, shade: 'A2', shadeNotes: null, odontogramJson: null })
    const listPrice = 1500
    const doctorRate = 1200
    const denturePrice = 4000
    const perArch = 1
    const priced = priceLines(
      [line('zircon', '11, 12'), line('denture', '36, 37')],
      [service('zircon', listPrice, 0), service('denture', denturePrice, perArch)],
      [{ labServiceId: 'zircon', labDefaultPrice: listPrice, customPrice: doctorRate, effectivePrice: doctorRate }],
    )
    expect(priced.map((p) => [p.units, p.unitPrice, p.isCustomRate])).toEqual([[1 + 1, doctorRate, true], [1, denturePrice, false]])
    expect(computeCaseTotals(priced, 0, 0).total).toBe(doctorRate + doctorRate + denturePrice)
  })

  it('never lets the total or the remaining balance go below zero', () => {
    const unitPrice = 100
    const tooMuch = 500
    expect(computeCaseTotals([{ unitPrice, units: 1 }], tooMuch, 0).total).toBe(0)
    expect(computeCaseTotals([{ unitPrice, units: 1 }], 0, tooMuch).remaining).toBe(0)
  })
})
